import { scryptSync } from "node:crypto";
import {
  BUILTIN_MEDIA,
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_CMS,
  DEFAULT_PARENT_PASSWORD,
  DEFAULT_PORTAL,
} from "./defaults.js";

const SESSION_COOKIE = "bundaset_admin_session";
const PARENT_SESSION_COOKIE = "bundaset_parent_session";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function randomHex(bytesLen = 32) {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const clean = String(hex || "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashPassword(password, salt = randomHex(16)) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return { salt, hash: `pbkdf2$${toHex(bits)}` };
}

async function timingSafeCompare(aBytes, bBytes) {
  const [aDigest, bDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", aBytes),
    crypto.subtle.digest("SHA-256", bBytes),
  ]);
  return crypto.subtle.timingSafeEqual(aDigest, bDigest);
}

async function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  if (expectedHash.startsWith("pbkdf2$")) {
    const derived = await hashPassword(password, salt);
    const enc = new TextEncoder();
    return timingSafeCompare(enc.encode(derived.hash), enc.encode(expectedHash));
  }
  const candidate = scryptSync(password, salt, 64);
  const expected = fromHex(expectedHash);
  if (candidate.length !== expected.length) return false;
  return timingSafeCompare(candidate, expected);
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = String(env.FRONTEND_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const headers = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
  };

  if (origin) {
    const reqOrigin = new URL(request.url).origin;
    if (origin === reqOrigin || allowed.includes("*") || allowed.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
    }
  }
  return headers;
}

function jsonResponse(request, env, status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...getCorsHeaders(request, env),
      ...extraHeaders,
    },
  });
}

function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function extractToken(request, cookieName) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  return parseCookies(request)[cookieName] || "";
}

function makeCookie(request, name, value, maxAgeSeconds) {
  const isHttps = new URL(request.url).protocol === "https:";
  const sameSite = isHttps ? "SameSite=Lax; Secure" : "SameSite=Lax";
  return `${name}=${encodeURIComponent(value)}; HttpOnly; ${sameSite}; Path=/; Max-Age=${maxAgeSeconds}`;
}

async function readJsonBody(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON body");
  }
}

