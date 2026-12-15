/**
 * Bundaset Junior School — Admin & Content Management Portal
 */
(function () {
  "use strict";

  const state = {
    cms: null,
    submissions: { admissions: [], contacts: [], newsletter: [] },
    portal: { parents: [], students: [], messages: [] },
    media: [],
    user: null,
    activeTab: "overview",
    inboxTab: "admissions",
    portalTab: "students",
    dirty: false,
    mediaCallback: null,
  };

  const TAB_META = {
    overview: ["Overview", "Live snapshot of Bundaset School content and parent submissions."],
    branding: ["Branding & Theme", "School name, logo, motto, contact details, social links, and Turquoise/Butter palette."],
    hero: ["Hero & Highlights", "Manage homepage hero carousel slides and the 5-card highlights strip."],
    about: ["Welcome & About", "Edit homepage welcome section, stats, and full About Us page content."],
    academics: ["Academics & Calendar", "Manage pillars, Holistic Growth, Academic Wings, and Term Calendar."],
    facilities: ["Facilities", "Edit infrastructure cards, detail pages, and campus care highlights."],
    gallery: ["Gallery", "Upload campus photos, assign categories, and select homepage featured photos."],
    admissions: ["Admissions & Fees", "Update Admissions CTA banner, enrollment steps, fee table, and documents."],
    news: ["News & Events", "Publish school announcements and upcoming events shown on every page."],
    inbox: ["Inbox & Enquiries", "Review admission enquiries, contact messages, and newsletter subscribers."],
    portal: ["Parent Portal", "Manage student profiles, attendance, grades, fees, parent accounts, and teacher messages."],
    security: ["Account & Security", "Change admin password or restore default website content."],
  };

  /* ---------------------------------------------------------
     Helpers
     --------------------------------------------------------- */
  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(message, isError = false) {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = `toast${isError ? " error" : ""}`;
    el.textContent = message;
    stack.appendChild(el);
    window.setTimeout(() => el.remove(), 3600);
  }

  function apiUrl(p) {
    return typeof window.bundasetApiUrl === "function" ? window.bundasetApiUrl(p) : p;
  }

  function mediaUrl(p) {
    return typeof window.bundasetMediaUrl === "function" ? window.bundasetMediaUrl(p) : p;
  }

  function getAdminToken() {
    try { return sessionStorage.getItem("bundaset_admin_token") || ""; } catch { return ""; }
  }

  function setAdminToken(token) {
    try {
      if (token) sessionStorage.setItem("bundaset_admin_token", token);
      else sessionStorage.removeItem("bundaset_admin_token");
    } catch {}
  }

  async function api(url, options = {}) {
    const token = getAdminToken();
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl(url), {
      credentials: "include",
      ...options,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) setAdminToken("");
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function setDirty(isDirty) {
    state.dirty = isDirty;
    const pill = document.getElementById("dirty-indicator");
    if (!pill) return;
    pill.textContent = isDirty ? "Unsaved changes" : "All changes saved";
    pill.classList.toggle("unsaved", isDirty);
  }

  function getByPath(obj, pathStr) {
    return pathStr.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
  }

  function setByPath(obj, pathStr, value) {
    const parts = pathStr.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function updateInboxBadge() {
    const newAdm = (state.submissions.admissions || []).filter((x) => x.status === "New").length;
    const newMsg = (state.submissions.contacts || []).filter((x) => x.status === "New").length;
    const badge = document.getElementById("inbox-badge");
    if (badge) badge.textContent = String(newAdm + newMsg);
  }

  /* ---------------------------------------------------------
     Reusable UI Field Builders
     --------------------------------------------------------- */
  function fieldText(path, label, type = "text", placeholder = "") {
    const val = getByPath(state.cms, path) ?? "";
    return `
      <div class="field">
        <label>${esc(label)}</label>
        <input type="${type}" data-bind="${esc(path)}" value="${esc(val)}" placeholder="${esc(placeholder)}" />
      </div>`;
  }

  function fieldTextarea(path, label) {
    const val = getByPath(state.cms, path) ?? "";
    return `
      <div class="field">
        <label>${esc(label)}</label>
        <textarea data-bind="${esc(path)}">${esc(val)}</textarea>
      </div>`;
  }

  function fieldLines(path, label) {
    const arr = getByPath(state.cms, path) || [];
    return `
      <div class="field">
        <label>${esc(label)} (one item per line)</label>
        <textarea data-bind-lines="${esc(path)}">${esc(arr.join("\n"))}</textarea>
      </div>`;
  }

  function fieldColor(path, label) {
    const val = getByPath(state.cms, path) || "#0B6A7B";
    return `
      <div class="field">
        <label>${esc(label)}</label>
        <div class="color-field">
          <input type="color" data-color-picker="${esc(path)}" value="${esc(val)}" />
          <input type="text" data-bind="${esc(path)}" value="${esc(val)}" />
        </div>
      </div>`;
  }

  function fieldImage(path, label) {
    const val = getByPath(state.cms, path) || "";
    return `
      <div class="field">
        <label>${esc(label)}</label>
        <div class="image-field">
          <img src="${esc(mediaUrl(val))}" alt="${esc(label)}" class="image-thumb" data-preview="${esc(path)}" />
          <div class="image-field-controls">
            <input type="text" data-bind="${esc(path)}" value="${esc(val)}" placeholder="assets/images/..." />
            <div class="image-btn-row">
              <button type="button" class="btn-outline" data-pick-media="${esc(path)}">Choose / Upload Image</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------
     Tab Renderers
     --------------------------------------------------------- */
  function renderOverview() {
    const c = state.cms;
    const s = state.submissions;
    const p = state.portal || { parents: [], students: [], messages: [] };
    const admissions = s.admissions || [];
    const contacts = s.contacts || [];
    const newsletter = s.newsletter || [];
    const newEnquiries = admissions.filter((x) => x.status === "New").length;
    const newContacts = contacts.filter((x) => x.status === "New").length;
    const publishedNews = (c.news || []).filter((n) => n.published).length;
    const galleryCount = ((c.gallery && c.gallery.items) || []).length;
    const slideCount = (c.heroSlides || []).length;
    const wingCount = ((c.academics && c.academics.wings) || []).length;
    const facilityCount = ((c.facilities && c.facilities.items) || []).length;
    const studentCount = (p.students || []).length;
    const parentCount = (p.parents || []).length;

    const recentActivity = [
      ...admissions.map((item) => ({
        type: "Admission",
        name: item.parentName || item.studentName || "Parent Enquiry",
        detail: `${item.grade || "Junior School"} — ${item.status || "New"}`,
        date: item.createdAt || "",
      })),
      ...contacts.map((item) => ({
        type: "Contact",
        name: item.name || "Website Visitor",
        detail: item.subject || item.message || "General enquiry",
        date: item.createdAt || "",
      })),
    ]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 4);

    const activityHtml = recentActivity.length
      ? `<div class="activity-list">${recentActivity
          .map(
            (item) => `
            <div class="activity-row">
              <span class="activity-pill ${item.type === "Admission" ? "pill-butter" : "pill-turq"}">${esc(item.type)}</span>
              <div class="activity-body">
                <strong>${esc(item.name)}</strong>
                <span>${esc(item.detail)}</span>
              </div>
              <button type="button" class="btn-ghost-sm" data-jump-tab="inbox">View →</button>
            </div>`
          )
          .join("")}</div>`
      : `<div class="empty-state-box">
          <div class="empty-state-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
          </div>
          <h4>Inbox is all caught up</h4>
          <p>New admission enquiries and parent contact messages from the live website will appear here automatically.</p>
          <button type="button" class="btn-outline" data-jump-tab="inbox">Open Submissions Inbox →</button>
        </div>`;

    return `
      <section class="overview-hero">
        <div class="overview-hero-main">
          <img src="${esc(mediaUrl(c.site.logo || "assets/images/bundaset-logo.png"))}" alt="${esc(c.site.fullName)}" class="overview-hero-crest" />
          <div class="overview-hero-text">
            <span class="overview-eyebrow">CMS Workspace — 7 Live Pages Synced</span>
            <h3>${esc(c.site.fullName)}</h3>
            <p>${esc(c.site.motto)} — Manage branding, homepage sections, gallery photos, parent records, and enquiries from one place.</p>
          </div>
        </div>
        <div class="overview-hero-actions">
          <a href="index.html" target="_blank" rel="noopener" class="btn-butter">Open Live Website ↗</a>
          <button type="button" class="btn-hero-ghost" data-jump-tab="inbox">Review Inbox (${newEnquiries + newContacts})</button>
        </div>
      </section>

      <div class="grid-4">
        <div class="kpi-card highlight">
          <div class="kpi-top">
            <div class="kpi-label">Admission Enquiries</div>
            <span class="kpi-icon kpi-icon-butter">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg>
            </span>
          </div>
          <div class="kpi-value">${admissions.length}</div>
          <div class="kpi-sub">${newEnquiries} new awaiting review</div>
        </div>
        <div class="kpi-card highlight">
          <div class="kpi-top">
            <div class="kpi-label">Contact Messages</div>
            <span class="kpi-icon kpi-icon-butter">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </span>
          </div>
          <div class="kpi-value">${contacts.length}</div>
          <div class="kpi-sub">${newContacts} unread messages</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <div class="kpi-label">Newsletter Subscribers</div>
            <span class="kpi-icon kpi-icon-turq">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            </span>
          </div>
          <div class="kpi-value">${newsletter.length}</div>
          <div class="kpi-sub">Active parent mailing list</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <div class="kpi-label">Gallery &amp; News</div>
            <span class="kpi-icon kpi-icon-turq">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>
            </span>
          </div>
          <div class="kpi-value">${galleryCount} / ${publishedNews}</div>
          <div class="kpi-sub">Photos / published notices</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <span class="panel-eyebrow">Content Modules</span>
            <h3>Website Content Coverage</h3>
            <p>Jump directly into any section below — changes publish instantly across all 7 public pages.</p>
          </div>
          <button type="button" class="btn-outline" data-jump-tab="branding">Theme &amp; Identity →</button>
        </div>
        <div class="module-grid">
          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z"/></svg>
              </span>
              <span class="module-pill">Live Theme</span>
            </div>
            <h4>Branding &amp; Theme</h4>
            <p><strong>${esc(c.site.fullName)}</strong> — Edit crest logo, motto, contact bar, and Turquoise &amp; Butter color tokens.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="branding">Edit Branding →</button>
            </div>
          </article>

          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/></svg>
              </span>
              <span class="module-pill">${slideCount} Slides</span>
            </div>
            <h4>Hero &amp; Highlights</h4>
            <p>Update homepage carousel banners, call-to-action buttons, and the 5-card school highlights strip.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="hero">Manage Hero →</button>
            </div>
          </article>

          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
              </span>
              <span class="module-pill">${wingCount} Wings</span>
            </div>
            <h4>Academics &amp; Calendar</h4>
            <p>Configure Early Years and Primary wings, curriculum pillars, and term dates on the school calendar.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="academics">Edit Academics →</button>
            </div>
          </article>

          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>
              </span>
              <span class="module-pill">${facilityCount} Facilities / ${galleryCount} Photos</span>
            </div>
            <h4>Facilities &amp; Gallery</h4>
            <p>Manage campus infrastructure showcases, gallery categories, and student life photography.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="gallery">Open Gallery →</button>
            </div>
          </article>

          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M10 6h8M10 10h8M10 14h4"/></svg>
              </span>
              <span class="module-pill">${publishedNews} Published</span>
            </div>
            <h4>Admissions &amp; News</h4>
            <p>Publish school announcements, open-morning events, fee schedules, and admission steps.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="news">Manage News →</button>
            </div>
          </article>

          <article class="module-card">
            <div class="module-card-top">
              <span class="module-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              </span>
              <span class="module-pill">${parentCount} Parents / ${studentCount} Pupils</span>
            </div>
            <h4>Parent Portal &amp; Inbox</h4>
            <p>Manage parent accounts, attendance, grades, fee balances, and incoming website enquiries.</p>
            <div class="module-card-foot">
              <button type="button" class="module-link" data-jump-tab="portal">Manage Portal →</button>
            </div>
          </article>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-header">
            <div>
              <span class="panel-eyebrow">Parent Submissions</span>
              <h3>Recent Activity</h3>
              <p>Latest enquiries and contact messages from the public site.</p>
            </div>
            <button type="button" class="btn-outline" data-jump-tab="inbox">All Submissions →</button>
          </div>
          ${activityHtml}
        </div>

        <div class="panel">
          <div class="panel-header">
            <div>
              <span class="panel-eyebrow">Live Health</span>
              <h3>Publishing Readiness</h3>
              <p>Quick status check of core website and portal data.</p>
            </div>
            <button type="button" class="btn-outline" data-jump-tab="security">Security →</button>
          </div>
          <div class="readiness-list">
            <div class="readiness-item">
              <div>
                <strong>School Identity &amp; Crest</strong>
                <span>${esc(c.site.fullName)}</span>
              </div>
              <span class="status-chip chip-ok">Active</span>
            </div>
            <div class="readiness-item">
              <div>
                <strong>Homepage Carousel &amp; Highlights</strong>
                <span>${slideCount} slides configured</span>
              </div>
              <span class="status-chip chip-ok">Ready</span>
            </div>
            <div class="readiness-item">
              <div>
                <strong>Gallery &amp; News Feed</strong>
                <span>${galleryCount} photos, ${publishedNews} published notices</span>
              </div>
              <span class="status-chip chip-ok">Live</span>
            </div>
            <div class="readiness-item">
              <div>
                <strong>Parent Portal Records</strong>
                <span>${parentCount} parent accounts, ${studentCount} student profiles</span>
              </div>
              <span class="status-chip chip-ok">Connected</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderBranding() {
    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>School Identity &amp; Logo</h3><p>Updates the navbar, footer, page titles, and school motto across all 7 pages.</p></div>
        </div>
        <div class="grid-2">
          ${fieldText("site.name", "Header Brand Name")}
          ${fieldText("site.subtitle", "Header Subtitle")}
          ${fieldText("site.fullName", "Full School Name")}
          ${fieldText("site.motto", "School Motto")}
        </div>
        <div style="margin-top:16px;">${fieldImage("site.logo", "School Crest / Logo")}</div>
        <div class="grid-2" style="margin-top:16px;">
          ${fieldTextarea("site.footerTagline", "Footer Brand Tagline")}
          ${fieldText("site.copyright", "Footer Copyright Text")}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>Contact Details &amp; Social Links</h3><p>Updates the top bar, Contact Us page, and footer across every page.</p></div>
        </div>
        <div class="grid-2">
          ${fieldText("site.phone", "Phone Number")}
          ${fieldText("site.email", "Email Address", "email")}
          ${fieldText("site.addressShort", "Top Bar Short Address")}
          ${fieldText("site.officeHours", "Footer Office Hours")}
        </div>
        <div class="grid-2" style="margin-top:16px;">
          ${fieldTextarea("site.addressFull", "Full Campus Address (Contact Page)")}
          ${fieldTextarea("site.contactHoursDetail", "Detailed Office Hours (Contact Page)")}
        </div>
        <div style="margin-top:16px;">${fieldTextarea("site.mapNote", "Campus Map Notice / Placeholder Text")}</div>
        <div class="grid-4" style="margin-top:16px;">
          ${fieldText("site.socials.facebook", "Facebook URL")}
          ${fieldText("site.socials.youtube", "YouTube URL")}
          ${fieldText("site.socials.instagram", "Instagram URL")}
          ${fieldText("site.socials.linkedin", "LinkedIn URL")}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>Turquoise Blue &amp; Butter Theme Colors</h3><p>Live CSS theme tokens applied across all public pages.</p></div>
          <button type="button" class="btn-outline" id="reset-theme-btn">Restore Default Turquoise &amp; Butter</button>
        </div>
        <div class="grid-3">
          ${fieldColor("site.theme.primaryDark", "Deep Turquoise (Footer Bottom)")}
          ${fieldColor("site.theme.primary", "Primary Turquoise (Header/Footer/Banners)")}
          ${fieldColor("site.theme.primaryMid", "Mid Turquoise (Gradients)")}
          ${fieldColor("site.theme.primaryAccent", "Turquoise Accent (Icons/Links)")}
          ${fieldColor("site.theme.primarySoft", "Soft Turquoise Tint")}
          ${fieldColor("site.theme.tintedBg", "Alternating Section Background")}
          ${fieldColor("site.theme.butter", "Butter Primary (Buttons/Highlights)")}
          ${fieldColor("site.theme.butterHover", "Butter Hover")}
          ${fieldColor("site.theme.butterText", "Text Color on Butter")}
        </div>
      </div>`;
  }

  function renderHero() {
    const slidesHtml = state.cms.heroSlides
      .map(
        (slide, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">Slide ${idx + 1}</span>
          <div class="sub-card-actions">
            <button type="button" class="btn-outline" data-move-array="heroSlides" data-index="${idx}" data-dir="-1">↑</button>
            <button type="button" class="btn-outline" data-move-array="heroSlides" data-index="${idx}" data-dir="1">↓</button>
            <button type="button" class="btn-danger" data-del-array="heroSlides" data-index="${idx}">Delete</button>
          </div>
        </div>
        ${fieldImage(`heroSlides.${idx}.image`, "Slide Background Photo")}
        <div class="grid-3">
          ${fieldText(`heroSlides.${idx}.titlePrefix`, "Headline Line 1")}
          ${fieldText(`heroSlides.${idx}.titleHighlightPrefix`, "Line 2 Prefix")}
          ${fieldText(`heroSlides.${idx}.titleHighlight`, "Butter Highlight Word")}
        </div>
        ${fieldTextarea(`heroSlides.${idx}.subtitle`, "Slide Subtitle")}
        <div class="grid-3">
          ${fieldText(`heroSlides.${idx}.primaryCtaText`, "Primary Button Label")}
          ${fieldText(`heroSlides.${idx}.secondaryCtaText`, "Secondary Button Label")}
          ${fieldText(`heroSlides.${idx}.secondaryCtaHref`, "Secondary Button Link")}
        </div>
      </div>`
      )
      .join("");

    const highlightsHtml = state.cms.highlights
      .map(
        (item, idx) => `
      <div class="sub-card">
        <div class="sub-card-title">Highlight #${idx + 1}</div>
        <div class="grid-2">
          ${fieldText(`highlights.${idx}.title`, "Title")}
          ${fieldText(`highlights.${idx}.description`, "Short Description")}
        </div>
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Homepage Hero Carousel</h3><p>Slides shown at the top of index.html.</p></div>
          <button type="button" class="btn-turquoise" id="add-hero-slide">+ Add Slide</button>
        </div>
        <div class="item-stack">${slidesHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>5-Card Floating Feature Strip</h3><p>Horizontal strip directly beneath the hero banner.</p></div>
        </div>
        <div class="item-stack">${highlightsHtml}</div>
      </div>`;
  }

  function renderAbout() {
    const statsHtml = state.cms.homeWelcome.stats
      .map(
        (_, idx) => `
      <div class="sub-card">
        <div class="sub-card-title">Stat #${idx + 1}</div>
        <div class="grid-2">
          ${fieldText(`homeWelcome.stats.${idx}.value`, "Stat Value")}
          ${fieldText(`homeWelcome.stats.${idx}.label`, "Stat Label")}
        </div>
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Homepage Welcome Section</h3><p>Introduces Bundaset School and key junior-school stats.</p></div>
        </div>
        <div class="grid-2">
          ${fieldText("homeWelcome.eyebrow", "Eyebrow Label")}
          ${fieldText("homeWelcome.title", "Heading")}
        </div>
        <div style="margin-top:14px;">${fieldTextarea("homeWelcome.description", "Welcome Description")}</div>
        <div style="margin-top:14px;">${fieldImage("homeWelcome.image", "Welcome Campus Photo")}</div>
        <div class="grid-2" style="margin-top:16px;">${statsHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>About Us Page (about.html)</h3><p>Story, motto callout, Mission/Vision/Values, and Leadership Message.</p></div>
        </div>
        <div class="grid-2">
          ${fieldText("aboutPage.bannerTitle", "Page Banner Title")}
          ${fieldText("aboutPage.bannerSubtitle", "Page Banner Subtitle")}
          ${fieldText("aboutPage.storyEyebrow", "Story Eyebrow")}
          ${fieldText("aboutPage.storyTitle", "Story Heading")}
        </div>
        <div style="margin-top:14px;">${fieldText("aboutPage.storyQuote", "Motto Quote Banner")}</div>
        <div class="grid-2" style="margin-top:14px;">
          ${fieldTextarea("aboutPage.storyParagraph1", "Story Paragraph 1")}
          ${fieldTextarea("aboutPage.storyParagraph2", "Story Paragraph 2")}
        </div>
        <div style="margin-top:14px;">${fieldLines("aboutPage.storyChecklist", "Story Checklist Bullets")}</div>
        <div style="margin-top:14px;">${fieldImage("aboutPage.storyImage", "About Story Photo")}</div>
        <div class="grid-3" style="margin-top:16px;">
          ${fieldTextarea("aboutPage.mission", "Our Mission")}
          ${fieldTextarea("aboutPage.vision", "Our Vision")}
          ${fieldTextarea("aboutPage.values", "Core Values")}
        </div>
        <div class="grid-2" style="margin-top:16px;">
          ${fieldText("aboutPage.leadershipTitle", "Leadership Heading")}
          ${fieldImage("aboutPage.leadershipImage", "Leadership Photo")}
        </div>
        <div class="grid-2" style="margin-top:14px;">
          ${fieldTextarea("aboutPage.leadershipQuote", "Leadership Quote")}
          ${fieldTextarea("aboutPage.leadershipBody", "Leadership Closing Paragraph")}
        </div>
      </div>`;
  }

  function renderAcademics() {
    const pillarsHtml = state.cms.academics.pillars
      .map(
        (_, idx) => `
      <div class="sub-card">
        <div class="sub-card-title">Homepage Card #${idx + 1}</div>
        ${fieldText(`academics.pillars.${idx}.title`, "Card Title")}
        ${fieldTextarea(`academics.pillars.${idx}.description`, "Card Description")}
      </div>`
      )
      .join("");

    const wingsHtml = state.cms.academics.wings
      .map(
        (wing, idx) => `
      <div class="sub-card">
        <div class="sub-card-title">${esc(wing.title)}</div>
        <div class="grid-2">
          ${fieldText(`academics.wings.${idx}.eyebrow`, "Age Group Eyebrow")}
          ${fieldText(`academics.wings.${idx}.title`, "Wing Title")}
        </div>
        ${fieldTextarea(`academics.wings.${idx}.description`, "Wing Description")}
        ${fieldImage(`academics.wings.${idx}.image`, "Wing Photo")}
        ${fieldLines(`academics.wings.${idx}.bullets`, "Key Highlights")}
      </div>`
      )
      .join("");

    const calHtml = state.cms.academics.calendar
      .map(
        (_, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">Term Row #${idx + 1}</span>
          <button type="button" class="btn-danger" data-del-array="academics.calendar" data-index="${idx}">Delete</button>
        </div>
        <div class="grid-3">
          ${fieldText(`academics.calendar.${idx}.term`, "Term Name")}
          ${fieldText(`academics.calendar.${idx}.dates`, "Date Range")}
          ${fieldText(`academics.calendar.${idx}.milestones`, "Key Milestones")}
        </div>
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Homepage Academics &amp; Holistic Growth</h3><p>Controls the 4 cards and circular collage on index.html.</p></div>
        </div>
        <div class="grid-2">
          ${fieldText("academics.homeEyebrow", "Section Eyebrow")}
          ${fieldText("academics.homeTitle", "Section Heading")}
        </div>
        <div class="grid-2" style="margin-top:16px;">${pillarsHtml}</div>
        <div class="grid-2" style="margin-top:16px;">
          ${fieldText("academics.holisticTitle", "Holistic Card Title")}
          ${fieldText("academics.holisticSubtitle", "Holistic Card Subtitle")}
        </div>
        <div style="margin-top:14px;">${fieldImage("academics.holisticImage", "Holistic Growth Circle Photo")}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>Academics Page Wings (academics.html)</h3><p>Early Years, Kindergarten, and Primary School sections.</p></div>
        </div>
        <div class="grid-2" style="margin-bottom:16px;">
          ${fieldText("academics.pageBannerTitle", "Page Banner Title")}
          ${fieldText("academics.pageBannerSubtitle", "Page Banner Subtitle")}
        </div>
        <div class="item-stack">${wingsHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>School Term Calendar</h3><p>Displayed on academics.html#calendar.</p></div>
          <button type="button" class="btn-turquoise" id="add-calendar-row">+ Add Term</button>
        </div>
        <div class="item-stack">${calHtml}</div>
      </div>`;
  }

  function renderFacilities() {
    const itemsHtml = state.cms.facilities.items
      .map(
        (item, idx) => `
      <div class="sub-card">
        <div class="sub-card-title">${esc(item.title)}</div>
        <div class="grid-3">
          ${fieldText(`facilities.items.${idx}.eyebrow`, "Eyebrow")}
          ${fieldText(`facilities.items.${idx}.title`, "Card Title (Home)")}
          ${fieldText(`facilities.items.${idx}.detailTitle`, "Detail Heading (Facilities Page)")}
        </div>
        <div class="grid-2">
          ${fieldTextarea(`facilities.items.${idx}.shortDesc`, "Short Card Summary (Home)")}
          ${fieldTextarea(`facilities.items.${idx}.detailDesc`, "Full Description (Facilities Page)")}
        </div>
        ${fieldImage(`facilities.items.${idx}.image`, "Facility Photo")}
        ${fieldLines(`facilities.items.${idx}.bullets`, "Facility Highlights")}
      </div>`
      )
      .join("");

    const careHtml = state.cms.facilities.campusCare
      .map(
        (_, idx) => `
      <div class="sub-card">
        ${fieldText(`facilities.campusCare.${idx}.title`, `Care Card #${idx + 1} Title`)}
        ${fieldTextarea(`facilities.campusCare.${idx}.description`, "Description")}
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Campus Facilities &amp; Infrastructure</h3><p>Syncs with the 4 cards on index.html and full sections on facilities.html.</p></div>
        </div>
        <div class="grid-2" style="margin-bottom:16px;">
          ${fieldText("facilities.homeTitle", "Home Section Heading")}
          ${fieldText("facilities.pageBannerTitle", "Facilities Page Banner Title")}
        </div>
        <div class="item-stack">${itemsHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header"><div><h3>Safety, Health &amp; Outdoor Play Cards</h3></div></div>
        <div class="grid-3">${careHtml}</div>
      </div>`;
  }

  function renderGallery() {
    if (!Array.isArray(state.cms.gallery.categories)) {
      state.cms.gallery.categories = [
        { id: "learning", label: "Classrooms & STEM" },
        { id: "campus", label: "Campus & Play" },
        { id: "sports", label: "Sports & Martial Arts" },
        { id: "arts", label: "Reading & Arts" },
      ];
    }
    const categories = state.cms.gallery.categories;

    const categoriesHtml = categories
      .map(
        (cat, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">Category #${idx + 1}</span>
          <button type="button" class="btn-danger" data-del-gallery-cat="${idx}">Delete</button>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Category Display Name</label>
            <input type="text" data-gallery-cat-label="${idx}" value="${esc(cat.label)}" placeholder="e.g. Classrooms & STEM" />
          </div>
          <div class="field">
            <label>Filter Slug / ID</label>
            <input type="text" data-gallery-cat-id="${idx}" value="${esc(cat.id)}" placeholder="e.g. learning" />
          </div>
        </div>
      </div>`
      )
      .join("");

    const itemsHtml = state.cms.gallery.items
      .map(
        (item, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">Photo #${idx + 1}</span>
          <div class="sub-card-actions">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--turq-dark);">
              <input type="checkbox" data-bind-check="gallery.items.${idx}.featured" ${item.featured ? "checked" : ""} />
              Featured on Homepage
            </label>
            <button type="button" class="btn-danger" data-del-array="gallery.items" data-index="${idx}">Delete</button>
          </div>
        </div>
        ${fieldImage(`gallery.items.${idx}.image`, "Gallery Image")}
        <div class="grid-3">
          ${fieldText(`gallery.items.${idx}.caption`, "Photo Caption")}
          <div class="field">
            <label>Filter Category</label>
            <select data-bind="gallery.items.${idx}.category" data-sync-cat-label="gallery.items.${idx}.categoryLabel">
              ${categories
                .map(
                  (cat) =>
                    `<option value="${esc(cat.id)}" ${item.category === cat.id ? "selected" : ""}>${esc(cat.label)}</option>`
                )
                .join("")}
            </select>
          </div>
          ${fieldText(`gallery.items.${idx}.categoryLabel`, "Category Display Tag")}
        </div>
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Gallery Filter Categories</h3><p>Add, rename, or remove the filter tabs shown on gallery.html.</p></div>
          <button type="button" class="btn-turquoise" id="add-gallery-cat">+ Add Category</button>
        </div>
        <div style="margin-bottom:16px;">${fieldText("gallery.allLabel", "\"All\" Filter Button Label")}</div>
        <div class="grid-2">${categoriesHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>Student Life &amp; Campus Gallery</h3><p>First 5 featured photos appear on index.html; all photos appear on gallery.html.</p></div>
          <button type="button" class="btn-turquoise" id="add-gallery-item">+ Add Gallery Photo</button>
        </div>
        <div class="grid-2" style="margin-bottom:16px;">
          ${fieldText("gallery.homeTitle", "Homepage Gallery Heading")}
          ${fieldText("gallery.pageBannerSubtitle", "Gallery Page Subtitle")}
        </div>
        <div class="item-stack">${itemsHtml}</div>
      </div>`;
  }

  function renderAdmissions() {
    const stepsHtml = state.cms.admissions.steps
      .map(
        (_, idx) => `
      <div class="sub-card">
        <div class="grid-3">
          ${fieldText(`admissions.steps.${idx}.num`, "Step #")}
          ${fieldText(`admissions.steps.${idx}.title`, "Step Title")}
          ${fieldText(`admissions.steps.${idx}.description`, "Step Description")}
        </div>
      </div>`
      )
      .join("");

    const feesHtml = state.cms.admissions.feeRows
      .map(
        (_, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">Program Row #${idx + 1}</span>
          <button type="button" class="btn-danger" data-del-array="admissions.feeRows" data-index="${idx}">Delete</button>
        </div>
        <div class="grid-4">
          ${fieldText(`admissions.feeRows.${idx}.program`, "Class / Program")}
          ${fieldText(`admissions.feeRows.${idx}.age`, "Age Eligibility")}
          ${fieldText(`admissions.feeRows.${idx}.ratio`, "Class Ratio")}
          ${fieldText(`admissions.feeRows.${idx}.fee`, "Term Tuition")}
        </div>
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header"><div><h3>Admissions CTA Banner (Shown Across Pages)</h3></div></div>
        <div class="grid-4">
          ${fieldText("admissions.ctaTitleLine1", "Banner Line 1")}
          ${fieldText("admissions.ctaTitleLine2", "Banner Line 2")}
          ${fieldText("admissions.ctaSubtitle", "Center Subtext")}
          ${fieldText("admissions.ctaButtonText", "Button Label")}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><div><h3>4-Step Enrollment Process</h3></div></div>
        <div class="item-stack">${stepsHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3>Class Eligibility &amp; Fee Structure</h3><p>Displayed on admissions.html#fees.</p></div>
          <button type="button" class="btn-turquoise" id="add-fee-row">+ Add Program Row</button>
        </div>
        <div class="item-stack">${feesHtml}</div>
        <div style="margin-top:16px;">${fieldLines("admissions.documents", "Required Admission Documents")}</div>
      </div>`;
  }

  function renderNews() {
    const newsHtml = (state.cms.news || [])
      .map(
        (item, idx) => `
      <div class="sub-card">
        <div class="sub-card-head">
          <span class="sub-card-title">${esc(item.title || `Item #${idx + 1}`)}</span>
          <div class="sub-card-actions">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;">
              <input type="checkbox" data-bind-check="news.${idx}.published" ${item.published ? "checked" : ""} />
              Published
            </label>
            <button type="button" class="btn-danger" data-del-array="news" data-index="${idx}">Delete</button>
          </div>
        </div>
        <div class="grid-3">
          ${fieldText(`news.${idx}.title`, "Headline")}
          ${fieldText(`news.${idx}.date`, "Date", "date")}
          ${fieldText(`news.${idx}.category`, "Category (e.g. Event, Admissions)")}
        </div>
        ${fieldTextarea(`news.${idx}.summary`, "Summary")}
      </div>`
      )
      .join("");

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>News &amp; Upcoming Events</h3><p>Published items appear dynamically when visitors click News &amp; Events on any page.</p></div>
          <button type="button" class="btn-turquoise" id="add-news-item">+ Add Announcement</button>
        </div>
        <div class="item-stack">${newsHtml || `<p class="muted-note">No announcements yet.</p>`}</div>
      </div>`;
  }

  function renderInbox() {
    const tab = state.inboxTab;
    const adm = state.submissions.admissions || [];
    const con = state.submissions.contacts || [];
    const nws = state.submissions.newsletter || [];

    let tableHtml = "";
    if (tab === "admissions") {
      tableHtml = adm.length
        ? `<table class="admin-table">
            <thead><tr><th>Date</th><th>Parent / Child</th><th>Class</th><th>Contact</th><th>Status &amp; Notes</th><th>Actions</th></tr></thead>
            <tbody>
              ${adm
                .map(
                  (r) => `<tr>
                    <td>${esc(new Date(r.createdAt).toLocaleDateString())}</td>
                    <td><strong>${esc(r.parentName)}</strong>${r.childName ? `<br/><small>Child: ${esc(r.childName)}</small>` : ""}${r.message ? `<br/><small style="color:var(--muted)">"${esc(r.message)}"</small>` : ""}</td>
                    <td>${esc(r.grade)}</td>
                    <td>${esc(r.phone)}<br/><small>${esc(r.email)}</small></td>
                    <td>
                      <select class="status-select" data-sub-status="admissions" data-id="${esc(r.id)}">
                        ${["New", "Contacted", "Tour Scheduled", "Enrolled", "Archived"]
                          .map((st) => `<option ${r.status === st ? "selected" : ""}>${st}</option>`)
                          .join("")}
                      </select>
                      <input type="text" placeholder="Admin note..." value="${esc(r.notes || "")}" data-sub-note="admissions" data-id="${esc(r.id)}" style="margin-top:6px;width:100%;padding:5px 8px;border:1px solid #CBD5E1;border-radius:5px;font-size:12px;" />
                    </td>
                    <td><button type="button" class="btn-danger" data-del-sub="admissions" data-id="${esc(r.id)}">Delete</button></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`
        : `<p style="padding:20px;" class="muted-note">No admission enquiries yet. Enquiries submitted on index.html or admissions.html will appear here.</p>`;
    } else if (tab === "contacts") {
      tableHtml = con.length
        ? `<table class="admin-table">
            <thead><tr><th>Date</th><th>Sender</th><th>Subject &amp; Message</th><th>Status &amp; Notes</th><th>Actions</th></tr></thead>
            <tbody>
              ${con
                .map(
                  (r) => `<tr>
                    <td>${esc(new Date(r.createdAt).toLocaleDateString())}</td>
                    <td><strong>${esc(r.name)}</strong><br/><small>${esc(r.phone)}</small><br/><small>${esc(r.email)}</small></td>
                    <td><strong>${esc(r.subject || "General")}</strong><br/><span>${esc(r.message)}</span></td>
                    <td>
                      <select class="status-select" data-sub-status="contacts" data-id="${esc(r.id)}">
                        ${["New", "Replied", "Resolved", "Archived"]
                          .map((st) => `<option ${r.status === st ? "selected" : ""}>${st}</option>`)
                          .join("")}
                      </select>
                      <input type="text" placeholder="Admin note..." value="${esc(r.notes || "")}" data-sub-note="contacts" data-id="${esc(r.id)}" style="margin-top:6px;width:100%;padding:5px 8px;border:1px solid #CBD5E1;border-radius:5px;font-size:12px;" />
                    </td>
                    <td><button type="button" class="btn-danger" data-del-sub="contacts" data-id="${esc(r.id)}">Delete</button></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`
        : `<p style="padding:20px;" class="muted-note">No contact messages yet.</p>`;
    } else {
      tableHtml = nws.length
        ? `<table class="admin-table">
            <thead><tr><th>Subscribed Date</th><th>Email Address</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${nws
                .map(
                  (r) => `<tr>
                    <td>${esc(new Date(r.createdAt).toLocaleDateString())}</td>
                    <td><strong>${esc(r.email)}</strong></td>
                    <td>${esc(r.status || "Active")}</td>
                    <td><button type="button" class="btn-danger" data-del-sub="newsletter" data-id="${esc(r.id)}">Remove</button></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`
        : `<p style="padding:20px;" class="muted-note">No newsletter subscribers yet.</p>`;
    }

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Parent Submissions &amp; Leads</h3><p>Connected directly to the Admission Modal, Admissions Page, Contact Page, and Footer Newsletter.</p></div>
          <button type="button" class="btn-outline" id="export-csv-btn">Export CSV ↓</button>
        </div>

        <div class="subtabs">
          <button type="button" class="subtab-btn ${tab === "admissions" ? "active" : ""}" data-inbox-tab="admissions">Admission Enquiries (${adm.length})</button>
          <button type="button" class="subtab-btn ${tab === "contacts" ? "active" : ""}" data-inbox-tab="contacts">Contact Messages (${con.length})</button>
          <button type="button" class="subtab-btn ${tab === "newsletter" ? "active" : ""}" data-inbox-tab="newsletter">Newsletter (${nws.length})</button>
        </div>

        <div class="admin-table-wrap">${tableHtml}</div>
      </div>`;
  }

  function renderPortal() {
    const p = state.portal || { parents: [], students: [], messages: [] };
    const tab = state.portalTab || "students";

    let bodyHtml = "";
    if (tab === "students") {
      const cards = (p.students || [])
        .map(
          (st) => `
        <div class="sub-card">
          <div class="sub-card-head">
            <span class="sub-card-title">${esc(st.studentId)} — ${esc(st.fullName)}</span>
            <button type="button" class="btn-danger" data-del-student="${esc(st.studentId)}">Delete Student</button>
          </div>
          <div class="grid-4">
            <div class="field"><label>Full Name</label><input type="text" data-st-field="${esc(st.studentId)}:fullName" value="${esc(st.fullName)}" /></div>
            <div class="field"><label>Class / Grade</label><input type="text" data-st-field="${esc(st.studentId)}:grade" value="${esc(st.grade)}" /></div>
            <div class="field"><label>Class Teacher</label><input type="text" data-st-field="${esc(st.studentId)}:classTeacher" value="${esc(st.classTeacher)}" /></div>
            <div class="field"><label>Term</label><input type="text" data-st-field="${esc(st.studentId)}:term" value="${esc(st.term)}" /></div>
          </div>
          <div class="grid-4">
            <div class="field"><label>Days Present</label><input type="text" data-st-field="${esc(st.studentId)}:presentDays" value="${esc(st.attendanceSummary?.presentDays ?? 0)}" /></div>
            <div class="field"><label>Total School Days</label><input type="text" data-st-field="${esc(st.studentId)}:totalDays" value="${esc(st.attendanceSummary?.totalDays ?? 0)}" /></div>
            <div class="field"><label>Fee Balance</label><input type="text" data-st-field="${esc(st.studentId)}:balance" value="${esc(st.fees?.balance || "$0.00")}" /></div>
            <div class="field"><label>Fee Status</label><input type="text" data-st-field="${esc(st.studentId)}:feeStatus" value="${esc(st.fees?.status || "Paid in Full")}" /></div>
          </div>
          <div class="field"><label>Teacher Report Card Remark</label><textarea data-st-field="${esc(st.studentId)}:teacherComment">${esc(st.reportCard?.teacherComment || "")}</textarea></div>
          <div><button type="button" class="btn-turquoise" data-save-student="${esc(st.studentId)}">Save Student Record</button></div>
        </div>`
        )
        .join("");

      bodyHtml = `
        <div class="sub-card" style="margin-bottom:16px;background:var(--butter-soft);">
          <div class="sub-card-title">Add New Student</div>
          <form id="add-student-form" class="grid-4">
            <div class="field"><label>Student ID</label><input type="text" id="new-st-id" placeholder="e.g. BDS-2026-0103" required /></div>
            <div class="field"><label>Full Name</label><input type="text" id="new-st-name" placeholder="Student name" required /></div>
            <div class="field"><label>Grade</label><input type="text" id="new-st-grade" placeholder="e.g. Nursery" required /></div>
            <div class="field"><label>Class Teacher</label><input type="text" id="new-st-teacher" placeholder="Teacher name" required /></div>
            <div style="grid-column:1/-1;"><button type="submit" class="btn-butter">+ Create Student Profile</button></div>
          </form>
        </div>
        <div class="item-stack">${cards}</div>`;
    } else if (tab === "parents") {
      const pCards = (p.parents || [])
        .map(
          (par) => `
        <div class="sub-card">
          <div class="sub-card-head">
            <span class="sub-card-title">${esc(par.parentName)} (${esc(par.email)})</span>
            <button type="button" class="btn-danger" data-del-parent="${esc(par.id)}">Delete Parent</button>
          </div>
          <div class="grid-4">
            <div class="field"><label>Guardian Name</label><input type="text" data-par-field="${esc(par.id)}:parentName" value="${esc(par.parentName)}" /></div>
            <div class="field"><label>Email</label><input type="email" data-par-field="${esc(par.id)}:email" value="${esc(par.email)}" /></div>
            <div class="field"><label>Phone</label><input type="text" data-par-field="${esc(par.id)}:phone" value="${esc(par.phone || "")}" /></div>
            <div class="field"><label>Linked Student IDs (comma separated)</label><input type="text" data-par-field="${esc(par.id)}:childrenIds" value="${esc((par.childrenIds || []).join(", "))}" /></div>
          </div>
          <div class="grid-2">
            <div class="field"><label>Reset Password (optional, min 8 chars)</label><input type="password" data-par-field="${esc(par.id)}:password" placeholder="Leave blank to keep existing" /></div>
            <div style="display:flex;align-items:flex-end;"><button type="button" class="btn-turquoise" data-save-parent="${esc(par.id)}">Save Parent Account</button></div>
          </div>
        </div>`
        )
        .join("");

      bodyHtml = `
        <div class="sub-card" style="margin-bottom:16px;background:var(--butter-soft);">
          <div class="sub-card-title">Create Parent / Guardian Account</div>
          <form id="add-parent-form" class="grid-4">
            <div class="field"><label>Parent Name</label><input type="text" id="new-par-name" placeholder="Guardian name" required /></div>
            <div class="field"><label>Email</label><input type="email" id="new-par-email" placeholder="parent@example.com" required /></div>
            <div class="field"><label>Student IDs (comma-separated)</label><input type="text" id="new-par-kids" placeholder="BDS-2026-0101" /></div>
            <div class="field"><label>Initial Password</label><input type="password" id="new-par-pw" placeholder="Min 8 characters" minlength="8" required /></div>
            <div style="grid-column:1/-1;"><button type="submit" class="btn-butter">+ Create Parent Account</button></div>
          </form>
        </div>
        <div class="item-stack">${pCards}</div>`;
    } else {
      bodyHtml = (p.messages || []).length
        ? `<div class="item-stack">${p.messages
            .map(
              (m) => `
          <div class="sub-card">
            <div class="sub-card-head">
              <span class="sub-card-title">${esc(m.subject)} — ${esc(m.parentName)} (${esc(m.studentName)})</span>
              <span class="muted-note">${esc(m.status)} &bull; ${esc(new Date(m.createdAt).toLocaleDateString())}</span>
            </div>
            <p style="color:var(--ink);font-size:13.5px;"><strong>To ${esc(m.recipient)}:</strong> ${esc(m.message)}</p>
            <div class="field">
              <label>School / Teacher Reply</label>
              <textarea data-pmsg-reply="${esc(m.id)}" placeholder="Write a reply visible inside the Parent Portal...">${esc(m.reply || "")}</textarea>
            </div>
            <div><button type="button" class="btn-turquoise" data-send-preply="${esc(m.id)}">Save &amp; Send Reply</button></div>
          </div>`
            )
            .join("")}</div>`
        : `<p class="muted-note">No parent notes or absence messages yet.</p>`;
    }

    return `
      <div class="panel">
        <div class="panel-header">
          <div><h3>Parent Portal Administration</h3><p>Live records synced with parent-portal.html.</p></div>
          <a href="parent-portal.html" target="_blank" rel="noopener" class="btn-outline">Open Parent Portal ↗</a>
        </div>
        <div class="subtabs">
          <button type="button" class="subtab-btn ${tab === "students" ? "active" : ""}" data-portal-tab="students">Students (${(p.students || []).length})</button>
          <button type="button" class="subtab-btn ${tab === "parents" ? "active" : ""}" data-portal-tab="parents">Parent Accounts (${(p.parents || []).length})</button>
          <button type="button" class="subtab-btn ${tab === "messages" ? "active" : ""}" data-portal-tab="messages">Parent Messages (${(p.messages || []).length})</button>
        </div>
        ${bodyHtml}
      </div>`;
  }

  function renderSecurity() {
    return `
      <div class="grid-2">
        <div class="panel">
          <div class="panel-header"><div><h3>Change Admin Password</h3><p>Signed in as ${esc(state.user?.email || "")}</p></div></div>
          <form id="change-password-form" class="admin-form">
            <div class="field"><label>Current Password</label><input type="password" id="pw-current" required /></div>
            <div class="field"><label>New Password (min 8 characters)</label><input type="password" id="pw-next" minlength="8" required /></div>
            <button type="submit" class="btn-turquoise">Update Password</button>
          </form>
        </div>

        <div class="panel">
          <div class="panel-header"><div><h3>Restore Default Website Content</h3><p>Resets text, colors, and default photo assignments back to factory seed.</p></div></div>
          <p style="color:var(--body);margin-bottom:16px;">Parent enquiries, contact messages, and uploaded image files are preserved.</p>
          <button type="button" class="btn-danger" id="reset-cms-btn">Reset CMS Content to Defaults</button>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------
     Render Router & Event Binding
     --------------------------------------------------------- */
  function renderCurrentTab() {
    const container = document.getElementById("admin-panels");
    const [title, sub] = TAB_META[state.activeTab] || ["CMS", ""];
    document.getElementById("active-tab-title").textContent = title;
    document.getElementById("active-tab-subtitle").textContent = sub;

    const renderers = {
      overview: renderOverview,
      branding: renderBranding,
      hero: renderHero,
      about: renderAbout,
      academics: renderAcademics,
      facilities: renderFacilities,
      gallery: renderGallery,
      admissions: renderAdmissions,
      news: renderNews,
      inbox: renderInbox,
      portal: renderPortal,
      security: renderSecurity,
    };

    container.innerHTML = (renderers[state.activeTab] || renderOverview)();
    bindPanelEvents();
  }

  function bindPanelEvents() {
    const container = document.getElementById("admin-panels");

    container.querySelectorAll("[data-bind]").forEach((input) => {
      input.addEventListener("input", () => {
        const path = input.getAttribute("data-bind");
        setByPath(state.cms, path, input.value);
        setDirty(true);
        const preview = container.querySelector(`[data-preview="${CSS.escape(path)}"]`);
        if (preview) preview.src = mediaUrl(input.value);
        const picker = container.querySelector(`[data-color-picker="${CSS.escape(path)}"]`);
        if (picker && /^#[0-9a-fA-F]{6}$/.test(input.value)) picker.value = input.value;
      });
      input.addEventListener("change", () => {
        const labelPath = input.getAttribute("data-sync-cat-label");
        if (labelPath && input.tagName === "SELECT") {
          const text = input.options[input.selectedIndex]?.text || "";
          setByPath(state.cms, labelPath, text);
          const labelInput = container.querySelector(`[data-bind="${CSS.escape(labelPath)}"]`);
          if (labelInput) labelInput.value = text;
          setDirty(true);
        }
      });
    });

    container.querySelectorAll("[data-color-picker]").forEach((picker) => {
      picker.addEventListener("input", () => {
        const path = picker.getAttribute("data-color-picker");
        setByPath(state.cms, path, picker.value);
        const textInput = container.querySelector(`[data-bind="${CSS.escape(path)}"]`);
        if (textInput) textInput.value = picker.value;
        setDirty(true);
      });
    });

    container.querySelectorAll("[data-bind-lines]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const path = ta.getAttribute("data-bind-lines");
        const lines = ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        setByPath(state.cms, path, lines);
        setDirty(true);
      });
    });

    container.querySelectorAll("[data-bind-check]").forEach((cb) => {
      cb.addEventListener("change", () => {
        setByPath(state.cms, cb.getAttribute("data-bind-check"), cb.checked);
        setDirty(true);
      });
    });

    container.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-jump-tab")));
    });

    container.querySelectorAll("[data-pick-media]").forEach((btn) => {
      btn.addEventListener("click", () => openMediaModal(btn.getAttribute("data-pick-media")));
    });

    container.querySelectorAll("[data-del-array]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const arr = getByPath(state.cms, btn.getAttribute("data-del-array"));
        const idx = Number(btn.getAttribute("data-index"));
        if (Array.isArray(arr)) {
          arr.splice(idx, 1);
          setDirty(true);
          renderCurrentTab();
        }
      });
    });

    container.querySelectorAll("[data-move-array]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const arr = getByPath(state.cms, btn.getAttribute("data-move-array"));
        const idx = Number(btn.getAttribute("data-index"));
        const dir = Number(btn.getAttribute("data-dir"));
        const next = idx + dir;
        if (Array.isArray(arr) && next >= 0 && next < arr.length) {
          const [moved] = arr.splice(idx, 1);
          arr.splice(next, 0, moved);
          setDirty(true);
          renderCurrentTab();
        }
      });
    });

    // Add item handlers
    document.getElementById("add-hero-slide")?.addEventListener("click", () => {
      state.cms.heroSlides.push({
        id: `slide-${Date.now()}`,
        image: "assets/images/life-campus.jpg",
        alt: "Bundaset Junior School",
        titlePrefix: "Joyful Learning,",
        titleHighlightPrefix: "Bright ",
        titleHighlight: "Futures",
        subtitle: "Discover a nurturing environment for your child's early years and primary education.",
        primaryCtaText: "ADMISSION OPEN",
        secondaryCtaText: "EXPLORE CAMPUS",
        secondaryCtaHref: "facilities.html",
      });
      setDirty(true);
      renderCurrentTab();
    });

    document.getElementById("add-calendar-row")?.addEventListener("click", () => {
      state.cms.academics.calendar.push({
        term: "New Term",
        dates: "TBD",
        milestones: "Events and milestones",
      });
      setDirty(true);
      renderCurrentTab();
    });

    document.getElementById("add-gallery-cat")?.addEventListener("click", () => {
      if (!Array.isArray(state.cms.gallery.categories)) state.cms.gallery.categories = [];
      state.cms.gallery.categories.push({
        id: `cat-${Date.now().toString().slice(-5)}`,
        label: "New Category",
      });
      setDirty(true);
      renderCurrentTab();
    });

    container.querySelectorAll("[data-gallery-cat-label]").forEach((input) => {
      input.addEventListener("input", () => {
        const idx = Number(input.getAttribute("data-gallery-cat-label"));
        const cat = state.cms.gallery.categories?.[idx];
        if (!cat) return;
        cat.label = input.value;
        (state.cms.gallery.items || []).forEach((item, itemIdx) => {
          if (item.category === cat.id) {
            item.categoryLabel = input.value;
            const tagInput = container.querySelector(`[data-bind="gallery.items.${itemIdx}.categoryLabel"]`);
            if (tagInput) tagInput.value = input.value;
          }
        });
        container.querySelectorAll("select[data-sync-cat-label] option").forEach((opt) => {
          if (opt.value === cat.id) opt.textContent = input.value;
        });
        setDirty(true);
      });
    });

    container.querySelectorAll("[data-gallery-cat-id]").forEach((input) => {
      input.addEventListener("change", () => {
        const idx = Number(input.getAttribute("data-gallery-cat-id"));
        const cat = state.cms.gallery.categories?.[idx];
        if (!cat) return;
        const oldId = cat.id;
        const nextId = input.value
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "") || oldId;
        input.value = nextId;
        cat.id = nextId;
        (state.cms.gallery.items || []).forEach((item) => {
          if (item.category === oldId) item.category = nextId;
        });
        setDirty(true);
        renderCurrentTab();
      });
    });

    container.querySelectorAll("[data-del-gallery-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cats = state.cms.gallery.categories || [];
        if (cats.length <= 1) {
          toast("Keep at least one gallery category.", true);
          return;
        }
        const idx = Number(btn.getAttribute("data-del-gallery-cat"));
        const removed = cats[idx];
        cats.splice(idx, 1);
        const fallback = cats[0];
        (state.cms.gallery.items || []).forEach((item) => {
          if (item.category === removed.id) {
            item.category = fallback.id;
            item.categoryLabel = fallback.label;
          }
        });
        setDirty(true);
        renderCurrentTab();
      });
    });

    document.getElementById("add-gallery-item")?.addEventListener("click", () => {
      const firstCat = state.cms.gallery.categories?.[0] || { id: "campus", label: "Campus & Play" };
      state.cms.gallery.items.unshift({
        id: `gal-${Date.now()}`,
        image: "assets/images/life-campus.jpg",
        caption: "New Campus Moment",
        category: firstCat.id,
        categoryLabel: firstCat.label,
        featured: false,
      });
      setDirty(true);
      renderCurrentTab();
    });

    document.getElementById("add-fee-row")?.addEventListener("click", () => {
      state.cms.admissions.feeRows.push({
        program: "New Program",
        age: "Age Range",
        ratio: "1 : 12",
        fee: "To Be Updated",
      });
      setDirty(true);
      renderCurrentTab();
    });

    document.getElementById("add-news-item")?.addEventListener("click", () => {
      state.cms.news.unshift({
        id: `news-${Date.now()}`,
        title: "New School Announcement",
        date: new Date().toISOString().slice(0, 10),
        category: "Announcement",
        summary: "Write event or notice summary here.",
        published: true,
      });
      setDirty(true);
      renderCurrentTab();
    });

    document.getElementById("reset-theme-btn")?.addEventListener("click", () => {
      state.cms.site.theme = {
        primaryDark: "#074C59",
        primary: "#0B6A7B",
        primaryMid: "#108A9E",
        primaryAccent: "#0E8FA3",
        primarySoft: "#E5F6F8",
        tintedBg: "#F3FAFB",
        butter: "#F6E08D",
        butterHover: "#ECCD63",
        butterText: "#063C47",
      };
      setDirty(true);
      renderCurrentTab();
      toast("Restored Turquoise Blue & Butter defaults. Click Save Changes to publish.");
    });

    // Inbox events
    container.querySelectorAll("[data-inbox-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.inboxTab = btn.getAttribute("data-inbox-tab");
        renderCurrentTab();
      });
    });

    container.querySelectorAll("[data-sub-status]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        try {
          const type = sel.getAttribute("data-sub-status");
          const id = sel.getAttribute("data-id");
          const res = await api(`/api/admin/submissions/${type}/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ status: sel.value }),
          });
          const item = state.submissions[type].find((x) => x.id === id);
          if (item) item.status = res.item.status;
          updateInboxBadge();
          toast("Status updated.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    container.querySelectorAll("[data-sub-note]").forEach((input) => {
      input.addEventListener("change", async () => {
        try {
          const type = input.getAttribute("data-sub-note");
          const id = input.getAttribute("data-id");
          await api(`/api/admin/submissions/${type}/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ notes: input.value }),
          });
          const item = state.submissions[type].find((x) => x.id === id);
          if (item) item.notes = input.value;
          toast("Note saved.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    container.querySelectorAll("[data-del-sub]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Delete this record permanently?")) return;
        try {
          const type = btn.getAttribute("data-del-sub");
          const id = btn.getAttribute("data-id");
          await api(`/api/admin/submissions/${type}/${id}`, { method: "DELETE" });
          state.submissions[type] = state.submissions[type].filter((x) => x.id !== id);
          updateInboxBadge();
          renderCurrentTab();
          toast("Record deleted.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    document.getElementById("export-csv-btn")?.addEventListener("click", exportCurrentInboxCsv);

    // Parent Portal management handlers
    container.querySelectorAll("[data-portal-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.portalTab = btn.getAttribute("data-portal-tab");
        renderCurrentTab();
      });
    });

    document.getElementById("add-student-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/admin/portal/students", {
          method: "POST",
          body: JSON.stringify({
            studentId: document.getElementById("new-st-id").value,
            fullName: document.getElementById("new-st-name").value,
            grade: document.getElementById("new-st-grade").value,
            classTeacher: document.getElementById("new-st-teacher").value,
          }),
        });
        state.portal = res.portal;
        renderCurrentTab();
        toast("Student profile created.");
      } catch (err) {
        toast(err.message, true);
      }
    });

    container.querySelectorAll("[data-save-student]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sid = btn.getAttribute("data-save-student");
        const existing = (state.portal.students || []).find((s) => s.studentId === sid);
        if (!existing) return;
        const val = (f) => container.querySelector(`[data-st-field="${CSS.escape(sid + ":" + f)}"]`)?.value || "";
        try {
          const res = await api("/api/admin/portal/students", {
            method: "POST",
            body: JSON.stringify({
              ...existing,
              fullName: val("fullName"),
              grade: val("grade"),
              classTeacher: val("classTeacher"),
              term: val("term"),
              attendanceSummary: {
                ...(existing.attendanceSummary || {}),
                presentDays: Number(val("presentDays")) || 0,
                totalDays: Number(val("totalDays")) || 0,
              },
              fees: {
                ...(existing.fees || {}),
                balance: val("balance"),
                status: val("feeStatus"),
              },
              reportCard: {
                ...(existing.reportCard || {}),
                teacherComment: val("teacherComment"),
              },
            }),
          });
          state.portal = res.portal;
          toast(`Saved ${sid}`);
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    container.querySelectorAll("[data-del-student]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sid = btn.getAttribute("data-del-student");
        if (!window.confirm(`Delete student ${sid}?`)) return;
        try {
          const res = await api(`/api/admin/portal/students/${encodeURIComponent(sid)}`, { method: "DELETE" });
          state.portal = res.portal;
          renderCurrentTab();
          toast("Student removed.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    document.getElementById("add-parent-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const kids = document.getElementById("new-par-kids").value.split(",").map((s) => s.trim()).filter(Boolean);
        const res = await api("/api/admin/portal/parents", {
          method: "POST",
          body: JSON.stringify({
            parentName: document.getElementById("new-par-name").value,
            email: document.getElementById("new-par-email").value,
            childrenIds: kids,
            password: document.getElementById("new-par-pw").value,
          }),
        });
        state.portal = res.portal;
        renderCurrentTab();
        toast("Parent account created.");
      } catch (err) {
        toast(err.message, true);
      }
    });

    container.querySelectorAll("[data-save-parent]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = btn.getAttribute("data-save-parent");
        const val = (f) => container.querySelector(`[data-par-field="${CSS.escape(pid + ":" + f)}"]`)?.value || "";
        try {
          const res = await api("/api/admin/portal/parents", {
            method: "POST",
            body: JSON.stringify({
              id: pid,
              parentName: val("parentName"),
              email: val("email"),
              phone: val("phone"),
              childrenIds: val("childrenIds").split(",").map((s) => s.trim()).filter(Boolean),
              password: val("password"),
            }),
          });
          state.portal = res.portal;
          toast("Parent account updated.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    container.querySelectorAll("[data-del-parent]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Delete this parent account?")) return;
        try {
          const res = await api(`/api/admin/portal/parents/${encodeURIComponent(btn.getAttribute("data-del-parent"))}`, { method: "DELETE" });
          state.portal = res.portal;
          renderCurrentTab();
          toast("Parent account deleted.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    container.querySelectorAll("[data-send-preply]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-send-preply");
        const reply = container.querySelector(`[data-pmsg-reply="${CSS.escape(id)}"]`)?.value || "";
        try {
          const res = await api(`/api/admin/portal/messages/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: JSON.stringify({ reply, status: "Replied" }),
          });
          state.portal = res.portal;
          renderCurrentTab();
          toast("Reply sent to Parent Portal.");
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

    // Security tab handlers
    document.getElementById("change-password-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/password", {
          method: "POST",
          body: JSON.stringify({
            currentPassword: document.getElementById("pw-current").value,
            newPassword: document.getElementById("pw-next").value,
          }),
        });
        e.target.reset();
        toast("Admin password updated.");
      } catch (err) {
        toast(err.message, true);
      }
    });

    document.getElementById("reset-cms-btn")?.addEventListener("click", async () => {
      if (!window.confirm("Reset all CMS text, images, and colors back to default?")) return;
      try {
        const res = await api("/api/admin/reset", { method: "POST" });
        state.cms = res.cms;
        setDirty(false);
        renderCurrentTab();
        toast("CMS restored to defaults.");
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  function exportCurrentInboxCsv() {
    const list = state.submissions[state.inboxTab] || [];
    if (!list.length) {
      toast("Nothing to export in this tab.", true);
      return;
    }
    const headers = Object.keys(list[0]);
    const rows = [
      headers.join(","),
      ...list.map((row) =>
        headers.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bundaset-${state.inboxTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /* ---------------------------------------------------------
     Media Library Modal & Upload
     --------------------------------------------------------- */
  const mediaModal = document.getElementById("media-modal");
  const mediaGrid = document.getElementById("media-grid");

  function renderMediaGrid() {
    mediaGrid.innerHTML = (state.media || [])
      .map(
        (m) => `
      <button type="button" class="media-choice" data-choose-path="${esc(m.path)}">
        <img src="${esc(mediaUrl(m.path))}" alt="${esc(m.name)}" />
        <span>${esc(m.name)}</span>
      </button>`
      )
      .join("");

    mediaGrid.querySelectorAll("[data-choose-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.getAttribute("data-choose-path");
        if (state.mediaCallback) {
          setByPath(state.cms, state.mediaCallback, chosen);
          setDirty(true);
          renderCurrentTab();
        }
        mediaModal.hidden = true;
      });
    });
  }

  function openMediaModal(targetPath) {
    state.mediaCallback = targetPath;
    renderMediaGrid();
    mediaModal.hidden = false;
  }

  document.getElementById("close-media-modal").addEventListener("click", () => {
    mediaModal.hidden = true;
  });

  document.getElementById("media-file-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api("/api/admin/upload", {
          method: "POST",
          body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
        });
        state.media = res.media;
        if (state.mediaCallback) {
          setByPath(state.cms, state.mediaCallback, res.path);
          setDirty(true);
          renderCurrentTab();
        }
        mediaModal.hidden = true;
        toast(`Uploaded ${file.name}`);
      } catch (err) {
        toast(err.message, true);
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsDataURL(file);
  });

  /* ---------------------------------------------------------
     Auth & Shell Bootstrap
     --------------------------------------------------------- */
  function closeMobileSidebar() {
    document.getElementById("admin-sidebar").classList.remove("open");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (backdrop) backdrop.classList.remove("open");
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
    });
    closeMobileSidebar();
    renderCurrentTab();
  }

  async function loadDashboard() {
    const data = await api("/api/admin/bootstrap");
    state.cms = data.cms;
    state.submissions = data.submissions;
    state.portal = data.portal || { parents: [], students: [], messages: [] };
    state.media = data.media;
    state.user = data.user;
    document.getElementById("login-view").hidden = true;
    document.getElementById("dashboard-view").hidden = false;
    setDirty(false);
    updateInboxBadge();
    renderCurrentTab();
  }

  document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("login-error");
    errorEl.textContent = "";
    try {
      const authRes = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("login-email").value,
          password: document.getElementById("login-password").value,
        }),
      });
      if (authRes.token) setAdminToken(authRes.token);
      await loadDashboard();
      toast("Signed in to Bundaset CMS.");
    } catch (err) {
      errorEl.textContent = err.message;
    }
  });

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    setAdminToken("");
    document.getElementById("dashboard-view").hidden = true;
    document.getElementById("login-view").hidden = false;
  });

  document.getElementById("save-all-btn").addEventListener("click", async () => {
    try {
      const res = await api("/api/admin/cms", {
        method: "PUT",
        body: JSON.stringify(state.cms),
      });
      state.cms = res.cms;
      setDirty(false);
      toast("All changes published to the live website!");
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("sidebar-toggle").addEventListener("click", () => {
    const isOpen = document.getElementById("admin-sidebar").classList.toggle("open");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (backdrop) backdrop.classList.toggle("open", isOpen);
  });

  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", closeMobileSidebar);
  }

  // Auto-check existing session on load
  loadDashboard().catch(() => {
    document.getElementById("login-view").hidden = false;
    document.getElementById("dashboard-view").hidden = true;
  });
})();
