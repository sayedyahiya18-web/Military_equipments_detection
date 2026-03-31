/* ═══════════════════════════════════════════════════════
   SENTINEL — Landing Page Scroll + Interactions
   ═══════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ── Tank Scroll Animation ────────────────────────────
  const frames = document.querySelectorAll('.tank-frame');
  const totalFrames = frames.length;
  const hero = document.getElementById('hero');
  const spacer = document.getElementById('scrollSpacer');

  if (frames.length && hero && spacer) {
    // Pin the hero section during scroll
    const heroRect = hero.getBoundingClientRect();

    window.addEventListener('scroll', () => {
      const scrollTop = window.scrollY;
      const heroTop = hero.offsetTop;
      const spacerEnd = spacer.offsetTop + spacer.offsetHeight;
      const scrollRange = spacerEnd - heroTop - window.innerHeight;

      if (scrollRange <= 0) return;

      // Calculate which frame to show
      const progress = Math.max(0, Math.min(1, (scrollTop - heroTop) / scrollRange));
      const frameIndex = Math.min(totalFrames - 1, Math.floor(progress * totalFrames));

      frames.forEach((f, i) => {
        f.classList.toggle('active', i === frameIndex);
      });

      // Sticky hero during scroll
      if (scrollTop >= heroTop && scrollTop < spacerEnd - window.innerHeight) {
        hero.style.position = 'sticky';
        hero.style.top = '0';
      }
    });
  }

  // ── Nav Scroll Effect ────────────────────────────────
  const nav = document.getElementById('nav');
  if (nav) {
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 50);
    });
  }

  // ── Scroll Reveal Animation ────────────────────────────
  const revealEls = document.querySelectorAll('.section-tag, .section-title, .section-desc, .about-card, .step, .tech-item');
  revealEls.forEach(el => el.classList.add('fade-up'));

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });

  revealEls.forEach(el => revealObserver.observe(el));

  // ── Smooth Scroll for Nav Links ───────────────────────
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (href && href.startsWith('#')) {
        e.preventDefault();
        const target = document.querySelector(href);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  });

})();
