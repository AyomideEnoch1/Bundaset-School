/**
 * Bundaset School — Interactive Site Script
 */
(function () {
  "use strict";

  /* ---------------------------------------------------------
     1. Hero Carousel
     --------------------------------------------------------- */
  const slides = Array.from(document.querySelectorAll(".hero-slide"));
  const dots = Array.from(document.querySelectorAll(".hero-dot"));
  const prevBtn = document.getElementById("hero-prev");
  const nextBtn = document.getElementById("hero-next");
  let currentSlide = 0;
  let autoplayTimer = null;

  function goToSlide(index) {
    if (!slides.length) return;
    currentSlide = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => slide.classList.toggle("active", i === currentSlide));
    dots.forEach((dot, i) => dot.classList.toggle("active", i === currentSlide));
  }

  function startAutoplay() {
    stopAutoplay();
    autoplayTimer = window.setInterval(() => {
      goToSlide(currentSlide + 1);
    }, 6000);
  }

  function stopAutoplay() {
    if (autoplayTimer) {
      window.clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
  }

  if (prevBtn && nextBtn) {
    prevBtn.addEventListener("click", () => {
      goToSlide(currentSlide - 1);
      startAutoplay();
    });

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

  startAutoplay();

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
     3. Active Nav Highlight on Scroll
     --------------------------------------------------------- */
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.forEach((item) => item.classList.remove("active"));
      link.classList.add("active");
    });
  });

  /* ---------------------------------------------------------
     4. Modals & Placeholder Info Dialogs
     --------------------------------------------------------- */
  const openModalButtons = document.querySelectorAll("[data-open-modal]");
  const infoTriggers = document.querySelectorAll("[data-modal-info]");
  const closeModalButtons = document.querySelectorAll("[data-close-modal]");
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

  openModalButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute("data-open-modal");
      openModal(document.getElementById(targetId));
    });
  });

  infoTriggers.forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const title = trigger.getAttribute("data-modal-info") || "Bundaset School";
      if (infoTitle) infoTitle.textContent = title;
      if (infoBody) {
        infoBody.textContent = `This is a placeholder view for "${title}" on the Bundaset School website. Share your official text, documents, and policies whenever ready to populate this section.`;
      }
      openModal(infoModal);
    });
  });

  closeModalButtons.forEach((btn) => {
    btn.addEventListener("click", closeAllModals);
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) {
        closeAllModals();
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllModals();
    }
  });

  /* ---------------------------------------------------------
     5. Gallery Filtering & Lightbox (Home + Gallery Page)
     --------------------------------------------------------- */
  const galleryItems = Array.from(document.querySelectorAll(".gallery-item, .gallery-card-full"));
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  const galleryModal = document.getElementById("gallery-modal");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxPrev = document.getElementById("lightbox-prev");
  const lightboxNext = document.getElementById("lightbox-next");
  const openFullGalleryBtn = document.getElementById("open-full-gallery");
  let currentGalleryIndex = 0;

  function getVisibleGalleryItems() {
    return galleryItems.filter((item) => !item.hasAttribute("hidden"));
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
    if (lightboxCaption) {
      lightboxCaption.textContent = caption;
    }
    openModal(galleryModal);
  }

  galleryItems.forEach((item) => {
    item.addEventListener("click", () => {
      const visible = getVisibleGalleryItems();
      const idx = visible.indexOf(item);
      showGalleryItem(idx >= 0 ? idx : 0);
    });
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const category = btn.getAttribute("data-filter") || "all";
      filterButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      galleryItems.forEach((item) => {
        const itemCategory = item.getAttribute("data-category") || "all";
        if (category === "all" || itemCategory === category) {
          item.removeAttribute("hidden");
        } else {
          item.setAttribute("hidden", "");
        }
      });
    });
  });

  if (openFullGalleryBtn) {
    openFullGalleryBtn.addEventListener("click", (e) => {
      if (openFullGalleryBtn.tagName === "BUTTON") {
        showGalleryItem(0);
      }
    });
  }

  if (lightboxPrev) {
    lightboxPrev.addEventListener("click", () => showGalleryItem(currentGalleryIndex - 1));
  }

  if (lightboxNext) {
    lightboxNext.addEventListener("click", () => showGalleryItem(currentGalleryIndex + 1));
  }

  /* ---------------------------------------------------------
     6. Forms (Admission, Login, Contact, Search, Newsletter)
     --------------------------------------------------------- */
  function wireFeedbackForm(formId, feedbackId, message) {
    const form = document.getElementById(formId);
    const feedback = document.getElementById(feedbackId);
    if (form && feedback) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        feedback.textContent = message;
        form.reset();
      });
    }
  }

  wireFeedbackForm(
    "admission-form",
    "admission-feedback",
    "Thank you! Your admission enquiry for Bundaset School has been recorded."
  );
  wireFeedbackForm(
    "page-admission-form",
    "page-admission-feedback",
    "Thank you! Our Bundaset admissions team has received your child's enquiry and will reach out shortly."
  );
  wireFeedbackForm(
    "contact-page-form",
    "contact-page-feedback",
    "Thank you for contacting Bundaset School! We will reply within one school day."
  );

  const loginForm = document.getElementById("login-form");
  const loginFeedback = document.getElementById("login-feedback");
  if (loginForm && loginFeedback) {
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      loginFeedback.textContent = "Parent Portal placeholder: connect your school SIS endpoint to enable sign-in.";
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

  const newsletterForm = document.getElementById("newsletter-form");
  const newsletterFeedback = document.getElementById("newsletter-feedback");
  if (newsletterForm && newsletterFeedback) {
    newsletterForm.addEventListener("submit", (e) => {
      e.preventDefault();
      newsletterFeedback.style.color = "#FDE68A";
      newsletterFeedback.textContent = "Subscribed to Bundaset updates!";
      newsletterForm.reset();
    });
  }
})();
