const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const PORTAL_FILE = path.join(DATA_DIR, "portal.json");
const PARENT_SESSIONS_FILE = path.join(DATA_DIR, "parent-sessions.json");

const DEFAULT_PARENT_EMAIL = "parent@bundaset.edu";
const DEFAULT_PARENT_PASSWORD = "BundasetParent2026!";

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function writeJsonAtomic(filePath, data) {
  ensureDir();
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

function readJson(filePath, fallback) {
  ensureDir();
  if (!fs.existsSync(filePath)) {
    writeJsonAtomic(filePath, fallback);
    return JSON.parse(JSON.stringify(fallback));
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return JSON.parse(JSON.stringify(fallback));
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function createInitialPortalData() {
  const { salt, hash } = hashPassword(DEFAULT_PARENT_PASSWORD);
  return {
    parents: [
      {
        id: "par-1",
        parentName: "Mrs. Grace Okafor",
        email: DEFAULT_PARENT_EMAIL,
        phone: "+1 (555) 284-1903",
        relationship: "Mother / Primary Guardian",
        salt,
        hash,
        childrenIds: ["BDS-2026-0101", "BDS-2026-0102"],
        createdAt: new Date().toISOString(),
      },
    ],
    students: [
      {
        studentId: "BDS-2026-0101",
        fullName: "Daniel Okafor",
        grade: "Primary Grade 2",
        classTeacher: "Ms. Clara Mensah",
        term: "Term 1 (2026–27)",
        attendanceSummary: {
          presentDays: 56,
          totalDays: 58,
          lateDays: 1,
        },
        recentAttendance: [
          { date: "2026-12-10", status: "Present", note: "Arrived 7:50 AM — Reading Circle & Robotics" },
          { date: "2026-12-09", status: "Present", note: "Arrived 7:48 AM" },
          { date: "2026-12-08", status: "Late", note: "Arrived 8:15 AM (Traffic delay)" },
          { date: "2026-12-07", status: "Present", note: "Arrived 7:45 AM" },
          { date: "2026-12-04", status: "Present", note: "Sports Day Practice" },
        ],
        reportCard: {
          subjects: [
            { subject: "English & Phonics", score: 92, grade: "A", remark: "Confident reader; expresses ideas clearly." },
            { subject: "Mathematics", score: 89, grade: "A", remark: "Strong mental arithmetic and problem solving." },
            { subject: "Discovery Science", score: 94, grade: "A+", remark: "Curious and enthusiastic during lab experiments." },
            { subject: "Digital Literacy & Coding", score: 91, grade: "A", remark: "Great teamwork in tablet robotics." },
            { subject: "Creative Arts & Music", score: 87, grade: "B+", remark: "Imaginative drawings and joyful participation." },
          ],
          teacherComment: "Daniel is a thoughtful, respectful learner who helps classmates and shows strong curiosity across STEM and reading.",
        },
        fees: {
          termFee: "$850.00",
          paidAmount: "$850.00",
          balance: "$0.00",
          status: "Paid in Full",
          dueDate: "2026-09-15",
          invoices: [
            { id: "INV-2026-101", title: "Term 1 Tuition & Learning Kit", amount: "$700.00", status: "Paid", date: "2026-09-04" },
            { id: "INV-2026-114", title: "GPS Bus Transport (Term 1)", amount: "$150.00", status: "Paid", date: "2026-09-04" },
          ],
        },
        dailyUpdates: [
          { date: "2026-12-10", title: "Robotics Challenge Completed", note: "Daniel's group programmed the Dash robot through the maze with zero hints!" },
          { date: "2026-12-08", title: "Weekly Spelling Star", note: "Scored 10/10 on this week's phonics spelling check." },
        ],
      },
      {
        studentId: "BDS-2026-0102",
        fullName: "Hannah Okafor",
        grade: "Kindergarten",
        classTeacher: "Mrs. Ruth Adeyemi",
        term: "Term 1 (2026–27)",
        attendanceSummary: {
          presentDays: 57,
          totalDays: 58,
          lateDays: 0,
        },
        recentAttendance: [
          { date: "2026-12-10", status: "Present", note: "Arrived 7:50 AM — Finger Painting & Phonics" },
          { date: "2026-12-09", status: "Present", note: "Arrived 7:48 AM" },
          { date: "2026-12-08", status: "Present", note: "Arrived 7:55 AM" },
          { date: "2026-12-07", status: "Present", note: "Arrived 7:45 AM" },
          { date: "2026-12-04", status: "Present", note: "Outdoor Play & Storytime" },
        ],
        reportCard: {
          subjects: [
            { subject: "Early Phonics & Storytime", score: 95, grade: "A+", remark: "Loves story circles and recognizes all letter sounds." },
            { subject: "Number Fun & Patterns", score: 90, grade: "A", remark: "Counts confidently and enjoys shape puzzles." },
            { subject: "Art & Motor Skills", score: 93, grade: "A+", remark: "Neat coloring and expressive creative projects." },
            { subject: "Social Habits & Sharing", score: 96, grade: "A+", remark: "Always kind, helpful, and cheerful with friends." },
          ],
          teacherComment: "Hannah brings warmth to our Kindergarten room every day and has blossomed in early reading and teamwork.",
        },
        fees: {
          termFee: "$720.00",
          paidAmount: "$500.00",
          balance: "$220.00",
          status: "Partial Balance",
          dueDate: "2026-12-20",
          invoices: [
            { id: "INV-2026-102", title: "Kindergarten Term 1 Tuition (Deposit)", amount: "$500.00", status: "Paid", date: "2026-09-04" },
            { id: "INV-2026-148", title: "Kindergarten Term 1 Balance", amount: "$220.00", status: "Due", date: "2026-12-20" },
          ],
        },
        dailyUpdates: [
          { date: "2026-12-10", title: "Watercolor Rainbow Project", note: "Hannah painted a bright rainbow and shared colors kindly at her table." },
          { date: "2026-12-07", title: "Show & Tell", note: "Spoke confidently in front of the class about her favorite storybook." },
        ],
      },
    ],
    messages: [
      {
        id: "pmsg-1",
        parentId: "par-1",
        parentName: "Mrs. Grace Okafor",
        studentId: "BDS-2026-0101",
        studentName: "Daniel Okafor",
        recipient: "Ms. Clara Mensah (Grade 2 Teacher)",
        subject: "Early Pickup Note for Friday",
        message: "Hello Ms. Mensah, Daniel will be picked up at 2:15 PM this Friday for a dental checkup.",
        reply: "Noted with thanks, Mrs. Okafor! We will have Daniel packed and ready at the front reception at 2:15 PM.",
        status: "Replied",
        createdAt: "2026-12-08T10:15:00.000Z",
        repliedAt: "2026-12-08T11:02:00.000Z",
      },
    ],
  };
}

function getPortalData() {
  ensureDir();
  if (!fs.existsSync(PORTAL_FILE)) {
    const initial = createInitialPortalData();
    writeJsonAtomic(PORTAL_FILE, initial);
    return initial;
  }
  return readJson(PORTAL_FILE, createInitialPortalData());
}

function savePortalData(data) {
  writeJsonAtomic(PORTAL_FILE, data);
  return data;
}

function sanitizeParent(p) {
  if (!p) return null;
  const { salt, hash, ...safe } = p;
  return safe;
}

function findParentByIdentifier(identifier) {
  const clean = String(identifier || "").trim().toLowerCase();
  if (!clean) return null;
  const data = getPortalData();
  const byEmail = data.parents.find((p) => p.email.toLowerCase() === clean);
  if (byEmail) return byEmail;
  const student = data.students.find((s) => s.studentId.toLowerCase() === clean);
  if (!student) return null;
  return data.parents.find((p) => (p.childrenIds || []).includes(student.studentId)) || null;
}

function createParentSession(parentId) {
  const sessions = readJson(PARENT_SESSIONS_FILE, {});
  const now = Date.now();
  for (const key of Object.keys(sessions)) {
    if (sessions[key].expiresAt < now) delete sessions[key];
  }
  const token = crypto.randomBytes(32).toString("hex");
  sessions[token] = {
    parentId,
    createdAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
  };
  writeJsonAtomic(PARENT_SESSIONS_FILE, sessions);
  return token;
}

function validateParentSession(token) {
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
}

function destroyParentSession(token) {
  if (!token) return;
  const sessions = readJson(PARENT_SESSIONS_FILE, {});
  if (sessions[token]) {
    delete sessions[token];
    writeJsonAtomic(PARENT_SESSIONS_FILE, sessions);
  }
}

function getParentDashboardBundle(parentId) {
  const data = getPortalData();
  const parent = data.parents.find((p) => p.id === parentId);
  if (!parent) return null;
  const children = data.students.filter((s) => (parent.childrenIds || []).includes(s.studentId));
  const messages = data.messages.filter((m) => m.parentId === parentId);
  return {
    parent: sanitizeParent(parent),
    children,
    messages,
  };
}

function addParentMessage(parentId, payload) {
  const data = getPortalData();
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
  savePortalData(data);
  return msg;
}

function updateParentPassword(parentId, currentPassword, newPassword) {
  const data = getPortalData();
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
  savePortalData(data);
  return { ok: true };
}

/* ---------------------------------------------------------
   Admin Portal Management Helpers
   --------------------------------------------------------- */
function getAdminPortalBundle() {
  const data = getPortalData();
  return {
    parents: data.parents.map(sanitizeParent),
    students: data.students,
    messages: data.messages,
  };
}

function upsertStudent(studentPayload) {
  const data = getPortalData();
  const sid = String(studentPayload.studentId || "").trim().toUpperCase();
  if (!sid || !studentPayload.fullName) {
    return { ok: false, error: "Student ID and full name are required." };
  }
  const idx = data.students.findIndex((s) => s.studentId === sid);
  const base = idx >= 0 ? data.students[idx] : {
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

  const updated = {
    ...base,
    ...studentPayload,
    studentId: sid,
  };
  if (idx >= 0) data.students[idx] = updated;
  else data.students.push(updated);
  savePortalData(data);
  return { ok: true, student: updated };
}

function deleteStudent(studentId) {
  const data = getPortalData();
  const before = data.students.length;
  data.students = data.students.filter((s) => s.studentId !== studentId);
  if (data.students.length === before) return false;
  data.parents.forEach((p) => {
    p.childrenIds = (p.childrenIds || []).filter((id) => id !== studentId);
  });
  savePortalData(data);
  return true;
}

function upsertParent(parentPayload) {
  const data = getPortalData();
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
    savePortalData(data);
    return { ok: true, parent: sanitizeParent(cur) };
  }

  const rawPw = parentPayload.password && parentPayload.password.length >= 8
    ? parentPayload.password
    : DEFAULT_PARENT_PASSWORD;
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
  savePortalData(data);
  return { ok: true, parent: sanitizeParent(created) };
}

function deleteParent(parentId) {
  const data = getPortalData();
  const before = data.parents.length;
  data.parents = data.parents.filter((p) => p.id !== parentId);
  if (data.parents.length === before) return false;
  savePortalData(data);
  return true;
}

function replyParentMessage(msgId, payload) {
  const data = getPortalData();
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
  savePortalData(data);
  return msg;
}

// Seed on load
getPortalData();

module.exports = {
  DEFAULT_PARENT_EMAIL,
  DEFAULT_PARENT_PASSWORD,
  verifyPassword,
  findParentByIdentifier,
  createParentSession,
  validateParentSession,
  destroyParentSession,
  getParentDashboardBundle,
  addParentMessage,
  updateParentPassword,
  getAdminPortalBundle,
  upsertStudent,
  deleteStudent,
  upsertParent,
  deleteParent,
  replyParentMessage,
};