async function ensureSeeded(db) {
  const cmsRow = await db.prepare("SELECT key FROM cms_documents WHERE key = 'main'").first();
  if (!cmsRow) {
    await db
      .prepare("INSERT OR IGNORE INTO cms_documents (key, payload) VALUES ('main', ?)")
      .bind(JSON.stringify(DEFAULT_CMS))
      .run();
  }

  const adminRow = await db.prepare("SELECT email FROM admin_users LIMIT 1").first();
  if (!adminRow) {
    const { salt, hash } = await hashPassword(DEFAULT_ADMIN_PASSWORD);
    await db
      .prepare("INSERT OR IGNORE INTO admin_users (email, name, salt, hash) VALUES (?, ?, ?, ?)")
      .bind(DEFAULT_ADMIN_EMAIL.toLowerCase(), "Bundaset Administrator", salt, hash)
      .run();
  }

  const parentRow = await db.prepare("SELECT id FROM parents LIMIT 1").first();
  if (!parentRow) {
    for (const s of DEFAULT_PORTAL.students) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO students
           (student_id, full_name, grade, class_teacher, term, attendance_summary, recent_attendance, report_card, fees, daily_updates)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          s.studentId,
          s.fullName,
          s.grade,
          s.classTeacher,
          s.term,
          JSON.stringify(s.attendanceSummary),
          JSON.stringify(s.recentAttendance),
          JSON.stringify(s.reportCard),
          JSON.stringify(s.fees),
          JSON.stringify(s.dailyUpdates)
        )
        .run();
    }

    for (const p of DEFAULT_PORTAL.parents) {
      const { salt, hash } = await hashPassword(DEFAULT_PARENT_PASSWORD);
      await db
        .prepare(
          `INSERT OR IGNORE INTO parents
           (id, parent_name, email, phone, relationship, salt, hash, children_ids, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          p.id,
          p.parentName,
          p.email.toLowerCase(),
          p.phone || "",
          p.relationship || "Parent / Guardian",
          salt,
          hash,
          JSON.stringify(p.childrenIds || []),
          p.createdAt || new Date().toISOString()
        )
        .run();
    }

    for (const m of DEFAULT_PORTAL.messages) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO parent_messages
           (id, parent_id, parent_name, student_id, student_name, recipient, subject, message, reply, status, created_at, replied_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          m.id,
          m.parentId,
          m.parentName,
          m.studentId || "",
          m.studentName || "General",
          m.recipient || "School Office",
          m.subject || "Parent Note",
          m.message,
          m.reply || "",
          m.status || "Open",
          m.createdAt || new Date().toISOString(),
          m.repliedAt || null
        )
        .run();
    }
  }
}

function parseJsonCol(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function mapStudentRow(row) {
  return {
    studentId: row.student_id,
    fullName: row.full_name,
    grade: row.grade,
    classTeacher: row.class_teacher,
    term: row.term,
    attendanceSummary: parseJsonCol(row.attendance_summary, { presentDays: 0, totalDays: 0, lateDays: 0 }),
    recentAttendance: parseJsonCol(row.recent_attendance, []),
    reportCard: parseJsonCol(row.report_card, { subjects: [], teacherComment: "" }),
    fees: parseJsonCol(row.fees, {}),
    dailyUpdates: parseJsonCol(row.daily_updates, []),
  };
}

function mapParentRow(row, includeSecrets = false) {
  const out = {
    id: row.id,
    parentName: row.parent_name,
    email: row.email,
    phone: row.phone || "",
    relationship: row.relationship || "Parent / Guardian",
    childrenIds: parseJsonCol(row.children_ids, []),
    createdAt: row.created_at,
  };
  if (includeSecrets) {
    out.salt = row.salt;
    out.hash = row.hash;
  }
  return out;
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
    createdAt: row.created_at,
    repliedAt: row.replied_at || "",
  };
}

async function getCmsData(db) {
  const row = await db.prepare("SELECT payload FROM cms_documents WHERE key = 'main'").first();
  const cms = parseJsonCol(row?.payload, JSON.parse(JSON.stringify(DEFAULT_CMS)));
  if (cms.gallery && !Array.isArray(cms.gallery.categories)) {
    cms.gallery.categories = JSON.parse(JSON.stringify(DEFAULT_CMS.gallery.categories));
  }
  if (cms.gallery && !cms.gallery.allLabel) {
    cms.gallery.allLabel = DEFAULT_CMS.gallery.allLabel;
  }
  return cms;
}

async function getSubmissions(db) {
  const { results } = await db
    .prepare("SELECT id, type, payload, status, notes, created_at, updated_at FROM submissions ORDER BY created_at DESC")
    .all();
  const grouped = { admissions: [], contacts: [], newsletter: [] };
  for (const r of results || []) {
    if (!grouped[r.type]) grouped[r.type] = [];
    grouped[r.type].push({
      id: r.id,
      ...parseJsonCol(r.payload, {}),
      status: r.status,
      notes: r.notes || "",
      createdAt: r.created_at,
      updatedAt: r.updated_at || undefined,
    });
  }
  return grouped;
}

async function listAvailableMedia(db) {
  const { results } = await db.prepare("SELECT id, filename FROM uploaded_media ORDER BY created_at DESC").all();
  const uploaded = (results || []).map((r) => ({ name: r.filename, path: `/api/media/${r.id}`, isUpload: true }));
  return [...BUILTIN_MEDIA, ...uploaded];
}

async function getAdminPortalBundle(db) {
  const [pRes, sRes, mRes] = await Promise.all([
    db.prepare("SELECT * FROM parents ORDER BY created_at DESC").all(),
    db.prepare("SELECT * FROM students ORDER BY student_id ASC").all(),
    db.prepare("SELECT * FROM parent_messages ORDER BY created_at DESC").all(),
  ]);
  return {
    parents: (pRes.results || []).map((r) => mapParentRow(r, false)),
    students: (sRes.results || []).map(mapStudentRow),
    messages: (mRes.results || []).map(mapMessageRow),
  };
}

async function getParentDashboardBundle(db, parentId) {
  const pRow = await db.prepare("SELECT * FROM parents WHERE id = ? LIMIT 1").bind(parentId).first();
  if (!pRow) return null;
  const parent = mapParentRow(pRow, false);
  const childrenIds = parent.childrenIds || [];
  let children = [];
  if (childrenIds.length > 0) {
    const placeholders = childrenIds.map(() => "?").join(", ");
    const { results } = await db
      .prepare(`SELECT * FROM students WHERE student_id IN (${placeholders}) ORDER BY student_id ASC`)
      .bind(...childrenIds)
      .all();
    children = (results || []).map(mapStudentRow);
  }
  const { results: msgRows } = await db
    .prepare("SELECT * FROM parent_messages WHERE parent_id = ? ORDER BY created_at DESC")
    .bind(parentId)
    .all();
  return { parent, children, messages: (msgRows || []).map(mapMessageRow) };
}

async function validateAdminSession(db, request) {
  const token = extractToken(request, SESSION_COOKIE);
  if (!token) return null;
  const entry = await db.prepare("SELECT email, created_at, expires_at FROM admin_sessions WHERE token = ?").bind(token).first();
  if (!entry) return null;
  if (Number(entry.expires_at) < Date.now()) {
    await db.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
    return null;
  }
  return entry;
}

async function validateParentSession(db, request) {
  const token = extractToken(request, PARENT_SESSION_COOKIE);
  if (!token) return null;
  const entry = await db
    .prepare("SELECT parent_id, created_at, expires_at FROM parent_sessions WHERE token = ?")
    .bind(token)
    .first();
  if (!entry) return null;
  if (Number(entry.expires_at) < Date.now()) {
    await db.prepare("DELETE FROM parent_sessions WHERE token = ?").bind(token).run();
    return null;
  }
  return entry;
}

async function handleApi(request, env, urlPath) {
  const method = request.method.toUpperCase();
  const db = env.DB;

  if (urlPath === "/api/health" || urlPath === "/health") {
    await db.prepare("SELECT 1").first();
    return jsonResponse(request, env, 200, {
      ok: true,
      status: "healthy",
      dbDriver: "cloudflare-d1",
      runtime: "cloudflare-workers",
      timestamp: new Date().toISOString(),
    });
  }

  await ensureSeeded(db);

  // Uploaded Media Read
  const mediaMatch = urlPath.match(/^\/(?:api\/media|uploads)\/([^/]+)$/);
  if (mediaMatch && method === "GET") {
    const id = decodeURIComponent(mediaMatch[1]);
    const row = await db.prepare("SELECT mime_type, data_base64 FROM uploaded_media WHERE id = ?").bind(id).first();
    if (!row) {
      return new Response("Media not found", { status: 404, headers: getCorsHeaders(request, env) });
    }
    const binary = Uint8Array.from(atob(row.data_base64), (c) => c.charCodeAt(0));
    return new Response(binary, {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "Cache-Control": "public, max-age=31536000",
        ...getCorsHeaders(request, env),
      },
    });
  }

  // Public CMS Read
  if (urlPath === "/api/cms" && method === "GET") {
    return jsonResponse(request, env, 200, { ok: true, data: await getCmsData(db) });
  }

  // Public Form Submissions
  if (urlPath === "/api/submissions/admission" && method === "POST") {
    const body = await readJsonBody(request);
    const parentName = String(body.parentName || "").trim();
    const grade = String(body.grade || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    if (!parentName || !grade || !phone || !email) {
      return jsonResponse(request, env, 400, { ok: false, error: "Please complete all required fields." });
    }
    const id = `adm-${crypto.randomUUID().slice(0, 12)}`;
    const payload = {
      parentName,
      childName: String(body.childName || "").trim(),
      grade,
      phone,
      email,
      message: String(body.notes || "").trim(),
      source: String(body.source || "Website").trim(),
    };
    await db
      .prepare("INSERT INTO submissions (id, type, payload, status, notes, created_at) VALUES (?, 'admissions', ?, 'New', '', ?)")
      .bind(id, JSON.stringify(payload), new Date().toISOString())
      .run();
    return jsonResponse(request, env, 201, { ok: true, id });
  }

  if (urlPath === "/api/submissions/contact" && method === "POST") {
    const body = await readJsonBody(request);
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    if (!name || !email || !message) {
      return jsonResponse(request, env, 400, { ok: false, error: "Name, email, and message are required." });
    }
    const id = `con-${crypto.randomUUID().slice(0, 12)}`;
    await db
      .prepare("INSERT INTO submissions (id, type, payload, status, notes, created_at) VALUES (?, 'contacts', ?, 'New', '', ?)")
      .bind(id, JSON.stringify({ name, phone, email, subject, message }), new Date().toISOString())
      .run();
    return jsonResponse(request, env, 201, { ok: true, id });
  }

  if (urlPath === "/api/submissions/newsletter" && method === "POST") {
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return jsonResponse(request, env, 400, { ok: false, error: "Please enter a valid email address." });
    }
    const subs = await getSubmissions(db);
    if ((subs.newsletter || []).some((item) => item.email === email)) {
      return jsonResponse(request, env, 200, { ok: true, duplicate: true });
    }
    const id = `new-${crypto.randomUUID().slice(0, 12)}`;
    await db
      .prepare("INSERT INTO submissions (id, type, payload, status, notes, created_at) VALUES (?, 'newsletter', ?, 'Active', '', ?)")
      .bind(id, JSON.stringify({ email }), new Date().toISOString())
      .run();
    return jsonResponse(request, env, 201, { ok: true, id });
  }

  // Admin Authentication
  if (urlPath === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const auth = await db.prepare("SELECT email, name, salt, hash FROM admin_users LIMIT 1").first();
    if (!auth || email !== auth.email.toLowerCase() || !(await verifyPassword(password, auth.salt, auth.hash))) {
      return jsonResponse(request, env, 401, { ok: false, error: "Invalid email or password." });
    }
    const now = Date.now();
    await db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(now).run();
    const token = randomHex(32);
    await db
      .prepare("INSERT INTO admin_sessions (token, email, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(token, auth.email, now, now + SESSION_TTL_MS)
      .run();
    return jsonResponse(
      request,
      env,
      200,
      { ok: true, token, user: { email: auth.email, name: auth.name } },
      { "Set-Cookie": makeCookie(request, SESSION_COOKIE, token, 86400) }
    );
  }

  if (urlPath === "/api/auth/logout" && method === "POST") {
    const token = extractToken(request, SESSION_COOKIE);
    if (token) await db.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
    return jsonResponse(
      request,
      env,
      200,
      { ok: true },
      { "Set-Cookie": makeCookie(request, SESSION_COOKIE, "", 0) }
    );
  }

  if (urlPath === "/api/auth/me" && method === "GET") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const auth = await db.prepare("SELECT email, name FROM admin_users WHERE email = ?").bind(session.email).first();
    return jsonResponse(request, env, 200, { ok: true, user: { email: auth.email, name: auth.name } });
  }

  // Protected Admin Routes
  if (urlPath === "/api/admin/bootstrap" && method === "GET") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const [cms, submissions, portal, media, auth] = await Promise.all([
      getCmsData(db),
      getSubmissions(db),
      getAdminPortalBundle(db),
      listAvailableMedia(db),
      db.prepare("SELECT email, name FROM admin_users WHERE email = ?").bind(session.email).first(),
    ]);
    return jsonResponse(request, env, 200, {
      ok: true,
      cms,
      submissions,
      portal,
      media,
      user: { email: auth.email, name: auth.name },
    });
  }

  if (urlPath === "/api/admin/cms" && method === "PUT") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const body = await readJsonBody(request);
    const current = await getCmsData(db);
    const merged = { ...current, ...body };
    await db
      .prepare("INSERT OR REPLACE INTO cms_documents (key, payload, updated_at) VALUES ('main', ?, ?)")
      .bind(JSON.stringify(merged), new Date().toISOString())
      .run();
    return jsonResponse(request, env, 200, { ok: true, cms: merged });
  }

  if (urlPath === "/api/admin/reset" && method === "POST") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const fresh = JSON.parse(JSON.stringify(DEFAULT_CMS));
    await db
      .prepare("INSERT OR REPLACE INTO cms_documents (key, payload, updated_at) VALUES ('main', ?, ?)")
      .bind(JSON.stringify(fresh), new Date().toISOString())
      .run();
    return jsonResponse(request, env, 200, { ok: true, cms: fresh });
  }

  if (urlPath === "/api/admin/upload" && method === "POST") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const body = await readJsonBody(request);
    const filename = String(body.filename || "upload.png");
    const extMatch = filename.toLowerCase().match(/\.(png|jpg|jpeg|webp|gif)$/);
    const dataMatch = String(body.dataUrl || "").match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
    if (!dataMatch) {
      return jsonResponse(request, env, 400, { ok: false, error: "Invalid image format. Upload PNG, JPG, WEBP, or GIF." });
    }
    const ext = extMatch ? extMatch[1] : dataMatch[1].replace("jpeg", "jpg");
    const mimeType = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
    const b64 = dataMatch[2];
    const approxBytes = Math.floor((b64.length * 3) / 4);
    if (approxBytes > MAX_UPLOAD_BYTES) {
      return jsonResponse(request, env, 400, { ok: false, error: "Image exceeds 5 MB size limit." });
    }
    const safeBase = filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 40) || "upload";
    const id = `${safeBase}-${Date.now()}.${ext}`;
    await db
      .prepare("INSERT INTO uploaded_media (id, filename, mime_type, data_base64) VALUES (?, ?, ?, ?)")
      .bind(id, filename, mimeType, b64)
      .run();
    return jsonResponse(request, env, 201, { ok: true, path: `/api/media/${id}`, media: await listAvailableMedia(db) });
  }

  if (urlPath === "/api/admin/media" && method === "GET") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    return jsonResponse(request, env, 200, { ok: true, media: await listAvailableMedia(db) });
  }

  if (urlPath === "/api/admin/password" && method === "POST") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const body = await readJsonBody(request);
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const auth = await db.prepare("SELECT email, salt, hash FROM admin_users WHERE email = ?").bind(session.email).first();
    if (!auth || !(await verifyPassword(currentPassword, auth.salt, auth.hash))) {
      return jsonResponse(request, env, 400, { ok: false, error: "Current password is incorrect." });
    }
    if (!newPassword || newPassword.length < 8) {
      return jsonResponse(request, env, 400, { ok: false, error: "New password must be at least 8 characters." });
    }
    const { salt, hash } = await hashPassword(newPassword);
    await db
      .prepare("UPDATE admin_users SET salt = ?, hash = ?, updated_at = ? WHERE email = ?")
      .bind(salt, hash, new Date().toISOString(), auth.email)
      .run();
    return jsonResponse(request, env, 200, { ok: true });
  }

  const subMatch = urlPath.match(/^\/api\/admin\/submissions\/(admissions|contacts|newsletter)\/([^/]+)$/);
  if (subMatch) {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const [, type, id] = subMatch;
    if (method === "PATCH") {
      const body = await readJsonBody(request);
      const cur = await db.prepare("SELECT * FROM submissions WHERE id = ? AND type = ?").bind(id, type).first();
      if (!cur) return jsonResponse(request, env, 404, { ok: false, error: "Record not found" });
      const nextStatus = typeof body.status === "string" ? body.status : cur.status;
      const nextNotes = typeof body.notes === "string" ? body.notes : cur.notes;
      const updatedAt = new Date().toISOString();
      await db
        .prepare("UPDATE submissions SET status = ?, notes = ?, updated_at = ? WHERE id = ? AND type = ?")
        .bind(nextStatus, nextNotes, updatedAt, id, type)
        .run();
      return jsonResponse(request, env, 200, {
        ok: true,
        item: {
          id: cur.id,
          ...parseJsonCol(cur.payload, {}),
          status: nextStatus,
          notes: nextNotes,
          createdAt: cur.created_at,
          updatedAt,
        },
      });
    }
    if (method === "DELETE") {
      const res = await db.prepare("DELETE FROM submissions WHERE id = ? AND type = ?").bind(id, type).run();
      if (!res.meta?.changes) return jsonResponse(request, env, 404, { ok: false, error: "Record not found" });
      return jsonResponse(request, env, 200, { ok: true });
    }
  }

  // Parent Portal Routes
  if (urlPath === "/api/parent/login" && method === "POST") {
    const body = await readJsonBody(request);
    const identifier = String(body.identifier || "").trim().toLowerCase();
    const password = String(body.password || "");
    let pRow = await db.prepare("SELECT * FROM parents WHERE LOWER(email) = ? LIMIT 1").bind(identifier).first();
    if (!pRow && identifier) {
      const stu = await db.prepare("SELECT student_id FROM students WHERE LOWER(student_id) = ? LIMIT 1").bind(identifier).first();
      if (stu) {
        const { results } = await db.prepare("SELECT * FROM parents").all();
        pRow = (results || []).find((p) => parseJsonCol(p.children_ids, []).includes(stu.student_id)) || null;
      }
    }
    if (!pRow || !(await verifyPassword(password, pRow.salt, pRow.hash))) {
      return jsonResponse(request, env, 401, { ok: false, error: "Invalid Student ID / email or password." });
    }
    const now = Date.now();
    await db.prepare("DELETE FROM parent_sessions WHERE expires_at < ?").bind(now).run();
    const token = randomHex(32);
    await db
      .prepare("INSERT INTO parent_sessions (token, parent_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(token, pRow.id, now, now + SESSION_TTL_MS)
      .run();
    const bundle = await getParentDashboardBundle(db, pRow.id);
    return jsonResponse(
      request,
      env,
      200,
      { ok: true, token, ...bundle },
      { "Set-Cookie": makeCookie(request, PARENT_SESSION_COOKIE, token, 86400) }
    );
  }

  if (urlPath === "/api/parent/logout" && method === "POST") {
    const token = extractToken(request, PARENT_SESSION_COOKIE);
    if (token) await db.prepare("DELETE FROM parent_sessions WHERE token = ?").bind(token).run();
    return jsonResponse(
      request,
      env,
      200,
      { ok: true },
      { "Set-Cookie": makeCookie(request, PARENT_SESSION_COOKIE, "", 0) }
    );
  }

  if (urlPath === "/api/parent/me" && method === "GET") {
    const session = await validateParentSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Parent authentication required" });
    const bundle = await getParentDashboardBundle(db, session.parent_id);
    if (!bundle) return jsonResponse(request, env, 401, { ok: false, error: "Parent session invalid." });
    const cms = await getCmsData(db);
    return jsonResponse(request, env, 200, {
      ok: true,
      ...bundle,
      site: cms.site,
      news: (cms.news || []).filter((n) => n.published),
      calendar: cms.academics?.calendar || [],
    });
  }

  if (urlPath === "/api/parent/messages" && method === "POST") {
    const session = await validateParentSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Parent authentication required" });
    const body = await readJsonBody(request);
    if (!String(body.message || "").trim()) {
      return jsonResponse(request, env, 400, { ok: false, error: "Please enter a message." });
    }
    const pRow = await db.prepare("SELECT parent_name FROM parents WHERE id = ?").bind(session.parent_id).first();
    let studentId = "";
    let studentName = "General";
    if (body.studentId) {
      const sRow = await db.prepare("SELECT student_id, full_name FROM students WHERE student_id = ?").bind(body.studentId).first();
      if (sRow) {
        studentId = sRow.student_id;
        studentName = sRow.full_name;
      }
    }
    const msg = {
      id: `pmsg-${crypto.randomUUID().slice(0, 12)}`,
      parentId: session.parent_id,
      parentName: pRow?.parent_name || "Parent",
      studentId,
      studentName,
      recipient: String(body.recipient || "School Office").trim(),
      subject: String(body.subject || "Parent Note").trim(),
      message: String(body.message || "").trim(),
      reply: "",
      status: "Open",
      createdAt: new Date().toISOString(),
    };
    await db
      .prepare(
        `INSERT INTO parent_messages (id, parent_id, parent_name, student_id, student_name, recipient, subject, message, reply, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'Open', ?)`
      )
      .bind(msg.id, msg.parentId, msg.parentName, msg.studentId, msg.studentName, msg.recipient, msg.subject, msg.message, msg.createdAt)
      .run();
    return jsonResponse(request, env, 201, { ok: true, message: msg });
  }

  if (urlPath === "/api/parent/password" && method === "POST") {
    const session = await validateParentSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Parent authentication required" });
    const body = await readJsonBody(request);
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const cur = await db.prepare("SELECT id, salt, hash FROM parents WHERE id = ?").bind(session.parent_id).first();
    if (!cur || !(await verifyPassword(currentPassword, cur.salt, cur.hash))) {
      return jsonResponse(request, env, 400, { ok: false, error: "Current password is incorrect." });
    }
    if (!newPassword || newPassword.length < 8) {
      return jsonResponse(request, env, 400, { ok: false, error: "New password must be at least 8 characters." });
    }
    const { salt, hash } = await hashPassword(newPassword);
    await db.prepare("UPDATE parents SET salt = ?, hash = ? WHERE id = ?").bind(salt, hash, session.parent_id).run();
    return jsonResponse(request, env, 200, { ok: true });
  }

  // Admin Portal Management
  if (urlPath === "/api/admin/portal/students" && method === "POST") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const body = await readJsonBody(request);
    const sid = String(body.studentId || "").trim().toUpperCase();
    if (!sid || !body.fullName) {
      return jsonResponse(request, env, 400, { ok: false, error: "Student ID and full name are required." });
    }
    const existing = await db.prepare("SELECT * FROM students WHERE student_id = ?").bind(sid).first();
    const base = existing
      ? mapStudentRow(existing)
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
    const updated = { ...base, ...body, studentId: sid };
    await db
      .prepare(
        `INSERT OR REPLACE INTO students
         (student_id, full_name, grade, class_teacher, term, attendance_summary, recent_attendance, report_card, fees, daily_updates, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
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
        new Date().toISOString()
      )
      .run();
    return jsonResponse(request, env, 200, { ok: true, portal: await getAdminPortalBundle(db), student: updated });
  }

  const adminStudentMatch = urlPath.match(/^\/api\/admin\/portal\/students\/([^/]+)$/);
  if (adminStudentMatch && method === "DELETE") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const sid = decodeURIComponent(adminStudentMatch[1]);
    const res = await db.prepare("DELETE FROM students WHERE student_id = ?").bind(sid).run();
    if (!res.meta?.changes) return jsonResponse(request, env, 404, { ok: false, error: "Student not found" });
    const { results } = await db.prepare("SELECT id, children_ids FROM parents").all();
    for (const p of results || []) {
      const ids = parseJsonCol(p.children_ids, []);
      if (ids.includes(sid)) {
        const nextIds = ids.filter((id) => id !== sid);
        await db.prepare("UPDATE parents SET children_ids = ? WHERE id = ?").bind(JSON.stringify(nextIds), p.id).run();
      }
    }
    return jsonResponse(request, env, 200, { ok: true, portal: await getAdminPortalBundle(db) });
  }

  if (urlPath === "/api/admin/portal/parents" && method === "POST") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !body.parentName) {
      return jsonResponse(request, env, 400, { ok: false, error: "Parent name and email are required." });
    }
    const childrenIds = Array.isArray(body.childrenIds)
      ? body.childrenIds.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
      : [];
    const cur = body.id
      ? await db.prepare("SELECT * FROM parents WHERE id = ? LIMIT 1").bind(body.id).first()
      : await db.prepare("SELECT * FROM parents WHERE LOWER(email) = ? LIMIT 1").bind(email).first();

    if (cur) {
      let salt = cur.salt;
      let hash = cur.hash;
      if (body.password && body.password.length >= 8) {
        const creds = await hashPassword(body.password);
        salt = creds.salt;
        hash = creds.hash;
      }
      await db
        .prepare(
          `UPDATE parents
           SET parent_name = ?, email = ?, phone = ?, relationship = ?, salt = ?, hash = ?, children_ids = ?
           WHERE id = ?`
        )
        .bind(
          String(body.parentName).trim(),
          email,
          String(body.phone || cur.phone || "").trim(),
          String(body.relationship || cur.relationship || "Parent / Guardian").trim(),
          salt,
          hash,
          JSON.stringify(childrenIds),
          cur.id
        )
        .run();
      const updated = await db.prepare("SELECT * FROM parents WHERE id = ?").bind(cur.id).first();
      return jsonResponse(request, env, 200, {
        ok: true,
        portal: await getAdminPortalBundle(db),
        parent: mapParentRow(updated, false),
      });
    }

    const rawPw = body.password && body.password.length >= 8 ? body.password : DEFAULT_PARENT_PASSWORD;
    const { salt, hash } = await hashPassword(rawPw);
    const id = `par-${crypto.randomUUID().slice(0, 12)}`;
    await db
      .prepare(
        `INSERT INTO parents (id, parent_name, email, phone, relationship, salt, hash, children_ids, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        String(body.parentName).trim(),
        email,
        String(body.phone || "").trim(),
        String(body.relationship || "Parent / Guardian").trim(),
        salt,
        hash,
        JSON.stringify(childrenIds),
        new Date().toISOString()
      )
      .run();
    const created = await db.prepare("SELECT * FROM parents WHERE id = ?").bind(id).first();
    return jsonResponse(request, env, 200, {
      ok: true,
      portal: await getAdminPortalBundle(db),
      parent: mapParentRow(created, false),
    });
  }

  const adminParentMatch = urlPath.match(/^\/api\/admin\/portal\/parents\/([^/]+)$/);
  if (adminParentMatch && method === "DELETE") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const pid = decodeURIComponent(adminParentMatch[1]);
    const res = await db.prepare("DELETE FROM parents WHERE id = ?").bind(pid).run();
    if (!res.meta?.changes) return jsonResponse(request, env, 404, { ok: false, error: "Parent not found" });
    return jsonResponse(request, env, 200, { ok: true, portal: await getAdminPortalBundle(db) });
  }

  const adminMsgMatch = urlPath.match(/^\/api\/admin\/portal\/messages\/([^/]+)$/);
  if (adminMsgMatch && method === "PATCH") {
    const session = await validateAdminSession(db, request);
    if (!session) return jsonResponse(request, env, 401, { ok: false, error: "Authentication required" });
    const msgId = decodeURIComponent(adminMsgMatch[1]);
    const body = await readJsonBody(request);
    const cur = await db.prepare("SELECT * FROM parent_messages WHERE id = ?").bind(msgId).first();
    if (!cur) return jsonResponse(request, env, 404, { ok: false, error: "Message not found" });
    const nextReply = typeof body.reply === "string" ? body.reply.trim() : cur.reply;
    const repliedAt = typeof body.reply === "string" ? new Date().toISOString() : cur.replied_at;
    const nextStatus = typeof body.status === "string" ? body.status : nextReply ? "Replied" : cur.status;
    await db
      .prepare("UPDATE parent_messages SET reply = ?, status = ?, replied_at = ? WHERE id = ?")
      .bind(nextReply, nextStatus, repliedAt, msgId)
      .run();
    const updated = await db.prepare("SELECT * FROM parent_messages WHERE id = ?").bind(msgId).first();
    return jsonResponse(request, env, 200, {
      ok: true,
      portal: await getAdminPortalBundle(db),
      message: mapMessageRow(updated),
    });
  }

  return jsonResponse(request, env, 404, { ok: false, error: "API route not found" });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const urlPath = decodeURIComponent(url.pathname);

    if (request.method.toUpperCase() === "OPTIONS") {
      return new Response(null, { status: 204, headers: getCorsHeaders(request, env) });
    }

    if (urlPath.startsWith("/api/") || urlPath.startsWith("/uploads/") || urlPath === "/health") {
      try {
        return await handleApi(request, env, urlPath);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Bad request";
        console.error(JSON.stringify({ message: "api error", path: urlPath, error: msg }));
        return jsonResponse(request, env, 400, { ok: false, error: msg });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
