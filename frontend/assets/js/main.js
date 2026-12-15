/**
 * Bundaset Junior School — Public Site Script & Live CMS Hydration
 */
(function () {
  "use strict";

  let liveCms = null;

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------------------------------------------------------
     1. Hero Carousel (re-initializable after CMS hydration)
     --------------------------------------------------------- */
  let currentSlide = 0;
  let autoplayTimer = null;

  function initHeroCarousel() {
    const slides = Array.from(document.querySelectorAll(".hero-slide"));
    const dots = Array.from(document.querySelectorAll(".hero-dot"));
    const prevBtn = document.getElementById("hero-prev");
    const nextBtn = document.getElementById("hero-next");
    if (!slides.length) return;

    function goToSlide(index) {
      currentSlide = (index + slides.length) % slides.length;
      slides.forEach((slide, i) => slide.classList.toggle("active", i === currentSlide));
      dots.forEach((dot, i) => {
        dot.classList.remove("active");
        if (i === currentSlide) {
          void dot.offsetWidth;
          dot.classList.add("active");
        }
      });
    }

    function startAutoplay() {
      if (autoplayTimer) window.clearInterval(autoplayTimer);
      autoplayTimer = window.setInterval(() => goToSlide(currentSlide + 1), 6000);
    }

    if (prevBtn && !prevBtn.dataset.bound) {
      prevBtn.dataset.bound = "1";
      prevBtn.addEventListener("click", () => {
        goToSlide(currentSlide - 1);
        startAutoplay();
      });
    }

    if (nextBtn && !nextBtn.dataset.bound) {
      nextBtn.dataset.bound = "1";
      nextBtn.addEventListener("click", () => {
        goToSlide(currentSlide + 1);
        startAutoplay();
      });
    }

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        const idx = Number(dot.getAttribute("data-slide"));
        if (!Number.isNaN(idx)) {
          goToSlide(idx);
          startAutoplay();
        }
      });
    });

    goToSlide(0);
    startAutoplay();
  }

  initHeroCarousel();

  /* ---------------------------------------------------------
     2. Mobile Navigation Drawer
     --------------------------------------------------------- */
  const mobileToggle = document.getElementById("mobile-menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");

  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener("click", () => {
      const isOpen = mobileDrawer.classList.toggle("open");
      mobileToggle.setAttribute("aria-expanded", String(isOpen));
    });

    mobileDrawer.querySelectorAll("a, button").forEach((el) => {
      el.addEventListener("click", () => {
        mobileDrawer.classList.remove("open");
        mobileToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------------------------------------------------------
     3. Modals & News Feed Dialog
     --------------------------------------------------------- */
  const infoModal = document.getElementById("info-modal");
  const infoTitle = document.getElementById("info-modal-title");
  const infoBody = document.getElementById("info-modal-body");

  function openModal(modal) {
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    const firstInput = modal.querySelector("input, select, button:not(.modal-close)");
    if (firstInput) firstInput.focus();
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop").forEach((modal) => {
      modal.hidden = true;
    });
    document.body.style.overflow = "";
  }

  function bindModalTriggers(scope = document) {
    scope.querySelectorAll("[data-open-modal]").forEach((btn) => {
      if (btn.dataset.modalBound) return;
      btn.dataset.modalBound = "1";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        openModal(document.getElementById(btn.getAttribute("data-open-modal")));
      });
    });
  }

  bindModalTriggers();

  document.querySelectorAll("[data-modal-info]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const title = trigger.getAttribute("data-modal-info") || "Bundaset School";
      if (infoTitle) infoTitle.textContent = title;

      if (infoBody) {
        if (title.includes("News") && liveCms && Array.isArray(liveCms.news)) {
          const items = liveCms.news.filter((n) => n.published);
          if (items.length) {
            infoBody.innerHTML = items
              .map(
                (n) => `
                <div style="padding:12px 0;border-bottom:1px solid #E2E8F0;text-align:left;">
                  <div style="font-size:11px;font-weight:700;color:var(--color-primary-accent);text-transform:uppercase;letter-spacing:.08em;">
                    ${esc(n.category)} &bull; ${esc(n.date)}
                  </div>
                  <div style="font-weight:700;color:var(--color-primary);margin:2px 0 4px;">${esc(n.title)}</div>
                  <div style="font-size:13px;color:var(--color-body);">${esc(n.summary)}</div>
                </div>`
              )
              .join("");
          } else {
            infoBody.textContent = "No announcements are currently published. Check back soon!";
          }
        } else {
          infoBody.textContent = `Official information for "${title}" at Bundaset Junior School can be updated anytime from the Admin CMS portal (/admin.html).`;
        }
      }
      openModal(infoModal);
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", closeAllModals);
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
  });

  /* ---------------------------------------------------------
     4. Gallery Filtering & Lightbox (Re-bindable)
     --------------------------------------------------------- */
  const galleryModal = document.getElementById("gallery-modal");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxPrev = document.getElementById("lightbox-prev");
  const lightboxNext = document.getElementById("lightbox-next");
  let currentGalleryIndex = 0;

  function getGalleryItems() {
    return Array.from(document.querySelectorAll(".gallery-item, .gallery-card-full"));
  }

  function getVisibleGalleryItems() {
    return getGalleryItems().filter((item) => !item.hasAttribute("hidden"));
  }

  function showGalleryItem(index) {
    const visible = getVisibleGalleryItems();
    if (!visible.length) return;
    currentGalleryIndex = (index + visible.length) % visible.length;
    const item = visible[currentGalleryIndex];
    const img = item.querySelector("img");
    const caption = item.getAttribute("data-caption") || "";
    if (lightboxImg && img) {
      lightboxImg.src = img.getAttribute("src") || "";
      lightboxImg.alt = img.getAttribute("alt") || caption;
    }
    if (lightboxCaption) lightboxCaption.textContent = caption;
    openModal(galleryModal);
  }

  function bindGalleryInteractions() {
    const items = getGalleryItems();
    items.forEach((item) => {
      if (item.dataset.galleryBound) return;
      item.dataset.galleryBound = "1";
      item.addEventListener("click", () => {
        const visible = getVisibleGalleryItems();
        const idx = visible.indexOf(item);
        showGalleryItem(idx >= 0 ? idx : 0);
      });
    });

    document.querySelectorAll(".filter-btn").forEach((btn) => {
      if (btn.dataset.filterBound) return;
      btn.dataset.filterBound = "1";
      btn.addEventListener("click", () => {
        const category = btn.getAttribute("data-filter") || "all";
        document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        getGalleryItems().forEach((item) => {
          const itemCat = item.getAttribute("data-category") || "all";
          if (category === "all" || itemCat === category) item.removeAttribute("hidden");
          else item.setAttribute("hidden", "");
        });
      });
    });
  }

  bindGalleryInteractions();

  if (lightboxPrev) {
    lightboxPrev.addEventListener("click", () => showGalleryItem(currentGalleryIndex - 1));
  }
  if (lightboxNext) {
    lightboxNext.addEventListener("click", () => showGalleryItem(currentGalleryIndex + 1));
  }

  /* ---------------------------------------------------------
     5. Real API Submissions (Admissions, Contact, Newsletter)
     --------------------------------------------------------- */
  function apiUrl(p) {
    return typeof window.bundasetApiUrl === "function" ? window.bundasetApiUrl(p) : p;
  }

  function mediaUrl(p) {
    return typeof window.bundasetMediaUrl === "function" ? window.bundasetMediaUrl(p) : p;
  }

  async function postJson(url, payload) {
    const res = await fetch(apiUrl(url), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Unable to submit right now.");
    return data;
  }

  const admissionForm = document.getElementById("admission-form");
  const admissionFeedback = document.getElementById("admission-feedback");
  if (admissionForm && admissionFeedback) {
    admissionForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await postJson("/api/submissions/admission", {
          parentName: document.getElementById("parent-name").value,
          grade: document.getElementById("student-grade").value,
          phone: document.getElementById("parent-phone").value,
          email: document.getElementById("parent-email").value,
          source: "Modal Enquiry",
        });
        admissionFeedback.style.color = "#15803D";
        admissionFeedback.textContent = "Thank you! Your admission enquiry has been sent to Bundaset School.";
        admissionForm.reset();
      } catch (err) {
        admissionFeedback.style.color = "#DC2626";
        admissionFeedback.textContent = err.message;
      }
    });
  }

  const pageAdmissionForm = document.getElementById("page-admission-form");
  const pageAdmissionFeedback = document.getElementById("page-admission-feedback");
  if (pageAdmissionForm && pageAdmissionFeedback) {
    pageAdmissionForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await postJson("/api/submissions/admission", {
          parentName: document.getElementById("adm-parent").value,
          childName: document.getElementById("adm-child").value,
          grade: document.getElementById("adm-grade").value,
          phone: document.getElementById("adm-phone").value,
          email: document.getElementById("adm-email").value,
          notes: document.getElementById("adm-notes").value,
          source: "Admissions Page",
        });
        pageAdmissionFeedback.style.color = "#15803D";
        pageAdmissionFeedback.textContent = "Thank you! Our admissions team has received your enquiry and will reach out shortly.";
        pageAdmissionForm.reset();
      } catch (err) {
        pageAdmissionFeedback.style.color = "#DC2626";
        pageAdmissionFeedback.textContent = err.message;
      }
    });
  }

  const contactPageForm = document.getElementById("contact-page-form");
  const contactPageFeedback = document.getElementById("contact-page-feedback");
  if (contactPageForm && contactPageFeedback) {
    contactPageForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await postJson("/api/submissions/contact", {
          name: document.getElementById("contact-name").value,
          phone: document.getElementById("contact-phone").value,
          email: document.getElementById("contact-email").value,
          subject: document.getElementById("contact-topic").value,
          message: document.getElementById("contact-message").value,
        });
        contactPageFeedback.style.color = "#15803D";
        contactPageFeedback.textContent = "Thank you for contacting Bundaset School! We will reply within one school day.";
        contactPageForm.reset();
      } catch (err) {
        contactPageFeedback.style.color = "#DC2626";
        contactPageFeedback.textContent = err.message;
      }
    });
  }

  const newsletterForm = document.getElementById("newsletter-form");
  const newsletterFeedback = document.getElementById("newsletter-feedback");
  if (newsletterForm && newsletterFeedback) {
    newsletterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const emailInput = newsletterForm.querySelector('input[type="email"]');
      try {
        const res = await postJson("/api/submissions/newsletter", { email: emailInput?.value || "" });
        newsletterFeedback.style.color = "#FDE68A";
        newsletterFeedback.textContent = res.duplicate
          ? "You are already subscribed to Bundaset updates!"
          : "Subscribed to Bundaset updates!";
        newsletterForm.reset();
      } catch (err) {
        newsletterFeedback.style.color = "#FECACA";
        newsletterFeedback.textContent = err.message;
      }
    });
  }

  const loginForm = document.getElementById("login-form");
  const loginFeedback = document.getElementById("login-feedback");
  if (loginForm && loginFeedback) {
    if (!loginForm.querySelector(".portal-shortcut-link")) {
      const linkWrap = document.createElement("div");
      linkWrap.className = "portal-shortcut-link";
      linkWrap.style.cssText = "text-align:center;font-size:12.5px;margin-top:4px;";
      linkWrap.innerHTML = `<a href="parent-portal.html" style="color:var(--color-primary-accent);font-weight:600;">Open full Parent Portal page →</a>`;
      loginForm.appendChild(linkWrap);
    }

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await postJson("/api/parent/login", {
          identifier: document.getElementById("portal-id").value,
          password: document.getElementById("portal-pass").value,
        });
        if (res.token) {
          try { sessionStorage.setItem("bundaset_parent_token", res.token); } catch {}
        }
        loginFeedback.style.color = "#15803D";
        loginFeedback.textContent = "Signed in! Redirecting to Parent Portal...";
        window.location.href = "parent-portal.html";
      } catch (err) {
        loginFeedback.style.color = "#DC2626";
        loginFeedback.textContent = err.message;
      }
    });
  }

  const searchForm = document.getElementById("search-form");
  const searchInput = document.getElementById("search-input");
  if (searchForm && searchInput) {
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = searchInput.value.trim().toLowerCase();
      closeAllModals();
      if (q.includes("academ") || q.includes("curric") || q.includes("nursery") || q.includes("primary")) {
        window.location.href = "academics.html";
      } else if (q.includes("facil") || q.includes("lab") || q.includes("lib") || q.includes("bus") || q.includes("transport")) {
        window.location.href = "facilities.html";
      } else if (q.includes("admis") || q.includes("fee") || q.includes("enquir")) {
        window.location.href = "admissions.html";
      } else if (q.includes("galler") || q.includes("sport") || q.includes("life") || q.includes("photo")) {
        window.location.href = "gallery.html";
      } else if (q.includes("contact") || q.includes("phone") || q.includes("email") || q.includes("visit")) {
        window.location.href = "contact.html";
      } else {
        window.location.href = "about.html";
      }
    });
  }

  /* ---------------------------------------------------------
     6. Live CMS Hydration Across All 7 Pages
     --------------------------------------------------------- */
  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement.style;
    const map = {
      primaryDark: "--color-primary-dark",
      primary: "--color-primary",
      primaryMid: "--color-primary-mid",
      primaryAccent: "--color-primary-accent",
      primarySoft: "--color-primary-soft",
      tintedBg: "--color-tinted-bg",
      butter: "--color-gold",
      butterHover: "--color-gold-hover",
      butterText: "--color-gold-text",
    };
    for (const [k, cssVar] of Object.entries(map)) {
      if (theme[k]) root.setProperty(cssVar, theme[k]);
    }
  }

  function hydrateSharedChrome(cms) {
    const s = cms.site;
    if (!s) return;
    applyTheme(s.theme);

    // Top bar contact info
    const topTel = document.querySelector('.top-bar-contact a[href^="tel:"]');
    if (topTel) {
      topTel.setAttribute("href", `tel:${s.phone.replace(/[^\d+]/g, "")}`);
      const span = topTel.querySelector("span");
      if (span) span.textContent = s.phone;
    }
    const topMail = document.querySelector('.top-bar-contact a[href^="mailto:"]');
    if (topMail) {
      topMail.setAttribute("href", `mailto:${s.email}`);
      const span = topMail.querySelector("span");
      if (span) span.textContent = s.email;
    }
    const topAddr = document.querySelector(".top-bar-contact .hide-sm span");
    if (topAddr) topAddr.textContent = s.addressShort;

    // Header & Footer Logo + Brand
    document.querySelectorAll(".brand-crest, .footer-crest").forEach((img) => {
      if (s.logo) img.src = mediaUrl(s.logo);
    });
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon && s.logo) favicon.href = mediaUrl(s.logo);

    document.querySelectorAll(".brand-name, .footer-brand-name").forEach((el) => {
      el.textContent = s.name;
    });
    document.querySelectorAll(".brand-sub, .footer-brand-sub").forEach((el) => {
      el.textContent = s.subtitle;
    });
    document.querySelectorAll(".brand-motto, .footer-brand-motto").forEach((el) => {
      el.textContent = s.motto;
    });

    const footerTag = document.querySelector(".footer-tagline");
    if (footerTag) footerTag.textContent = s.footerTagline;

    const footerCopy = document.querySelector(".footer-bottom-inner p");
    if (footerCopy) footerCopy.textContent = s.copyright;

    // Social links
    if (s.socials) {
      const fb = document.querySelector('.social-links a[aria-label="Facebook"]');
      const yt = document.querySelector('.social-links a[aria-label="YouTube"]');
      const ig = document.querySelector('.social-links a[aria-label="Instagram"]');
      const li = document.querySelector('.social-links a[aria-label="LinkedIn"]');
      if (fb) fb.href = s.socials.facebook || "#facebook";
      if (yt) yt.href = s.socials.youtube || "#youtube";
      if (ig) ig.href = s.socials.instagram || "#instagram";
      if (li) li.href = s.socials.linkedin || "#linkedin";
    }

    // Footer Contact Column
    const footerItems = document.querySelectorAll(".footer-contact-list li");
    if (footerItems.length >= 4) {
      const addrSpan = footerItems[0].querySelector("span");
      if (addrSpan) addrSpan.textContent = s.addressFull;
      const fTel = footerItems[1].querySelector("a");
      if (fTel) {
        fTel.href = `tel:${s.phone.replace(/[^\d+]/g, "")}`;
        fTel.textContent = s.phone;
      }
      const fMail = footerItems[2].querySelector("a");
      if (fMail) {
        fMail.href = `mailto:${s.email}`;
        fMail.textContent = s.email;
      }
      const fHrs = footerItems[3].querySelector("span");
      if (fHrs) fHrs.textContent = s.officeHours;
    }

    // Shared Admissions CTA Banner
    if (cms.admissions) {
      const admTitle = document.querySelector(".admissions-title");
      if (admTitle) {
        admTitle.innerHTML = `${esc(cms.admissions.ctaTitleLine1)}<br />${esc(cms.admissions.ctaTitleLine2)}`;
      }
      const admSub = document.querySelector(".admissions-subtext");
      if (admSub) admSub.textContent = cms.admissions.ctaSubtitle;
      const admBtn = document.querySelector(".admissions-banner .btn-gold");
      if (admBtn) {
        admBtn.innerHTML = `${esc(cms.admissions.ctaButtonText)} <span class="arrow">→</span>`;
      }
    }
  }

  function hydrateHomePage(cms) {
    // 1. Hero Slides
    const slidesWrap = document.getElementById("hero-slides");
    const dotsWrap = document.getElementById("hero-dots");
    if (slidesWrap && dotsWrap && Array.isArray(cms.heroSlides) && cms.heroSlides.length) {
      const ratioStat = cms.homeWelcome?.stats?.[1]?.value || "1:12";
      slidesWrap.innerHTML = cms.heroSlides
        .map(
          (slide, idx) => `
          <article class="hero-slide ${idx === 0 ? "active" : ""}">
            <img src="${esc(mediaUrl(slide.image))}" alt="${esc(slide.alt)}" class="hero-bg" />
            <div class="hero-overlay"></div>
            <div class="container hero-content">
              <div class="hero-badge">
                <span>Now Enrolling 2026–27 — Creche to Grade 5</span>
              </div>
              <h1 class="hero-title">
                ${esc(slide.titlePrefix)}<br />
                ${esc(slide.titleHighlightPrefix)}<span class="text-gold">${esc(slide.titleHighlight)}</span>
              </h1>
              <p class="hero-subtitle">${esc(slide.subtitle)}</p>
              <div class="hero-cta-group">
                <button type="button" class="btn btn-gold" data-open-modal="admission-modal">
                  ${esc(slide.primaryCtaText)} <span class="arrow">→</span>
                </button>
                <a href="${esc(slide.secondaryCtaHref)}" class="btn btn-outline-light">
                  ${esc(slide.secondaryCtaText)} <span class="arrow">→</span>
                </a>
              </div>
              <div class="hero-trust-strip" aria-label="School highlights">
                <span class="hero-trust-pill">${esc(ratioStat)} Ratio</span>
                <span class="hero-trust-pill">Ages 1.5–11</span>
                <span class="hero-trust-pill">GPS School Bus</span>
                <span class="hero-trust-pill">Safe Campus</span>
              </div>
            </div>
          </article>`
        )
        .join("");

      dotsWrap.innerHTML = cms.heroSlides
        .map(
          (_, idx) =>
            `<button type="button" class="hero-dot ${idx === 0 ? "active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`
        )
        .join("");

      bindModalTriggers(slidesWrap);
      initHeroCarousel();
    }

    // 1b. Hero Floating Spotlight Card (hydrate from latest published Event/News)
    const spotCard = document.getElementById("hero-spotlight-card");
    if (spotCard && Array.isArray(cms.news)) {
      const published = cms.news.filter((n) => n.published);
      const featuredNews = published.find((n) => /event|open|tour/i.test(n.category || n.title || "")) || published[0];
      if (featuredNews) {
        const tagEl = document.getElementById("hero-spot-tag");
        const dateEl = document.getElementById("hero-spot-date");
        const titleEl = document.getElementById("hero-spot-title");
        const descEl = document.getElementById("hero-spot-desc");
        if (tagEl) tagEl.textContent = (featuredNews.category || "School Spotlight").toUpperCase();
        if (dateEl) dateEl.textContent = featuredNews.date || "2026–27";
        if (titleEl) titleEl.textContent = featuredNews.title;
        if (descEl) descEl.textContent = featuredNews.summary;
      }
      const spotImg = document.getElementById("hero-spot-img");
      if (spotImg && cms.homeWelcome?.image) {
        spotImg.src = mediaUrl(cms.homeWelcome.image);
      }
    }

    // 2. 5-Feature Strip
    const stripItems = document.querySelectorAll(".feature-strip-item");
    if (stripItems.length && Array.isArray(cms.highlights)) {
      stripItems.forEach((el, idx) => {
        const data = cms.highlights[idx];
        if (!data) return;
        const h3 = el.querySelector("h3");
        const p = el.querySelector("p");
        if (h3) h3.textContent = data.title;
        if (p) p.textContent = data.description;
      });
    }

    // 3. Welcome Section
    if (cms.homeWelcome) {
      const w = cms.homeWelcome;
      const wImg = document.querySelector(".welcome-image");
      if (wImg) wImg.src = mediaUrl(w.image);
      const wEye = document.querySelector(".welcome-content .section-eyebrow");
      if (wEye) wEye.textContent = w.eyebrow;
      const wTitle = document.querySelector(".welcome-content .section-title");
      if (wTitle) wTitle.textContent = w.title;
      const wDesc = document.querySelector(".welcome-desc");
      if (wDesc) wDesc.textContent = w.description;
      const wBtn = document.querySelector(".welcome-content .btn-primary");
      if (wBtn) wBtn.innerHTML = `${esc(w.ctaText)} <span class="arrow">→</span>`;
      const statEls = document.querySelectorAll(".welcome-content .stat-item");
      statEls.forEach((el, idx) => {
        const st = w.stats?.[idx];
        if (!st) return;
        const valEl = el.querySelector(".stat-value");
        const lblEl = el.querySelector(".stat-label");
        if (valEl) valEl.textContent = st.value;
        if (lblEl) lblEl.textContent = st.label;
      });
    }

    // 4. Academics Home Section
    if (cms.academics) {
      const a = cms.academics;
      const aEye = document.querySelector(".academics-section .section-eyebrow");
      if (aEye) aEye.textContent = a.homeEyebrow;
      const aTitle = document.querySelector(".academics-section .section-title");
      if (aTitle) aTitle.textContent = a.homeTitle;
      const cards = document.querySelectorAll(".academics-cards .academic-card");
      cards.forEach((card, idx) => {
        const p = a.pillars?.[idx];
        if (!p) return;
        const h3 = card.querySelector("h3");
        const desc = card.querySelector("p");
        if (h3) h3.textContent = p.title;
        if (desc) desc.textContent = p.description;
      });
      const hImg = document.querySelector(".holistic-circle img");
      if (hImg) hImg.src = mediaUrl(a.holisticImage);
      const hTitle = document.querySelector(".holistic-badge h3");
      if (hTitle) hTitle.textContent = a.holisticTitle;
      const hSub = document.querySelector(".holistic-badge p");
      if (hSub) hSub.textContent = a.holisticSubtitle;
    }

    // 5. Facilities Home Section
    if (cms.facilities) {
      const fEye = document.querySelector(".facilities-section .section-eyebrow");
      if (fEye) fEye.textContent = cms.facilities.homeEyebrow;
      const fTitle = document.querySelector(".facilities-section .section-title");
      if (fTitle) fTitle.textContent = cms.facilities.homeTitle;
      const fCards = document.querySelectorAll(".facilities-grid .facility-card");
      fCards.forEach((card, idx) => {
        const item = cms.facilities.items?.[idx];
        if (!item) return;
        const img = card.querySelector(".facility-media img");
        const h3 = card.querySelector("h3");
        const p = card.querySelector("p");
        if (img) img.src = mediaUrl(item.image);
        if (h3) h3.textContent = item.title;
        if (p) p.textContent = item.shortDesc;
      });
    }

    // 6. Gallery Strip (Featured 5)
    const strip = document.querySelector(".gallery-strip");
    if (strip && cms.gallery) {
      const gEye = document.querySelector(".gallery-section .section-eyebrow");
      if (gEye) gEye.textContent = cms.gallery.homeEyebrow;
      const gTitle = document.querySelector(".gallery-section .section-title");
      if (gTitle) gTitle.textContent = cms.gallery.homeTitle;

      const featured = (cms.gallery.items || []).filter((item) => item.featured).slice(0, 5);
      const list = featured.length ? featured : (cms.gallery.items || []).slice(0, 5);
      if (list.length) {
        strip.innerHTML = list
          .map(
            (item, idx) => `
            <button type="button" class="gallery-item" data-gallery-index="${idx}" data-caption="${esc(item.caption)}">
              <img src="${esc(mediaUrl(item.image))}" alt="${esc(item.caption)}" />
            </button>`
          )
          .join("");
        bindGalleryInteractions();
      }
    }
  }

  function hydrateAboutPage(cms) {
    const ab = cms.aboutPage;
    if (!ab) return;
    const bTitle = document.querySelector(".page-banner-title");
    if (bTitle) bTitle.textContent = ab.bannerTitle;
    const bSub = document.querySelector(".page-banner-subtitle");
    if (bSub) bSub.textContent = ab.bannerSubtitle;

    const splits = document.querySelectorAll(".inner-split");
    if (splits[0]) {
      const img = splits[0].querySelector(".inner-split-media img");
      if (img) img.src = mediaUrl(ab.storyImage);
      const eye = splits[0].querySelector(".section-eyebrow");
      if (eye) eye.textContent = ab.storyEyebrow;
      const title = splits[0].querySelector(".section-title");
      if (title) title.textContent = ab.storyTitle;
      const quote = splits[0].querySelector(".lead-quote");
      if (quote) quote.textContent = ab.storyQuote;
      const paras = splits[0].querySelectorAll(".prose-text");
      if (paras[0]) paras[0].textContent = ab.storyParagraph1;
      if (paras[1]) paras[1].textContent = ab.storyParagraph2;
      const cl = splits[0].querySelector(".check-list");
      if (cl && Array.isArray(ab.storyChecklist)) {
        cl.innerHTML = ab.storyChecklist
          .map(
            (txt) =>
              `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(txt)}</span></li>`
          )
          .join("");
      }
    }

    const mvv = document.querySelectorAll(".cards-grid-3 .info-card p");
    if (mvv.length >= 3) {
      mvv[0].textContent = ab.mission;
      mvv[1].textContent = ab.vision;
      mvv[2].textContent = ab.values;
    }

    if (splits[1]) {
      const img = splits[1].querySelector(".inner-split-media img");
      if (img) img.src = mediaUrl(ab.leadershipImage);
      const title = splits[1].querySelector(".section-title");
      if (title) title.textContent = ab.leadershipTitle;
      const paras = splits[1].querySelectorAll(".prose-text");
      if (paras[0]) paras[0].textContent = ab.leadershipQuote;
      if (paras[1]) paras[1].textContent = ab.leadershipBody;
    }
  }

  function hydrateAcademicsPage(cms) {
    const a = cms.academics;
    if (!a) return;
    const bTitle = document.querySelector(".page-banner-title");
    if (bTitle) bTitle.textContent = a.pageBannerTitle;
    const bSub = document.querySelector(".page-banner-subtitle");
    if (bSub) bSub.textContent = a.pageBannerSubtitle;

    (a.wings || []).forEach((wing) => {
      const sec = document.getElementById(wing.id);
      if (!sec) return;
      const img = sec.querySelector(".inner-split-media img");
      if (img) img.src = mediaUrl(wing.image);
      const eye = sec.querySelector(".section-eyebrow");
      if (eye) eye.textContent = wing.eyebrow;
      const title = sec.querySelector(".section-title");
      if (title) title.textContent = wing.title;
      const desc = sec.querySelector(".prose-text");
      if (desc) desc.textContent = wing.description;
      const ul = sec.querySelector(".check-list");
      if (ul && Array.isArray(wing.bullets)) {
        ul.innerHTML = wing.bullets
          .map(
            (b) =>
              `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(b)}</span></li>`
          )
          .join("");
      }
    });

    const appCards = document.querySelectorAll(".cards-grid-4 .info-card");
    appCards.forEach((card, idx) => {
      const data = a.approachCards?.[idx];
      if (!data) return;
      const h3 = card.querySelector("h3");
      const p = card.querySelector("p");
      if (h3) h3.textContent = data.title;
      if (p) p.textContent = data.description;
    });

    const calBody = document.querySelector("#calendar .data-table tbody");
    if (calBody && Array.isArray(a.calendar)) {
      calBody.innerHTML = a.calendar
        .map(
          (row) =>
            `<tr><td><strong>${esc(row.term)}</strong></td><td>${esc(row.dates)}</td><td>${esc(row.milestones)}</td></tr>`
        )
        .join("");
    }
  }

  function hydrateFacilitiesPage(cms) {
    const f = cms.facilities;
    if (!f) return;
    const bTitle = document.querySelector(".page-banner-title");
    if (bTitle) bTitle.textContent = f.pageBannerTitle;
    const bSub = document.querySelector(".page-banner-subtitle");
    if (bSub) bSub.textContent = f.pageBannerSubtitle;

    (f.items || []).forEach((item) => {
      const sec = document.getElementById(item.id);
      if (!sec) return;
      const img = sec.querySelector(".inner-split-media img");
      if (img) img.src = mediaUrl(item.image);
      const eye = sec.querySelector(".section-eyebrow");
      if (eye) eye.textContent = item.eyebrow;
      const title = sec.querySelector(".section-title");
      if (title) title.textContent = item.detailTitle;
      const desc = sec.querySelector(".prose-text");
      if (desc) desc.textContent = item.detailDesc;
      const ul = sec.querySelector(".check-list");
      if (ul && Array.isArray(item.bullets)) {
        ul.innerHTML = item.bullets
          .map(
            (b) =>
              `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(b)}</span></li>`
          )
          .join("");
      }
    });

    const careCards = document.querySelectorAll(".cards-grid-3 .info-card");
    careCards.forEach((card, idx) => {
      const data = f.campusCare?.[idx];
      if (!data) return;
      const h3 = card.querySelector("h3");
      const p = card.querySelector("p");
      if (h3) h3.textContent = data.title;
      if (p) p.textContent = data.description;
    });
  }

  function hydrateAdmissionsPage(cms) {
    const adm = cms.admissions;
    if (!adm) return;
    const bTitle = document.querySelector(".page-banner-title");
    if (bTitle) bTitle.textContent = adm.pageBannerTitle;
    const bSub = document.querySelector(".page-banner-subtitle");
    if (bSub) bSub.textContent = adm.pageBannerSubtitle;

    const steps = document.querySelectorAll("#process .step-card");
    steps.forEach((card, idx) => {
      const st = adm.steps?.[idx];
      if (!st) return;
      const num = card.querySelector(".step-badge");
      const h3 = card.querySelector("h3");
      const p = card.querySelector("p");
      if (num) num.textContent = st.num;
      if (h3) h3.textContent = st.title;
      if (p) p.textContent = st.description;
    });

    const feeBody = document.querySelector("#fees .data-table tbody");
    if (feeBody && Array.isArray(adm.feeRows)) {
      feeBody.innerHTML = adm.feeRows
        .map(
          (row) =>
            `<tr><td><strong>${esc(row.program)}</strong></td><td>${esc(row.age)}</td><td>${esc(row.ratio)}</td><td>${esc(row.fee)}</td></tr>`
        )
        .join("");
    }

    const docList = document.querySelector("#enquiry .check-list");
    if (docList && Array.isArray(adm.documents)) {
      docList.innerHTML = adm.documents
        .map(
          (d) =>
            `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(d)}</span></li>`
        )
        .join("");
    }
  }

  function hydrateGalleryPage(cms) {
    const g = cms.gallery;
    if (!g) return;
    const bTitle = document.querySelector(".page-banner-title");
    if (bTitle) bTitle.textContent = g.pageBannerTitle;
    const bSub = document.querySelector(".page-banner-subtitle");
    if (bSub) bSub.textContent = g.pageBannerSubtitle;

    const filtersWrap = document.querySelector(".gallery-filters");
    const catMap = {};
    if (Array.isArray(g.categories)) {
      g.categories.forEach((cat) => {
        catMap[cat.id] = cat.label;
      });
      if (filtersWrap) {
        filtersWrap.innerHTML = [
          `<button type="button" class="filter-btn active" data-filter="all">${esc(g.allLabel || "All Moments")}</button>`,
          ...g.categories.map(
            (cat) => `<button type="button" class="filter-btn" data-filter="${esc(cat.id)}">${esc(cat.label)}</button>`
          ),
        ].join("");
      }
    }

    const grid = document.querySelector(".gallery-grid-full");
    if (grid && Array.isArray(g.items)) {
      grid.innerHTML = g.items
        .map((item) => {
          const displayLabel = catMap[item.category] || item.categoryLabel || item.category;
          return `
          <button type="button" class="gallery-card-full" data-category="${esc(item.category)}" data-caption="${esc(item.caption)}">
            <img src="${esc(mediaUrl(item.image))}" alt="${esc(item.caption)}" />
            <div class="gallery-card-overlay"><span>${esc(displayLabel)}</span><strong>${esc(item.caption)}</strong></div>
          </button>`;
        })
        .join("");
    }
    bindGalleryInteractions();
  }

  function hydrateContactPage(cms) {
    const s = cms.site;
    if (!s) return;
    const items = document.querySelectorAll(".contact-detail-item");
    if (items.length >= 4) {
      const addrP = items[0].querySelector("p");
      if (addrP) addrP.textContent = s.addressFull;
      const telA = items[1].querySelector("a");
      if (telA) {
        telA.href = `tel:${s.phone.replace(/[^\d+]/g, "")}`;
        telA.textContent = s.phone;
      }
      const mailA = items[2].querySelector("a");
      if (mailA) {
        mailA.href = `mailto:${s.email}`;
        mailA.textContent = s.email;
      }
      const hrsP = items[3].querySelector("p");
      if (hrsP) hrsP.innerHTML = esc(s.contactHoursDetail).replace(/\n/g, "<br />");
    }
    const mapP = document.querySelector(".map-box p");
    if (mapP && s.mapNote) mapP.textContent = s.mapNote;
  }

  /* ---------------------------------------------------------
     8. Scroll Header Elevation & Reveal Choreography
     --------------------------------------------------------- */
  let revealObserver = null;

  function revealElement(el) {
    if (!el || el.classList.contains("revealed")) return;
    el.classList.add("revealed");
    const delay = Number.parseInt(el.style.getPropertyValue("--reveal-delay") || "0", 10) || 0;
    window.setTimeout(() => el.classList.add("reveal-done"), 680 + delay);
    if (revealObserver) revealObserver.unobserve(el);
  }

  function revealVisibleInViewport() {
    const cutoff = window.innerHeight * 0.96;
    document.querySelectorAll("[data-reveal]:not(.revealed)").forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= cutoff) {
        revealElement(el);
      }
    });
  }

  function tagRevealGroup(selector, direction = "up", stepMs = 80) {
    document.querySelectorAll(selector).forEach((el, idx) => {
      if (!el.hasAttribute("data-reveal")) {
        el.setAttribute("data-reveal", direction);
      }
      el.style.setProperty("--reveal-delay", `${Math.min(idx, 6) * stepMs}ms`);
    });
  }

  function refreshScrollReveals() {
    tagRevealGroup(".welcome-media, .inner-split-media", "left", 0);
    tagRevealGroup(".welcome-content, .inner-split-body", "right", 80);
    tagRevealGroup(".section-header, .section-header-row", "up", 0);
    tagRevealGroup(".stats-row .stat-item", "up", 65);
    tagRevealGroup(".academics-cards .academic-card", "up", 80);
    tagRevealGroup(".facilities-grid .facility-card", "up", 90);
    tagRevealGroup(".gallery-strip .gallery-item", "up", 70);
    tagRevealGroup(".cards-grid-3 .info-card, .cards-grid-4 .info-card", "up", 80);
    tagRevealGroup(".gallery-grid-full .gallery-card-full", "up", 55);
    tagRevealGroup(".holistic-collage-wrap, .admissions-banner", "scale", 40);

    if (revealObserver) {
      document.querySelectorAll("[data-reveal]:not(.revealed)").forEach((el) => {
        revealObserver.observe(el);
      });
    }
    revealVisibleInViewport();
  }

  function initScrollEffects() {
    const header = document.querySelector(".main-header");
    const syncHeader = () => {
      if (header) header.classList.toggle("scrolled", window.scrollY > 20);
    };
    syncHeader();

    document.documentElement.classList.add("reveal-ready");

    if ("IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) revealElement(entry.target);
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
      );
    }

    refreshScrollReveals();

    window.addEventListener(
      "scroll",
      () => {
        syncHeader();
        revealVisibleInViewport();
      },
      { passive: true }
    );
  }

  initScrollEffects();

  async function hydrateFromCms() {
    try {
      const res = await fetch(apiUrl("/api/cms"), { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (!json.ok || !json.data) return;
      liveCms = json.data;
      hydrateSharedChrome(liveCms);

      const page = window.location.pathname.split("/").pop().toLowerCase() || "index.html";
      if (page === "" || page === "index.html") hydrateHomePage(liveCms);
      else if (page === "about.html") hydrateAboutPage(liveCms);
      else if (page === "academics.html") hydrateAcademicsPage(liveCms);
      else if (page === "facilities.html") hydrateFacilitiesPage(liveCms);
      else if (page === "admissions.html") hydrateAdmissionsPage(liveCms);
      else if (page === "gallery.html") hydrateGalleryPage(liveCms);
      else if (page === "contact.html") hydrateContactPage(liveCms);
      refreshScrollReveals();
    } catch {
      // Static HTML fallback remains visible if server API is unavailable
    }
  }

  hydrateFromCms();
})();
