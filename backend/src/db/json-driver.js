const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_CMS,
  DEFAULT_SUBMISSIONS,
  createInitialPortalData,
  hashPassword,
  verifyPassword,
} = require("../defaults");

const MEDIA_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

function createJsonDriver({ dataDir, uploadsDir }) {
  const CMS_FILE = path.join(dataDir, "cms.json");
  const SUBMISSIONS_FILE = path.join(dataDir, "submissions.json");
  const AUTH_FILE = path.join(dataDir, "auth.json");
  const SESSIONS_FILE = path.join(dataDir, "sessions.json");
  const PORTAL_FILE = path.join(dataDir, "portal.json");
  const PARENT_SESSIONS_FILE = path.join(dataDir, "parent-sessions.json");

  function ensureDirs() {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  }

  function writeJsonAtomic(filePath, data) {
    ensureDirs();
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, filePath);
  }

  function readJson(filePath, fallback) {
    ensureDirs();
    if (!fs.existsSync(filePath)) {
      const seed = typeof fallback === "function" ? fallback() : JSON.parse(JSON.stringify(fallback));
      writeJsonAtomic(filePath, seed);
      return seed;
    }
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch {
      return typeof fallback === "function" ? fallback() : JSON.parse(JSON.stringify(fallback));
    }
  }

  function getAuthRecordSync() {
    ensureDirs();
    if (!fs.existsSync(AUTH_FILE)) {
      const { salt, hash } = hashPassword(DEFAULT_ADMIN_PASSWORD);
      const initial = {
        email: DEFAULT_ADMIN_EMAIL,
        name: "Bundaset Administrator",
        salt,
        hash,
        updatedAt: new Date().toISOString(),
      };
      writeJsonAtomic(AUTH_FILE, initial);
      return initial;
    }
    return readJson(AUTH_FILE, null);
  }

  function sanitizeParent(p) {
    if (!p) return null;
    const { salt, hash, ...safe } = p;
    return safe;
  }

  function getPortalDataSync() {
    return readJson(PORTAL_FILE, createInitialPortalData);
  }

  return {
    driverName: "json",

    async init() {
      ensureDirs();
      await this.getCmsData();
      await this.getSubmissions();
      getAuthRecordSync();
      getPortalDataSync();
    },

    async getAuthRecord() {
      return getAuthRecordSync();
    },

    async updateAdminPassword(currentPassword, newPassword) {
      const auth = getAuthRecordSync();
      if (!verifyPassword(currentPassword, auth.salt, auth.hash)) {
        return { ok: false, error: "Current password is incorrect." };
      }
      if (!newPassword || newPassword.length < 8) {
        return { ok: false, error: "New password must be at least 8 characters." };
      }
      const { salt, hash } = hashPassword(newPassword);
      auth.salt = salt;
      auth.hash = hash;
      auth.updatedAt = new Date().toISOString();
      writeJsonAtomic(AUTH_FILE, auth);
      return { ok: true };
    },

    async createAdminSession(email) {
      const sessions = readJson(SESSIONS_FILE, {});
      const now = Date.now();
      for (const key of Object.keys(sessions)) {
        if (sessions[key].expiresAt < now) delete sessions[key];
      }
      const token = crypto.randomBytes(32).toString("hex");
      sessions[token] = { email, createdAt: now, expiresAt: now + 24 * 60 * 60 * 1000 };
      writeJsonAtomic(SESSIONS_FILE, sessions);
      return token;
    },

    async validateAdminSession(token) {
      if (!token) return null;
      const sessions = readJson(SESSIONS_FILE, {});
      const entry = sessions[token];
      if (!entry) return null;
      if (entry.expiresAt < Date.now()) {
        delete sessions[token];
        writeJsonAtomic(SESSIONS_FILE, sessions);
        return null;
      }
      return entry;
    },

    async destroyAdminSession(token) {
      if (!token) return;
      const sessions = readJson(SESSIONS_FILE, {});
      if (sessions[token]) {
        delete sessions[token];
        writeJsonAtomic(SESSIONS_FILE, sessions);
      }
    },

    async getCmsData() {
      const cms = readJson(CMS_FILE, DEFAULT_CMS);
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
      writeJsonAtomic(CMS_FILE, merged);
      return merged;
    },

    async resetCmsData() {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_CMS));
      writeJsonAtomic(CMS_FILE, fresh);
      return fresh;
    },

    async getSubmissions() {
      return readJson(SUBMISSIONS_FILE, DEFAULT_SUBMISSIONS);
    },

    async addSubmission(type, payload) {
      const submissions = await this.getSubmissions();
      if (!submissions[type]) submissions[type] = [];
      const record = {
        id: `${type.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...payload,
        status: type === "newsletter" ? "Active" : "New",
        notes: "",
        createdAt: new Date().toISOString(),
      };
      submissions[type].unshift(record);
      writeJsonAtomic(SUBMISSIONS_FILE, submissions);
      return record;
    },

    async updateSubmission(type, id, updates) {
      const submissions = await this.getSubmissions();
      const list = submissions[type] || [];
      const item = list.find((entry) => entry.id === id);
      if (!item) return null;
      if (typeof updates.status === "string") item.status = updates.status;
      if (typeof updates.notes === "string") item.notes = updates.notes;
      item.updatedAt = new Date().toISOString();
      writeJsonAtomic(SUBMISSIONS_FILE, submissions);
      return item;
    },

    async deleteSubmission(type, id) {
      const submissions = await this.getSubmissions();
      const list = submissions[type] || [];
      const next = list.filter((entry) => entry.id !== id);
      if (next.length === list.length) return false;
      submissions[type] = next;
      writeJsonAtomic(SUBMISSIONS_FILE, submissions);
      return true;
    },

    async saveUploadedImage(filename, base64Data) {
      ensureDirs();
      const extMatch = String(filename || "").toLowerCase().match(/\.(png|jpg|jpeg|webp|gif|svg)$/);
      const dataMatch = String(base64Data || "").match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
      if (!dataMatch) {
        return { ok: false, error: "Invalid image format. Upload PNG, JPG, WEBP, or GIF." };
      }
      const ext = extMatch ? extMatch[1] : dataMatch[1].replace("jpeg", "jpg");
      const buffer = Buffer.from(dataMatch[2], "base64");
      if (buffer.length > 5 * 1024 * 1024) {
        return { ok: false, error: "Image exceeds 5 MB size limit." };
      }
      const safeBase =
        String(filename || "image")
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 40) || "upload";
      const finalName = `${safeBase}-${Date.now()}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, finalName), buffer);
      return { ok: true, path: `/uploads/${finalName}` };
    },

    async listUploadedMedia() {
      ensureDirs();
      const items = [];
      for (const entry of fs.readdirSync(uploadsDir, { withFileTypes: true })) {
        if (entry.isFile() && /\.(png|jpe?g|webp|gif|svg)$/i.test(entry.name)) {
          items.push({ name: entry.name, path: `/uploads/${entry.name}`, isUpload: true });
        }
      }
      return items;
    },

    async getMediaBinary(nameOrId) {
      const cleanName = path.basename(String(nameOrId || ""));
      if (!cleanName) return null;
      const fullPath = path.join(uploadsDir, cleanName);
      if (!fullPath.startsWith(uploadsDir) || !fs.existsSync(fullPath)) return null;
      const ext = path.extname(cleanName).toLowerCase();
      return {
        mimeType: MEDIA_MIME[ext] || "application/octet-stream",
        buffer: fs.readFileSync(fullPath),
      };
    },

    async findParentByIdentifier(identifier) {
      const clean = String(identifier || "").trim().toLowerCase();
      if (!clean) return null;
      const data = getPortalDataSync();
      const byEmail = data.parents.find((p) => p.email.toLowerCase() === clean);
      if (byEmail) return byEmail;
      const student = data.students.find((s) => s.studentId.toLowerCase() === clean);
      if (!student) return null;
      return data.parents.find((p) => (p.childrenIds || []).includes(student.studentId)) || null;
    },

    async createParentSession(parentId) {
      const sessions = readJson(PARENT_SESSIONS_FILE, {});
      const now = Date.now();
      for (const key of Object.keys(sessions)) {
        if (sessions[key].expiresAt < now) delete sessions[key];
      }
      const token = crypto.randomBytes(32).toString("hex");
      sessions[token] = { parentId, createdAt: now, expiresAt: now + 24 * 60 * 60 * 1000 };
      writeJsonAtomic(PARENT_SESSIONS_FILE, sessions);
      return token;
    },

    async validateParentSession(token) {
      if (!token) return null;
      const sessions = readJson(PARENT_SESSIONS_FILE, {});
      const entry = sessions[token];
      if (!entry) return null;
      if (entry.expiresAt < Date.now()) {
        delete sessions[token];
        writeJsonAtomic(PARENT_SESSIONS_FILE, sessions);
        return null;
      }
      return entry;
    },

    async destroyParentSession(token) {
      if (!token) return;
      const sessions = readJson(PARENT_SESSIONS_FILE, {});
      if (sessions[token]) {
        delete sessions[token];
        writeJsonAtomic(PARENT_SESSIONS_FILE, sessions);
      }
    },

    async getParentDashboardBundle(parentId) {
      const data = getPortalDataSync();
      const parent = data.parents.find((p) => p.id === parentId);
      if (!parent) return null;
      const children = data.students.filter((s) => (parent.childrenIds || []).includes(s.studentId));
      const messages = data.messages.filter((m) => m.parentId === parentId);
      return { parent: sanitizeParent(parent), children, messages };
    },

    async addParentMessage(parentId, payload) {
      const data = getPortalDataSync();
      const parent = data.parents.find((p) => p.id === parentId);
      if (!parent) return null;
      const student = data.students.find((s) => s.studentId === payload.studentId) || null;
      const msg = {
        id: `pmsg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        parentId,
        parentName: parent.parentName,
        studentId: student ? student.studentId : "",
        studentName: student ? student.fullName : "General",
        recipient: String(payload.recipient || "School Office").trim(),
        subject: String(payload.subject || "Parent Note").trim(),
        message: String(payload.message || "").trim(),
        reply: "",
        status: "Open",
        createdAt: new Date().toISOString(),
      };
      data.messages.unshift(msg);
      writeJsonAtomic(PORTAL_FILE, data);
      return msg;
    },

    async updateParentPassword(parentId, currentPassword, newPassword) {
      const data = getPortalDataSync();
      const parent = data.parents.find((p) => p.id === parentId);
      if (!parent) return { ok: false, error: "Account not found." };
      if (!verifyPassword(currentPassword, parent.salt, parent.hash)) {
        return { ok: false, error: "Current password is incorrect." };
      }
      if (!newPassword || newPassword.length < 8) {
        return { ok: false, error: "New password must be at least 8 characters." };
      }
      const { salt, hash } = hashPassword(newPassword);
      parent.salt = salt;
      parent.hash = hash;
      writeJsonAtomic(PORTAL_FILE, data);
      return { ok: true };
    },

    async getAdminPortalBundle() {
      const data = getPortalDataSync();
      return {
        parents: data.parents.map(sanitizeParent),
        students: data.students,
        messages: data.messages,
      };
    },

    async upsertStudent(studentPayload) {
      const data = getPortalDataSync();
      const sid = String(studentPayload.studentId || "").trim().toUpperCase();
      if (!sid || !studentPayload.fullName) {
        return { ok: false, error: "Student ID and full name are required." };
      }
      const idx = data.students.findIndex((s) => s.studentId === sid);
      const base =
        idx >= 0
          ? data.students[idx]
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
      if (idx >= 0) data.students[idx] = updated;
      else data.students.push(updated);
      writeJsonAtomic(PORTAL_FILE, data);
      return { ok: true, student: updated };
    },

    async deleteStudent(studentId) {
      const data = getPortalDataSync();
      const before = data.students.length;
      data.students = data.students.filter((s) => s.studentId !== studentId);
      if (data.students.length === before) return false;
      data.parents.forEach((p) => {
        p.childrenIds = (p.childrenIds || []).filter((id) => id !== studentId);
      });
      writeJsonAtomic(PORTAL_FILE, data);
      return true;
    },

    async upsertParent(parentPayload) {
      const data = getPortalDataSync();
      const email = String(parentPayload.email || "").trim().toLowerCase();
      if (!email || !parentPayload.parentName) {
        return { ok: false, error: "Parent name and email are required." };
      }
      const existingIdx = parentPayload.id
        ? data.parents.findIndex((p) => p.id === parentPayload.id)
        : data.parents.findIndex((p) => p.email.toLowerCase() === email);

      const childrenIds = Array.isArray(parentPayload.childrenIds)
        ? parentPayload.childrenIds.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
        : [];

      if (existingIdx >= 0) {
        const cur = data.parents[existingIdx];
        cur.parentName = String(parentPayload.parentName).trim();
        cur.email = email;
        cur.phone = String(parentPayload.phone || cur.phone || "").trim();
        cur.relationship = String(parentPayload.relationship || cur.relationship || "Parent / Guardian").trim();
        cur.childrenIds = childrenIds;
        if (parentPayload.password && parentPayload.password.length >= 8) {
          const { salt, hash } = hashPassword(parentPayload.password);
          cur.salt = salt;
          cur.hash = hash;
        }
        writeJsonAtomic(PORTAL_FILE, data);
        return { ok: true, parent: sanitizeParent(cur) };
      }

      const rawPw =
        parentPayload.password && parentPayload.password.length >= 8
          ? parentPayload.password
          : require("../defaults").DEFAULT_PARENT_PASSWORD;
      const { salt, hash } = hashPassword(rawPw);
      const created = {
        id: `par-${Date.now()}`,
        parentName: String(parentPayload.parentName).trim(),
        email,
        phone: String(parentPayload.phone || "").trim(),
        relationship: String(parentPayload.relationship || "Parent / Guardian").trim(),
        salt,
        hash,
        childrenIds,
        createdAt: new Date().toISOString(),
      };
      data.parents.push(created);
      writeJsonAtomic(PORTAL_FILE, data);
      return { ok: true, parent: sanitizeParent(created) };
    },

    async deleteParent(parentId) {
      const data = getPortalDataSync();
      const before = data.parents.length;
      data.parents = data.parents.filter((p) => p.id !== parentId);
      if (data.parents.length === before) return false;
      writeJsonAtomic(PORTAL_FILE, data);
      return true;
    },

    async replyParentMessage(msgId, payload) {
      const data = getPortalDataSync();
      const msg = data.messages.find((m) => m.id === msgId);
      if (!msg) return null;
      if (typeof payload.reply === "string") {
        msg.reply = payload.reply.trim();
        msg.repliedAt = new Date().toISOString();
      }
      if (typeof payload.status === "string") {
        msg.status = payload.status;
      } else if (msg.reply) {
        msg.status = "Replied";
      }
      writeJsonAtomic(PORTAL_FILE, data);
      return msg;
    },
  };
}

module.exports = { createJsonDriver };
