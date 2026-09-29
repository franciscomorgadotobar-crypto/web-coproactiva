(function () {
  'use strict';

  const CONSENT_KEY = 'coproactiva_analytics_consent_v1';
  const THEME_KEY = 'theme';
  const SCRIPT_URL = document.currentScript && document.currentScript.src
    ? document.currentScript.src
    : window.location.href;
  const SITE_ROOT = new URL('../', SCRIPT_URL);

  (function applyStoredTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {}
    if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  })();

  function syncThemeToggle() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.querySelectorAll('#themeToggle,#themeToggleMob').forEach(function (b) {
      if (b) b.textContent = dark ? '☀' : '☾';
    });
  }

  function toggleTheme() {
    const root = document.documentElement;
    const dark = root.getAttribute('data-theme') === 'dark';
    if (dark) {
      root.removeAttribute('data-theme');
      try { localStorage.setItem(THEME_KEY, 'light'); } catch (_) {}
    } else {
      root.setAttribute('data-theme', 'dark');
      try { localStorage.setItem(THEME_KEY, 'dark'); } catch (_) {}
    }
    syncThemeToggle();
  }

  function bindThemeToggle() {
    document.querySelectorAll('#themeToggle,#themeToggleMob').forEach(function (b) {
      if (b) b.addEventListener('click', toggleTheme);
    });
    syncThemeToggle();
  }

  function siteHref(path) {
    return new URL(path, SITE_ROOT).href;
  }

  function pushEvent(name, params) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: name }, params || {}));
  }

  function updateConsent(value) {
    const granted = value === 'granted';
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch (_) {}

    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: granted ? 'granted' : 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    }
    pushEvent('consent_update', { analytics_consent: value });
  }

  function createConsentBanner() {
    if (document.getElementById('consent-banner')) return;
    const banner = document.createElement('aside');
    banner.id = 'consent-banner';
    banner.className = 'consent-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Preferencias de cookies');
    banner.setAttribute('aria-live', 'polite');
    banner.innerHTML =
      '<div class="consent-inner">' +
        '<div class="consent-copy">' +
          '<strong>Tu privacidad importa</strong>' +
          '<p>Usamos almacenamiento necesario para recordar tus preferencias y, solo si lo autorizas, medición de Google Analytics para mejorar el sitio. <a data-cookie-policy>Ver política de cookies</a>.</p>' +
        '</div>' +
        '<div class="consent-actions">' +
          '<button class="consent-btn" id="consent-reject" type="button">Rechazar medición</button>' +
          '<button class="consent-btn primary" id="consent-accept" type="button">Aceptar medición</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(banner);
    const policyLink = banner.querySelector('[data-cookie-policy]');
    if (policyLink) policyLink.href = siteHref('politica-de-cookies/index.html');

    const accept = document.getElementById('consent-accept');
    const reject = document.getElementById('consent-reject');
    accept.addEventListener('click', function () {
      updateConsent('granted');
      banner.hidden = true;
    });
    reject.addEventListener('click', function () {
      updateConsent('denied');
      banner.hidden = true;
    });
  }

  function showConsentBanner() {
    createConsentBanner();
    const banner = document.getElementById('consent-banner');
    banner.hidden = false;
    const firstButton = banner.querySelector('button');
    if (firstButton) firstButton.focus();
  }

  function locationFor(element) {
    if (element.dataset.ctaLocation) return element.dataset.ctaLocation;
    const section = element.closest('section,header,footer,nav,article');
    if (!section) return 'unknown';
    return section.id || section.getAttribute('aria-label') || section.tagName.toLowerCase();
  }

  function bindMeasurement() {
    document.querySelectorAll('a[href*="wa.me"]').forEach(function (link) {
      link.addEventListener('click', function () {
        pushEvent('click_whatsapp', {
          lead_method: 'whatsapp',
          cta_location: locationFor(link),
          page_path: window.location.pathname
        });
      });
    });

    document.querySelectorAll('a[href$="#contacto"],a[href*="/diagnostico-condominio"]').forEach(function (link) {
      link.addEventListener('click', function () {
        pushEvent('click_diagnostico', {
          cta_location: locationFor(link),
          page_path: window.location.pathname
        });
      });
    });

    document.querySelectorAll('form[data-lead-form]').forEach(function (form) {
      let started = false;
      form.addEventListener('input', function () {
        if (started) return;
        started = true;
        pushEvent('start_form', {
          form_id: form.id || form.dataset.formId || 'contact_form',
          page_path: window.location.pathname
        });
      }, { passive: true });
    });
  }

  function bindCookieSettings() {
    document.querySelectorAll('[data-cookie-settings]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        showConsentBanner();
      });
    });
  }

  function bindMobileMenu() {
    const toggle = document.querySelector('[data-menu-toggle]');
    const menu = document.querySelector('[data-mobile-menu]');
    if (!toggle || !menu) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'page-mobile-menu-backdrop';
    document.body.appendChild(backdrop);
    function close() {
      menu.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    }
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      const open = menu.classList.toggle('is-open');
      backdrop.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    menu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', close);
    });
    backdrop.addEventListener('click', close);
    backdrop.addEventListener('touchstart', close, { passive: true });
    document.addEventListener('click', function (e) {
      if (menu.classList.contains('is-open') && !menu.contains(e.target) && !toggle.contains(e.target)) close();
    });
    window.addEventListener('scroll', function () {
      if (menu.classList.contains('is-open')) close();
    }, { passive: true });
  }

  window.coproactivaTrackLead = function (details) {
    pushEvent('generate_lead', Object.assign({
      currency: 'CLP',
      value: 0,
      lead_method: 'form',
      page_path: window.location.pathname
    }, details || {}));
  };

  document.addEventListener('DOMContentLoaded', function () {
    let consent = null;
    try {
      consent = localStorage.getItem(CONSENT_KEY);
    } catch (_) {}
    if (consent !== 'granted' && consent !== 'denied') createConsentBanner();
    bindMeasurement();
    bindCookieSettings();
    bindMobileMenu();
    bindThemeToggle();
  });
})();
