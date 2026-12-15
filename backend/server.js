const http = require("http");
const fs = require("fs");
const path = require("path");
const { createDatabase } = require("./src/db");
const { BUILTIN_MEDIA, verifyPassword } = require("./src/defaults");

const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_COOKIE = "bundaset_admin_session";
const PARENT_SESSION_COOKIE = "bundaset_parent_session";
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const BACKEND_ROOT = __dirname;
const DEFAULT_FRONTEND_DIR = path.resolve(BACKEND_ROOT, "..", "frontend");
const FRONTEND_DIR = process.env.FRONTEND_DIR
  ? path.resolve(process.env.FRONTEND_DIR)
  : DEFAULT_FRONTEND_DIR;

const IS_CLOUD_RUNTIME = Boolean(
  process.env.RENDER || process.env.RAILWAY_ENVIRONMENT || process.env.FLY_APP_NAME || process.env.HEROKU_APP_NAME
);

const SERVE_FRONTEND =
  process.env.SERVE_FRONTEND === "true" ||
  (!process.env.SERVE_FRONTEND && !IS_CLOUD_RUNTIME && fs.existsSync(path.join(FRONTEND_DIR, "index.html")));

const ALLOWED_ORIGINS = (
  process.env.FRONTEND_ORIGINS ||
  "http://127.0.0.1:4173,http://localhost:4173,http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:3000,http://localhost:3000"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

const db = createDatabase();

function getCorsHeaders(req) {
  const origin = req.headers.origin;
  const headers = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
  };
  if (origin) {
    if (ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
    }
  } else if (ALLOWED_ORIGINS.includes("*")) {
    headers["Access-Control-Allow-Origin"] = "*";
    delete headers["Access-Control-Allow-Credentials"];
  }
  return headers;
}

function cookieFlags() {
  if (process.env.COOKIE_CROSS_SITE === "true") {
    return "HttpOnly; SameSite=None; Secure; Path=/; Max-Age=86400";
  }
  return "HttpOnly; SameSite=Lax; Path=/; Max-Age=86400";
}

function clearCookieFlags() {
  if (process.env.COOKIE_CROSS_SITE === "true") {
    return "HttpOnly; SameSite=None; Secure; Path=/; Max-Age=0";
  }
  return "HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
}

function sendJson(req, res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    ...getCorsHeaders(req),
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[k] = v;
    }
  }
  return cookies;
}

