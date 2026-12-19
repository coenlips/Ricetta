'use strict';

/* Taal van de app. De teksten in de code zijn Nederlands; tt('…') geeft de vertaling in de gekozen taal
   (Engels staat in en.js, met de Nederlandse tekst als sleutel). Variabelen met {naam}: tt('{n} recepten', { n }).
   Eerste keer: de taal van de browser (Nederlands als die in de lijst staat, anders Engels).
   Daarna geldt de keuze uit Instellingen → Taal (per toestel, en bij je account voor de mails). */
const I18N = (() => {
  const KEY = 'ricetta-lang';
  const LANGS = { nl: 'Nederlands', en: 'English' };
  const LOCALE = { nl: 'nl-NL', en: 'en-GB' };
  function detect() {
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (const l of list) {
      const c = String(l).toLowerCase().slice(0, 2);
      if (c === 'nl') return 'nl';
      if (c === 'en') return 'en';
    }
    return 'en';   // een andere taal: Engels
  }
  let chosen = null;
  try { chosen = localStorage.getItem(KEY); } catch { /* geen opslag */ }
  if (!LANGS[chosen]) chosen = null;
  // Voor tests en een gedeelde link: ?lang=en of ?lang=nl
  try { const q = new URLSearchParams(location.search).get('lang'); if (LANGS[q]) { chosen = q; localStorage.setItem(KEY, q); } } catch { /* */ }
  // Gekozen taal, anders die van de browser (Nederlands bij een Nederlandstalige browser, anders Engels)
  const READY = true;
  const lang = chosen || (READY ? detect() : 'nl');
  try { document.documentElement.lang = lang; } catch { /* */ }

  const missing = new Set();
  const fill = (s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
  function tt(s, v) {
    if (lang !== 'nl' && s != null) {
      const dict = typeof I18N_EN !== 'undefined' ? I18N_EN : null;
      const x = dict && Object.prototype.hasOwnProperty.call(dict, s) ? dict[s] : null;
      if (x != null) return fill(x, v);
      if (!missing.has(s)) { missing.add(s); if (I18N.debug) console.warn('[i18n] geen vertaling:', s); }
    }
    return fill(s, v);
  }
  // Meervoud: tn(n, '{n} recept', '{n} recepten')
  // n hoort een getal te zijn; staat er (bijv. uit een back-up of gedeeld recept) tekst in, dan mag dat nooit html worden
  const tn = (n, one, many, v = {}) => tt(n === 1 ? one : many, { n: n == null || typeof n === 'number' ? n : String(n).replace(/[<>&"']/g, ''), ...v });
  // '6 december 2026' → '6 December 2026'
  const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const date = s => (lang === 'nl' || !s ? s : String(s).replace(new RegExp('\\b(' + MONTHS.join('|') + ')\\b', 'g'), m => MONTHS_EN[MONTHS.indexOf(m)]));
  function set(l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem(KEY, l); } catch { /* */ }
  }
  // Vaste teksten in index.html (labels, knoppen, titel) vertalen zodra de pagina er is
  function applyStatic() {
    if (lang === 'nl') return;
    document.querySelectorAll('[aria-label],[title],[data-i18n]').forEach(el => {
      for (const a of ['aria-label', 'title']) if (el.hasAttribute(a)) el.setAttribute(a, tt(el.getAttribute(a)));
      if (el.hasAttribute('data-i18n')) el.textContent = tt(el.textContent.trim());
    });
    document.title = tt(document.title);
    const d = document.querySelector('meta[name=description]');
    if (d) d.content = tt(d.content);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyStatic); else setTimeout(applyStatic);
  return {
    tt, tn, set, detect, date, LANGS, missing, READY, debug: false,
    get lang() { return lang; },
    get chosen() { return chosen; },
    get locale() { return LOCALE[lang]; },
  };
})();
const tt = I18N.tt, tn = I18N.tn;
