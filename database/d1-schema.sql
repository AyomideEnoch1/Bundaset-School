-- ============================================================================
-- Bundaset Junior School — Cloudflare D1 (SQLite) Database Schema
-- ============================================================================

CREATE TABLE IF NOT EXISTS cms_documents (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('admissions', 'contacts', 'newsletter')),
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_submissions_type_created ON submissions(type, created_at DESC);

CREATE TABLE IF NOT EXISTS parents (
  id TEXT PRIMARY KEY,
  parent_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  relationship TEXT NOT NULL DEFAULT 'Parent / Guardian',
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  children_ids TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  grade TEXT NOT NULL DEFAULT 'Kindergarten',
  class_teacher TEXT NOT NULL DEFAULT 'Assigned Educator',
  term TEXT NOT NULL DEFAULT 'Term 1 (2026–27)',
  attendance_summary TEXT NOT NULL DEFAULT '{"presentDays":0,"totalDays":0,"lateDays":0}',
  recent_attendance TEXT NOT NULL DEFAULT '[]',
  report_card TEXT NOT NULL DEFAULT '{"subjects":[],"teacherComment":""}',
  fees TEXT NOT NULL DEFAULT '{}',
  daily_updates TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS parent_sessions (
  token TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_parent_sessions_expires ON parent_sessions(expires_at);

CREATE TABLE IF NOT EXISTS parent_messages (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  parent_name TEXT NOT NULL,
  student_id TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT 'General',
  recipient TEXT NOT NULL DEFAULT 'School Office',
  subject TEXT NOT NULL DEFAULT 'Parent Note',
  message TEXT NOT NULL,
  reply TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  replied_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_parent_messages_parent ON parent_messages(parent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS uploaded_media (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
