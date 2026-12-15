/**
 * Standalone Database Schema & Seed Runner
 * Usage:
 *   cd database && npm install
 *   DATABASE_URL="postgresql://..." node seed.js
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function loadPg() {
  try {
    return require("pg");
  } catch {
    console.error("Missing 'pg' package. Run `npm install` inside database/ (or backend/) first.");
    process.exit(1);
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function readJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function loadDefaults() {
  const candidates = [
    path.join(__dirname, "..", "backend", "src", "defaults.js"),
    path.join(__dirname, "defaults.js"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return require(p);
  }
  return null;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Error: DATABASE_URL environment variable is required to seed Postgres.");
    process.exit(1);
  }

  const { Pool } = loadPg();
  const useSsl = process.env.DATABASE_SSL !== "false" && !databaseUrl.includes("localhost") && !databaseUrl.includes("127.0.0.1");
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
    await pool.query(schemaSql);
    console.log("Applied schema.sql successfully.");

    const defaults = loadDefaults();
    const dataDir = path.join(__dirname, "data");

    const cmsSeed = readJsonIfExists(path.join(dataDir, "cms.json"), defaults?.DEFAULT_CMS || null);
    if (cmsSeed) {
      await pool.query(
        `INSERT INTO cms_documents (key, payload)
         VALUES ('main', $1::jsonb)
         ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify(cmsSeed)]
      );
      console.log("Seeded cms_documents ('main').");
    }

    const existingAuth = readJsonIfExists(path.join(dataDir, "auth.json"), null);
    const adminEmail = (process.env.ADMIN_EMAIL || existingAuth?.email || defaults?.DEFAULT_ADMIN_EMAIL || "admin@bundaset.edu").toLowerCase();
    const adminPw = process.env.ADMIN_PASSWORD || defaults?.DEFAULT_ADMIN_PASSWORD || "BundasetAdmin2026!";
    const adminCreds = existingAuth?.salt && existingAuth?.hash && !process.env.ADMIN_PASSWORD
      ? { salt: existingAuth.salt, hash: existingAuth.hash }
      : hashPassword(adminPw);

    await pool.query(
      `INSERT INTO admin_users (email, name, salt, hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [adminEmail, existingAuth?.name || "Bundaset Administrator", adminCreds.salt, adminCreds.hash]
    );
    console.log(`Seeded admin_users (${adminEmail}).`);

    const submissions = readJsonIfExists(path.join(dataDir, "submissions.json"), null);
    if (submissions) {
      for (const type of ["admissions", "contacts", "newsletter"]) {
        for (const item of submissions[type] || []) {
          const { id, status, notes, createdAt, updatedAt, ...rest } = item;
          await pool.query(
            `INSERT INTO submissions (id, type, payload, status, notes, created_at, updated_at)
             VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
             ON CONFLICT (id) DO NOTHING`,
            [id, type, JSON.stringify(rest), status || "New", notes || "", createdAt || new Date().toISOString(), updatedAt || null]
          );
        }
      }
      console.log("Migrated existing submissions snapshot.");
    }

    const fallbackPortal = defaults ? defaults.createInitialPortalData() : { parents: [], students: [], messages: [] };
    const portalData = readJsonIfExists(path.join(dataDir, "portal.json"), fallbackPortal);

    for (const s of portalData.students || []) {
      await pool.query(
        `INSERT INTO students (student_id, full_name, grade, class_teacher, term, attendance_summary, recent_attendance, report_card, fees, daily_updates)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb)
         ON CONFLICT (student_id) DO NOTHING`,
        [
          s.studentId,
          s.fullName,
          s.grade || "Kindergarten",
          s.classTeacher || "Assigned Educator",
          s.term || "Term 1 (2026–27)",
          JSON.stringify(s.attendanceSummary || {}),
          JSON.stringify(s.recentAttendance || []),
          JSON.stringify(s.reportCard || {}),
          JSON.stringify(s.fees || {}),
          JSON.stringify(s.dailyUpdates || []),
        ]
      );
    }

    for (const p of portalData.parents || []) {
      await pool.query(
        `INSERT INTO parents (id, parent_name, email, phone, relationship, salt, hash, children_ids, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          p.parentName,
          String(p.email).toLowerCase(),
          p.phone || "",
          p.relationship || "Parent / Guardian",
          p.salt,
          p.hash,
          JSON.stringify(p.childrenIds || []),
          p.createdAt || new Date().toISOString(),
        ]
      );
    }

    for (const m of portalData.messages || []) {
      await pool.query(
        `INSERT INTO parent_messages (id, parent_id, parent_name, student_id, student_name, recipient, subject, message, reply, status, created_at, replied_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          m.id,
          m.parentId,
          m.parentName || "",
          m.studentId || "",
          m.studentName || "General",
          m.recipient || "School Office",
          m.subject || "Parent Note",
          m.message || "",
          m.reply || "",
          m.status || "Open",
          m.createdAt || new Date().toISOString(),
          m.repliedAt || null,
        ]
      );
    }

    console.log("Database seed completed successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Database seed failed:", err);
  process.exit(1);
});