function extractToken(req, cookieName) {
  const authHeader = String(req.headers.authorization || "");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return parseCookies(req)[cookieName] || "";
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function requireAdmin(req, res) {
  const token = extractToken(req, SESSION_COOKIE);
  const session = await db.validateAdminSession(token);
  if (!session) {
    sendJson(req, res, 401, { ok: false, error: "Authentication required" });
    return null;
  }
  return session;
}

async function requireParent(req, res) {
  const token = extractToken(req, PARENT_SESSION_COOKIE);
  const session = await db.validateParentSession(token);
  if (!session) {
    sendJson(req, res, 401, { ok: false, error: "Parent authentication required" });
    return null;
  }
  return session;
}

async function listAvailableMedia() {
  const uploaded = await db.listUploadedMedia();
  return [...BUILTIN_MEDIA, ...uploaded];
}

async function serveMedia(req, res, idOrName) {
  const asset = await db.getMediaBinary(idOrName);
  if (!asset) {
    res.writeHead(404, { "Content-Type": "text/plain", ...getCorsHeaders(req) });
    res.end("Media not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": asset.mimeType,
    "Cache-Control": "public, max-age=31536000",
    ...getCorsHeaders(req),
  });
  res.end(asset.buffer);
}

async function handleApi(req, res, urlPath) {
  const method = (req.method || "GET").toUpperCase();

  // Health Check
  if ((urlPath === "/api/health" || urlPath === "/health") && method === "GET") {
    return sendJson(req, res, 200, {
      ok: true,
      status: "healthy",
      dbDriver: db.driverName,
      serveFrontend: SERVE_FRONTEND,
      timestamp: new Date().toISOString(),
    });
  }

  // Uploaded Media Read (supports both /api/media/:id and /uploads/:name)
  const mediaMatch = urlPath.match(/^\/(?:api\/media|uploads)\/([^/]+)$/);
  if (mediaMatch && method === "GET") {
    return serveMedia(req, res, mediaMatch[1]);
  }

  // Public CMS Read
  if (urlPath === "/api/cms" && method === "GET") {
    return sendJson(req, res, 200, { ok: true, data: await db.getCmsData() });
  }

  // Public Submissions
  if (urlPath === "/api/submissions/admission" && method === "POST") {
    const body = await readJsonBody(req);
    const parentName = String(body.parentName || "").trim();
    const grade = String(body.grade || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    if (!parentName || !grade || !phone || !email) {
      return sendJson(req, res, 400, { ok: false, error: "Please complete all required fields." });
    }
    const saved = await db.addSubmission("admissions", {
      parentName,
      childName: String(body.childName || "").trim(),
      grade,
      phone,
      email,
      message: String(body.notes || "").trim(),
      source: String(body.source || "Website").trim(),
    });
    return sendJson(req, res, 201, { ok: true, id: saved.id });
  }

  if (urlPath === "/api/submissions/contact" && method === "POST") {
    const body = await readJsonBody(req);
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    if (!name || !email || !message) {
      return sendJson(req, res, 400, { ok: false, error: "Name, email, and message are required." });
    }
    const saved = await db.addSubmission("contacts", { name, phone, email, subject, message });
    return sendJson(req, res, 201, { ok: true, id: saved.id });
  }

  if (urlPath === "/api/submissions/newsletter" && method === "POST") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return sendJson(req, res, 400, { ok: false, error: "Please enter a valid email address." });
    }
    const existing = (await db.getSubmissions()).newsletter || [];
    if (existing.some((item) => item.email === email)) {
      return sendJson(req, res, 200, { ok: true, duplicate: true });
    }
    const saved = await db.addSubmission("newsletter", { email });
    return sendJson(req, res, 201, { ok: true, id: saved.id });
  }

  // Admin Authentication
  if (urlPath === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const auth = await db.getAuthRecord();
    if (email !== auth.email.toLowerCase() || !verifyPassword(password, auth.salt, auth.hash)) {
      return sendJson(req, res, 401, { ok: false, error: "Invalid email or password." });
    }
    const token = await db.createAdminSession(auth.email);
    return sendJson(
      req,
      res,
      200,
      { ok: true, token, user: { email: auth.email, name: auth.name } },
      { "Set-Cookie": `${SESSION_COOKIE}=${token}; ${cookieFlags()}` }
    );
  }

  if (urlPath === "/api/auth/logout" && method === "POST") {
    const token = extractToken(req, SESSION_COOKIE);
    await db.destroyAdminSession(token);
    return sendJson(req, res, 200, { ok: true }, { "Set-Cookie": `${SESSION_COOKIE}=; ${clearCookieFlags()}` });
  }

  if (urlPath === "/api/auth/me" && method === "GET") {
    const session = await requireAdmin(req, res);
    if (!session) return;
    const auth = await db.getAuthRecord();
    return sendJson(req, res, 200, { ok: true, user: { email: auth.email, name: auth.name } });
  }

  // Protected Admin Endpoints
  if (urlPath === "/api/admin/bootstrap" && method === "GET") {
    if (!(await requireAdmin(req, res))) return;
    const auth = await db.getAuthRecord();
    return sendJson(req, res, 200, {
      ok: true,
      cms: await db.getCmsData(),
      submissions: await db.getSubmissions(),
      portal: await db.getAdminPortalBundle(),
      media: await listAvailableMedia(),
      user: { email: auth.email, name: auth.name },
    });
  }

  if (urlPath === "/api/admin/cms" && method === "PUT") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const updated = await db.saveCmsData(body);
    return sendJson(req, res, 200, { ok: true, cms: updated });
  }

  if (urlPath === "/api/admin/reset" && method === "POST") {
    if (!(await requireAdmin(req, res))) return;
    const reset = await db.resetCmsData();
    return sendJson(req, res, 200, { ok: true, cms: reset });
  }

  if (urlPath === "/api/admin/upload" && method === "POST") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const result = await db.saveUploadedImage(body.filename, body.dataUrl);
    if (!result.ok) {
      return sendJson(req, res, 400, { ok: false, error: result.error });
    }
    return sendJson(req, res, 201, { ok: true, path: result.path, media: await listAvailableMedia() });
  }

  if (urlPath === "/api/admin/media" && method === "GET") {
    if (!(await requireAdmin(req, res))) return;
    return sendJson(req, res, 200, { ok: true, media: await listAvailableMedia() });
  }

  if (urlPath === "/api/admin/password" && method === "POST") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const result = await db.updateAdminPassword(String(body.currentPassword || ""), String(body.newPassword || ""));
    if (!result.ok) {
      return sendJson(req, res, 400, { ok: false, error: result.error });
    }
    return sendJson(req, res, 200, { ok: true });
  }

  // /api/admin/submissions/:type/:id
  const subMatch = urlPath.match(/^\/api\/admin\/submissions\/(admissions|contacts|newsletter)\/([^/]+)$/);
  if (subMatch) {
    if (!(await requireAdmin(req, res))) return;
    const [, type, id] = subMatch;
    if (method === "PATCH") {
      const body = await readJsonBody(req);
      const updated = await db.updateSubmission(type, id, body);
      if (!updated) return sendJson(req, res, 404, { ok: false, error: "Record not found" });
      return sendJson(req, res, 200, { ok: true, item: updated });
    }
    if (method === "DELETE") {
      const removed = await db.deleteSubmission(type, id);
      if (!removed) return sendJson(req, res, 404, { ok: false, error: "Record not found" });
      return sendJson(req, res, 200, { ok: true });
    }
  }

  // Parent Portal Routes
  if (urlPath === "/api/parent/login" && method === "POST") {
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || "").trim();
    const password = String(body.password || "");
    const parent = await db.findParentByIdentifier(identifier);
    if (!parent || !verifyPassword(password, parent.salt, parent.hash)) {
      return sendJson(req, res, 401, { ok: false, error: "Invalid Student ID / email or password." });
    }
    const token = await db.createParentSession(parent.id);
    const bundle = await db.getParentDashboardBundle(parent.id);
    return sendJson(
      req,
      res,
      200,
      { ok: true, token, ...bundle },
      { "Set-Cookie": `${PARENT_SESSION_COOKIE}=${token}; ${cookieFlags()}` }
    );
  }

  if (urlPath === "/api/parent/logout" && method === "POST") {
    const token = extractToken(req, PARENT_SESSION_COOKIE);
    await db.destroyParentSession(token);
    return sendJson(req, res, 200, { ok: true }, { "Set-Cookie": `${PARENT_SESSION_COOKIE}=; ${clearCookieFlags()}` });
  }

  if (urlPath === "/api/parent/me" && method === "GET") {
    const session = await requireParent(req, res);
    if (!session) return;
    const bundle = await db.getParentDashboardBundle(session.parentId);
    if (!bundle) return sendJson(req, res, 401, { ok: false, error: "Parent session invalid." });
    const cms = await db.getCmsData();
    return sendJson(req, res, 200, {
      ok: true,
      ...bundle,
      site: cms.site,
      news: (cms.news || []).filter((n) => n.published),
      calendar: cms.academics?.calendar || [],
    });
  }

  if (urlPath === "/api/parent/messages" && method === "POST") {
    const session = await requireParent(req, res);
    if (!session) return;
    const body = await readJsonBody(req);
    if (!String(body.message || "").trim()) {
      return sendJson(req, res, 400, { ok: false, error: "Please enter a message." });
    }
    const msg = await db.addParentMessage(session.parentId, body);
    return sendJson(req, res, 201, { ok: true, message: msg });
  }

  if (urlPath === "/api/parent/password" && method === "POST") {
    const session = await requireParent(req, res);
    if (!session) return;
    const body = await readJsonBody(req);
    const result = await db.updateParentPassword(
      session.parentId,
      String(body.currentPassword || ""),
      String(body.newPassword || "")
    );
    if (!result.ok) return sendJson(req, res, 400, { ok: false, error: result.error });
    return sendJson(req, res, 200, { ok: true });
  }

  // Admin Management of Parent Portal
  if (urlPath === "/api/admin/portal/students" && method === "POST") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const result = await db.upsertStudent(body);
    if (!result.ok) return sendJson(req, res, 400, { ok: false, error: result.error });
    return sendJson(req, res, 200, { ok: true, portal: await db.getAdminPortalBundle(), student: result.student });
  }

  const adminStudentMatch = urlPath.match(/^\/api\/admin\/portal\/students\/([^/]+)$/);
  if (adminStudentMatch && method === "DELETE") {
    if (!(await requireAdmin(req, res))) return;
    const ok = await db.deleteStudent(decodeURIComponent(adminStudentMatch[1]));
    if (!ok) return sendJson(req, res, 404, { ok: false, error: "Student not found" });
    return sendJson(req, res, 200, { ok: true, portal: await db.getAdminPortalBundle() });
  }

  if (urlPath === "/api/admin/portal/parents" && method === "POST") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const result = await db.upsertParent(body);
    if (!result.ok) return sendJson(req, res, 400, { ok: false, error: result.error });
    return sendJson(req, res, 200, { ok: true, portal: await db.getAdminPortalBundle(), parent: result.parent });
  }

  const adminParentMatch = urlPath.match(/^\/api\/admin\/portal\/parents\/([^/]+)$/);
  if (adminParentMatch && method === "DELETE") {
    if (!(await requireAdmin(req, res))) return;
    const ok = await db.deleteParent(decodeURIComponent(adminParentMatch[1]));
    if (!ok) return sendJson(req, res, 404, { ok: false, error: "Parent not found" });
    return sendJson(req, res, 200, { ok: true, portal: await db.getAdminPortalBundle() });
  }

  const adminParentMsgMatch = urlPath.match(/^\/api\/admin\/portal\/messages\/([^/]+)$/);
  if (adminParentMsgMatch && method === "PATCH") {
    if (!(await requireAdmin(req, res))) return;
    const body = await readJsonBody(req);
    const msg = await db.replyParentMessage(decodeURIComponent(adminParentMsgMatch[1]), body);
    if (!msg) return sendJson(req, res, 404, { ok: false, error: "Message not found" });
    return sendJson(req, res, 200, { ok: true, portal: await db.getAdminPortalBundle(), message: msg });
  }

  return sendJson(req, res, 404, { ok: false, error: "API route not found" });
}

