const crypto = require("crypto");
const { SCHEMA_SQL } = require("./schema");
const {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_PARENT_PASSWORD,
  DEFAULT_CMS,
  createInitialPortalData,
  hashPassword,
  verifyPassword,
} = require("../defaults");

function mapStudentRow(row) {
  return {
    studentId: row.student_id,
    fullName: row.full_name,
    grade: row.grade,
    classTeacher: row.class_teacher,
    term: row.term,
    attendanceSummary: row.attendance_summary || { presentDays: 0, totalDays: 0, lateDays: 0 },
    recentAttendance: row.recent_attendance || [],
    reportCard: row.report_card || { subjects: [], teacherComment: "" },
    fees: row.fees || {},
    dailyUpdates: row.daily_updates || [],
  };
}

function mapParentRow(row, includeSecrets = false) {
  const base = {
    id: row.id,
    parentName: row.parent_name,
    email: row.email,
    phone: row.phone || "",
    relationship: row.relationship || "Parent / Guardian",
    childrenIds: row.children_ids || [],
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
  if (includeSecrets) {
    base.salt = row.salt;
    base.hash = row.hash;
  }
  return base;
}

function mapMessageRow(row) {
  return {
    id: row.id,
    parentId: row.parent_id,
    parentName: row.parent_name,
    studentId: row.student_id || "",
    studentName: row.student_name || "General",
    recipient: row.recipient || "School Office",
    subject: row.subject || "Parent Note",
    message: row.message,
    reply: row.reply || "",
    status: row.status || "Open",
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    repliedAt: row.replied_at instanceof Date ? row.replied_at.toISOString() : row.replied_at || "",
  };
}

function createPostgresDriver({ databaseUrl, useSsl }) {
  const { Pool } = require("pg");
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  async function seedDefaultsIfEmpty() {
    await pool.query(
      `INSERT INTO cms_documents (key, payload)
       VALUES ('main', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(DEFAULT_CMS)]
    );

    const { rows: adminRows } = await pool.query(`SELECT email FROM admin_users LIMIT 1`);
    if (adminRows.length === 0) {
      const { salt, hash } = hashPassword(DEFAULT_ADMIN_PASSWORD);
      await pool.query(
        `INSERT INTO admin_users (email, name, salt, hash)
         VALUES ($1, $2, $3, $4)`,
        [DEFAULT_ADMIN_EMAIL.toLowerCase(), "Bundaset Administrator", salt, hash]
      );
    }

    const { rows: parentRows } = await pool.query(`SELECT id FROM parents LIMIT 1`);
    if (parentRows.length === 0) {
      const initial = createInitialPortalData();
      for (const s of initial.students) {
        await pool.query(
          `INSERT INTO students (student_id, full_name, grade, class_teacher, term, attendance_summary, recent_attendance, report_card, fees, daily_updates)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb)
           ON CONFLICT (student_id) DO NOTHING`,
          [
            s.studentId,
            s.fullName,
            s.grade,
            s.classTeacher,
            s.term,
            JSON.stringify(s.attendanceSummary),
            JSON.stringify(s.recentAttendance),
            JSON.stringify(s.reportCard),
            JSON.stringify(s.fees),
            JSON.stringify(s.dailyUpdates),
          ]
        );
      }
      for (const p of initial.parents) {
        await pool.query(
          `INSERT INTO parents (id, parent_name, email, phone, relationship, salt, hash, children_ids, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
           ON CONFLICT (id) DO NOTHING`,
          [p.id, p.parentName, p.email.toLowerCase(), p.phone, p.relationship, p.salt, p.hash, JSON.stringify(p.childrenIds), p.createdAt]
        );
      }
      for (const m of initial.messages) {
        await pool.query(
          `INSERT INTO parent_messages (id, parent_id, parent_name, student_id, student_name, recipient, subject, message, reply, status, created_at, replied_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (id) DO NOTHING`,
          [m.id, m.parentId, m.parentName, m.studentId, m.studentName, m.recipient, m.subject, m.message, m.reply, m.status, m.createdAt, m.repliedAt || null]
        );
      }
    }
  }

  return {
    driverName: "postgres",

    async init() {
      await pool.query(SCHEMA_SQL);
      await seedDefaultsIfEmpty();
    },

    async getAuthRecord() {
      const { rows } = await pool.query(`SELECT email, name, salt, hash, updated_at FROM admin_users LIMIT 1`);
      if (rows[0]) {
        return {
          email: rows[0].email,
          name: rows[0].name,
          salt: rows[0].salt,
          hash: rows[0].hash,
          updatedAt: rows[0].updated_at,
        };
      }
      const { salt, hash } = hashPassword(DEFAULT_ADMIN_PASSWORD);
      const email = DEFAULT_ADMIN_EMAIL.toLowerCase();
      await pool.query(
        `INSERT INTO admin_users (email, name, salt, hash) VALUES ($1, $2, $3, $4)`,
        [email, "Bundaset Administrator", salt, hash]
      );
      return { email, name: "Bundaset Administrator", salt, hash, updatedAt: new Date().toISOString() };
    },

    async updateAdminPassword(currentPassword, newPassword) {
      const auth = await this.getAuthRecord();
      if (!verifyPassword(currentPassword, auth.salt, auth.hash)) {
        return { ok: false, error: "Current password is incorrect." };
      }
      if (!newPassword || newPassword.length < 8) {
        return { ok: false, error: "New password must be at least 8 characters." };
      }
      const { salt, hash } = hashPassword(newPassword);
      await pool.query(
        `UPDATE admin_users SET salt = $1, hash = $2, updated_at = NOW() WHERE email = $3`,
        [salt, hash, auth.email]
      );
      return { ok: true };
    },

    async createAdminSession(email) {
      const now = Date.now();
      await pool.query(`DELETE FROM admin_sessions WHERE expires_at < $1`, [now]);
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = now + 24 * 60 * 60 * 1000;
      await pool.query(
        `INSERT INTO admin_sessions (token, email, created_at, expires_at) VALUES ($1, $2, $3, $4)`,
        [token, email, now, expiresAt]
      );
      return token;
    },

    async validateAdminSession(token) {
      if (!token) return null;
      const { rows } = await pool.query(`SELECT email, created_at, expires_at FROM admin_sessions WHERE token = $1`, [token]);
      const entry = rows[0];
      if (!entry) return null;
      if (Number(entry.expires_at) < Date.now()) {
        await pool.query(`DELETE FROM admin_sessions WHERE token = $1`, [token]);
        return null;
      }
      return { email: entry.email, createdAt: Number(entry.created_at), expiresAt: Number(entry.expires_at) };
    },

    async destroyAdminSession(token) {
      if (!token) return;
      await pool.query(`DELETE FROM admin_sessions WHERE token = $1`, [token]);
    },

    async getCmsData() {
      const { rows } = await pool.query(`SELECT payload FROM cms_documents WHERE key = 'main'`);
      const cms = rows[0]?.payload || JSON.parse(JSON.stringify(DEFAULT_CMS));
      if (cms.gallery && !Array.isArray(cms.gallery.categories)) {
        cms.gallery.categories = JSON.parse(JSON.stringify(DEFAULT_CMS.gallery.categories));
      }
      if (cms.gallery && !cms.gallery.allLabel) {
        cms.gallery.allLabel = DEFAULT_CMS.gallery.allLabel;
      }
      return cms;
    },

    async saveCmsData(nextCms) {
      const current = await this.getCmsData();
      const merged = { ...current, ...nextCms };
      await pool.query(
        `INSERT INTO cms_documents (key, payload, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(merged)]
      );
      return merged;
    },

    async resetCmsData() {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_CMS));
      await pool.query(
        `INSERT INTO cms_documents (key, payload, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(fresh)]
      );
      return fresh;
    },

    async getSubmissions() {
      const { rows } = await pool.query(`SELECT id, type, payload, status, notes, created_at, updated_at FROM submissions ORDER BY created_at DESC`);
      const grouped = { admissions: [], contacts: [], newsletter: [] };
      for (const r of rows) {
        if (!grouped[r.type]) grouped[r.type] = [];
        grouped[r.type].push({
          id: r.id,
          ...(r.payload || {}),
          status: r.status,
          notes: r.notes || "",
          createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
          updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at || undefined,
        });
      }
      return grouped;
    },

    async addSubmission(type, payload) {
      const id = `${type.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const status = type === "newsletter" ? "Active" : "New";
      const createdAt = new Date().toISOString();
      await pool.query(
        `INSERT INTO submissions (id, type, payload, status, notes, created_at)
         VALUES ($1, $2, $3::jsonb, $4, '', $5)`,
        [id, type, JSON.stringify(payload), status, createdAt]
      );
      return { id, ...payload, status, notes: "", createdAt };
    },

    async updateSubmission(type, id, updates) {
      const { rows: existing } = await pool.query(`SELECT * FROM submissions WHERE id = $1 AND type = $2`, [id, type]);
      const cur = existing[0];
      if (!cur) return null;
      const nextStatus = typeof updates.status === "string" ? updates.status : cur.status;
      const nextNotes = typeof updates.notes === "string" ? updates.notes : cur.notes;
      const updatedAt = new Date().toISOString();
      await pool.query(
        `UPDATE submissions SET status = $1, notes = $2, updated_at = $3 WHERE id = $4 AND type = $5`,
        [nextStatus, nextNotes, updatedAt, id, type]
      );
      return {
        id: cur.id,
        ...(cur.payload || {}),
        status: nextStatus,
        notes: nextNotes,
        createdAt: cur.created_at instanceof Date ? cur.created_at.toISOString() : cur.created_at,
        updatedAt,
      };
    },

    async deleteSubmission(type, id) {
      const { rowCount } = await pool.query(`DELETE FROM submissions WHERE id = $1 AND type = $2`, [id, type]);
      return rowCount > 0;
    },

    async saveUploadedImage(filename, base64Data) {
      const extMatch = String(filename || "").toLowerCase().match(/\.(png|jpg|jpeg|webp|gif)$/);
      const dataMatch = String(base64Data || "").match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
      if (!dataMatch) {
        return { ok: false, error: "Invalid image format. Upload PNG, JPG, WEBP, or GIF." };
      }
      const ext = extMatch ? extMatch[1] : dataMatch[1].replace("jpeg", "jpg");
      const mimeType = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
      const buffer = Buffer.from(dataMatch[2], "base64");
      if (buffer.length > 5 * 1024 * 1024) {
        return { ok: false, error: "Image exceeds 5 MB size limit." };
      }
      const safeBase =
        String(filename || "image")
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 40) || "upload";
      const id = `${safeBase}-${Date.now()}.${ext}`;
      await pool.query(
        `INSERT INTO uploaded_media (id, filename, mime_type, data) VALUES ($1, $2, $3, $4)`,
        [id, filename || id, mimeType, buffer]
      );
      return { ok: true, path: `/api/media/${id}` };
    },

    async listUploadedMedia() {
      const { rows } = await pool.query(`SELECT id, filename FROM uploaded_media ORDER BY created_at DESC`);
      return rows.map((r) => ({ name: r.filename, path: `/api/media/${r.id}`, isUpload: true }));
    },

    async getMediaBinary(id) {
      const { rows } = await pool.query(`SELECT mime_type, data FROM uploaded_media WHERE id = $1`, [id]);
      if (!rows[0]) return null;
      return { mimeType: rows[0].mime_type, buffer: rows[0].data };
    },

    async findParentByIdentifier(identifier) {
      const clean = String(identifier || "").trim().toLowerCase();
      if (!clean) return null;
      const byEmail = await pool.query(`SELECT * FROM parents WHERE LOWER(email) = $1 LIMIT 1`, [clean]);
      if (byEmail.rows[0]) return mapParentRow(byEmail.rows[0], true);
      const stu = await pool.query(`SELECT student_id FROM students WHERE LOWER(student_id) = $1 LIMIT 1`, [clean]);
      if (!stu.rows[0]) return null;
      const sid = stu.rows[0].student_id;
      const byChild = await pool.query(`SELECT * FROM parents WHERE children_ids ? $1 LIMIT 1`, [sid]);
      return byChild.rows[0] ? mapParentRow(byChild.rows[0], true) : null;
    },

    async createParentSession(parentId) {
      const now = Date.now();
      await pool.query(`DELETE FROM parent_sessions WHERE expires_at < $1`, [now]);
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = now + 24 * 60 * 60 * 1000;
      await pool.query(
        `INSERT INTO parent_sessions (token, parent_id, created_at, expires_at) VALUES ($1, $2, $3, $4)`,
        [token, parentId, now, expiresAt]
      );
      return token;
    },

    async validateParentSession(token) {
      if (!token) return null;
      const { rows } = await pool.query(`SELECT parent_id, created_at, expires_at FROM parent_sessions WHERE token = $1`, [token]);
      const entry = rows[0];
      if (!entry) return null;
      if (Number(entry.expires_at) < Date.now()) {
        await pool.query(`DELETE FROM parent_sessions WHERE token = $1`, [token]);
        return null;
      }
      return { parentId: entry.parent_id, createdAt: Number(entry.created_at), expiresAt: Number(entry.expires_at) };
    },

    async destroyParentSession(token) {
      if (!token) return;
      await pool.query(`DELETE FROM parent_sessions WHERE token = $1`, [token]);
    },

    async getParentDashboardBundle(parentId) {
      const { rows: pRows } = await pool.query(`SELECT * FROM parents WHERE id = $1 LIMIT 1`, [parentId]);
      if (!pRows[0]) return null;
      const parent = mapParentRow(pRows[0], false);
      const childIds = parent.childrenIds || [];
      const children =
        childIds.length > 0
          ? (await pool.query(`SELECT * FROM students WHERE student_id = ANY($1::text[]) ORDER BY student_id`, [childIds])).rows.map(mapStudentRow)
          : [];
      const messages = (
        await pool.query(`SELECT * FROM parent_messages WHERE parent_id = $1 ORDER BY created_at DESC`, [parentId])
      ).rows.map(mapMessageRow);
      return { parent, children, messages };
    },

    async addParentMessage(parentId, payload) {
      const { rows: pRows } = await pool.query(`SELECT * FROM parents WHERE id = $1 LIMIT 1`, [parentId]);
      if (!pRows[0]) return null;
      const parentName = pRows[0].parent_name;
      let studentId = "";
      let studentName = "General";
      if (payload.studentId) {
        const sRows = (await pool.query(`SELECT student_id, full_name FROM students WHERE student_id = $1 LIMIT 1`, [payload.studentId])).rows;
        if (sRows[0]) {
          studentId = sRows[0].student_id;
          studentName = sRows[0].full_name;
        }
      }
      const msg = {
        id: `pmsg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        parentId,
        parentName,
        studentId,
        studentName,
        recipient: String(payload.recipient || "School Office").trim(),
        subject: String(payload.subject || "Parent Note").trim(),
        message: String(payload.message || "").trim(),
        reply: "",
        status: "Open",
        createdAt: new Date().toISOString(),
      };
      await pool.query(
        `INSERT INTO parent_messages (id, parent_id, parent_name, student_id, student_name, recipient, subject, message, reply, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '', 'Open', $9)`,
        [msg.id, msg.parentId, msg.parentName, msg.studentId, msg.studentName, msg.recipient, msg.subject, msg.message, msg.createdAt]
      );
      return msg;
    },

    async updateParentPassword(parentId, currentPassword, newPassword) {
      const { rows } = await pool.query(`SELECT * FROM parents WHERE id = $1 LIMIT 1`, [parentId]);
      const cur = rows[0];
      if (!cur) return { ok: false, error: "Account not found." };
      if (!verifyPassword(currentPassword, cur.salt, cur.hash)) {
        return { ok: false, error: "Current password is incorrect." };
      }
      if (!newPassword || newPassword.length < 8) {
        return { ok: false, error: "New password must be at least 8 characters." };
      }
      const { salt, hash } = hashPassword(newPassword);
      await pool.query(`UPDATE parents SET salt = $1, hash = $2 WHERE id = $3`, [salt, hash, parentId]);
      return { ok: true };
    },

    async getAdminPortalBundle() {
      const parents = (await pool.query(`SELECT * FROM parents ORDER BY created_at DESC`)).rows.map((r) => mapParentRow(r, false));
      const students = (await pool.query(`SELECT * FROM students ORDER BY student_id ASC`)).rows.map(mapStudentRow);
      const messages = (await pool.query(`SELECT * FROM parent_messages ORDER BY created_at DESC`)).rows.map(mapMessageRow);
      return { parents, students, messages };
    },

    async upsertStudent(studentPayload) {
      const sid = String(studentPayload.studentId || "").trim().toUpperCase();
      if (!sid || !studentPayload.fullName) {
        return { ok: false, error: "Student ID and full name are required." };
      }
      const { rows } = await pool.query(`SELECT * FROM students WHERE student_id = $1`, [sid]);
      const base = rows[0]
        ? mapStudentRow(rows[0])
        : {
            studentId: sid,
            fullName: "",
            grade: "Kindergarten",
            classTeacher: "Assigned Educator",
            term: "Term 1 (2026–27)",
            attendanceSummary: { presentDays: 0, totalDays: 0, lateDays: 0 },
            recentAttendance: [],
            reportCard: { subjects: [], teacherComment: "" },
            fees: { termFee: "$0.00", paidAmount: "$0.00", balance: "$0.00", status: "Paid in Full", dueDate: "", invoices: [] },
            dailyUpdates: [],
          };
      const updated = { ...base, ...studentPayload, studentId: sid };
      await pool.query(
        `INSERT INTO students (student_id, full_name, grade, class_teacher, term, attendance_summary, recent_attendance, report_card, fees, daily_updates, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, NOW())
         ON CONFLICT (student_id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           grade = EXCLUDED.grade,
           class_teacher = EXCLUDED.class_teacher,
           term = EXCLUDED.term,
           attendance_summary = EXCLUDED.attendance_summary,
           recent_attendance = EXCLUDED.recent_attendance,
           report_card = EXCLUDED.report_card,
           fees = EXCLUDED.fees,
           daily_updates = EXCLUDED.daily_updates,
           updated_at = NOW()`,
        [
          updated.studentId,
          updated.fullName,
          updated.grade,
          updated.classTeacher,
          updated.term,
          JSON.stringify(updated.attendanceSummary),
          JSON.stringify(updated.recentAttendance),
          JSON.stringify(updated.reportCard),
          JSON.stringify(updated.fees),
          JSON.stringify(updated.dailyUpdates),
        ]
      );
      return { ok: true, student: updated };
    },

    async deleteStudent(studentId) {
      const { rowCount } = await pool.query(`DELETE FROM students WHERE student_id = $1`, [studentId]);
      if (rowCount === 0) return false;
      const { rows } = await pool.query(`SELECT id, children_ids FROM parents WHERE children_ids ? $1`, [studentId]);
      for (const p of rows) {
        const nextIds = (p.children_ids || []).filter((id) => id !== studentId);
        await pool.query(`UPDATE parents SET children_ids = $1::jsonb WHERE id = $2`, [JSON.stringify(nextIds), p.id]);
      }
      return true;
    },

    async upsertParent(parentPayload) {
      const email = String(parentPayload.email || "").trim().toLowerCase();
      if (!email || !parentPayload.parentName) {
        return { ok: false, error: "Parent name and email are required." };
      }
      const childrenIds = Array.isArray(parentPayload.childrenIds)
        ? parentPayload.childrenIds.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
        : [];

      const { rows } = parentPayload.id
        ? await pool.query(`SELECT * FROM parents WHERE id = $1 LIMIT 1`, [parentPayload.id])
        : await pool.query(`SELECT * FROM parents WHERE LOWER(email) = $1 LIMIT 1`, [email]);

      if (rows[0]) {
        const cur = rows[0];
        let nextSalt = cur.salt;
        let nextHash = cur.hash;
        if (parentPayload.password && parentPayload.password.length >= 8) {
          const creds = hashPassword(parentPayload.password);
          nextSalt = creds.salt;
          nextHash = creds.hash;
        }
        await pool.query(
          `UPDATE parents
           SET parent_name = $1, email = $2, phone = $3, relationship = $4, salt = $5, hash = $6, children_ids = $7::jsonb
           WHERE id = $8`,
          [
            String(parentPayload.parentName).trim(),
            email,
            String(parentPayload.phone || cur.phone || "").trim(),
            String(parentPayload.relationship || cur.relationship || "Parent / Guardian").trim(),
            nextSalt,
            nextHash,
            JSON.stringify(childrenIds),
            cur.id,
          ]
        );
        const refreshed = (await pool.query(`SELECT * FROM parents WHERE id = $1`, [cur.id])).rows[0];
        return { ok: true, parent: mapParentRow(refreshed, false) };
      }

      const rawPw =
        parentPayload.password && parentPayload.password.length >= 8
          ? parentPayload.password
          : DEFAULT_PARENT_PASSWORD;
      const { salt, hash } = hashPassword(rawPw);
      const id = `par-${Date.now()}`;
      await pool.query(
        `INSERT INTO parents (id, parent_name, email, phone, relationship, salt, hash, children_ids)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
        [
          id,
          String(parentPayload.parentName).trim(),
          email,
          String(parentPayload.phone || "").trim(),
          String(parentPayload.relationship || "Parent / Guardian").trim(),
          salt,
          hash,
          JSON.stringify(childrenIds),
        ]
      );
      const created = (await pool.query(`SELECT * FROM parents WHERE id = $1`, [id])).rows[0];
      return { ok: true, parent: mapParentRow(created, false) };
    },

    async deleteParent(parentId) {
      const { rowCount } = await pool.query(`DELETE FROM parents WHERE id = $1`, [parentId]);
      return rowCount > 0;
    },

    async replyParentMessage(msgId, payload) {
      const { rows } = await pool.query(`SELECT * FROM parent_messages WHERE id = $1`, [msgId]);
      const cur = rows[0];
      if (!cur) return null;
      const nextReply = typeof payload.reply === "string" ? payload.reply.trim() : cur.reply;
      const repliedAt = typeof payload.reply === "string" ? new Date().toISOString() : cur.replied_at;
      const nextStatus =
        typeof payload.status === "string"
          ? payload.status
          : nextReply
          ? "Replied"
          : cur.status;
      await pool.query(
        `UPDATE parent_messages SET reply = $1, status = $2, replied_at = $3 WHERE id = $4`,
        [nextReply, nextStatus, repliedAt, msgId]
      );
      const updated = (await pool.query(`SELECT * FROM parent_messages WHERE id = $1`, [msgId])).rows[0];
      return mapMessageRow(updated);
    },
  };
}

module.exports = { createPostgresDriver };
