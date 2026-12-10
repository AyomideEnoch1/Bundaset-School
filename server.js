const http = require("http");
const fs = require("fs");
const path = require("path");
const store = require("./lib/cms-store");
const portalStore = require("./lib/portal-store");

const PORT = Number(process.env.PORT) || 4173;
const ROOT = __dirname;
const SESSION_COOKIE = "bundaset_admin_session";
const PARENT_SESSION_COOKIE = "bundaset_parent_session";
const MAX_BODY_BYTES = 8 * 1024 * 1024;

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

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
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

function requireAdmin(req, res) {
  const cookies = parseCookies(req);
  const session = store.validateSession(cookies[SESSION_COOKIE]);
  if (!session) {
    sendJson(res, 401, { ok: false, error: "Authentication required" });
    return null;
  }
  return session;
}

function requireParent(req, res) {
  const cookies = parseCookies(req);
  const session = portalStore.validateParentSession(cookies[PARENT_SESSION_COOKIE]);
  if (!session) {
    sendJson(res, 401, { ok: false, error: "Parent authentication required" });
    return null;
  }
  return session;
}

function listAvailableMedia() {
  const results = [];
  const baseDir = path.join(ROOT, "assets", "images");
  const scan = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name === "uploads") {
        scan(path.join(dir, "uploads"), `${prefix}/uploads`);
      } else if (entry.isFile() && /\.(png|jpe?g|webp|gif|svg)$/i.test(entry.name)) {
        results.push({
          name: entry.name,
          path: `${prefix}/${entry.name}`,
          isUpload: prefix.endsWith("/uploads"),
        });
      }
    }
  };
  scan(baseDir, "assets/images");
  return results;
}

