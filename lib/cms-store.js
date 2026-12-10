const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const UPLOADS_DIR = path.join(ROOT, "assets", "images", "uploads");
const CMS_FILE = path.join(DATA_DIR, "cms.json");
const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");

const DEFAULT_ADMIN_EMAIL = "admin@bundaset.edu";
const DEFAULT_ADMIN_PASSWORD = "BundasetAdmin2026!";

const DEFAULT_CMS = {
  site: {
    name: "BUNDASET",
    subtitle: "SCHOOL",
    fullName: "Bundaset Junior School",
    motto: "Children are the heritage of the Lord.",
    logo: "assets/images/bundaset-logo.png",
    phone: "+1 (555) 014-8920",
    email: "info@bundaset.edu",
    addressShort: "Bundaset Campus, Main Avenue",
    addressFull: "Bundaset Campus, Main Avenue, City, Country",
    officeHours: "Mon – Sat: 8:00 AM – 4:00 PM",
    contactHoursDetail: "Mon – Fri: 7:45 AM – 4:00 PM\nSaturday: 9:00 AM – 1:00 PM",
    footerTagline: "\"Children are the heritage of the Lord.\" — Nurturing young minds with strong values, academic excellence and holistic development.",
    copyright: "© 2026 Bundaset School. All Rights Reserved.",
    mapNote: "Once you share Bundaset Junior School's exact street address or Google Maps link, we will embed your live interactive campus map right here.",
    socials: {
      facebook: "#facebook",
      youtube: "#youtube",
      instagram: "#instagram",
      linkedin: "#linkedin",
    },
    theme: {
      primaryDark: "#074C59",
      primary: "#0B6A7B",
      primaryMid: "#108A9E",
      primaryAccent: "#0E8FA3",
      primarySoft: "#E5F6F8",
      tintedBg: "#F3FAFB",
      butter: "#F6E08D",
      butterHover: "#ECCD63",
      butterText: "#063C47",
    },
  },
  heroSlides: [
    {
      id: "slide-1",
      image: "assets/images/life-campus.jpg",
      alt: "Bundaset Junior School Campus",
      titlePrefix: "Inspiring Excellence,",
      titleHighlightPrefix: "Building ",
      titleHighlight: "Futures",
      subtitle: "At Bundaset Junior School, we nurture young minds from Early Years through Primary with strong values, joyful learning, and boundless opportunities.",
      primaryCtaText: "ADMISSION OPEN",
      secondaryCtaText: "EXPLORE CAMPUS",
      secondaryCtaHref: "facilities.html",
    },
    {
      id: "slide-2",
      image: "assets/images/hero-academics.jpg",
      alt: "Bundaset Early Years Storytime Classroom",
      titlePrefix: "Empowering Curiosity,",
      titleHighlightPrefix: "Shaping ",
      titleHighlight: "Young Learners",
      subtitle: "Bright child-friendly classrooms, caring educators, and play-based discovery tailored for Nursery, Kindergarten, and Primary students.",
      primaryCtaText: "ADMISSION OPEN",
      secondaryCtaText: "VIEW ACADEMICS",
      secondaryCtaHref: "academics.html",
    },
    {
      id: "slide-3",
      image: "assets/images/holistic-growth.jpg",
      alt: "Bundaset Safe Outdoor Campus Grounds",
      titlePrefix: "Strong Character,",
      titleHighlightPrefix: "Bright ",
      titleHighlight: "Beginnings",
      subtitle: "A safe, welcoming junior school community where foundational literacy and numeracy meet lifelong values.",
      primaryCtaText: "ADMISSION OPEN",
      secondaryCtaText: "STUDENT LIFE",
      secondaryCtaHref: "gallery.html",
    },
    {
      id: "slide-4",
      image: "assets/images/welcome-campus.jpg",
      alt: "Bundaset Smart Classroom Learning",
      titlePrefix: "Discover Potential,",
      titleHighlightPrefix: "Grow with ",
      titleHighlight: "Joy",
      subtitle: "Hands-on STEM discovery, creative arts, outdoor sports, and attentive small-class mentorship at Bundaset School.",
      primaryCtaText: "ADMISSION OPEN",
      secondaryCtaText: "LEARN MORE",
      secondaryCtaHref: "about.html",
    },
  ],
  highlights: [
    { id: "hl-1", title: "Smart Classrooms", description: "Technology-enabled learning for all" },
    { id: "hl-2", title: "Experienced Faculty", description: "Qualified mentors who inspire" },
    { id: "hl-3", title: "Safe Transport", description: "GPS-enabled buses for secure travel" },
    { id: "hl-4", title: "Holistic Development", description: "Mind • Body • Values — Balanced growth" },
    { id: "hl-5", title: "Modern Labs", description: "Well-equipped labs for practical learning" },
  ],
  homeWelcome: {
    eyebrow: "WELCOME TO",
    title: "Bundaset School",
    description: "Bundaset is a vibrant startup junior school dedicated to raising confident, compassionate, and curious young learners. Guided by our motto, \"Children are the heritage of the Lord,\" we blend strong early academics with character building and joyful discovery.",
    image: "assets/images/holistic-growth.jpg",
    stats: [
      { value: "Pre-K–5", label: "Junior School" },
      { value: "1:12", label: "Teacher Ratio" },
      { value: "Smart", label: "Modern Campus" },
      { value: "100%", label: "Care & Safety" },
    ],
    ctaText: "READ MORE ABOUT US",
  },
  aboutPage: {
    bannerTitle: "About Bundaset Junior School",
    bannerSubtitle: "Nurturing curiosity, strong moral character, and foundational academic confidence from a child's very first school days.",
    storyEyebrow: "WHO WE ARE",
    storyTitle: "A Warm, Purpose-Built Startup Junior School",
    storyQuote: "\"Motto: Children are the heritage of the Lord.\"",
    storyParagraph1: "Founded with a deep commitment to early childhood and primary education, Bundaset Junior School provides a joyful, safe, and inspiring environment for children from Creche and Pre-K through Primary Grade 5.",
    storyParagraph2: "With intentionally small class sizes (1:12 teacher-to-student ratio), modern smart classrooms, and hands-on discovery zones, every child is known by name, supported at their pace, and encouraged to shine.",
    storyImage: "assets/images/holistic-growth.jpg",
    storyChecklist: [
      "Safe, gated campus with child-friendly spaces and attentive supervision",
      "Balanced focus on phonics, early literacy, numeracy, STEM, and creative arts",
      "Strong parent-teacher partnership with regular progress updates",
    ],
    mission: "To build an inclusive, joyful junior learning community that lays rock-solid academic foundations while nurturing kindness, curiosity, and godly character.",
    vision: "To be the most trusted startup junior school for families seeking holistic early education where every child discovers their unique gifts.",
    values: "Respect, integrity, empathy, curiosity, and diligence — lived out daily in our classrooms, playgrounds, and school assemblies.",
    leadershipTitle: "A Message to Parents",
    leadershipQuote: "\"The early years of school shape how a child views learning for the rest of their life. At Bundaset, our teachers don't just teach subjects — we listen, encourage, and partner closely with every family.\"",
    leadershipBody: "Whether your child is taking their very first steps in Creche & Nursery or advancing through Primary Grades 1–5, we warmly welcome you to visit our campus and meet our team.",
    leadershipImage: "assets/images/welcome-campus.jpg",
  },
  academics: {
    homeEyebrow: "ACADEMICS",
    homeTitle: "Explore. Learn. Excel.",
    pillars: [
      { id: "pil-1", title: "Early & Primary", description: "Foundational curriculum from Nursery and Kindergarten through Primary Grade 5." },
      { id: "pil-2", title: "Caring Educators", description: "Warm, qualified teachers who nurture curiosity and celebrate every child's progress." },
      { id: "pil-3", title: "Play & Discovery", description: "Activity-based, hands-on, and interactive learning built for young minds." },
      { id: "pil-4", title: "Values & Growth", description: "Strong focus on reading, numeracy, arts, sports, and character formation." },
    ],
    holisticImage: "assets/images/hero-academics.jpg",
    holisticTitle: "Holistic Growth",
    holisticSubtitle: "Mind • Body • Values",
    pageBannerTitle: "Explore. Learn. Excel.",
    pageBannerSubtitle: "Age-appropriate, joyful, and structured learning stages crafted for Early Years, Kindergarten, and Primary students.",
    wings: [
      {
        id: "early-years",
        eyebrow: "AGES 1.5 – 4 YEARS",
        title: "Early Years (Creche, Nursery & Pre-K)",
        description: "Our Early Years wing introduces young children to the joy of school through sensory play, storytelling, music, movement, and gentle social routines in warm, safe classrooms.",
        image: "assets/images/hero-academics.jpg",
        bullets: [
          "Phonics readiness, rhythm, rhymes, and early vocabulary building",
          "Fine & gross motor development through art, puzzles, and outdoor play",
          "Nurturing care with dedicated classroom assistants",
        ],
      },
      {
        id: "kindergarten",
        eyebrow: "AGES 4 – 6 YEARS",
        title: "Kindergarten Wing",
        description: "In Kindergarten, curiosity turns into confident early reading, number sense, and joyful collaboration. Students learn through guided centers, nature exploration, and creative projects.",
        image: "assets/images/life-arts.jpg",
        bullets: [
          "Structured phonics, early reading fluency, and handwriting",
          "Hands-on numeracy, shapes, patterns, and early problem solving",
          "Show-and-tell confidence, music, art, and character stories",
        ],
      },
      {
        id: "primary",
        eyebrow: "AGES 6 – 11 YEARS",
        title: "Primary School (Grades 1–5)",
        description: "Our Primary curriculum strengthens core mastery in English, Mathematics, Science, Social Studies, and Digital Literacy — enriched with early robotics, sports, and leadership habits.",
        image: "assets/images/welcome-campus.jpg",
        bullets: [
          "Strong foundation in reading comprehension, writing, and mental math",
          "Guided science experiments, coding tablets, and project-based learning",
          "Continuous formative feedback and individualized teacher support",
        ],
      },
    ],
    approachCards: [
      { title: "Phonics & Literacy", description: "Daily reading circles and phonics instruction build confident early readers and communicators." },
      { title: "STEM & Discovery", description: "Age-appropriate experiments, coding games, and robotics spark natural curiosity." },
      { title: "Social & Emotional", description: "Small groups encourage kindness, teamwork, listening, and emotional confidence." },
      { title: "Sports & Arts", description: "Weekly outdoor athletics, music, visual art, and martial arts for balanced growth." },
    ],
    calendar: [
      { term: "Term 1 (Autumn)", dates: "September – December 2026", milestones: "Orientation Week, Phonics Showcase, Open House & Winter Concert" },
      { term: "Term 2 (Spring)", dates: "January – March 2027", milestones: "Junior STEM Fair, Book Reading Week, Parent-Teacher Conferences" },
      { term: "Term 3 (Summer)", dates: "April – July 2027", milestones: "Annual Sports Day, Creative Arts Exhibition, Graduation & Moving Up" },
    ],
  },
  facilities: {
    homeEyebrow: "FACILITIES",
    homeTitle: "World-Class Infrastructure",
    pageBannerTitle: "Child-Friendly Campus & Infrastructure",
    pageBannerSubtitle: "Thoughtfully designed classrooms, discovery corners, play zones, and safe transport built around young learners.",
    items: [
      {
        id: "classrooms",
        eyebrow: "LEARNING SPACES",
        title: "Smart Classrooms",
        detailTitle: "Bright Smart Classrooms",
        shortDesc: "Bright, child-friendly rooms with smart boards and visual learning aids.",
        detailDesc: "Every classroom at Bundaset is naturally lit, well-ventilated, and fitted with interactive smart boards, ergonomic child-sized furniture, and colorful reading corners.",
        image: "assets/images/welcome-campus.jpg",
        bullets: [
          "Interactive audio-visual boards for engaging phonics & math lessons",
          "Rounded, safe classroom furniture designed for growing children",
        ],
      },
      {
        id: "labs",
        eyebrow: "HANDS-ON STEM",
        title: "Discovery Labs",
        detailTitle: "Discovery & Robotics Labs",
        shortDesc: "Safe, guided STEM experiments that spark early curiosity and wonder.",
        detailDesc: "Young minds learn best by doing. Our supervised junior discovery lab and robotics corner let students explore simple science experiments, beginner coding tablets, and educational robots.",
        image: "assets/images/facility-lab.jpg",
        bullets: [
          "Child-safe science kits and guided teacher demonstrations",
          "Tablets & beginner STEM robots for logic and teamwork",
        ],
      },
      {
        id: "library",
        eyebrow: "READING CULTURE",
        title: "Junior Library",
        detailTitle: "Cozy Junior Library",
        shortDesc: "A welcoming collection of picture books and early readers to inspire reading.",
        detailDesc: "Our sunlit junior library invites children to curl up with picture books, illustrated encyclopedias, phonics readers, and weekly storytelling sessions.",
        image: "assets/images/facility-library.jpg",
        bullets: [
          "Curated age-leveled shelves for Pre-K, Kindergarten, and Grades 1–5",
          "Weekly Read-Aloud circles to foster imagination and vocabulary",
        ],
      },
      {
        id: "transport",
        eyebrow: "DOOR-TO-DOOR SAFETY",
        title: "Safe Transport",
        detailTitle: "GPS-Enabled School Transport",
        shortDesc: "Reliable, GPS-enabled school buses with caring attendants on every route.",
        detailDesc: "Peace of mind starts with a safe commute. Our clean, well-maintained yellow school buses feature GPS tracking, seatbelts, first-aid kits, and trained female bus attendants.",
        image: "assets/images/facility-transport.jpg",
        bullets: [
          "Live route tracking & verified parent pick-up IDs",
          "Trained drivers and caring attendants on every trip",
        ],
      },
    ],
    campusCare: [
      { title: "24/7 Campus Security", description: "Controlled entry gates, visitor verification logs, and CCTV coverage across common areas and play yards." },
      { title: "First-Aid & Wellness", description: "Clean, sanitized washrooms, filtered drinking water stations, and an on-campus first-aid bay." },
      { title: "Shaded Play Areas", description: "Soft-surface outdoor play equipment and mini sports courts for daily recess and physical education." },
    ],
  },
  gallery: {
    homeEyebrow: "STUDENT LIFE",
    homeTitle: "Learning Beyond Classrooms",
    pageBannerTitle: "Learning Beyond Classrooms",
    pageBannerSubtitle: "Moments of joy, curiosity, creativity, and teamwork across Bundaset Junior School. Click any photo to view larger.",
    allLabel: "All Moments",
    categories: [
      { id: "learning", label: "Classrooms & STEM" },
      { id: "campus", label: "Campus & Play" },
      { id: "sports", label: "Sports & Martial Arts" },
      { id: "arts", label: "Reading & Arts" },
    ],
    items: [
      { id: "gal-1", image: "assets/images/life-sports.jpg", caption: "Junior Athletics & Outdoor Sports", category: "sports", categoryLabel: "Sports & Martial Arts", featured: true },
      { id: "gal-2", image: "assets/images/life-coding.jpg", caption: "Early Robotics & Tech Discovery", category: "learning", categoryLabel: "Classrooms & STEM", featured: true },
      { id: "gal-3", image: "assets/images/life-campus.jpg", caption: "Play Yard & Outdoor Fun", category: "campus", categoryLabel: "Campus & Play", featured: true },
      { id: "gal-4", image: "assets/images/life-arts.jpg", caption: "Creative Art & Expression", category: "arts", categoryLabel: "Reading & Arts", featured: true },
      { id: "gal-5", image: "assets/images/life-martial.jpg", caption: "Discipline & Martial Arts", category: "sports", categoryLabel: "Sports & Martial Arts", featured: true },
      { id: "gal-6", image: "assets/images/holistic-growth.jpg", caption: "Sunny Junior Campus & Play Yard", category: "campus", categoryLabel: "Campus & Play", featured: false },
      { id: "gal-7", image: "assets/images/welcome-campus.jpg", caption: "Interactive Smart Classroom Session", category: "learning", categoryLabel: "Classrooms & STEM", featured: false },
      { id: "gal-8", image: "assets/images/hero-academics.jpg", caption: "Early Years Story Circle", category: "learning", categoryLabel: "Classrooms & STEM", featured: false },
      { id: "gal-9", image: "assets/images/facility-lab.jpg", caption: "Guided Discovery Science Lab", category: "learning", categoryLabel: "Classrooms & STEM", featured: false },
      { id: "gal-10", image: "assets/images/facility-library.jpg", caption: "Junior Reading Corner", category: "arts", categoryLabel: "Reading & Arts", featured: false },
      { id: "gal-11", image: "assets/images/facility-transport.jpg", caption: "GPS-Enabled School Transport", category: "campus", categoryLabel: "Campus & Play", featured: false },
    ],
  },
  admissions: {
    ctaTitleLine1: "Admissions Open for",
    ctaTitleLine2: "Academic Year 2026–27",
    ctaSubtitle: "Give your child the best start for a bright tomorrow.",
    ctaButtonText: "ENQUIRE NOW",
    pageBannerTitle: "Admissions Open for 2026–27",
    pageBannerSubtitle: "A simple, welcoming enrollment journey for families joining Creche, Nursery, Kindergarten, and Primary Grades 1–5.",
    steps: [
      { num: "01", title: "Submit Online Enquiry", description: "Complete our quick enquiry form below or call our admissions desk to express interest." },
      { num: "02", title: "Campus Visit & Interaction", description: "Tour our junior classrooms, meet our educators, and enjoy a friendly child readiness chat." },
      { num: "03", title: "Application & Documents", description: "Submit the enrollment form along with birth certificate, immunization record, and photos." },
      { num: "04", title: "Welcome to Bundaset", description: "Complete fee registration, receive your uniform & welcome kit, and join orientation day." },
    ],
    feeRows: [
      { program: "Creche / Playgroup", age: "1.5 – 2.5 Years", ratio: "1 : 8", fee: "To Be Updated" },
      { program: "Nursery / Pre-K", age: "2.5 – 4 Years", ratio: "1 : 10", fee: "To Be Updated" },
      { program: "Kindergarten", age: "4 – 6 Years", ratio: "1 : 12", fee: "To Be Updated" },
      { program: "Primary (Grades 1–3)", age: "6 – 9 Years", ratio: "1 : 12", fee: "To Be Updated" },
      { program: "Upper Primary (Grades 4–5)", age: "9 – 11 Years", ratio: "1 : 14", fee: "To Be Updated" },
    ],
    documents: [
      "Copy of child's birth certificate",
      "Two recent passport-size photographs of the child",
      "Immunization / medical fitness record",
      "Previous school report card (for Primary Grades 1–5 transfers)",
      "Parent / guardian government ID copy",
    ],
  },
  news: [
    {
      id: "news-1",
      title: "2026–27 Admissions Now Open for Creche to Grade 5",
      date: "2026-12-01",
      category: "Admissions",
      summary: "We are welcoming founding families for the upcoming academic session. Book a guided tour of our smart classrooms and play areas.",
      published: true,
    },
    {
      id: "news-2",
      title: "Junior STEM & Storytime Open Morning",
      date: "2026-12-18",
      category: "Event",
      summary: "Join our educators this Saturday morning from 9:30 AM – 12:00 PM for hands-on robotics, phonics games, and campus refreshments.",
      published: true,
    },
  ],
};

