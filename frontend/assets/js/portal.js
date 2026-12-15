/**
 * Bundaset Junior School — Parent & Guardian Portal
 */
(function () {
  "use strict";

  const state = {
    parent: null,
    children: [],
    messages: [],
    news: [],
    calendar: [],
    site: null,
    activeChildId: null,
    activeTab: "overview",
  };

  const TAB_META = {
    overview: ["Overview", "Daily snapshot of your child's learning, attendance, and updates."],
    attendance: ["Attendance Record", "Term attendance summary and recent daily check-in logs."],
    academics: ["Academic Progress", "Subject progress report and class teacher feedback."],
    fees: ["Fees & Payments", "Term tuition summary and itemized payment receipts."],
    notices: ["Notices & Calendar", "School announcements and upcoming 2026–27 term milestones."],
    messages: ["Messages & Absence Notes", "Send a note directly to your child's teacher or school office."],
    account: ["Account Settings", "Guardian details and Parent Portal password management."],
  };

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg, isError = false) {
    const stack = document.getElementById("portal-toast-stack");
    const el = document.createElement("div");
    el.className = `toast${isError ? " error" : ""}`;
    el.textContent = msg;
    stack.appendChild(el);
    window.setTimeout(() => el.remove(), 3600);
  }

  function apiUrl(p) {
    return typeof window.bundasetApiUrl === "function" ? window.bundasetApiUrl(p) : p;
  }

  function mediaUrl(p) {
    return typeof window.bundasetMediaUrl === "function" ? window.bundasetMediaUrl(p) : p;
  }

  function getParentToken() {
    try { return sessionStorage.getItem("bundaset_parent_token") || ""; } catch { return ""; }
  }

  function setParentToken(token) {
    try {
      if (token) sessionStorage.setItem("bundaset_parent_token", token);
      else sessionStorage.removeItem("bundaset_parent_token");
    } catch {}
  }

  async function api(url, options = {}) {
    const token = getParentToken();
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl(url), {
      credentials: "include",
      ...options,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) setParentToken("");
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function getActiveChild() {
    return (
      state.children.find((c) => c.studentId === state.activeChildId) ||
      state.children[0] ||
      null
    );
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    if (s.includes("present") || s.includes("paid in full") || s === "paid" || s === "replied") {
      return `<span class="badge badge-success">${esc(status)}</span>`;
    }
    if (s.includes("late") || s.includes("partial") || s === "open" || s === "due") {
      return `<span class="badge badge-warn">${esc(status)}</span>`;
    }
    if (s.includes("absent") || s.includes("overdue")) {
      return `<span class="badge badge-danger">${esc(status)}</span>`;
    }
    return `<span class="badge badge-info">${esc(status)}</span>`;
  }

  function renderChildSwitcher() {
    const wrap = document.getElementById("child-switcher");
    if (!wrap) return;
    wrap.innerHTML = state.children
      .map(
        (child) => `
        <button type="button" class="child-pill ${child.studentId === state.activeChildId ? "active" : ""}" data-select-child="${esc(child.studentId)}">
          ${esc(child.fullName)} (${esc(child.grade)})
        </button>`
      )
      .join("");

    wrap.querySelectorAll("[data-select-child]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeChildId = btn.getAttribute("data-select-child");
        renderChildSwitcher();
        renderActivePanel();
      });
    });
  }

  /* ---------------------------------------------------------
     Panel Renderers
     --------------------------------------------------------- */
  function renderOverview(child) {
    if (!child) {
      return `<div class="panel"><p>No student profile is linked to this parent account yet. Please contact the Bundaset school office.</p></div>`;
    }
    const att = child.attendanceSummary || { presentDays: 0, totalDays: 0, lateDays: 0 };
    const rate = att.totalDays ? Math.round((att.presentDays / att.totalDays) * 100) : 100;
    const subjects = child.reportCard?.subjects || [];
    const avg = subjects.length
      ? Math.round(subjects.reduce((sum, s) => sum + Number(s.score || 0), 0) / subjects.length)
      : "—";

    const updatesHtml = (child.dailyUpdates || []).length
      ? child.dailyUpdates
          .map(
            (u) => `
          <div class="update-item">
            <div class="update-date">${esc(u.date)}</div>
            <div class="update-title">${esc(u.title)}</div>
            <div class="update-note">${esc(u.note)}</div>
          </div>`
          )
          .join("")
      : `<p style="color:var(--muted)">No classroom updates posted yet.</p>`;

    return `
      <div class="student-banner">
        <div>
          <span class="student-banner-eyebrow">${esc(child.studentId)} &bull; ${esc(child.term)}</span>
          <h3>${esc(child.fullName)}</h3>
          <p>${esc(child.grade)} &bull; Class Teacher: <strong>${esc(child.classTeacher)}</strong></p>
        </div>
        <div class="student-banner-actions">
          <button type="button" class="btn-butter" data-jump-tab="messages">Message Teacher / Report Absence →</button>
          <button type="button" class="btn-outline" data-jump-tab="academics">View Report Card</button>
        </div>
      </div>

      <div class="grid-4">
        <div class="kpi-card">
          <div class="kpi-label">Attendance Rate</div>
          <div class="kpi-value">${rate}%</div>
          <div class="kpi-sub">${att.presentDays} of ${att.totalDays} days present</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Term Average</div>
          <div class="kpi-value">${avg}${typeof avg === "number" ? "%" : ""}</div>
          <div class="kpi-sub">${subjects.length} assessed learning areas</div>
        </div>
        <div class="kpi-card butter">
          <div class="kpi-label">Fee Balance</div>
          <div class="kpi-value">${esc(child.fees?.balance || "$0.00")}</div>
          <div class="kpi-sub">${esc(child.fees?.status || "Up to date")}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">School Notices</div>
          <div class="kpi-value">${state.news.length}</div>
          <div class="kpi-sub">Active announcements</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Classroom Updates</h3></div>
          ${updatesHtml}
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>Latest School Notices</h3>
            <button type="button" class="btn-outline" data-jump-tab="notices">All Notices</button>
          </div>
          ${(state.news || []).length
            ? state.news
                .slice(0, 3)
                .map(
                  (n) => `
              <div class="update-item">
                <div class="update-date">${esc(n.category)} &bull; ${esc(n.date)}</div>
                <div class="update-title">${esc(n.title)}</div>
                <div class="update-note">${esc(n.summary)}</div>
              </div>`
                )
                .join("")
            : `<p style="color:var(--muted)">No published notices at this time.</p>`}
        </div>
      </div>`;
  }

  function renderAttendance(child) {
    if (!child) return `<div class="panel"><p>No student selected.</p></div>`;
    const att = child.attendanceSummary || { presentDays: 0, totalDays: 0, lateDays: 0 };
    const rate = att.totalDays ? Math.round((att.presentDays / att.totalDays) * 100) : 100;

    return `
      <div class="grid-4">
        <div class="kpi-card"><div class="kpi-label">Days Present</div><div class="kpi-value">${att.presentDays}</div><div class="kpi-sub">${esc(child.term)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total School Days</div><div class="kpi-value">${att.totalDays}</div><div class="kpi-sub">Recorded to date</div></div>
        <div class="kpi-card butter"><div class="kpi-label">Late Arrivals</div><div class="kpi-value">${att.lateDays}</div><div class="kpi-sub">Morning check-in</div></div>
        <div class="kpi-card"><div class="kpi-label">Attendance %</div><div class="kpi-value">${rate}%</div><div class="kpi-sub">Target ≥ 95%</div></div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Recent Daily Check-In Log — ${esc(child.fullName)}</h3>
          <button type="button" class="btn-turquoise" data-jump-tab="messages">Report Absence / Late Note</button>
        </div>
        <div class="table-wrap">
          <table class="portal-table">
            <thead><tr><th>Date</th><th>Status</th><th>Teacher / Gate Note</th></tr></thead>
            <tbody>
              ${(child.recentAttendance || []).length
                ? child.recentAttendance
                    .map(
                      (row) => `
                  <tr>
                    <td><strong>${esc(row.date)}</strong></td>
                    <td>${statusBadge(row.status)}</td>
                    <td>${esc(row.note || "—")}</td>
                  </tr>`
                    )
                    .join("")
                : `<tr><td colspan="3">No attendance logs recorded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderAcademics(child) {
    if (!child) return `<div class="panel"><p>No student selected.</p></div>`;
    const subjects = child.reportCard?.subjects || [];
    return `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Progress Report — ${esc(child.fullName)}</h3>
            <p style="font-size:12.5px;color:var(--muted)">${esc(child.grade)} &bull; ${esc(child.term)} &bull; Teacher: ${esc(child.classTeacher)}</p>
          </div>
          <button type="button" class="btn-outline" id="print-report-btn">Print Report Card</button>
        </div>

        <div class="table-wrap">
          <table class="portal-table">
            <thead><tr><th>Learning Area / Subject</th><th>Score</th><th>Grade</th><th>Teacher Remark</th></tr></thead>
            <tbody>
              ${subjects.length
                ? subjects
                    .map(
                      (s) => `
                  <tr>
                    <td><strong>${esc(s.subject)}</strong></td>
                    <td>${esc(s.score)}%</td>
                    <td><span class="badge badge-info">${esc(s.grade)}</span></td>
                    <td>${esc(s.remark)}</td>
                  </tr>`
                    )
                    .join("")
                : `<tr><td colspan="4">Report card scores are not yet published for this term.</td></tr>`}
            </tbody>
          </table>
        </div>

        ${child.reportCard?.teacherComment
          ? `<div class="teacher-comment"><strong>Class Teacher's Remark:</strong> ${esc(child.reportCard.teacherComment)}</div>`
          : ""}
      </div>`;
  }

  function renderFees(child) {
    if (!child) return `<div class="panel"><p>No student selected.</p></div>`;
    const fees = child.fees || { termFee: "$0.00", paidAmount: "$0.00", balance: "$0.00", status: "Paid in Full", dueDate: "—", invoices: [] };
    return `
      <div class="grid-4">
        <div class="kpi-card"><div class="kpi-label">Total Term Fee</div><div class="kpi-value">${esc(fees.termFee)}</div><div class="kpi-sub">${esc(child.grade)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Paid to Date</div><div class="kpi-value">${esc(fees.paidAmount)}</div><div class="kpi-sub">Verified receipts</div></div>
        <div class="kpi-card butter"><div class="kpi-label">Balance Due</div><div class="kpi-value">${esc(fees.balance)}</div><div class="kpi-sub">Due: ${esc(fees.dueDate || "—")}</div></div>
        <div class="kpi-card"><div class="kpi-label">Account Status</div><div class="kpi-value" style="font-size:20px;padding-top:6px;">${statusBadge(fees.status)}</div><div class="kpi-sub">${esc(child.studentId)}</div></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Itemized Fee Statement — ${esc(child.fullName)}</h3></div>
        <div class="table-wrap">
          <table class="portal-table">
            <thead><tr><th>Invoice #</th><th>Description</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              ${(fees.invoices || []).length
                ? fees.invoices
                    .map(
                      (inv) => `
                  <tr>
                    <td><strong>${esc(inv.id)}</strong></td>
                    <td>${esc(inv.title)}</td>
                    <td>${esc(inv.date)}</td>
                    <td>${esc(inv.amount)}</td>
                    <td>${statusBadge(inv.status)}</td>
                  </tr>`
                    )
                    .join("")
                : `<tr><td colspan="5">No fee invoices listed.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderNotices() {
    return `
      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>School Announcements &amp; Events</h3></div>
          ${(state.news || []).length
            ? state.news
                .map(
                  (n) => `
              <div class="update-item">
                <div class="update-date">${esc(n.category)} &bull; ${esc(n.date)}</div>
                <div class="update-title">${esc(n.title)}</div>
                <div class="update-note">${esc(n.summary)}</div>
              </div>`
                )
                .join("")
            : `<p style="color:var(--muted)">No notices published.</p>`}
        </div>

        <div class="panel">
          <div class="panel-head"><h3>2026–27 Term Calendar</h3></div>
          <div class="table-wrap">
            <table class="portal-table">
              <thead><tr><th>Term</th><th>Dates</th><th>Highlights</th></tr></thead>
              <tbody>
                ${(state.calendar || [])
                  .map(
                    (c) => `<tr><td><strong>${esc(c.term)}</strong></td><td>${esc(c.dates)}</td><td>${esc(c.milestones)}</td></tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function renderMessages(child) {
    const childOpts = state.children
      .map(
        (c) =>
          `<option value="${esc(c.studentId)}" ${child && c.studentId === child.studentId ? "selected" : ""}>${esc(c.fullName)} (${esc(c.grade)})</option>`
      )
      .join("");

    const teacherRecipient = child ? `${child.classTeacher} (${child.grade})` : "Class Teacher";

    return `
      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Send Note to Teacher / Office</h3></div>
          <form id="parent-msg-form" class="portal-form">
            <div class="field">
              <label for="pm-student">Regarding Child</label>
              <select id="pm-student">${childOpts}</select>
            </div>
            <div class="field">
              <label for="pm-recipient">Send To</label>
              <select id="pm-recipient">
                <option>${esc(teacherRecipient)}</option>
                <option>Bundaset School Front Office</option>
                <option>Transport &amp; Bus Coordinator</option>
                <option>Accounts &amp; Fee Desk</option>
              </select>
            </div>
            <div class="field">
              <label for="pm-subject">Subject</label>
              <input id="pm-subject" type="text" placeholder="e.g. Absence Note, Pickup Update, Homework Question" required />
            </div>
            <div class="field">
              <label for="pm-body">Message</label>
              <textarea id="pm-body" placeholder="Write your message for the school..." required></textarea>
            </div>
            <button type="submit" class="btn-turquoise">Send Message →</button>
          </form>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Your Sent Notes &amp; Replies</h3></div>
          ${(state.messages || []).length
            ? state.messages
                .map(
                  (m) => `
              <div class="msg-card">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:4px;">
                  <strong>${esc(m.subject)}</strong>
                  ${statusBadge(m.status)}
                </div>
                <div style="font-size:11.5px;color:var(--muted);margin-bottom:6px;">
                  For: ${esc(m.studentName)} &bull; To: ${esc(m.recipient)} &bull; ${esc(new Date(m.createdAt).toLocaleDateString())}
                </div>
                <p style="font-size:13px;color:var(--ink)">${esc(m.message)}</p>
                ${m.reply ? `<div class="msg-reply"><strong>School Reply:</strong> ${esc(m.reply)}</div>` : ""}
              </div>`
                )
                .join("")
            : `<p style="color:var(--muted)">No messages sent yet.</p>`}
        </div>
      </div>`;
  }

  function renderAccount() {
    const p = state.parent || {};
    return `
      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Guardian Profile</h3></div>
          <p style="margin-bottom:8px;"><strong>Name:</strong> ${esc(p.parentName)}</p>
          <p style="margin-bottom:8px;"><strong>Email:</strong> ${esc(p.email)}</p>
          <p style="margin-bottom:8px;"><strong>Phone:</strong> ${esc(p.phone || "—")}</p>
          <p style="margin-bottom:8px;"><strong>Relationship:</strong> ${esc(p.relationship || "Parent / Guardian")}</p>
          <p><strong>Linked Students:</strong> ${(p.childrenIds || []).map(esc).join(", ")}</p>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Change Portal Password</h3></div>
          <form id="parent-pw-form" class="portal-form">
            <div class="field"><label>Current Password</label><input type="password" id="ppw-current" required /></div>
            <div class="field"><label>New Password (min 8 characters)</label><input type="password" id="ppw-next" minlength="8" required /></div>
            <button type="submit" class="btn-turquoise">Update Password</button>
          </form>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------
     Router & Event Binding
     --------------------------------------------------------- */
  function renderActivePanel() {
    const child = getActiveChild();
    const [title, sub] = TAB_META[state.activeTab] || ["Parent Portal", ""];
    document.getElementById("portal-tab-title").textContent = title;
    document.getElementById("portal-tab-subtitle").textContent = sub;

    const map = {
      overview: () => renderOverview(child),
      attendance: () => renderAttendance(child),
      academics: () => renderAcademics(child),
      fees: () => renderFees(child),
      notices: () => renderNotices(),
      messages: () => renderMessages(child),
      account: () => renderAccount(),
    };

    const panels = document.getElementById("portal-panels");
    panels.innerHTML = (map[state.activeTab] || map.overview)();

    panels.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-jump-tab")));
    });

    document.getElementById("print-report-btn")?.addEventListener("click", () => window.print());

    document.getElementById("parent-msg-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/parent/messages", {
          method: "POST",
          body: JSON.stringify({
            studentId: document.getElementById("pm-student").value,
            recipient: document.getElementById("pm-recipient").value,
            subject: document.getElementById("pm-subject").value,
            message: document.getElementById("pm-body").value,
          }),
        });
        state.messages.unshift(res.message);
        toast("Note sent to Bundaset School!");
        renderActivePanel();
      } catch (err) {
        toast(err.message, true);
      }
    });

    document.getElementById("parent-pw-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api("/api/parent/password", {
          method: "POST",
          body: JSON.stringify({
            currentPassword: document.getElementById("ppw-current").value,
            newPassword: document.getElementById("ppw-next").value,
          }),
        });
        e.target.reset();
        toast("Parent Portal password updated.");
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
    });
    document.getElementById("portal-sidebar").classList.remove("open");
    renderActivePanel();
  }

  async function loadPortal() {
    const data = await api("/api/parent/me");
    state.parent = data.parent;
    state.children = data.children || [];
    state.messages = data.messages || [];
    state.news = data.news || [];
    state.calendar = data.calendar || [];
    state.site = data.site || null;

    if (!state.activeChildId && state.children.length) {
      state.activeChildId = state.children[0].studentId;
    }

    if (state.site?.logo) {
      document.getElementById("sidebar-crest").src = mediaUrl(state.site.logo);
      document.getElementById("login-crest").src = mediaUrl(state.site.logo);
    }
    if (state.site?.name && state.site?.subtitle) {
      document.getElementById("sidebar-school-name").textContent = `${state.site.name} ${state.site.subtitle}`;
    }

    document.getElementById("guardian-name").textContent = state.parent.parentName;
    document.getElementById("guardian-rel").textContent = state.parent.relationship || "Parent / Guardian";

    document.getElementById("parent-login-view").hidden = true;
    document.getElementById("parent-dashboard-view").hidden = false;

    renderChildSwitcher();
    renderActivePanel();
  }

  document.getElementById("parent-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("parent-login-error");
    errEl.textContent = "";
    try {
      const loginRes = await api("/api/parent/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: document.getElementById("parent-identifier").value,
          password: document.getElementById("parent-login-password").value,
        }),
      });
      if (loginRes.token) setParentToken(loginRes.token);
      await loadPortal();
      toast("Welcome to the Bundaset Parent Portal!");
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("parent-logout-btn").addEventListener("click", async () => {
    await api("/api/parent/logout", { method: "POST" }).catch(() => {});
    setParentToken("");
    document.getElementById("parent-dashboard-view").hidden = true;
    document.getElementById("parent-login-view").hidden = false;
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("portal-sidebar-toggle").addEventListener("click", () => {
    document.getElementById("portal-sidebar").classList.toggle("open");
  });

  loadPortal().catch(() => {
    document.getElementById("parent-login-view").hidden = false;
    document.getElementById("parent-dashboard-view").hidden = true;
  });
})();