async function handleApi(req, res, urlPath) {
  const method = (req.method || "GET").toUpperCase();

  // Public CMS Read
  if (urlPath === "/api/cms" && method === "GET") {
    return sendJson(res, 200, { ok: true, data: store.getCmsData() });
  }

  // Public Submissions
  if (urlPath === "/api/submissions/admission" && method === "POST") {
    const body = await readJsonBody(req);
    const parentName = String(body.parentName || "").trim();
    const grade = String(body.grade || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    if (!parentName || !grade || !phone || !email) {
      return sendJson(res, 400, { ok: false, error: "Please complete all required fields." });
    }
    const saved = store.addSubmission("admissions", {
      parentName,
      childName: String(body.childName || "").trim(),
      grade,
      phone,
      email,
      message: String(body.notes || "").trim(),
      source: String(body.source || "Website").trim(),
    });
    return sendJson(res, 201, { ok: true, id: saved.id });
  }

  if (urlPath === "/api/submissions/contact" && method === "POST") {
    const body = await readJsonBody(req);
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    if (!name || !email || !message) {
      return sendJson(res, 400, { ok: false, error: "Name, email, and message are required." });
    }
    const saved = store.addSubmission("contacts", { name, phone, email, subject, message });
    return sendJson(res, 201, { ok: true, id: saved.id });
  }

  if (urlPath === "/api/submissions/newsletter" && method === "POST") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return sendJson(res, 400, { ok: false, error: "Please enter a valid email address." });
    }
    const existing = store.getSubmissions().newsletter || [];
    if (existing.some((item) => item.email === email)) {
      return sendJson(res, 200, { ok: true, duplicate: true });
    }
    const saved = store.addSubmission("newsletter", { email });
    return sendJson(res, 201, { ok: true, id: saved.id });
  }

  // Authentication
  if (urlPath === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const auth = store.getAuthRecord();
    if (email !== auth.email.toLowerCase() || !store.verifyPassword(password, auth.salt, auth.hash)) {
      return sendJson(res, 401, { ok: false, error: "Invalid email or password." });
    }
    const token = store.createSession(auth.email);
    return sendJson(
      res,
      200,
      { ok: true, user: { email: auth.email, name: auth.name } },
      { "Set-Cookie": `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400` }
    );
  }

  if (urlPath === "/api/auth/logout" && method === "POST") {
    const cookies = parseCookies(req);
    store.destroySession(cookies[SESSION_COOKIE]);
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` }
    );
  }

  if (urlPath === "/api/auth/me" && method === "GET") {
    const session = requireAdmin(req, res);
    if (!session) return;
    const auth = store.getAuthRecord();
    return sendJson(res, 200, { ok: true, user: { email: auth.email, name: auth.name } });
  }

  // Protected Admin Endpoints
  if (urlPath === "/api/admin/bootstrap" && method === "GET") {
    if (!requireAdmin(req, res)) return;
    const auth = store.getAuthRecord();
    return sendJson(res, 200, {
      ok: true,
      cms: store.getCmsData(),
      submissions: store.getSubmissions(),
      portal: portalStore.getAdminPortalBundle(),
      media: listAvailableMedia(),
      user: { email: auth.email, name: auth.name },
    });
  }

  if (urlPath === "/api/admin/cms" && method === "PUT") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const updated = store.saveCmsData(body);
    return sendJson(res, 200, { ok: true, cms: updated });
  }

  if (urlPath === "/api/admin/reset" && method === "POST") {
    if (!requireAdmin(req, res)) return;
    const reset = store.resetCmsData();
    return sendJson(res, 200, { ok: true, cms: reset });
  }

  if (urlPath === "/api/admin/upload" && method === "POST") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const result = store.saveUploadedImage(body.filename, body.dataUrl);
    if (!result.ok) {
      return sendJson(res, 400, { ok: false, error: result.error });
    }
    return sendJson(res, 201, { ok: true, path: result.path, media: listAvailableMedia() });
  }

  if (urlPath === "/api/admin/media" && method === "GET") {
    if (!requireAdmin(req, res)) return;
    return sendJson(res, 200, { ok: true, media: listAvailableMedia() });
  }

  if (urlPath === "/api/admin/password" && method === "POST") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const result = store.updateAdminPassword(String(body.currentPassword || ""), String(body.newPassword || ""));
    if (!result.ok) {
      return sendJson(res, 400, { ok: false, error: result.error });
    }
    return sendJson(res, 200, { ok: true });
  }

  // /api/admin/submissions/:type/:id
  const subMatch = urlPath.match(/^\/api\/admin\/submissions\/(admissions|contacts|newsletter)\/([^/]+)$/);
  if (subMatch) {
    if (!requireAdmin(req, res)) return;
    const [, type, id] = subMatch;
    if (method === "PATCH") {
      const body = await readJsonBody(req);
      const updated = store.updateSubmission(type, id, body);
      if (!updated) return sendJson(res, 404, { ok: false, error: "Record not found" });
      return sendJson(res, 200, { ok: true, item: updated });
    }
    if (method === "DELETE") {
      const removed = store.deleteSubmission(type, id);
      if (!removed) return sendJson(res, 404, { ok: false, error: "Record not found" });
      return sendJson(res, 200, { ok: true });
    }
  }

  // Parent Portal Public & Authenticated Routes
  if (urlPath === "/api/parent/login" && method === "POST") {
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || "").trim();
    const password = String(body.password || "");
    const parent = portalStore.findParentByIdentifier(identifier);
    if (!parent || !portalStore.verifyPassword(password, parent.salt, parent.hash)) {
      return sendJson(res, 401, { ok: false, error: "Invalid Student ID / email or password." });
    }
    const token = portalStore.createParentSession(parent.id);
    const bundle = portalStore.getParentDashboardBundle(parent.id);
    return sendJson(
      res,
      200,
      { ok: true, ...bundle },
      { "Set-Cookie": `${PARENT_SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400` }
    );
  }

  if (urlPath === "/api/parent/logout" && method === "POST") {
    const cookies = parseCookies(req);
    portalStore.destroyParentSession(cookies[PARENT_SESSION_COOKIE]);
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": `${PARENT_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` }
    );
  }

  if (urlPath === "/api/parent/me" && method === "GET") {
    const session = requireParent(req, res);
    if (!session) return;
    const bundle = portalStore.getParentDashboardBundle(session.parentId);
    if (!bundle) return sendJson(res, 401, { ok: false, error: "Parent session invalid." });
    const cms = store.getCmsData();
    return sendJson(res, 200, {
      ok: true,
      ...bundle,
      site: cms.site,
      news: (cms.news || []).filter((n) => n.published),
      calendar: cms.academics?.calendar || [],
    });
  }

  if (urlPath === "/api/parent/messages" && method === "POST") {
    const session = requireParent(req, res);
    if (!session) return;
    const body = await readJsonBody(req);
    if (!String(body.message || "").trim()) {
      return sendJson(res, 400, { ok: false, error: "Please enter a message." });
    }
    const msg = portalStore.addParentMessage(session.parentId, body);
    return sendJson(res, 201, { ok: true, message: msg });
  }

  if (urlPath === "/api/parent/password" && method === "POST") {
    const session = requireParent(req, res);
    if (!session) return;
    const body = await readJsonBody(req);
    const result = portalStore.updateParentPassword(
      session.parentId,
      String(body.currentPassword || ""),
      String(body.newPassword || "")
    );
    if (!result.ok) return sendJson(res, 400, { ok: false, error: result.error });
    return sendJson(res, 200, { ok: true });
  }

  // Admin Management of Parent Portal (Students, Parents, Messages)
  if (urlPath === "/api/admin/portal/students" && method === "POST") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const result = portalStore.upsertStudent(body);
    if (!result.ok) return sendJson(res, 400, { ok: false, error: result.error });
    return sendJson(res, 200, { ok: true, portal: portalStore.getAdminPortalBundle(), student: result.student });
  }

  const adminStudentMatch = urlPath.match(/^\/api\/admin\/portal\/students\/([^/]+)$/);
  if (adminStudentMatch && method === "DELETE") {
    if (!requireAdmin(req, res)) return;
    const ok = portalStore.deleteStudent(decodeURIComponent(adminStudentMatch[1]));
    if (!ok) return sendJson(res, 404, { ok: false, error: "Student not found" });
    return sendJson(res, 200, { ok: true, portal: portalStore.getAdminPortalBundle() });
  }

  if (urlPath === "/api/admin/portal/parents" && method === "POST") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const result = portalStore.upsertParent(body);
    if (!result.ok) return sendJson(res, 400, { ok: false, error: result.error });
    return sendJson(res, 200, { ok: true, portal: portalStore.getAdminPortalBundle(), parent: result.parent });
  }

  const adminParentMatch = urlPath.match(/^\/api\/admin\/portal\/parents\/([^/]+)$/);
  if (adminParentMatch && method === "DELETE") {
    if (!requireAdmin(req, res)) return;
    const ok = portalStore.deleteParent(decodeURIComponent(adminParentMatch[1]));
    if (!ok) return sendJson(res, 404, { ok: false, error: "Parent not found" });
    return sendJson(res, 200, { ok: true, portal: portalStore.getAdminPortalBundle() });
  }

  const adminParentMsgMatch = urlPath.match(/^\/api\/admin\/portal\/messages\/([^/]+)$/);
  if (adminParentMsgMatch && method === "PATCH") {
    if (!requireAdmin(req, res)) return;
    const body = await readJsonBody(req);
    const msg = portalStore.replyParentMessage(decodeURIComponent(adminParentMsgMatch[1]), body);
    if (!msg) return sendJson(res, 404, { ok: false, error: "Message not found" });
    return sendJson(res, 200, { ok: true, portal: portalStore.getAdminPortalBundle(), message: msg });
  }

  return sendJson(res, 404, { ok: false, error: "API route not found" });
}

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);

  if (urlPath.startsWith("/api/")) {
    try {
      await handleApi(req, res, urlPath);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message || "Bad request" });
    }
    return;
  }

  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(ROOT, safePath === "/" || safePath === "\\" ? "index.html" : safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }

  // Prevent serving private data/lib directories over HTTP
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  if (rel.startsWith("data/") || rel.startsWith("lib/") || rel === "server.js" || rel.startsWith(".git")) {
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
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Bundaset School server running at http://127.0.0.1:${PORT}`);
});