const DEFAULT_SUBMISSIONS = {
  admissions: [],
  contacts: [],
  newsletter: [],
};

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readJson(filePath, fallback) {
  ensureDirs();
  if (!fs.existsSync(filePath)) {
    writeJsonAtomic(filePath, fallback);
    return JSON.parse(JSON.stringify(fallback));
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return JSON.parse(JSON.stringify(fallback));
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDirs();
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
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

function getAuthRecord() {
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

function createSession(email) {
  const sessions = readJson(SESSIONS_FILE, {});
  const now = Date.now();
  // Prune expired sessions
  for (const key of Object.keys(sessions)) {
    if (sessions[key].expiresAt < now) delete sessions[key];
  }
  const token = crypto.randomBytes(32).toString("hex");
  sessions[token] = {
    email,
    createdAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
  };
  writeJsonAtomic(SESSIONS_FILE, sessions);
  return token;
}

function validateSession(token) {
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
}

function destroySession(token) {
  if (!token) return;
  const sessions = readJson(SESSIONS_FILE, {});
  if (sessions[token]) {
    delete sessions[token];
    writeJsonAtomic(SESSIONS_FILE, sessions);
  }
}

function getCmsData() {
  const cms = readJson(CMS_FILE, DEFAULT_CMS);
  if (cms.gallery && !Array.isArray(cms.gallery.categories)) {
    cms.gallery.categories = JSON.parse(JSON.stringify(DEFAULT_CMS.gallery.categories));
  }
  if (cms.gallery && !cms.gallery.allLabel) {
    cms.gallery.allLabel = DEFAULT_CMS.gallery.allLabel;
  }
  return cms;
}

function saveCmsData(nextCms) {
  const current = getCmsData();
  const merged = { ...current, ...nextCms };
  writeJsonAtomic(CMS_FILE, merged);
  return merged;
}

function resetCmsData() {
  const fresh = JSON.parse(JSON.stringify(DEFAULT_CMS));
  writeJsonAtomic(CMS_FILE, fresh);
  return fresh;
}

function getSubmissions() {
  return readJson(SUBMISSIONS_FILE, DEFAULT_SUBMISSIONS);
}

function addSubmission(type, payload) {
  const submissions = getSubmissions();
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
}

function updateSubmission(type, id, updates) {
  const submissions = getSubmissions();
  const list = submissions[type] || [];
  const item = list.find((entry) => entry.id === id);
  if (!item) return null;
  if (typeof updates.status === "string") item.status = updates.status;
  if (typeof updates.notes === "string") item.notes = updates.notes;
  item.updatedAt = new Date().toISOString();
  writeJsonAtomic(SUBMISSIONS_FILE, submissions);
  return item;
}

function deleteSubmission(type, id) {
  const submissions = getSubmissions();
  const list = submissions[type] || [];
  const next = list.filter((entry) => entry.id !== id);
  if (next.length === list.length) return false;
  submissions[type] = next;
  writeJsonAtomic(SUBMISSIONS_FILE, submissions);
  return true;
}

function updateAdminPassword(currentPassword, newPassword) {
  const auth = getAuthRecord();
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
}

function saveUploadedImage(filename, base64Data) {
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
  const safeBase = String(filename || "image")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 40) || "upload";
  const finalName = `${safeBase}-${Date.now()}.${ext}`;
  const outPath = path.join(UPLOADS_DIR, finalName);
  fs.writeFileSync(outPath, buffer);
  return { ok: true, path: `assets/images/uploads/${finalName}` };
}

// Seed default files immediately when module loads
getCmsData();
getSubmissions();
getAuthRecord();

module.exports = {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_CMS,
  getAuthRecord,
  verifyPassword,
  createSession,
  validateSession,
  destroySession,
  getCmsData,
  saveCmsData,
  resetCmsData,
  getSubmissions,
  addSubmission,
  updateSubmission,
  deleteSubmission,
  updateAdminPassword,
  saveUploadedImage,
};