function serveStaticFrontend(req, res, urlPath) {
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(FRONTEND_DIR, safePath === "/" || safePath === "\\" ? "index.html" : safePath);

  if (!filePath.startsWith(FRONTEND_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      });
      res.end(data);
    });
  });
}

async function startServer() {
  await db.init();

  const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const method = (req.method || "GET").toUpperCase();

    if (method === "OPTIONS") {
      res.writeHead(204, getCorsHeaders(req));
      res.end();
      return;
    }

    if (urlPath.startsWith("/api/") || urlPath.startsWith("/uploads/") || urlPath === "/health") {
      try {
        await handleApi(req, res, urlPath);
      } catch (err) {
        sendJson(req, res, 400, { ok: false, error: err.message || "Bad request" });
      }
      return;
    }

    if (SERVE_FRONTEND) {
      serveStaticFrontend(req, res, urlPath);
      return;
    }

    sendJson(req, res, 200, {
      ok: true,
      service: "bundaset-backend-api",
      dbDriver: db.driverName,
      health: "/api/health",
    });
  });

  server.listen(PORT, HOST, () => {
    const displayHost = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
    console.log(
      `Bundaset Backend (${db.driverName} db) running at http://${displayHost}:${PORT} [serveFrontend=${SERVE_FRONTEND}]`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start Bundaset backend:", err);
  process.exit(1);
});
