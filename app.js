'use strict';

// Verhoog dit bij elke nieuwe versie, samen met VERSION in sw.js.
const APP_VERSION = '1.95.0 · 1 januari 2027';

/* ---------- Hulpfuncties ---------- */

const $ = sel => document.querySelector(sel);
const view = $('#view');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Controle bij het openen van een recept: korte technische stappen (geen inhoud), voor als openen niet lukt
const Trace = { t0: 0, log: [], start(s) { this.t0 = performance.now(); this.log = []; this.add(s); },
  add(s) { this.log.push(`${Math.round(performance.now() - this.t0)}ms ${s}`); if (this.log.length > 40) this.log.shift(); } };
addEventListener('error', e => Trace.add('fout: ' + (e.message || e)));
addEventListener('unhandledrejection', e => Trace.add('fout (async): ' + ((e.reason && e.reason.message) || e.reason)));

const ICONS = {
  whatsapp: '<svg viewBox="0 0 24 24"><path d="M3.5 20.5l1.3-4.2A8.6 8.6 0 1 1 8 19.3z"/><path d="M9 8.2c-.6.5-.8 1.3-.4 2.3.9 2.2 2.6 3.9 4.8 4.8 1 .4 1.8.2 2.3-.4l.4-1.2-2-1.2-1 .9c-1-.5-1.8-1.3-2.3-2.3l.9-1-1.2-2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6.5L20.5 7"/></svg>',
  bug: '<svg viewBox="0 0 24 24"><path d="M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z"/><path d="M12 9v9M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 19l3-2M19 19l-3-2M10 5 9 3M14 5l1-2"/></svg>',
  idea: '<svg viewBox="0 0 24 24"><path d="M12 5a5.5 5.5 0 0 0-3.3 9.9c.5.4.8 1 .8 1.6v.5h5v-.5c0-.6.3-1.2.8-1.6A5.5 5.5 0 0 0 12 5z"/><path d="M9.5 19.5h5M10.5 22h3"/><path d="M12 .8v2M4.3 3.6l1.4 1.4M19.7 3.6l-1.4 1.4M1.3 10.5h2M20.7 10.5h2"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h4"/></svg>',
  shuffle: '<svg viewBox="0 0 48 48" class="shuf"><g class="shuf-arrows"><path d="M38.7 15.5A17 17 0 0 0 9.3 15.5"/><path d="M9.3 32.5A17 17 0 0 0 38.7 32.5"/><path class="head" d="M7.2 19.1L6.6 12.1L13.5 16.1Z"/><path class="head" d="M40.8 28.9L41.4 35.9L34.5 31.9Z"/></g><g class="shuf-sq"><rect class="sq sq-a" x="15.5" y="15.5" width="11" height="11" rx="2"/><rect class="sq sq-b" x="21.5" y="21.5" width="11" height="11" rx="2"/></g></svg>',
  pot: '<svg viewBox="0 0 24 24"><path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M3 11h18"/><path d="M6 8.5h12"/><path d="M10.5 8.5V7a1.5 1.5 0 0 1 3 0v1.5"/><path d="M3 13.5h2M19 13.5h2"/></svg>',
  news: '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  shared: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0"/><path d="M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.2 14.2a6.2 6.2 0 0 1 4 5.8"/></svg>',
  timerPlus: '<svg viewBox="0 0 24 24"><circle cx="10" cy="14" r="7"/><path d="M10 10.5v3.5l2.2 1.6"/><path d="M8 3.5h4M10 3.5V7"/><path d="M19.5 2.5v6M16.5 5.5h6"/></svg>',
  basketPlus: '<svg viewBox="0 0 24 24"><path d="M5.5 10V8.5a4.5 4.5 0 0 1 8.2-2.6"/><path d="M2 10h16l-1.5 9.2a1.5 1.5 0 0 1-1.5 1.3H5a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M7 13.5v3.5M10 13.5v3.5M13 13.5v3.5"/><path d="M19.5 2.5v6M16.5 5.5h6"/></svg>',
  basketShare: '<svg viewBox="0 0 24 24"><path d="M5.5 10V8.5a4.5 4.5 0 0 1 8.2-2.6"/><path d="M2 10h16l-1.5 9.2a1.5 1.5 0 0 1-1.5 1.3H5a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M7 13.5v3.5M10 13.5v3.5M13 13.5v3.5"/><path d="M19.5 8.5v-6M16.8 5.2l2.7-2.7 2.7 2.7"/></svg>',
  bounce: '<svg viewBox="0 0 24 24"><path d="M8.2 11.6c3-1.6 5.4-.4 6.8 9.4 1-5.6 2.4-9.2 4-11.2" stroke-width="2.6"/><circle cx="19.6" cy="5.6" r="3.4" fill="currentColor" stroke="none"/><circle cx="5.2" cy="13.4" r="1.5" fill="currentColor" stroke="none"/><circle cx="2.4" cy="17.6" r="1.5" fill="currentColor" stroke="none"/></svg>',
  basket: '<svg viewBox="0 0 24 24"><path d="M7.5 10V8.5a4.5 4.5 0 0 1 9 0V10"/><path d="M3 10h18l-1.6 9.2a1.5 1.5 0 0 1-1.5 1.3H6.1a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 13.5v3.5M12 13.5v3.5M15 13.5v3.5"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.5 9.2 4.7 4.7 0 0 0 7 18.5z"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5"/><path d="M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4L20 20"/></svg>',   /* vergrootglas: zoeken en filters */
  plate: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12.5" r="5.5"/><circle cx="12" cy="12.5" r="2.6"/><path d="M3 4v4.5a1.5 1.5 0 0 0 3 0V4M4.5 9.5V20M21 4c-1.7 0-2.6 2.2-2.6 5.2 0 1.6.9 2.3 2.6 2.3M21 4v16"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 8.5v6M9 11.5h6"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
  cook: '<svg viewBox="0 0 24 24"><path d="M7 13.5a3.5 3.5 0 1 1 1.3-6.75 4 4 0 0 1 7.4 0A3.5 3.5 0 1 1 17 13.5"/><path d="M7 13.5V19a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-5.5M7 16.5h10"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  chain: '<svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  unchain: '<svg viewBox="0 0 24 24"><path d="M15 13.5l4.4-2.5a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M9 10.5l-4.4 2.5a4.5 4.5 0 0 0 6.4 6.4l1-1"/><path d="M8 3v2M3 8h2M16 21v-2M21 16h-2"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5v13c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 6.5h16"/><path d="M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5"/><path d="M6 6.5l.9 12.6a2 2 0 0 0 2 1.9h6.2a2 2 0 0 0 2-1.9L18 6.5"/><path d="M10 10.5v6M14 10.5v6"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="8.7" cy="9.6" r="1.6"/><path d="M4 17l4.8-4.6 3.4 3.2 3.2-3.6 5 5"/></svg>',
};

// Een recept kan meerdere categorieën hebben. Oudere recepten hebben nog één 'category'.
const catsOf = r => {
  const list = Array.isArray(r.categories) ? r.categories : (r.category ? [r.category] : []);
  return [...new Set(list.map(c => String(c).trim()).filter(Boolean))];
};
// Komma-gescheiden tekst naar een lijst; bij dubbele (hoofdletterongevoelig) telt de eerste schrijfwijze
const splitCats = text => {
  const seen = new Map();
  String(text).split(',').map(c => c.trim()).filter(Boolean).forEach(c => { if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c); });
  return [...seen.values()];
};

// Websitenaam uit een adres, zonder te crashen op een vreemd adres
const siteOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// Gang: een aparte indeling naast de vrije categorieën. De lijst met gangen is in te
// stellen en wordt als record '__settings' bewaard, zodat hij meegaat met de back-up.
const DEFAULT_COURSES = ['Ontbijt', 'Lunch', 'Voorgerecht', 'Tussengerecht', 'Hoofdgerecht', 'Nagerecht', 'Patisserie'];
const AppSettings = {
  data: { id: '__settings', courses: DEFAULT_COURSES.slice(), migrated: 0 },
  async load() {
    const r = await DB.get('__settings');
    if (r && Array.isArray(r.courses)) this.data = r;
    return this.data;
  },
  save() { return DB.put(this.data); },
};
const courseList = () => AppSettings.data.courses;
const coursesOf = r => courseList().filter(c => (r.courses || []).includes(c));

/* ---------- Recepten koppelen ---------- */
// r.links = [{ id, kind }] met kind 'part' (onderdeel, bijv. pizzadeeg) of 'with' (lekker met).
// Koppel je A aan B, dan ziet B dat vanzelf ('Gebruikt in' of 'Lekker met').
const LINK_KINDS = { part: tt('Onderdeel'), with: tt('Lekker met') };
const recipeById = id => state.recipes.find(x => x.id === id) || state.recipes.find(x => String(x.id) === String(id)) || state.lent.get(String(id));
// Recept ophalen op id. Oudere recepten (bijv. van de server of een import) kunnen een getal als id hebben,
// terwijl het adres altijd tekst is: dan ook op het getal zoeken.
async function getRecipe(id) {
  const r = await DB.get(id);
  if (r) return r;
  if (/^\d+(\.\d+)?$/.test(String(id))) { const n = await DB.get(Number(id)); if (n) return n; }
  return recipeById(id) || null;
}
const linksOf = r => (Array.isArray(r.links) ? r.links : [])
  .filter(l => l && LINK_KINDS[l.kind] && l.id !== r.id && recipeById(l.id));
function relatedOf(r) {
  const parts = [], withs = [], usedIn = [];
  for (const l of linksOf(r)) (l.kind === 'part' ? parts : withs).push(recipeById(l.id));
  for (const o of state.recipes) {
    if (o.id === r.id) continue;
    const l = linksOf(o).find(x => x.id === r.id);
    if (!l) continue;
    if (l.kind === 'part') usedIn.push(o);
    else if (!withs.includes(o)) withs.push(o);
  }
  return { parts, usedIn: usedIn.filter(x => !parts.includes(x)), withs: withs.filter(x => !parts.includes(x) && !usedIn.includes(x)) };
}
// Herkennen of een ingrediënt een ander recept noemt. Tolerant: hoofdletters, accenten, meervoud
// (hoorntje/hoorntjes) en een kleine typefout (oublihoorntjes/oubliehoorntjes) tellen mee, en elk
// betekenisvol deel van de naam ('Pizzasaus van oma' → 'pizzasaus', 'Oubliehoorntjes en cups maken' → 'oubliehoorntjes').
const LINK_STOP = new Set(['maken', 'zelfgemaakte', 'zelfgemaakt', 'huisgemaakte', 'huisgemaakt', 'recept', 'basis', 'basisrecept',
  'snelle', 'simpele', 'makkelijke', 'klassieke', 'lekkere', 'heerlijke', 'oma', 'opa', 'mama', 'papa', 'van', 'met', 'en', 'of',
  'de', 'het', 'een', 'voor', 'in', 'uit', 'op', 'aan', 'zonder', 'extra', 'echte', 'originele', 'italiaanse', 'hollandse']);
const normWord = w => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function sameWord(a, b) {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length >= 4 && ['s', 'en', 'e', "'s"].some(x => s + x === l)) return true;   // meervoud
  const d = editDistance(a, b);
  return (s.length >= 6 && d <= 1) || (s.length >= 10 && d <= 2);
}
const wordsOf = text => [...String(text).matchAll(/[\p{L}\p{N}]+/gu)].map(m => ({ w: normWord(m[0]), start: m.index, end: m.index + m[0].length }));
// Zoekt in de regels een stuk van de receptnaam; geeft { i, phrase } (phrase = de tekst zoals in de regel)
function findRecipeInLines(ingrLines, recipe, skip = new Set()) {
  const tw = wordsOf(recipe.title).map(t => t.w);
  const cands = [];
  for (let n = tw.length; n >= 1; n--) for (let s = 0; s + n <= tw.length; s++) {
    const part = tw.slice(s, s + n);
    if (n === 1 && (part[0].length < 5 || LINK_STOP.has(part[0]))) continue;
    if (n > 1 && part.every(w => LINK_STOP.has(w))) continue;
    cands.push(part);
  }
  for (const part of cands) {
    for (let i = 0; i < ingrLines.length; i++) {
      const l = ingrLines[i];
      if (l.startsWith('#') || l.startsWith('@') || skip.has(i)) continue;
      const lw = wordsOf(l);
      for (let k = 0; k + part.length <= lw.length; k++) {
        if (part.every((w, j) => sameWord(w, lw[k + j].w))) return { i, phrase: l.slice(lw[k].start, lw[k + part.length - 1].end) };
      }
    }
  }
  return null;
}
// Welk ingrediënt noemt welk onderdeel? Geeft per regelnummer { recipe, phrase }.
function ingredientLinks(ingrLines, parts) {
  const found = new Map();
  for (const p of parts) {
    const hit = findRecipeInLines(ingrLines, p, new Set(found.keys()));
    if (hit) found.set(hit.i, { recipe: p, phrase: hit.phrase });
  }
  return found;
}
// Recept zonder foto: één van 8 getekende borden, vast per recept (zelfde recept = zelfde plaatje)
const PLACEHOLDERS = 8;
const hashStr = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const placeholder = key => `images/placeholders/p${hashStr(key) % PLACEHOLDERS + 1}.svg`;
// Zoeken: hoofdletters en accenten tellen niet mee ("ragu" vindt "Ragú" en andersom, "boeuf" vindt "bœuf")
const searchKey = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ß/g, 'ss');
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function linkIngredientHtml(html, link) {
  const re = new RegExp(escRe(esc(link.phrase)), 'i');
  const id = esc(link.recipe.id);
  const marked = re.test(html) ? html.replace(re, m => `<a class="ing-link" href="#/r/${id}" data-link="${id}">${m}</a>`) : html;
  return `${marked}<a class="ing-go" href="#/r/${id}" data-link="${id}" aria-label="${tt('Open het recept {t}', { t: esc(link.recipe.title) })}">${tt('recept')} ›</a>`;
}
function linkCard(x) {
  return `<a class="link-card" href="#/r/${esc(x.id)}" data-link="${esc(x.id)}">${x.photo
    ? `<img src="${esc(x.photo)}" alt="" loading="lazy">` : `<img src="${placeholder(x.id)}" alt="" loading="lazy">`}<b>${esc(x.title)}</b></a>`;
}
function relatedHtml(r) {
  const { parts, usedIn, withs } = relatedOf(r);
  if (!parts.length && !usedIn.length && !withs.length) return '';
  const group = (t, list) => list.length ? `<p class="links-sub">${t}</p><div class="link-cards">${list.map(linkCard).join('')}</div>` : '';
  return `<section class="links-box"><h3>${tt('Hoort bij dit recept')}</h3>${group(tt('Onderdelen'), parts)}${group(tt('Gebruikt in'), usedIn)}${group(tt('Lekker met'), withs)}</section>`;
}
// Naar een gekoppeld recept; het terug-pijltje brengt je weer terug
function goRecipe(id, fromId) {
  if (fromId) state.backStack = [...(state.backStack || []), fromId];
  location.hash = '#/r/' + encodeURIComponent(id);
}
// Kookstand: gekoppeld recept als spiekvenster, zodat je je plek niet kwijtraakt
function openPeek(x, fromId) {
  const ing = ingrForShow(x), st = lines(x.steps).map(noAt);
  const sheet = openAccSheet(`
    <div class="sheet-head"><h3>${esc(x.title)}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
    <div class="peek">
      <h4>${tn(x.servings || 1, 'Ingrediënten ({n} portie)', tt('Ingrediënten ({n} porties)'))}</h4>
      <ul>${ing.map(l => l.startsWith('#') ? `<li class="peek-sub">${esc(l.replace(/^#+\s*/, ''))}</li>` : `<li>${esc(l.replace(/^@\s*/, ''))}</li>`).join('')}</ul>
      <h4>${tt('Bereiding')}</h4>
      <ol>${st.map(l => l.startsWith('#') ? `<li class="peek-sub">${esc(l.replace(/^#+\s*/, ''))}</li>` : `<li>${esc(l)}</li>`).join('')}</ol>
      <button class="btn ghost" id="peekOpen">${tt('Open het hele recept')}</button>
    </div>`, x.title);
  sheet.$('#peekOpen').onclick = () => { sheet.close(); setCookMode(false); goRecipe(x.id, fromId); };
}

/* ---------- Vegetarisch en vegan ---------- */
// Per recept r.diet = 'vegetarisch' | 'vegan' | ''. Logo's (cirkel met blaadje) als SVG-symbolen,
// eenmalig in de pagina gezet en daarna overal hergebruikt.
const DIETS = {
  vegetarisch: { label: tt('Vegetarisch'), tip: tt('Vegetarisch: zonder vlees en vis'), bg: '#008C44', fg: '#FFF200' },
  vegan: { label: tt('Vegan'), tip: tt('Vegan: zonder vlees, vis, zuivel, eieren en andere dierlijke producten'), bg: '#FFF200', fg: '#008C44' },
};
const DIET_LEAF = 'M 142.765625 170.960938 C 142.765625 170.960938 143.359375 167.660156 143.570312 166.1875 C 144.9375 157.621094 145.78125 148.902344 147.960938 140.515625 C 150.542969 130.914062 153.304688 120.691406 157.824219 111.761719 C 158.652344 110.398438 159.984375 107.765625 161.953125 107.871094 C 167.117188 107.472656 172.328125 105.792969 176.566406 102.683594 C 179.730469 100.351562 182.222656 97.722656 183.988281 94.183594 C 185.347656 90.601562 185.925781 87.078125 185.90625 83.238281 C 185.964844 79.773438 186.503906 76.65625 187.847656 73.457031 C 188.136719 72.574219 188.480469 71.714844 188.414062 70.765625 C 186.445312 70.5625 183.910156 72.242188 182.097656 72.914062 C 177.804688 74.34375 173.097656 74.96875 168.675781 75.828125 C 165.082031 76.4375 161.800781 77.46875 158.828125 79.65625 C 153.953125 83.109375 151.515625 87.371094 149.691406 93.027344 C 148.917969 96.214844 148.269531 99.90625 148.496094 103.175781 L 148.667969 103.550781 C 149.492188 103.273438 150.917969 100.761719 151.378906 100.015625 C 154.289062 95.507812 157.160156 91.425781 161.5625 88.097656 C 162.289062 87.660156 166.445312 85.378906 166.964844 86.507812 C 166.894531 87.980469 164.511719 90.039062 163.558594 91.21875 C 154.984375 101.328125 149.953125 114.890625 145.472656 127.183594 C 143.007812 133.988281 141.472656 141.199219 138.574219 147.796875 C 138.4375 148.035156 138.230469 148.515625 137.972656 148.636719 C 137.175781 147.84375 136.71875 145.929688 136.390625 144.867188 C 135.074219 140.195312 133.921875 135.355469 132.585938 130.683594 C 129.308594 118.332031 125.429688 103.886719 117.890625 93.34375 C 112.113281 85.710938 104.347656 77.046875 95.0625 73.722656 C 94.945312 73.726562 94.707031 73.730469 94.589844 73.730469 C 94.246094 74.472656 95.0625 75.027344 95.519531 75.539062 C 106.679688 86.945312 115.65625 102.515625 120.496094 117.609375 C 125.515625 133.4375 130.246094 150.335938 133.046875 166.726562 C 133.285156 168.050781 133.582031 169.664062 133.910156 170.960938 C 133.910156 170.960938 136.917969 171.148438 138.324219 171.148438 C 139.726562 171.148438 142.765625 170.960938 142.765625 170.960938';
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${
  Object.entries(DIETS).map(([k, d]) => `<symbol id="diet-${k}" viewBox="-8 -8 216 216" overflow="visible"><circle cx="100" cy="100" r="100" fill="${d.bg}"/><path fill="${d.fg}" transform="translate(-76.875 -49.6875) scale(1.25)" d="${DIET_LEAF}"/></symbol>`).join('')
}</defs></svg>`);
const dietOf = r => (r && DIETS[r.diet] ? r.diet : '');
// Logo met tekst; met tip een uitleg bij aanwijzen (muis) of aantikken (iPhone)
function dietBadge(kind, { tip = true, text = true } = {}) {
  const d = DIETS[kind];
  if (!d) return '';
  const attrs = tip ? ` role="img" aria-label="${d.tip}" data-tip="${d.tip}" tabindex="0"` : '';
  return `<span class="diet diet-${kind}"${attrs}><svg viewBox="-8 -8 216 216" overflow="visible" aria-hidden="true"><use href="#diet-${kind}"/></svg>${text ? `<span class="diet-text">${d.label}</span>` : ''}</span>`;
}
// Oude categorieën als 'Vega' worden omgezet naar het vinkje (en verdwijnen als categorie)
const DIET_WORD_RE = /^(vega|veggie|vegetarisch|vegetarian|vegan|veganistisch|plantaardig)$/i;
function dietFromWords(r) {
  const cats = catsOf(r), hits = cats.filter(c => DIET_WORD_RE.test(c));
  const tagHits = (r.tags || []).filter(t => DIET_WORD_RE.test(String(t).replace(/^#/, '')));
  if (!hits.length && (dietOf(r) || !tagHits.length)) return null;
  const words = [...hits, ...tagHits].join(' ').toLowerCase();
  const diet = dietOf(r) || (/vegan|plantaardig/.test(words) ? 'vegan' : 'vegetarisch');
  return { ...r, diet, categories: cats.filter(c => !DIET_WORD_RE.test(c)) };
}

// Uitleg bij het logo: aanwijzen met de muis, of aantikken op de iPhone/iPad
const Tip = (() => {
  let el = null, timer = 0;
  function show(target, auto) {
    if (!el) { el = document.createElement('div'); el.className = 'tip'; el.setAttribute('role', 'tooltip'); document.body.append(el); }
    el.textContent = target.dataset.tip;
    el.classList.add('on');
    const r = target.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    const above = r.top - h - 8;
    el.style.top = (above >= 8 ? above : r.bottom + 8) + 'px';
    clearTimeout(timer);
    if (auto) timer = setTimeout(hide, 2800);
  }
  function hide() { if (el) el.classList.remove('on'); }
  const tipOf = t => t && t.closest && t.closest('.diet[data-tip]');
  document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && tipOf(e.target)) show(tipOf(e.target)); });
  document.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && tipOf(e.target) && !tipOf(e.relatedTarget)) hide(); });
  // Aantikken: uitleg tonen in plaats van het recept te openen
  document.addEventListener('click', e => {
    const t = tipOf(e.target);
    if (!t) { hide(); return; }
    e.preventDefault(); e.stopPropagation();
    show(t, true);
  }, true);
  document.addEventListener('focusin', e => { if (tipOf(e.target)) show(tipOf(e.target)); });
  document.addEventListener('focusout', e => { if (tipOf(e.target)) hide(); });
  addEventListener('scroll', hide, { passive: true, capture: true });
  return { hide };
})();


// Feestbanners onder een recept (categorie Kerst of Sinterklaas), als alle stappen klaar zijn
const FEEST_LEAF = 'M0,0 Q4,-6 8,-5 L10,-10 L14,-6 Q18,-9 22,-7 L25,-12 L28,-7 Q33,-8 36,-5 L42,0 L36,5 Q33,8 28,7 L25,12 L22,7 Q18,9 14,6 L10,10 L8,5 Q4,6 0,0Z';
const feestOf = r => { const c = catsOf(r).map(x => x.toLowerCase()); return c.includes('sinterklaas') ? 'sint' : c.includes('kerst') ? 'kerst' : ''; };
function bonAppHtml(r) {
  const kind = feestOf(r);
  const LEAF = FEEST_LEAF;
  const sprig = flip => `<svg class="holly${flip ? ' r' : ''}" viewBox="0 0 90 60" aria-hidden="true">
  <g transform="translate(46 30) rotate(-28)"><path d="${LEAF}" fill="#2f7a3d"/><path d="M2,0 L38,0" stroke="#1d5228" stroke-width="1.4"/></g>
  <g transform="translate(44 34) rotate(200)"><path d="${LEAF}" fill="#3b8f4a"/><path d="M2,0 L38,0" stroke="#1d5228" stroke-width="1.4"/></g>
  <g transform="translate(46 31) rotate(95) scale(.8)"><path d="${LEAF}" fill="#286c35"/><path d="M2,0 L38,0" stroke="#1d5228" stroke-width="1.4"/></g>
  <circle cx="42" cy="30" r="5.5" fill="#c62d1f"/><circle cx="51" cy="33" r="5" fill="#b02418"/><circle cx="45" cy="39" r="5" fill="#d23a2a"/>
  <circle cx="40.5" cy="28.5" r="1.6" fill="#fff" opacity=".7"/><circle cx="49.5" cy="31.5" r="1.4" fill="#fff" opacity=".7"/><circle cx="43.5" cy="37.5" r="1.4" fill="#fff" opacity=".7"/>
</svg>`;
  if (kind === 'kerst') return `<span class="ba-ribbon">${sprig(false)}<span class="ba-band">${tt('Fijne kerst!')}</span>${sprig(true)}</span>`;
  if (kind === 'sint') return `<span class="ba-ribbon"><span class="sint"><svg class="sint-svg" viewBox="0 0 96 92" aria-hidden="true">
  <path d="M15,50 C6,52 4,64 8,74 C10,66 12,60 18,56Z" fill="#dcd6cc"/>
  <g class="legs-a"><rect x="24" y="56" width="5" height="22" rx="2" fill="#f4f1ea" stroke="#cfc6b8"/><rect x="24" y="75" width="5" height="4" fill="#5a4a3c"/>
    <rect x="57" y="56" width="5" height="22" rx="2" fill="#f4f1ea" stroke="#cfc6b8"/><rect x="57" y="75" width="5" height="4" fill="#5a4a3c"/></g>
  <g class="legs-b"><rect x="31" y="56" width="5" height="22" rx="2" fill="#e9e4dc" stroke="#cfc6b8"/><rect x="31" y="75" width="5" height="4" fill="#5a4a3c"/>
    <rect x="64" y="56" width="5" height="22" rx="2" fill="#e9e4dc" stroke="#cfc6b8"/><rect x="64" y="75" width="5" height="4" fill="#5a4a3c"/></g>
  <ellipse cx="44" cy="52" rx="28" ry="12" fill="#f7f4ee" stroke="#cfc6b8" stroke-width="1.4"/>
  <path d="M64,50 L72,30 L80,33 L72,55Z" fill="#f7f4ee" stroke="#cfc6b8" stroke-width="1.4"/>
  <ellipse cx="82" cy="33" rx="10" ry="6" transform="rotate(28 82 33)" fill="#f7f4ee" stroke="#cfc6b8" stroke-width="1.4"/>
  <path d="M73,28 L75,21 L78,28Z" fill="#f7f4ee" stroke="#cfc6b8"/><circle cx="81" cy="31" r="1.2" fill="#2b1d14"/>
  <path d="M70,31 C66,38 65,44 64,50" stroke="#d8d0c2" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M30,40 L58,40 L60,54 L28,54Z" fill="#c62d1f"/><path d="M28,54 L60,54" stroke="#e7b43c" stroke-width="2.5"/>
  <path d="M36,40 L52,40 L56,20 L32,20Z" fill="#c62d1f"/><path d="M44,20 L44,40" stroke="#e7b43c" stroke-width="1.6"/>
  <path d="M38,18 C38,30 44,34 44,34 C44,34 50,30 50,18Z" fill="#fff"/>
  <circle cx="44" cy="15" r="4.6" fill="#f1c9a5"/>
  <path d="M38.5,13 L44,-1 L49.5,13Z" fill="#c62d1f" stroke="#e7b43c" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M44,3 L44,10 M41.5,6 L46.5,6" stroke="#e7b43c" stroke-width="1.4"/>
  <path d="M55,44 L57,4 C57,-1 51,-1 51,3 C51,5 53,6 54,5" fill="none" stroke="#e7b43c" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M50,26 L56,30" stroke="#c62d1f" stroke-width="4" stroke-linecap="round"/>
</svg></span><span class="ba-band">${tt('Heerlijk avondje!')}</span><span class="piet"><svg class="piet-svg" viewBox="0 0 44 76" aria-hidden="true">
  <path d="M13,4 L15,22 M31,4 L29,22" stroke="#2d5aa8" stroke-width="6" stroke-linecap="round"/>
  <circle cx="13" cy="4" r="3.6" fill="#e9b48e"/><circle cx="31" cy="4" r="3.6" fill="#e9b48e"/>
  <rect x="12" y="22" width="20" height="20" rx="6" fill="#f2b51c"/><path d="M22,22 L22,42" stroke="#c62d1f" stroke-width="5"/>
  <path d="M13,21 l3,-3 l3,3 l3,-3 l3,3 l3,-3 l3,3 l3,-3" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="22" cy="13.5" r="6.5" fill="#e9b48e"/>
  <ellipse cx="18.5" cy="15" rx="1.8" ry="1.1" fill="#4a4440" opacity=".55"/><ellipse cx="25" cy="11" rx="1.4" ry=".9" fill="#4a4440" opacity=".5"/>
  <circle cx="19.8" cy="12.5" r=".9" fill="#2b1d14"/><circle cx="24.2" cy="12.5" r=".9" fill="#2b1d14"/><path d="M19.5,16 Q22,18 24.5,16" stroke="#9a4a3a" stroke-width="1" fill="none"/>
  <ellipse cx="23" cy="5.6" rx="8" ry="2.8" fill="#c62d1f"/><path d="M28,4.5 C33,0 37,2 40,-1" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <path d="M12,41 L32,41 L33,50 L11,50Z" fill="#2d5aa8"/>
  <g class="piet-legs"><path d="M16,50 L15,66 M28,50 L29,66" stroke="#c62d1f" stroke-width="4.5" stroke-linecap="round"/>
  <ellipse cx="14" cy="68" rx="4.5" ry="2.6" fill="#2b1d14"/><ellipse cx="30" cy="68" rx="4.5" ry="2.6" fill="#2b1d14"/></g>
</svg></span></span>`;
  return `<span class="ba-ribbon"><span class="ba-band">${isDrink(r) ? tt('Proost!') : tt('Eet smakelijk!')}</span></span>`;
}
// Is dit een drankje? Dan 'Proost!' in plaats van 'Eet smakelijk!'. Kijkt naar categorieën, gangen en
// tags, met woordstammen zodat ook vervoegingen en andere talen meetellen (drank, dranken, drinken,
// drinks, softdrinks, Getränke, boissons, bebidas, bevande, cocktails, beverages, ...).
const DRINK_RE = /drank|drink|getr[aä]nk|boisson|bebida|bevand|bibit|napoj|cocktail|mocktail|beverage/i;
const isDrink = r => [...(r.courses || []), ...catsOf(r), ...(r.tags || [])].some(w => DRINK_RE.test(w));
const usesCategory = (r, name) => catsOf(r).some(x => x.toLowerCase() === name.toLowerCase());

// Categorieën die precies een gang zijn, naar de gang verplaatsen. Geeft het aantal recepten terug.
async function migrateCourses(names) {
  let n = 0;
  for (const r of state.recipes) {
    const found = names.filter(c => usesCategory(r, c));
    if (!found.length) continue;
    r.courses = [...new Set([...(r.courses || []), ...found])];
    r.categories = catsOf(r).filter(x => !found.some(c => c.toLowerCase() === x.toLowerCase()));
    delete r.category;
    await DB.put(r);
    n++;
  }
  return n;
}

// Eenmalig bij het bijwerken: bestaande categorieën als 'Lunch' of 'Hoofdgerecht' worden een gang
async function migrateCoursesOnce() {
  if (AppSettings.data.migrated >= 2) return;
  const n = await migrateCourses(courseList());
  AppSettings.data.migrated = 2;
  // Alleen opslaan als er iets is omgezet: op een nieuw, leeg toestel zou een vers
  // instellingenrecord anders je eigen gangen uit de back-up kunnen overschrijven.
  if (n) await AppSettings.save();
}

// Alle gebruikte categorieën, meest gebruikt eerst (bij gelijk aantal op alfabet)
function catsByUse() {
  const count = new Map();
  state.recipes.forEach(r => catsOf(r).forEach(c => count.set(c, (count.get(c) || 0) + 1)));
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b, 'nl'));
}

const CATEGORIES = ['Italiaans', 'Oosters', 'Spaans', 'Kerst', 'Sinterklaas', 'Soep', 'Pasta', 'Quiche'];

// Foto's: zacht laten verschijnen en bij een kapotte foto een vervangende tonen (zonder inline onload/onerror, i.v.m. de CSP)
document.addEventListener('load', e => { const t = e.target; if (t.tagName === 'IMG' && t.classList.contains('fade-in')) t.classList.add('in'); }, true);
document.addEventListener('error', e => {
  const t = e.target;
  if (t.tagName !== 'IMG' || !t.dataset.fallback) return;
  const f = t.dataset.fallback; delete t.dataset.fallback; t.src = f;
}, true);
document.addEventListener('focusin', e => { if (e.target.id === 'shareKeyField') e.target.select(); });

// action: { label, fn } geeft een knop in de melding (bijvoorbeeld Ongedaan maken); de melding blijft dan wat langer staan
function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('has-act', !!action);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    b.onclick = () => { t.classList.remove('show'); clearTimeout(toast._t); action.fn(); };
    t.append(' ', b);
  }
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), action ? 6000 : 2200);
}

const lines = text => String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
// Benodigdheden (vergiet, mandoline): '@ vergiet' als eigen regel bij de ingrediënten, of '@mandoline' midden in een stap
// of ingrediënt. Ook alles onder een kopje '# Benodigdheden' telt mee. Ze staan samen onder een eigen kopje onder de
// ingrediënten, en gaan niet mee naar de boodschappenlijst of de voedingswaarden.
const TOOL_HEAD = /^#+\s*(benodigdheden|keukengerei|gereedschap|materiaal|equipment|tools)\s*:?\s*$/i;
const TOOL_AT = /(^|[\s(“"'‘])@([\p{L}\d][\p{L}\d-]*)/gu;
const noAt = t => String(t).replace(TOOL_AT, '$1$2');
const isTool = l => /^@/.test(l) || TOOL_HEAD.test(l);
function splitTools(ingText, stepText = '') {
  const ing = [], tools = []; let inTools = false;
  for (const l of lines(ingText)) {
    if (l.startsWith('#')) { inTools = TOOL_HEAD.test(l); if (!inTools) ing.push(l); continue; }
    if (inTools || l.startsWith('@')) { const t = l.replace(/^@\s*/, '').replace(/\.$/, '').trim(); if (t) tools.push(t); continue; }
    for (const m of l.matchAll(TOOL_AT)) tools.push(m[2]);
    ing.push(noAt(l));
  }
  for (const l of lines(stepText)) for (const m of l.matchAll(TOOL_AT)) tools.push(m[2]);
  const seen = new Set();
  return { ing, tools: tools.map(t => t.charAt(0).toUpperCase() + t.slice(1)).filter(t => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }) };
}
// Ingrediënten zonder benodigdheden (boodschappen, voedingswaarden, koppelingen)
const ingrNoTools = text => splitTools(text).ing;
// Ingrediënten om te tonen: daaronder het kopje Benodigdheden met de spullen (als '@ …'-regels)
function ingrForShow(r) {
  const { ing, tools } = splitTools(r.ingredients, r.steps);
  return tools.length ? [...ing, '# ' + tt('Benodigdheden'), ...tools.map(t => '@ ' + t)] : ing;
}

function formatTime(min) {
  min = Number(min) || 0;
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} ${I18N.lang === 'en' ? 'h' : 'u'}${m ? ' ' + m + ' min' : ''}` : `${m} min`;
}

/* ---------- Hoeveelheden omrekenen ---------- */

const UNICODE_FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛])?|[½¼¾⅓⅔⅛])`;
const QTY_RE = new RegExp(`^(${NUM})(?:\\s*[-–]\\s*(${NUM}))?`);

function parseNum(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
  if ((m = s.match(/^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔⅛])?$/))) {
    return parseFloat(m[1].replace(',', '.')) + (m[2] ? UNICODE_FRAC[m[2]] : 0);
  }
  return UNICODE_FRAC[s] ?? NaN;
}

function formatNum(n) {
  if (n >= 10) return String(Math.round(n));
  const whole = Math.floor(n), frac = n - whole;
  const nice = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔']];
  for (const [v, sym] of nice) {
    if (Math.abs(frac - v) < 0.02) return (whole || '') + sym;
  }
  if (frac < 0.02) return String(whole);
  return (Math.round(n * 10) / 10).toString().replace('.', I18N.lang === 'en' ? '.' : ',');
}

function scaleLine(line, factor) {
  if (factor === 1) return esc(line);
  const m = line.match(QTY_RE);
  if (!m) return esc(line);
  const a = parseNum(m[1]);
  if (isNaN(a)) return esc(line);
  let qty = formatNum(a * factor);
  if (m[2]) {
    const b = parseNum(m[2]);
    if (!isNaN(b)) qty += '–' + formatNum(b * factor);
  }
  return `<strong>${esc(qty)}</strong>${esc(line.slice(m[0].length))}`;
}

/* ---------- Foto's verkleinen ---------- */

// Verkleint een foto (bestand of data-URL) tot maximaal 1200 px en maakt er een JPEG van.
function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const isUrl = typeof file === 'string';
    const url = isUrl ? file : URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (!isUrl) URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { if (!isUrl) URL.revokeObjectURL(url); reject(new Error(tt('Foto kon niet geladen worden'))); };
    img.src = url;
  });
}

/* ---------- Status ---------- */

const state = {
  recipes: [],
  lent: new Map(),   // samen plannen: recepten van een ander die in jullie weken staan; niet in je eigen lijst
  query: '',
  filter: 'all', // 'all' | 'fav' | categorie
};

async function loadRecipes() {
  // Records die met '__' beginnen (zoals de boodschappenlijst) zijn geen recepten
  const everything = await DB.all();
  Views.from(everything);
  state.lent = new Map(everything.filter(r => String(r.id).startsWith(Omgeving.R) && r.om?.soort === 'recept').map(r => [r.id, r]));
  let list = everything.filter(r => !String(r.id).startsWith('__'));
  // Recept zonder geldige code (lege id): kan niet geopend worden. Nieuwe code geven; het oude, lege exemplaar
  // gaat weg, ook online (via de gewone synchronisatie), zodat het niet terugkomt.
  const broken = list.filter(r => r.id == null || String(r.id).trim() === '');
  if (broken.length) {
    const newId = uid();
    const r0 = broken[0];
    for (const r of broken) {
      const fixed = { ...r, id: r === r0 ? newId : uid() };
      await DB.put(fixed);
      await DB.remove(r.id);
    }
    // verwijzingen naar de lege code (in menu's en koppelingen tussen recepten) naar de nieuwe code laten wijzen
    const isEmpty = v => v == null || String(v).trim() === '';
    for (const x of await DB.all()) {
      let changed = false;
      if (Array.isArray(x.dishes)) x.dishes = x.dishes.map(d => d && !d.item && isEmpty(d.id) ? (changed = true, { ...d, id: newId }) : d);
      if (Array.isArray(x.links)) x.links = x.links.map(l => l && isEmpty(l.id) ? (changed = true, { ...l, id: newId }) : l);
      if (changed) await DB.put(x);
    }
    list = (await DB.all()).filter(r => !String(r.id).startsWith('__'));
  }
  // Categorie 'Vega' e.d. omzetten naar het vinkje Vegetarisch/Vegan
  const converted = list.map(dietFromWords).filter(Boolean);
  if (converted.length) {
    await DB.putMany(converted);
    const byId = new Map(converted.map(r => [r.id, r]));
    list = list.map(r => byId.get(r.id) || r);
  }
  state.recipes = list.sort((a, b) => a.title.localeCompare(b.title, 'nl'));
  helloSoon(1500);   // zonder account: ander groepje eigen recepten? dan opnieuw doorgeven
}

/* ---------- Hoe vaak je een recept opent (voor sorteren op Meest bekeken) ----------
   Per toestel één record '__views-<toestel>' dat alleen dat toestel schrijft; via je account komen ze
   op al je toestellen en worden ze opgeteld. Zo gaan er geen tellingen verloren tussen toestellen. */
const Views = (() => {
  const dev = () => {
    let d = '';
    try { d = localStorage.getItem('ricetta-dev') || ''; if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('ricetta-dev', d); } } catch { d = 'x'; }
    return d;
  };
  let totals = new Map(), last = { id: null, at: 0 }, syncT = null;
  function from(all) {
    totals = new Map();
    for (const r of all) if (String(r.id).startsWith('__views-')) for (const [k, n] of Object.entries(r.counts || {})) totals.set(k, (totals.get(k) || 0) + (+n || 0));
  }
  async function hit(id) {
    if (last.id === id && Date.now() - last.at < 30 * 60000) return;   // opnieuw tekenen of terugkomen telt niet
    last = { id, at: Date.now() };
    totals.set(id, (totals.get(id) || 0) + 1);
    const key = '__views-' + dev();
    const doc = (await DB.get(key)) || { id: key, counts: {} };
    doc.counts = { ...(doc.counts || {}), [id]: ((doc.counts || {})[id] || 0) + 1 };
    doc.updatedAt = Date.now();
    await DB.put(doc);
    clearTimeout(syncT); syncT = setTimeout(() => { if (typeof Sync.syncNow === 'function') Sync.syncNow(); }, 20000);
  }
  return { from, hit, count: id => totals.get(id) || 0 };
})();

/* ---------- Sorteren van je recepten ----------
   Verrassend (willekeurig, foto's eerst), naam, datum toegevoegd of meest bekeken; nog eens tikken draait om.
   Standaard: iPad en computer Verrassend, iPhone A tot Z. Per soort scherm onthouden. */
// scope: 'list' (je eigen recepten) of 'book' (Gedeeld: recepten van anderen); elk een eigen keuze
const SORT_KEY = (scope = 'list') => 'ricetta-sort-' + (scope === 'list' ? '' : scope + '-') + (isWide() ? 'wide' : 'narrow');
function getSort(scope = 'list') {
  try { const s = JSON.parse(localStorage.getItem(SORT_KEY(scope))); if (s && ['random', 'name', 'date', 'views'].includes(s.mode)) return { mode: s.mode, dir: s.dir === -1 ? -1 : 1 }; } catch { /* */ }
  return isWide() ? { mode: 'random', dir: 1 } : { mode: 'name', dir: 1 };
}
const setSort = (s, scope = 'list') => { try { localStorage.setItem(SORT_KEY(scope), JSON.stringify(s)); } catch { /* */ } };
const SORT_TEXT = {
  random: { t: tt('Verrassend'), sub: [tt('Elke keer een andere volgorde'), tt('Elke keer een andere volgorde')] },
  name: { t: tt('Naam'), sub: [tt('Van A tot Z'), tt('Van Z tot A')] },
  date: { t: tt('Datum toegevoegd'), sub: [tt('Nieuwste eerst'), tt('Oudste eerst')] },
  views: { t: tt('Meest bekeken'), sub: [tt('Meest bekeken eerst'), tt('Minst bekeken eerst')] },
};
// viewKey: waaronder de keren bekeken geteld worden (eigen recept: id; van een ander: eigenaar/id)
function sortRecipes(list, s = getSort(), viewKey = r => r.id) {
  if (s.mode === 'random') return Mag.order(list);
  const byName = (a, b) => a.title.localeCompare(b.title, I18N.lang);
  const cmp = s.mode === 'name' ? byName
    : s.mode === 'date' ? (a, b) => ((b.createdAt || 0) - (a.createdAt || 0)) || byName(a, b)
    : (a, b) => (Views.count(viewKey(b)) - Views.count(viewKey(a))) || byName(a, b);
  return [...list].sort((a, b) => cmp(a, b) * s.dir);
}
const SORT_ICONS = {
  random: '<svg viewBox="0 0 24 24"><path d="M3 7h3.5c4 0 7 10 11 10H21M3 17h3.5c1.6 0 3-1.6 4.3-3.6M13.2 9.6C14.5 8 15.8 7 17.5 7H21"/><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5"/></svg>',
  name: '<svg viewBox="0 0 24 24"><path d="M4 18 7.5 6 11 18M5.2 14h4.6"/><path d="M14 6h6l-6 12h6"/></svg>',
  date: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/></svg>',
  views: '<svg viewBox="0 0 24 24"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
};
// Sorteerknop: de pijl toont de richting (omlaag: A→Z, nieuwste of meest bekeken eerst), het rode rondje de soort
function sortBtnHtml(scope = 'list') {
  const s = getSort(scope);
  const arrow = s.mode === 'random'
    ? '<svg viewBox="0 0 24 24" class="sort-none"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5"/><path d="M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>'
    : `<svg viewBox="0 0 24 24">${s.dir > 0 ? '<path d="M12 4v16M7 15l5 5 5-5"/>' : '<path d="M12 20V4M7 9l5-5 5 5"/>'}</svg>`;
  const mini = s.mode === 'random' ? SORT_ICONS.random : s.mode === 'name' ? `<i>${s.dir > 0 ? 'AZ' : 'ZA'}</i>` : SORT_ICONS[s.mode];
  const label = tt('Sorteren (nu: {x})', { x: SORT_TEXT[s.mode].sub[s.dir === -1 ? 1 : 0].toLowerCase() });
  return `<button class="icon-btn sort-toggle" id="sortToggle" aria-haspopup="menu" aria-expanded="false" aria-label="${label}" title="${label}">${arrow}<span class="sort-badge" aria-hidden="true">${mini}</span></button>`;
}
// Blijft open zodat je snel kunt wisselen; sluit pas als je ernaast tikt (of op Esc drukt)
function openSortMenu(btn, onChange, scope = 'list') {
  document.querySelector('.sort-pop')?.remove(); document.querySelector('.sort-dim')?.remove();
  const dim = document.createElement('div'); dim.className = 'sort-dim';
  const pop = document.createElement('div'); pop.className = 'sort-pop'; pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', tt('Sorteren op'));
  const arrow = '<svg class="sort-dir" viewBox="0 0 24 24"><path d="M8 4v16M4.5 16.5 8 20l3.5-3.5"/><path d="M16 20V4M12.5 7.5 16 4l3.5 3.5"/></svg>';
  const toggle = () => document.getElementById('sortToggle');   // de knop wordt bij het opnieuw tekenen vervangen
  const mark = on => { const b = toggle(); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-expanded', String(on)); } };
  const draw = () => {
    const s = getSort(scope);
    pop.innerHTML = `<h4>${tt('Sorteren op')}</h4>${Object.entries(SORT_TEXT).map(([k, x]) => {
      const on = s.mode === k;
      return `<button type="button" role="menuitemradio" aria-checked="${on}" data-sort="${k}" class="${on ? 'on' : ''}"><span class="ic">${SORT_ICONS[k]}</span>
        <span class="t"><b>${x.t}</b><small>${x.sub[on && s.dir === -1 ? 1 : 0]}</small></span>
        ${on ? (k === 'random' ? '<svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : arrow) : ''}</button>`;
    }).join('')}<p class="sort-hint">${s.mode === 'random' ? tt('Tik nog eens op Verrassend voor een nieuwe volgorde') : tt('Tik nog eens om de volgorde om te draaien')}</p>`;
    pop.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
      const k = b.dataset.sort, cur = getSort(scope);
      let next;
      if (k === 'random') { next = { mode: 'random', dir: 1 }; Mag.shuffle(); }
      else next = cur.mode === k ? { mode: k, dir: -cur.dir } : { mode: k, dir: 1 };
      setSort(next, scope);
      onChange(next);
      draw(); mark(true);
      pop.querySelector(`[data-sort="${k}"]`)?.focus({ preventScroll: true });
    });
  };
  draw();
  document.body.append(dim, pop);
  const r = btn.getBoundingClientRect();
  pop.style.top = Math.round(r.bottom + 8) + 'px';
  pop.style.left = Math.round(Math.max(12, Math.min(r.left + r.width / 2 - pop.offsetWidth / 2, innerWidth - pop.offsetWidth - 12))) + 'px';
  mark(true);
  const close = () => { pop.remove(); dim.remove(); mark(false); removeEventListener('keydown', esc_); removeEventListener('hashchange', close); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', esc_); addEventListener('hashchange', close);
  dim.onclick = close;
  pop.querySelector('.on')?.focus({ preventScroll: true });
}

// Verzamelknop naast de receptnaam: menutje met items [{ icon, label, on, checked }]; checked (true of false) = aan/uit, zoals Favoriet
function openActsMenu(btn, items) {
  document.querySelector('.sort-pop')?.remove(); document.querySelector('.sort-dim')?.remove();
  const dim = document.createElement('div'); dim.className = 'sort-dim acts-dim';
  const pop = document.createElement('div'); pop.className = 'sort-pop acts-pop'; pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', tt('Meer'));
  pop.innerHTML = items.map((x, i) => `<button type="button" ${x.checked === undefined ? 'role="menuitem"' : `role="menuitemcheckbox" aria-checked="${x.checked}"`} data-act="${i}"${x.checked ? ' class="on"' : ''}><span class="ic">${x.icon}</span><span class="t"><b>${x.label}</b></span>${x.checked ? '<svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>`).join('');
  document.body.append(dim, pop);
  // onder de knop, rechts gelijk; past dat niet meer op het scherm, dan erboven
  const r = btn.getBoundingClientRect(), h = pop.offsetHeight, below = r.bottom + 8;
  pop.style.top = Math.round(below + h <= innerHeight - 12 ? below : Math.max(12, r.top - 8 - h)) + 'px';
  pop.style.left = Math.round(Math.max(12, Math.min(r.right, innerWidth - 12) - pop.offsetWidth)) + 'px';
  btn.setAttribute('aria-expanded', 'true');
  const close = () => {
    pop.remove(); dim.remove(); btn.setAttribute('aria-expanded', 'false');
    removeEventListener('keydown', key);
    ['hashchange', 'resize', 'scroll'].forEach(n => removeEventListener(n, close));
  };
  const key = e => { if (e.key === 'Escape') { close(); btn.focus({ preventScroll: true }); } };
  addEventListener('keydown', key);
  ['hashchange', 'resize', 'scroll'].forEach(n => addEventListener(n, close));
  dim.onclick = close;
  pop.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { close(); items[+b.dataset.act].on(); });
  pop.querySelector('button')?.focus({ preventScroll: true });
}

/* ---------- Rood bolletje op het app-icoon: aantal open boodschappen ---------- */
// Werkt met de app op het beginscherm. Op iPhone en iPad pas na toestemming voor meldingen (eenmalig,
// via Instellingen → Meldingen). Per toestel, want die toestemming is ook per toestel.
const AppBadge = (() => {
  const KEY = 'recepten-app-badge';
  let last = 0;
  const supported = () => 'setAppBadge' in navigator;
  const wanted = () => { try { return localStorage.getItem(KEY) !== 'uit'; } catch { return true; } };
  const allowed = () => !('Notification' in window) || Notification.permission === 'granted';
  const on = () => supported() && wanted() && allowed();
  function set(n) {
    last = n;
    if (!supported()) return;
    if (on() && n > 0) navigator.setAppBadge(n).catch(() => {});
    else navigator.clearAppBadge().catch(() => {});
  }
  async function enable(yes) {
    try { localStorage.setItem(KEY, yes ? 'aan' : 'uit'); } catch { /* geen opslag */ }
    if (yes && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* geweigerd */ }
    }
    set(last);
    return on();
  }
  return { set, enable, on, supported, denied: () => 'Notification' in window && Notification.permission === 'denied' };
})();

/* ---------- Pushmeldingen (via de server): nieuwe boodschappen, en voor de beheerder nieuwe accounts en meldingen ---------- */
// Werkt met Ricetta op het beginscherm (iPhone/iPad vanaf iOS 16.4). Per toestel; de server stuurt alleen wat je hier aanzet.
const Push = (() => {
  const KEY = 'ricetta-push';   // { kinds: ['shop', 'admin'], dev: 'willekeurige code van dit toestel', at }
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* geen opslag */ } };
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const kinds = () => read().kinds || [];
  const dev = () => { const v = read(); if (!v.dev) { v.dev = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); write(v); } return v.dev; };
  const toKey = b64 => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64.length % 4) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); };
  async function subscription(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && create) {
      const { key } = await Sync.call('push_key');
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) });
    }
    return sub;
  }
  // Soort melding aan- of uitzetten. Geeft de soorten terug die nu aan staan.
  async function set(kind, on) {
    if (!supported()) throw new Error(isStandalone() ? tt('Meldingen worden op dit toestel niet ondersteund.') : tt('Zet Ricetta eerst op je beginscherm (Deel → Zet op beginscherm) en open de app van daaruit.'));
    const next = [...new Set(on ? [...kinds(), kind] : kinds().filter(k => k !== kind))];
    if (on && Notification.permission !== 'granted') {
      const p = await Notification.requestPermission();
      if (p !== 'granted') throw new Error(tt('Sta meldingen voor Ricetta toe in de Instellingen van je toestel (Meldingen → Ricetta).'));
    }
    const sub = await subscription(next.length > 0);
    if (sub) await Sync.call('push_subscribe', { subscription: sub.toJSON(), kinds: next, dev: dev() });
    if (!next.length && sub) await sub.unsubscribe().catch(() => {});
    write({ ...read(), kinds: next, at: Date.now() });
    return next;
  }
  // Bij het openen: aanmelding verversen (eens per dag), of opruimen als je niet meer bent ingelogd
  async function refresh() {
    if (!supported() || !kinds().length) return;
    try {
      if (!loggedIn()) { const sub = await subscription(false); if (sub) await sub.unsubscribe(); write({ ...read(), kinds: [] }); return; }
      if (Notification.permission !== 'granted') { write({ ...read(), kinds: [] }); return; }
      if (Date.now() - (read().at || 0) < 24 * 3600 * 1000) return;
      const sub = await subscription(true);
      await Sync.call('push_subscribe', { subscription: sub.toJSON(), kinds: kinds(), dev: dev() });
      write({ ...read(), at: Date.now() });
    } catch { /* volgende keer opnieuw */ }
  }
  // Lopende wekkers van dit toestel doorgeven aan de server (die stuurt een melding als ze aflopen)
  async function timers(list) {
    const sub = await subscription(false);
    if (!sub) throw new Error(tt('niet aangemeld'));
    await Sync.call('push_timers', { endpoint: sub.endpoint, timers: list });
  }
  async function test() {
    const sub = await subscription(false);
    if (!sub) throw new Error(tt('Dit toestel is niet aangemeld voor meldingen.'));
    const r = await Sync.call('push_test', { endpoint: sub.endpoint });
    if (!r.ok) throw new Error(tt('De pushdienst gaf een fout ({s}).', { s: r.status }));
  }
  // Tik op een melding: naar het juiste scherm
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && typeof e.data.go === 'string' && e.data.go.startsWith('#/')) location.hash = e.data.go; });
  return { supported, kinds, on: k => kinds().includes(k), set, refresh, test, timers, dev };
})();

/* ---------- Kopbalk ---------- */

// close: kruisje links om snel terug te gaan naar je eigen overzicht; lead: iconen vóór de wekker
function setHeader({ title = 'Ricetta', back = false, close = false, lead = '', actions = '', timer = false, timerLabel = '', docTitle = '' } = {}) {
  document.querySelectorAll('body > .mr-bar, body > .page-fab').forEach(b => b.remove());
  // In de menubalk alleen de naam Ricetta (op het overzicht); andere schermen geen titel, alleen de iconen.
  // De schermtitel blijft wel de titel van het tabblad en voor voorleessoftware.
  const brand = document.body.classList.contains('brand-head');   // iPad/laptop: altijd het logo
  $('#title').textContent = brand ? 'Ricetta' : title;
  $('#title').classList.toggle('title-hidden', !brand && (title !== 'Ricetta' || back || close));
  $('#backBtn').hidden = !back;
  $('#closeBtn').hidden = !close;
  $('#topActions').innerHTML = lead + (timer ? `<button class="icon-btn" id="timerBtn" aria-label="${tt('Kookwekker')}">${ICONS.timer}</button>` : '') + actions;
  if (timer) $('#timerBtn').onclick = () => Timers.openSheet(timerLabel);
  document.body.classList.toggle('no-fab', !!(back || close));
  $('#addBtn').hidden = !!(back || close);
  document.title = docTitle ? `${docTitle} · Ricetta` : title === 'Ricetta' ? 'Ricetta' : `${title} · Ricetta`;
}

/* ---------- Tabbladen: onderin op de iPhone, in de menubalk op iPad en laptop ---------- */
const WIDE_MQ = matchMedia('(min-width: 700px)');
const POT_PLUS = '<svg viewBox="0 0 24 24"><g transform="translate(-1.6 2.2) scale(.88)"><path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M3 11h18"/><path d="M6 8.5h12"/><path d="M10.5 8.5V7a1.5 1.5 0 0 1 3 0v1.5"/><path d="M3 13.5h2M19 13.5h2"/></g><path d="M19.5 1.5v6M16.5 4.5h6"/></svg>';
const PEOPLE_PLUS = '<svg viewBox="0 0 24 24"><g transform="translate(-1 3) scale(.88)"><circle cx="9" cy="8" r="3.4"/><path d="M2.6 20.5a6.4 6.4 0 0 1 12.8 0"/><path d="M16 5.2a3.3 3.3 0 0 1 0 6M18 14.8a6.4 6.4 0 0 1 3.6 5.7"/></g><path d="M20 1.2v6M17 4.2h6"/></svg>';
function updateTabs(page, sub) {
  // Welk tabblad aan staat; een recept uit een menu hoort bij Menu's
  const cur = ({ '': 'recepten', r: state.fromMenu ? 'menus' : 'recepten', edit: 'recepten', new: 'recepten', ontvangen: 'recepten',
    menus: 'menus', menu: 'menus', boodschappen: 'boodschappen', kookboeken: 'ricette', kookboek: 'ricette' })[page || ''];
  document.body.dataset.route = page || 'home';
  // Altijd Ricetta in de kopbalk en de tabbladen, behalve in de kookstand en bij een geopende deellink.
  // Op de iPhone geen tabbladen bij bewerken (daar wil je rust en de Bewaar-knop) en bij Instellingen (daar staat een terugregel).
  const wide = WIDE_MQ.matches;
  const brand = !state.cookMode && page !== 'deel' && page !== 'samen' && !accountGate();
  const editing = page === 'edit' || page === 'new' || (page === 'menu' && sub === 'bewerk');
  const inSettings = page === 'settings' || page === 'gebruikers';
  const show = brand && (wide || !(editing || inSettings));
  document.body.classList.toggle('brand-head', brand);
  if (brand) { $('#title').textContent = 'Ricetta'; $('#title').classList.remove('title-hidden'); }
  if (typeof Menus === 'undefined' || typeof Shopping === 'undefined') return;
  // Tabblad Recepten onthoudt het open recept: eerst terug naar dat recept, nog een keer tikken gaat naar het overzicht
  if (cur === 'recepten') state.recipeTabHash = page === 'r' ? location.hash : null;
  const recHref = cur !== 'recepten' && state.recipeTabHash ? state.recipeTabHash : '#/';
  const tabs = [['recepten', recHref, ICONS.pot, tt('Recepten')], ['menus', '#/menus', Menus.MENU_ICON, tt("Menu's")],
    ['boodschappen', '#/boodschappen', ICONS.basket, tt('Winkel')], ...(loggedIn() ? [['ricette', '#/kookboeken', ICONS.shared, tt('Brigade')]] : [])];
  // In de menubalk op iPad en laptop heet het eerste tabblad 'Jouw recepten'; onderin op de iPhone blijft het 'Recepten'
  const html = top => tabs.map(([k, href, icon, label]) => `<a href="${href}" data-tab="${k}" class="${k === cur ? 'on' : ''}"${k === cur ? ' aria-current="page"' : ''}>${icon}<span>${top && k === 'recepten' ? tt('Jouw recepten') : label}</span>${k === 'boodschappen' ? '<span class="cart-badge tb-badge" hidden></span>' : ''}</a>`).join('');
  for (const el of [$('#tabbar'), $('#topTabs')]) { el.hidden = !show; if (show) el.innerHTML = html(el.id === 'topTabs'); el.style.setProperty('--tabs', tabs.length); el.style.setProperty('--tb-i', Math.max(0, tabs.findIndex(t => t[0] === cur))); el.classList.toggle('no-cur', !tabs.some(t => t[0] === cur)); }
  document.body.classList.toggle('has-tabbar', show);
  // de plusknop rechtsonder: pannetje bij je recepten, stolp bij Menu's, poppetjes bij Brigade
  const fab = (page || '') === '' ? 'recipe' : page === 'menus' || (page === 'menu' && !sub && matchMedia('(min-width: 900px)').matches) ? 'menu' : page === 'kookboeken' && loggedIn() ? 'brigade' : '';
  if (show && !fab) { $('#addBtn').hidden = true; document.body.classList.add('no-fab-btn'); } else document.body.classList.remove('no-fab-btn');
  const btn = $('#addBtn'), mode = fab || 'recipe';
  if (btn.dataset.mode !== mode) {
    btn.dataset.mode = mode;
    btn.innerHTML = ({ menu: Menus.MENU_PLUS, brigade: PEOPLE_PLUS }[mode] || POT_PLUS) + `<span class="cf-label">${mode === 'brigade' ? tt('Nodig uit') : tt('Voeg toe')}</span>`;
    btn.setAttribute('aria-label', mode === 'menu' ? tt('Nieuw menu') : mode === 'brigade' ? tt('Nodig uit voor je brigade') : tt('Nieuw recept'));
  }
  // Net op Recepten, Menu's of Brigade gekomen: eerst een pil met tekst, na 1,5 seconde of bij scrollen een rondje
  const fabKey = show && fab ? fab : '';
  if (fabKey !== addFabKey) {
    addFabKey = fabKey;
    btn.classList.add('pill');
    btn.classList.remove('mini');
    if (fabKey) watchPill(addFabWatch, () => btn.isConnected && !btn.hidden && btn.classList.contains('pill'), () => btn.classList.add('mini'));
  }
  if (show) Shopping.updateBadge();
}

$('#title').addEventListener('click', () => { if (document.body.classList.contains('brand-head')) location.hash = '#/'; });

// Terugregel (kruimelpad) boven de inhoud: zegt waar je heen gaat; doet hetzelfde als de oude terugknop
function crumbHtml(label, extra = '', cls = '') {
  return `<button type="button" class="crumb-back ${cls}" data-back>${'<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'}<b>${esc(label)}</b>${extra ? `<span>· ${esc(extra)}</span>` : ''}</button>`;
}
// Net de kookstand gesloten met het pijltje: een tweede snelle tik valt op de terugknop van de foto en mag je niet uit het recept halen
document.addEventListener('click', e => { if (e.target.closest('[data-back]') && Date.now() - (state.cookBackAt || 0) > 600) $('#backBtn').click(); });
// Waar 'terug' bij een recept heen gaat
function recipeCrumb() {
  const prev = state.backStack?.length && state.recipes.find(x => x.id === state.backStack[state.backStack.length - 1]);
  if (prev) return [prev.title, ''];
  if (state.fromMenu) return [state.fromMenuTitle || tt('Menu'), !state.fromMenuCourse ? '' : Weeks.isWeek(state.fromMenu) ? state.fromMenuCourse : tt('gang {c}', { c: tt(state.fromMenuCourse).toLowerCase() })];   // bij een week: de dag
  return [tt('Recepten'), ''];
}

$('#closeBtn').addEventListener('click', () => {
  if (state.cookMode) setCookMode(false);
  location.hash = '#/';
});

// Recept bovenaan omlaag trekken en loslaten: terug naar het vorige scherm (net als de terugknop:
// naar het overzicht, of vanuit een menu terug naar dat menu). Ook in een kookboek van iemand anders.
// In de kookstand: terug naar het gewone receptscherm (ook net als de terugknop).
// Op het overzicht met sortering Verrassend: opnieuw sorteren (net als het schud-knopje).
{
  const PULL = 90;
  let y0 = null, x0 = 0, armed = false;
  const chip = document.createElement('div');
  chip.className = 'pull-back'; chip.setAttribute('aria-hidden', 'true');
  const CHIPS = {
    back: `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>${tt('Terug')}</span>`,
    shuffle: `<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/></svg><span>${tt('Opnieuw sorteren')}</span>`,
  };
  let mode = 'back';
  chip.innerHTML = CHIPS.back;
  document.body.append(chip);
  const show = (p, on) => { chip.style.opacity = p; chip.classList.toggle('on', on); };
  // Overzicht op Verrassend: trekken en loslaten sorteert opnieuw (iPhone en iPad)
  const shuffleOk = () => document.body.dataset.page === 'list' && !!$('#surprise');
  // terug: alleen op de iPhone; op de iPad (vanaf 700px breed) niet
  const ok = e => (shuffleOk() || (!WIDE_MQ.matches && ['detail', 'book'].includes(document.body.dataset.page))) && !document.querySelector('.sheet-backdrop')
    && !e.target.closest('input, textarea, [contenteditable], .mr-rail, .ed-text, .acts-pop, .acts-dim');
  // staat alles waarin je trekt bovenaan? (ook een kolom die zelf scrolt, zoals in de kookstand op de iPad)
  let box = null;
  const scroller = el => { for (; el && el !== document.body; el = el.parentElement) { const o = getComputedStyle(el).overflowY; if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 2) return el; } return null; };
  const atTop = () => scrollY <= 0 && (!box || box.scrollTop <= 0);
  document.addEventListener('touchstart', e => {
    box = e.touches.length === 1 ? scroller(e.target) : null;
    y0 = e.touches.length === 1 && ok(e) && atTop() ? e.touches[0].clientY : null; x0 = e.touches[0].clientX; armed = false;
    if (y0 !== null) { const m = shuffleOk() ? 'shuffle' : 'back'; if (m !== mode) { mode = m; chip.innerHTML = CHIPS[m]; } }
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (y0 === null) return;
    const dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
    if (dx > Math.abs(dy) || !atTop()) { y0 = null; show(0, false); return; }   // zijwaarts vegen of toch scrollen
    armed = dy >= PULL;
    show(Math.max(0, Math.min(1, (dy - 20) / (PULL - 20))), armed);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (y0 === null) return;
    y0 = null; show(0, false);
    if (!armed) return;
    armed = false;
    // Eerst iOS laten terugveren (de pagina schiet na loslaten nog terug naar boven); anders vecht dat
    // terugveren met het terugzetten van het overzicht. Dan dezelfde regels als de terugknop.
    let same = 0, last = null; const t0 = Date.now();
    const wait = () => {
      const y = Math.round((box ? box.scrollTop : 0) + scrollY);
      same = y === last ? same + 1 : 0; last = y;
      if (y >= 0 || Date.now() - t0 > 350) return mode === 'shuffle' ? $('#surprise')?.click() : $('#backBtn').click();   // zodra helemaal teruggeveerd (zonder extra beeldje wachten), uiterlijk na 0,35 s
      requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  }, { passive: true });
  document.addEventListener('touchcancel', () => { y0 = null; armed = false; show(0, false); }, { passive: true });
}

// Recept: twee keer snel tikken (ergens waar geen knop of link zit) zet de kookstand aan
{
  let last = null;
  document.addEventListener('touchend', e => {
    if (e.touches.length || e.changedTouches.length !== 1) { last = null; return; }
    const t = e.changedTouches[0], now = Date.now();
    const ok = document.body.dataset.page === 'detail' && !state.cookMode && !document.querySelector('.sheet-backdrop')
      && !e.target.closest('a, button, input, label, select, textarea, [contenteditable], .mr-rail, .save-bar, .tabbar, .topbar, .timer-tray');
    if (!ok) { last = null; return; }
    if (last && now - last.t < 320 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 30 && Math.abs(scrollY - last.y0) < 4) {
      last = null;
      document.querySelector('#topActions [data-cook]')?.click();
      return;
    }
    last = { t: now, x: t.clientX, y: t.clientY, y0: scrollY };
  }, { passive: true });
}

$('#backBtn').addEventListener('click', () => {
  // in de kookstand: terug naar het gewone receptscherm
  if (state.cookMode) { setCookMode(false); return; }
  const page = (location.hash || '#/').split('/')[1];
  if (page === 'r' && state.backStack?.length) { location.hash = '#/r/' + encodeURIComponent(state.backStack.pop()); return; }
  const parts = (location.hash || '#/').split('/');
  // Menu's: recept uit een menu → terug naar dat menu; menu aanpassen → menu; menu → overzicht van menu's
  if (page === 'r' && state.fromMenu) { location.hash = Weeks.isWeek(state.fromMenu) ? Weeks.hashOf(state.fromMenu) : `#/menu/${encodeURIComponent(state.fromMenu)}`; return; }
  if (page === 'menu' && parts[3] && !(parts[3] === 'week' && Weeks.viewMode() !== 'board')) { location.hash = `#/menu/${parts[2]}`; return; }
  if (page === 'menu') { location.hash = '#/menus'; return; }
  if (page === 'menus') { location.hash = '#/'; return; }
  if (page === 'kookboek' && parts[3]) { location.hash = `#/kookboek/${parts[2]}`; return; }
  if (page === 'kookboek') { location.hash = '#/kookboeken'; return; }
  if (page === 'kookboeken' || page === 'ontvangen') { location.hash = '#/'; return; }
    if (page === 'settings' && parts[3]) { location.hash = `#/settings/${parts[2]}`; return; }
  if (page === 'settings' && parts[2] && !matchMedia('(min-width: 700px)').matches) { location.hash = '#/settings'; return; }
  if (page === 'settings') { location.hash = state.settingsFrom || '#/'; return; }   // naar het scherm waar je vandaan kwam
  if (page === 'r' || !state.navigated) location.hash = '#/';
  else history.back();
});
$('#addBtn').addEventListener('click', e => {
  const mode = e.currentTarget.dataset.mode;
  if (mode === 'menu') Menus.openNew(e);
  else if (mode === 'brigade') openInviteSheet(null, Connecties.reload, e);   // uitnodigen, of zelf een code invullen
  else Importer.openSheet();
});

/* ---------- Lijst ---------- */

function renderList() {
  const filtersOpen = (() => { try { return localStorage.getItem('ricetta-filters-open2') === '1'; } catch { return false; } })();
  setHeader({ actions: `
    ${sortBtnHtml('list')}
    <button class="icon-btn filter-toggle${filtersOpen ? ' on' : ''}" id="filterToggle" aria-controls="listHead" aria-expanded="${filtersOpen}" aria-label="${tt('Zoeken en filters')}" title="${tt('Zoeken en filters')}">${ICONS.filter}<span class="filter-dot" hidden></span></button>
    ${accBtnHtml()}
    <button class="add-top" id="addTop" aria-label="${tt('Nieuw recept')}">${ICONS.plus}</button>` });
  $('#addTop').onclick = () => Importer.openSheet();
  $('#sortToggle').onclick = e => openSortMenu(e.currentTarget, () => { renderList(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  Shopping.updateBadge();

  const cats = catsByUse();
  const diets = ['vegetarisch', 'vegan'].filter(k => state.recipes.some(r => k === 'vegan' ? dietOf(r) === 'vegan' : dietOf(r)));
  if (state.filter.startsWith('diet:') && !diets.includes(state.filter.slice(5))) state.filter = 'all';
  const chips = [['all', tt('Alles')], ['fav', '♥'], ...diets.map(k => ['diet:' + k, k]), ...cats.map(c => [c, tt(c)])];
  if (!chips.some(([k]) => k === state.filter)) state.filter = 'all';
  const usedCourses = courseList().filter(c => state.recipes.some(r => coursesOf(r).includes(c)));
  if (state.course && !usedCourses.includes(state.course)) state.course = null;

  view.innerHTML = `
    <div class="list-head${filtersOpen ? '' : ' closed'}" id="listHead"><div class="lh-inner">
    <div class="list-tools">
    <div class="search">
      ${ICONS.search}
      <input type="search" id="q" placeholder="${tt('Zoek recept of ingrediënt')}" value="${esc(state.query)}" autocomplete="off">
      <button class="search-clear" id="qClear" aria-label="${tt('Zoekveld leegmaken')}" ${state.query ? '' : 'hidden'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    ${getSort().mode === 'random' ? shuffleBtnHtml('surprise') : ''}
    </div>
    ${usedCourses.length ? `<div class="chips course-chips" id="courseBar">${usedCourses.map(c =>
      `<button class="chip chip-course${state.course === c ? ' on' : ''}" data-course="${esc(c)}">${esc(tt(c))}</button>`).join('')}</div>` : ''}
    ${state.recipes.length ? `<div class="chips" id="catBar">${chips.map(([k, l]) =>
      k === 'fav'
        ? `<button class="chip chip-fav${state.filter === k ? ' on' : ''}" data-filter="fav" aria-label="${tt('Favorieten')}" title="${tt('Favorieten')}">${ICONS.heart}</button>`
        : k.startsWith('diet:')
        ? `<button class="chip chip-diet${state.filter === k ? ' on' : ''}" data-filter="${esc(k)}">${dietBadge(l, { tip: false })}</button>`
        : `<button class="chip${state.filter === k ? ' on' : ''}" data-filter="${esc(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
    </div></div>
    <div class="inbox-banner" id="inboxBanner" hidden></div>
    <ul class="cards" id="cards"></ul>
  `;

  const q = $('#q');
  const qClear = $('#qClear');
  q.addEventListener('input', () => { state.query = q.value; qClear.hidden = !q.value; renderCards(); });
  // Kruisje: veld in één keer leeg, toetsenbord blijft open
  qClear.addEventListener('click', () => {
    q.value = ''; state.query = ''; qClear.hidden = true;
    renderCards();
    q.focus();
  });
  // Filter kiezen: alleen de knoppen en de lijst bijwerken, zodat de balk niet terugspringt
  const chipBar = view.querySelector('#catBar');
  // Gang kiezen; nogmaals tikken zet hem uit. Combineert met het categoriefilter.
  view.querySelectorAll('[data-course]').forEach(b => b.addEventListener('click', () => {
    state.course = state.course === b.dataset.course ? null : b.dataset.course;
    view.querySelectorAll('[data-course]').forEach(x => x.classList.toggle('on', x.dataset.course === state.course));
    renderCards();
  }));
  view.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
    // Nogmaals tikken op het actieve filter zet het uit (terug naar Alles)
    const f = b.dataset.filter;
    state.filter = (f === state.filter && f !== 'all') ? 'all' : f;
    view.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('on', x.dataset.filter === state.filter));
    renderCards();
  }));
  // Scrollpositie van de balk onthouden, ook na een recept openen en terugkomen
  if (chipBar) {
    chipBar.scrollLeft = state.chipScroll || 0;
    chipBar.addEventListener('scroll', () => { state.chipScroll = chipBar.scrollLeft; }, { passive: true });
  }
  // Zoeken en filters in- en uitklappen; de keuze wordt onthouden
  $('#filterToggle').onclick = () => {
    const head = $('#listHead'), btn = $('#filterToggle');
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.classList.toggle('on', open);
    btn.setAttribute('aria-expanded', open);
    try { localStorage.setItem('ricetta-filters-open2', open ? '1' : '0'); } catch {}
    foldFilters(head, open);
    if (open) $('#q')?.focus({ preventScroll: true });   // meteen kunnen typen
  };
  if ($('#surprise')) bindShuffle($('#surprise'), () => {
    Mag.shuffle();
    renderCards();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  renderCards();
  Importer.checkInbox({ maxAge: 20000 });   // toont meteen wat er al bekend is, en kijkt zo nu en dan op de server
}

// Enter in een zoekveld: klaar met typen, dus het toetsenbord weg (de resultaten staan er al)
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && e.target.matches?.('input[type=search]')) { e.preventDefault(); e.target.blur(); }
});

// In- en uitklappen van zoeken en filters. Soepel doordat alleen geschoven wordt (transform):
// het menu schuift onder de kopbalk weg en de recepten schuiven mee. De echte opmaak
// verandert maar één keer (bij dichtklappen aan het eind, bij openklappen aan het begin),
// zodat het raster met grote foto's niet elk beeldje opnieuw berekend hoeft te worden.
// clip: het menu staat niet direct onder de kopbalk (bijv. onder het vaandel van iemands Ricette).
// Dan blijft het staan en wordt het van onderaf dichtgeschoven, als een rolgordijn.
function foldFilters(head, open, { clip = false, also = [] } = {}) {
  const els = [head];
  // Een blok met een vast (fixed) onderdeel erin, zoals het invoerveld van de boodschappen op de iPhone, niet als
  // geheel verschuiven: dan zou dat vaste onderdeel even meeschuiven of verdwijnen. Alleen de andere delen schuiven mee.
  const fixed = [...document.querySelectorAll('.shop-fix .shop-add')].filter(el => getComputedStyle(el).position === 'fixed');
  const add = n => {
    if (fixed.includes(n)) return;
    if (!fixed.some(f => n.contains(f))) { els.push(n); return; }
    [...n.children].forEach(add);   // alleen de delen naast het vaste onderdeel
  };
  for (let n = head.nextElementSibling; n; n = n.nextElementSibling) add(n);
  els.push(...also.filter(Boolean));
  // halverwege een animatie omgedraaid? dan verder vanaf waar het menu nu is
  const probe = clip ? els[1] : head;
  const y = head._fold && probe ? new DOMMatrix(getComputedStyle(probe).transform).m42 : null;
  (head._fold || []).forEach(a => a.cancel());
  head._fold = null;
  if (!open && head.contains(document.activeElement)) document.activeElement.blur();
  head.classList.add('closed');
  const hClosed = head.offsetHeight;
  head.classList.remove('closed');
  const d = head.offsetHeight - hClosed;
  if (!d || !head.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    head.classList.toggle('closed', !open);
    return;
  }
  const from = y ?? (open ? -d : 0), to = open ? 0 : -d;
  const opts = { duration: 280 * Math.max(.3, Math.abs(to - from) / d), easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'forwards' };
  const frames = [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }];
  const headFrames = clip ? [{ clipPath: `inset(0 0 ${-from}px 0)` }, { clipPath: `inset(0 0 ${-to}px 0)` }] : frames;
  const run = () => els.map((el, i) => el.animate(i === 0 ? headFrames : frames, opts));
  if (open) {
    // nu al open in de opmaak; schuift vanonder de kopbalk tevoorschijn
    head._fold = run();
    head._fold[0].finished.then(() => { head._fold.forEach(a => a.cancel()); head._fold = null; }, () => {});
  } else {
    // nog even open laten staan, onder de kopbalk wegschuiven, en dan pas echt dichtklappen
    head._fold = run();
    head._fold[0].finished.then(() => {
      head.classList.add('closed');
      head._fold.forEach(a => a.cancel());
      head._fold = null;
    }, () => {});
  }
}

function renderCards() {
  const q = searchKey(state.query.trim());
  const dot = $('#filterToggle .filter-dot');
  if (dot) dot.hidden = !(q || state.filter !== 'all' || state.course);
  const found = state.recipes.filter(r => {
    if (state.filter === 'fav' && !r.favorite) return false;
    if (state.filter === 'diet:vegetarisch' && !dietOf(r)) return false;      // vegan is ook vegetarisch
    if (state.filter === 'diet:vegan' && dietOf(r) !== 'vegan') return false;
    if (state.filter !== 'all' && state.filter !== 'fav' && !state.filter.startsWith('diet:') && !catsOf(r).includes(state.filter)) return false;
    if (state.course && !coursesOf(r).includes(state.course)) return false;
    if (!q) return true;
    const dietWords = dietOf(r) === 'vegan' ? 'vegan veganistisch plantaardig vegetarisch vega veggie vegetarian plant-based' : dietOf(r) ? 'vegetarisch vega veggie vegetarian' : '';
    return searchKey([r.title, ...coursesOf(r), ...catsOf(r), r.ingredients, (r.tags || []).join(' '), dietWords].join(' ')).includes(q);
  });
  const sort = getSort();
  const list = sortRecipes(found, sort);

  state.listOrder = list.map(r => r.id);   // volgorde voor het vegen tussen recepten
  const el = $('#cards');
  if (!el) return;
  if (!state.recipes.length) {
    el.outerHTML = `
      <div class="empty">
        <div class="empty-emoji">🍲</div>
        <h2>${tt('Nog geen recepten')}</h2>
        <p>${tt('Tik op <strong>+</strong> om je eerste recept toe te voegen.')}</p>
        ${loggedIn() ? '<div id="starterBook"></div>' : ''}
        <button class="btn ghost" id="sample">${tt('Voorbeeldrecept toevoegen')}</button>
        ${loggedIn() ? `<a class="btn ghost empty-books" href="#/kookboeken">${ICONS.shared} ${tt('Gedeelde recepten van anderen bekijken')}</a>` : ''}
      </div>`;
    $('#sample').addEventListener('click', addSample);
    if (loggedIn()) showStarterBook();
    return;
  }
  el.classList.toggle('mag', isWide());
  if (!list.length) {
    el.innerHTML = `<li class="none">${tt('Geen recepten gevonden.')}</li>`;
    return;
  }
  if (isWide()) { const res = Mag.render(el, list, sort.mode === 'random' ? {} : { sorted: true }); Promise.resolve(res).then(() => Nutri.fill(el)); return res; }
  // iPhone op Verrassend: het eerste recept (met foto) uitgelicht, in een gouden lijst zoals op de iPad
  const featId = sort.mode === 'random' && list[0].photo ? list[0].id : null;
  const item = r => {
    const time = formatTime((+r.prepTime || 0) + (+r.cookTime || 0));
    if (r.id === featId) return `
      <li class="feat-li"><a class="card-feat" href="#/r/${esc(r.id)}">
        <img src="${esc(r.photo)}" alt="">
        <div class="cf-body">
          <div class="cf-kick">✦ ${[tt('Uitgelicht'), ...coursesOf(r).map(c => tt(c))].map(esc).join(' · ')}</div>
          <div class="cf-title">${esc(r.title)}${r.favorite ? ' <span class="fav">♥</span>' : ''}</div>
          ${r.description ? `<p class="cf-lead">${esc(r.description)}</p>` : ''}
          <div class="cf-meta">${dietBadge(dietOf(r), { text: false })}${[catsOf(r).map(c => tt(c)).join(', '), time].filter(Boolean).map(t => t === time ? `<span class="nowrap">${esc(t)}</span>` : esc(t)).join(' · ')}${Nutri.tag(r)}</div>
        </div>
      </a></li>`;
    return `
      <li><a class="card" href="#/r/${esc(r.id)}">
        <div class="thumb"><img src="${esc(r.photo || placeholder(r.id))}" alt="" loading="lazy"></div>
        <div class="card-body">
          <div class="card-title">${esc(r.title)}${r.favorite ? ' <span class="fav">♥</span>' : ''}</div>
          <div class="card-meta">${dietBadge(dietOf(r), { text: false })}${[coursesOf(r).map(c => tt(c)).join(', '), catsOf(r).map(c => tt(c)).join(', '), time].filter(Boolean).map(t => t === time ? `<span class="nowrap">${esc(t)}</span>` : esc(t)).join(' · ')}${Nutri.tag(r)}</div>
        </div>
        <span class="card-chevron">${ICONS.chevron}</span>
      </a></li>`;
  };
  // Lange lijst in delen opbouwen: eerst wat in beeld past, de rest pas nadat het tabblad-pilletje is verschoven,
  // in stukjes per beeldje. Zo blijft het schuiven soepel. Terug uit een recept: alles in één keer (voor de oude plek).
  const seq = renderCards.seq = (renderCards.seq || 0) + 1;
  const back = state.pendingBack && state.pendingBack.hash === location.hash;
  const FIRST = 12, STEP = 12;
  el.innerHTML = (back ? list : list.slice(0, FIRST)).map(item).join('');
  Nutri.fill(el);
  if (back || list.length <= FIRST) return;
  let i = FIRST;
  const more = () => {
    if (renderCards.seq !== seq || !el.isConnected) return;
    el.insertAdjacentHTML('beforeend', list.slice(i, i += STEP).map(item).join(''));
    Nutri.fill(el);
    if (i < list.length) requestAnimationFrame(more);
  };
  setTimeout(() => requestAnimationFrame(more), 350);
}

/* ---------- Waar staat het eten op de foto? ---------- */
// Eenvoudige beeldanalyse, zonder AI en zonder server: de foto wordt verkleind tot
// 48×48 pixels; plekken met veel kleur en detail (het eten) wegen zwaar, rustige
// achtergrond (tafel, kleed, muur, gelijk aan de randen van de foto) telt niet mee.
const PhotoFocus = (() => {
  const N = 48, cache = new Map();
  const keyOf = r => `${r.id}:${r.updatedAt || 0}:${(r.photo || '').length}`;
  try { // resultaten bewaren (v2: met uitsnede), zodat elke foto maar één keer wordt bekeken
    for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('ricetta-focus2') || '{}'))) cache.set(k, v);
  } catch {}
  let saveTimer;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem('ricetta-focus2', JSON.stringify(Object.fromEntries([...cache].slice(-400)))); } catch {}
    }, 500);
  };

  async function analyse(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const aspect = img.naturalWidth / img.naturalHeight || 1;
    const w = aspect >= 1 ? N : Math.max(8, Math.round(N * aspect));
    const h = aspect >= 1 ? Math.max(8, Math.round(N / aspect)) : N;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h), S = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = px[i * 4] / 255, gg = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      L[i] = (r + gg + b) / 3; S[i] = mx - mn;
    }
    const sal = new Float32Array(w * h);
    let border = 0, nb = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const gx = x < w - 1 ? Math.abs(L[i + 1] - L[i]) : 0, gy = y < h - 1 ? Math.abs(L[i + w] - L[i]) : 0;
      sal[i] = S[i] + 2 * (gx + gy);
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) { border += sal[i]; nb++; }
    }
    const bg = (border / nb) * 1.1;   // zo "druk" is de achtergrond
    const wt = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const v = Math.max(0, sal[i] - bg); wt[i] = v * v; }
    return { w, h, wt };
  }

  // Uitsnede kiezen. Voorkeur: de uitsnede zo schuiven (zo nodig iets inzoomen) dat het
  // eten boven het label valt. Lukt dat niet, dan pas het label naar boven.
  // zone = welk deel van de hoogte het label onderaan bedekt (0 = geen label).
  function place(m, boxAspect, zone) {
    const { w, h, wt } = m;
    // Optelsom-tabel: snel de hoeveelheid "eten" in elke rechthoek
    const W = w + 1, sat = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += wt[y * w + x]; sat[(y + 1) * W + x + 1] = sat[y * W + x + 1] + row; }
    }
    const massIn = (x0, y0, x1, y1) => { // fractionele randen: afronden naar hele cellen is precies genoeg
      x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(w, Math.round(x1)); y1 = Math.min(h, Math.round(y1));
      if (x1 <= x0 || y1 <= y0) return 0;
      return sat[y1 * W + x1] - sat[y0 * W + x1] - sat[y1 * W + x0] + sat[y0 * W + x0];
    };
    const total = massIn(0, 0, w, h);
    let bw = w, bh = h;                                   // grootste uitsnede met de vorm van het vak
    if (w / h > boxAspect) bw = h * boxAspect; else bh = w / boxAspect;
    const result = (cw, ch, x0, y0, labelTop) => ({
      // positie en grootte van de foto binnen het vak, in procenten van het vak
      crop: { w: +(w / cw * 100).toFixed(2), h: +(h / ch * 100).toFixed(2), l: +(-x0 / cw * 100).toFixed(2), t: +(-y0 / ch * 100).toFixed(2) },
      labelTop,
    });
    // Zwaartepunt van het eten
    let sx = 0, sy = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = wt[y * w + x]; sx += v * (x + .5); sy += v * (y + .5); }
    const fx = total ? sx / total : w / 2, fy = total ? sy / total : h / 2;
    const centred = (cw, ch) => [Math.min(w - cw, Math.max(0, fx - cw / 2)), Math.min(h - ch, Math.max(0, fy - ch / 2))];
    if (!total) return result(bw, bh, (w - bw) / 2, (h - bh) / 2, false);

    if (zone > 0) {
      let best = null;
      for (const s of [1, 1.12, 1.25, 1.4, 1.6]) {       // eerst zonder inzoomen
        const cw = bw / s, ch = bh / s;
        const steps = 12;
        for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
          const x0 = (w - cw) * i / steps, y0 = (h - ch) * j / steps;
          const inCrop = massIn(x0, y0, x0 + cw, y0 + ch);
          const kept = inCrop / total;
          if (kept < .82) continue;                      // niet te veel eten wegsnijden
          const under = massIn(x0, y0 + ch * (1 - zone), x0 + cw, y0 + ch) / inCrop;
          if (under > .1) continue;                      // nauwelijks eten onder het label
          // liefst: zo min mogelijk zoom, zo veel mogelijk eten, eten mooi in het midden
          const off = Math.abs((fx - x0) / cw - .5) + Math.abs((fy - y0) / ch - .38);
          const score = (s - 1) * 4 - kept * 2 + under * 3 + off;
          if (!best || score < best.score) best = { score, cw, ch, x0, y0 };
        }
        if (best) break;
      }
      if (best) return result(best.cw, best.ch, best.x0, best.y0, false);
    }
    // Geen goede schuif gevonden: gecentreerd op het eten, label naar boven als het eten onderin zit
    const [x0, y0] = centred(bw, bh);
    let labelTop = false;
    if (zone > 0) {
      const under = massIn(x0, y0 + bh * (1 - zone), x0 + bw, y0 + bh);
      const over = massIn(x0, y0, x0 + bw, y0 + bh * zone);
      labelTop = under > over * 1.8;
    }
    return result(bw, bh, x0, y0, labelTop);
  }

  const models = new Map();
  async function get(r, boxAspect, zone = 0) {
    const key = `${keyOf(r)}:${boxAspect.toFixed(2)}:${zone}`;
    if (cache.has(key)) return cache.get(key);
    let m = models.get(keyOf(r));
    if (!m) { m = await analyse(r.photo); models.set(keyOf(r), m); }
    const res = place(m, boxAspect, zone);
    cache.set(key, res); save();
    return res;
  }
  // Foto in het vak zetten volgens de gekozen uitsnede
  function apply(img, f) {
    const c = f.crop;
    img.classList.add('cropped');
    Object.assign(img.style, { width: c.w + '%', height: c.h + '%', left: c.l + '%', top: c.t + '%' });
  }
  // Direct beschikbaar als de foto al eerder is bekeken
  const peek = (r, boxAspect, zone = 0) => cache.get(`${keyOf(r)}:${boxAspect.toFixed(2)}:${zone}`);
  const style = f => `width:${f.crop.w}%;height:${f.crop.h}%;left:${f.crop.l}%;top:${f.crop.t}%`;
  return { get, peek, apply, style };
})();

/* ---------- Titels passend maken ---------- */
// Lange namen krijgen kleinere letters, zodat ze in een paar regels passen
// en woorden niet midden in het woord worden afgebroken.
function lineCount(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return new Set([...range.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top))).size;
}
function fitText(el, steps) {
  el.style.fontSize = '';
  const s = el.style;
  // tijdens het meten niet afkappen (regelafkapping uit)
  const keep = [s.display, s.webkitLineClamp];
  if (getComputedStyle(el).webkitLineClamp !== 'none') { s.display = 'block'; s.webkitLineClamp = 'unset'; }
  // het vaandel krimpt mee met de tekst; meet met de volle breedte die het mag hebben
  const flag = el.closest('.flag'), keepW = flag && flag.style.width;
  if (flag) flag.style.width = '100%';
  const node = [...el.childNodes].find(n => n.nodeType === 3);
  const cs = getComputedStyle(el);
  const room = () => el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  // Past het? Niet meer regels dan gewenst, en elk woord op één regel met wat speling
  // (een paar procent marge, zodat het ook in Safari net zo uitvalt).
  const fits = lines => {
    if (lineCount(el) > lines) return false;
    if (!node) return true;
    const max = room() * .97, text = node.textContent, re = /\S+/g;
    for (let m; (m = re.exec(text));) {
      const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
      const rects = [...r.getClientRects()].filter(x => x.width > 1);
      if (new Set(rects.map(x => Math.round(x.top))).size > 1) return false;
      if (rects.reduce((w, x) => w + x.width, 0) > max) return false;
    }
    return true;
  };
  let size = parseFloat(cs.fontSize);
  for (const { lines, min } of steps) {
    while (!fits(lines) && size > min) { size = Math.max(min, size - 2); s.fontSize = size + 'px'; }
    if (fits(lines)) break;
  }
  [s.display, s.webkitLineClamp] = keep;
  if (flag) flag.style.width = keepW;
}
function fitTitles(root) {
  // eerst in 2 regels; lukt dat niet, dan 3; één heel lang woord mag nog kleiner
  root.querySelectorAll('.mag-hero .flag a').forEach(a => fitText(a, [{ lines: 2, min: 34 }, { lines: 3, min: 24 }, { lines: 3, min: 16 }]));
  root.querySelectorAll('.mag-card h3').forEach(h => fitText(h, h.closest('.big')
    ? [{ lines: 2, min: 26 }, { lines: 3, min: 20 }, { lines: 3, min: 14 }]
    : [{ lines: 2, min: 18 }, { lines: 3, min: 16 }, { lines: 3, min: 12 }]));
}

/* ---------- Magazine (iPad en laptop) ---------- */

// iPhone: snel opzoeken, alfabetisch. iPad en laptop: inspiratie, gehusseld als een magazine.
const wideMQ = matchMedia('(min-width: 700px)');
const detailWideMQ = matchMedia('(min-width: 900px)');   // receptpagina: foto links, recept rechts
const isWide = () => wideMQ.matches;
// Hoogte van de kopbalk bijhouden, zodat de zoekbalk (iPad/laptop) er precies onder blijft staan
new ResizeObserver(() => { const b = document.querySelector('body > .mr-bar'); document.documentElement.style.setProperty('--mb-h', (b ? b.getBoundingClientRect().height : 0) + 'px'); }).observe(document.body);
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--cs-h', e.target.getBoundingClientRect().height + 'px')).observe($('#cookSwitch'), { box: 'border-box' });
new ResizeObserver(([e]) => {
  const h = e.target.getBoundingClientRect().height + 'px', st = document.documentElement.style;
  st.setProperty('--topbar-h', h);
  st.setProperty('--topbar-full', h);   // volle hoogte, ook als de balk op de iPhone is weggeschoven
  if (!document.body.classList.contains('cook')) st.setProperty('--topbar-norm', h);   // de kookstand krijgt dezelfde hoogte als de rest
}).observe($('.topbar'), { box: 'border-box' });
wideMQ.addEventListener('change', () => { if (document.body.dataset.page === 'list') renderList(); if (document.body.dataset.page === 'book' && state.bookDraw) state.bookDraw(); });
const colsMQ = [matchMedia('(min-width: 1000px)'), matchMedia('(min-width: 1380px)')];
const magCols = () => colsMQ[1].matches ? 4 : colsMQ[0].matches ? 3 : 2;
colsMQ.forEach(mq => mq.addEventListener('change', () => {
  if (document.body.dataset.page === 'list' && isWide()) renderCards();
  if (document.body.dataset.page === 'book' && isWide() && state.bookDraw) state.bookDraw();
}));

const Mag = (() => {
  let rank = new Map();   // id → willekeurig getal; blijft staan tot 'Verras me' of opnieuw openen
  let heroId = null;
  const rnd = id => { if (!rank.has(id)) rank.set(id, Math.random()); return rank.get(id); };
  // Recepten met foto eerst, daarbinnen willekeurig
  const photoRank = r => (r.photo ? (r._ph ? 1 : 2) : 0);   // echte foto eerst, dan getekend bord
  const order = list => [...list].sort((a, b) => (photoRank(b) - photoRank(a)) || rnd(a.id) - rnd(b.id));
  const shuffle = () => { rank = new Map(); heroId = null; };

  function pickHero(all, wanted = heroId) {
    const withPhoto = order(all).filter(r => r.photo);
    if (!withPhoto.length) return null;
    return withPhoto.find(r => r.id === wanted) || withPhoto[0];
  }
  function nextHero() {
    const withPhoto = order(state.recipes).filter(r => r.photo);
    const i = withPhoto.findIndex(r => r.id === heroId);
    heroId = withPhoto[(i + 1) % withPhoto.length]?.id || null;
  }

  const timeOf = r => formatTime((+r.prepTime || 0) + (+r.cookTime || 0));
  const metaOf = r => [timeOf(r), r.servings ? `${r.servings} ${tt('pers.')}` : ''].filter(Boolean).map(esc).join(' · ');
  function leadOf(r) {
    if (r.description) return r.description;
    const first = lines(r.steps || '').find(l => !l.startsWith('#')) || '';
    return first.length > 170 ? first.slice(0, 165).replace(/\s+\S*$/, '') + '…' : first;
  }

  // Standaard: je eigen recepten. Voor andermans Ricette geeft render() andere opties mee.
  let O = {};
  const hrefOf = r => (O.href ? O.href(r) : `#/r/${esc(r.id)}`);
  const coursesOfR = r => (O.courses ? O.courses(r) : coursesOf(r));
  const catsOfR = r => (O.cats ? O.cats(r) : catsOf(r));

  function heroHtml(r, many) {
    const tags = [...coursesOfR(r), ...catsOfR(r)].map(c => tt(c));
    return `
      <li class="mag-hero" style="grid-row:1">
        <a class="mh-photo" href="${hrefOf(r)}" tabindex="-1"><img src="${esc(r.photo)}" alt=""></a>
        <div class="mh-text">
          ${tags.length || dietOf(r) ? `<span class="mag-kicker">${dietBadge(dietOf(r))}${tags.map(esc).join(' · ')}</span>` : ''}
          <h2 class="flag"><a href="${hrefOf(r)}">${esc(r.title)}</a></h2>
          ${leadOf(r) ? `<p class="mh-lead">${esc(leadOf(r))}</p>` : ''}
          ${metaOf(r) || Nutri.tag(r) ? `<span class="mag-meta">${metaOf(r).replace(tt('pers.'), tt('personen'))}${Nutri.tag(r)}</span>` : ''}
          <div class="mh-actions">
            <a class="btn mh-open" href="${hrefOf(r)}">${tt('Bekijk recept')}</a>${O.keep ? O.keep(r, 'hero') : ''}
          </div>
        </div>
      </li>`;
  }

  // Indeling zonder gaten: elke rij vol. Grote kaarten (2×2) staan in een "band" van twee
  // rijen, afwisselend links, midden of rechts. Blijft er een plek over, dan een tegel.
  // sortedOnly (gesorteerd): geen grote kaarten, zodat de volgorde precies klopt
  function plan(items, cols, sortedOnly = false) {
    const n = items.length, withPhoto = items.filter(r => r.photo).length;
    const band = cols >= 3 && !sortedOnly ? 1 + 2 * (cols - 2) : 0;   // kaarten in een band met één grote
    let b = 0;
    if (band) {
      const want = Math.floor(n / (cols === 3 ? 7 : 9));
      const fits = b => b * band <= n && b <= withPhoto;
      // zo weinig mogelijk opvultegels, en zo dicht mogelijk bij het gewenste aantal grote kaarten
      const tiles = b => (cols - (n - b * band) % cols) % cols;
      const cost = x => tiles(x) * 1.5 + Math.abs(x - want);
      for (let x = 0; fits(x); x++) if (cost(x) <= cost(b)) b = x;
    }
    const plain = n - b * band, fullRows = Math.floor(plain / cols), rest = plain % cols;
    // Volgorde van rijen: banden gelijkmatig verdeeld, de onvolledige rij als laatste
    const T = fullRows + b, seq = Array(T).fill('row');
    for (let j = 0; j < b; j++) {
      let i = Math.min(T - 1, Math.floor((j + .5) * T / b));
      while (seq[i] === 'band') i = (i + 1) % T;
      seq[i] = 'band';
    }
    const spots = cols === 4 ? [1, 0, 2] : [0, 1];        // midden, links, rechts
    const out = []; let k = 0, row = 0, bands = 0;
    const big = () => {                                  // grote kaart altijd met foto
      const j = items.findIndex((r, idx) => idx >= k && r.photo);
      if (j >= k) { const [r] = items.splice(j, 1); items.splice(k, 0, r); return items[k++]; }
      // geen foto meer verderop: ruil met een eerder geplaatste kleine kaart met foto
      const prev = [...out].reverse().find(c => c.r && !c.big && c.r.photo);
      const r = prev.r; prev.r = items[k++];
      return r;
    };
    for (const part of seq) {
      if (part === 'row') {
        for (let c = 0; c < cols; c++) out.push({ r: items[k++], row, col: c });
        row += 1;
      } else {
        const at = spots[bands++ % spots.length];
        out.push({ r: big(), row, col: at, big: true });
        for (const rr of [row, row + 1]) for (let c = 0; c < cols; c++) {
          if (c === at || c === at + 1) continue;
          out.push({ r: items[k++], row: rr, col: c });
        }
        row += 2;
      }
    }
    for (let c = 0; c < rest; c++) out.push({ r: items[k++], row, col: c });
    const fillers = rest ? cols - rest : 0;
    for (let c = 0; c < fillers; c++) out.push({ filler: c, row, col: rest + c });
    return out;
  }

  const FILLERS = [
    { id: 'fillSurprise', icon: 'shuffle', title: tt('Even doorroeren…'), sub: '' },
    { id: 'fillNew', icon: 'plus', title: tt('Nieuw recept'), sub: tt('Van een website of zelf invullen') },
    { id: 'fillShop', icon: 'basket', title: tt('Boodschappen'), sub: tt('Naar je lijstje') },
  ];

  // opts (andermans Ricette): all, browsing, href, courses, cats, fillers [{id, icon, title, sub, on}], hero ({ id })
  // Recepten zonder foto krijgen een getekend bord, zodat ook zij groot of uitgelicht kunnen staan
  const phCache = new WeakMap();
  const withPh = r => r.photo ? r : (phCache.get(r) || (phCache.set(r, { ...r, photo: placeholder(r.id), _ph: true }), phCache.get(r)));
  function render(el, list, opts = {}) {
    O = opts;
    list = list.map(withPh);
    const all = (opts.all || state.recipes).map(withPh);
    // Uitgelicht recept alleen als je niet zoekt of filtert
    const browsing = opts.browsing ?? (!state.query.trim() && state.filter === 'all' && !state.course);
    const hero = browsing && !opts.sorted ? pickHero(all, opts.hero ? opts.hero.id : heroId) : null;
    if (hero) { if (opts.hero) opts.hero.id = hero.id; else heroId = hero.id; }
    const rest = (opts.sorted ? list : order(list)).filter(r => !hero || r.id !== hero.id);
    const many = all.filter(r => r.photo).length > 1;
    const start = hero ? 2 : 1, row0 = hero ? 2 : 1;
    const cells = plan(rest, el.closest('.bk-main') ? Math.min(3, magCols()) : magCols(), !!opts.sorted);   // Gedeeld naast de strook: hoogstens 3 kolommen
    let nr = 0;
    el.innerHTML = (hero ? heroHtml(hero, many) : '') + cells.map(cell => {
      const pos = `grid-row:${row0 + cell.row}${cell.big ? ' / span 2' : ''};grid-column:${cell.col + 1}${cell.big ? ' / span 2' : ''}`;
      if (cell.filler !== undefined) {
        const f = (opts.fillers || FILLERS)[cell.filler];
        return `<li class="mag-filler" style="${pos}"><button id="${f.id}">${ICONS[f.icon]}<b>${f.title}</b>${f.sub ? `<small>${f.sub}</small>` : ''}</button></li>`;
      }
      const r = cell.r, zone = cell.big ? .22 : .36;
      const kicker = tt(coursesOfR(r)[0] || catsOfR(r)[0] || '');
      const f = r.photo && !r._ph && PhotoFocus.peek(r, 1, zone);
      const cls = (cell.big ? ' big' : '') + (r.photo && !r._ph && !f ? ' focusing' : '') + (f && f.labelTop ? ' label-top' : '');
      const img = r.photo
        ? `<img src="${esc(r.photo)}" alt="" loading="lazy"${f ? ` class="cropped" style="${PhotoFocus.style(f)}"` : ''}>`
        : `<img src="${placeholder(r.id)}" alt="" loading="lazy">`;
      return `
        <li class="mag-card${cls}" data-id="${esc(r.id)}" data-zone="${zone}" style="${pos}"><a href="${hrefOf(r)}">
          <div class="mc-photo">${img}${r.favorite ? `<span class="mc-fav" aria-label="${tt('Favoriet')}">${ICONS.heart}</span>` : ''}${O.keep ? O.keep(r, 'card') : ''}</div>
          <div class="mc-label">
            <span class="mag-kicker">N° ${String(start + nr++).padStart(2, '0')}${kicker ? ' · ' + esc(kicker) : ''}</span>
            <h3>${esc(r.title)}</h3>
            ${metaOf(r) || dietOf(r) || Nutri.tag(r) ? `<span class="mag-meta">${dietBadge(dietOf(r), { text: false })}${metaOf(r) || ''}${Nutri.tag(r)}</span>` : ''}
          </div>
        </a></li>`;
    }).join('');
    // Titels passend maken (na het laden van de letters) en opnieuw bij een andere breedte
    document.fonts.ready.then(() => fitTitles(el));
    if (!el._fitObs) {
      let w = 0, raf;
      el._fitObs = new ResizeObserver(([e]) => {
        if (Math.abs(e.contentRect.width - w) < 1) return;
        w = e.contentRect.width; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => fitTitles(el));
      });
      el._fitObs.observe(el);
    }
    const next = el.querySelector('#heroNext');
    if (next) next.onclick = () => { nextHero(); render(el, list); };
    const on = (id, fn) => { const b = el.querySelector('#' + id); if (b) b.onclick = fn; };
    if (opts.fillers) opts.fillers.forEach(f => on(f.id, f.on));
    else {
      on('fillSurprise', () => {
        const b = el.querySelector('#fillSurprise');
        b.classList.add('spin', 'swapped');
        setTimeout(() => { const g = b.querySelector('.shuf-sq'); if (g) g.appendChild(g.firstElementChild); }, 300);
        setTimeout(() => { shuffle(); render(el, list); window.scrollTo({ top: 0, behavior: 'smooth' }); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
      });
      on('fillNew', () => Importer.openSheet());
      on('fillShop', () => { location.hash = '#/boodschappen'; });
    }
    // Titel niet over het eten: per foto de uitsnede bepalen
    const byId = new Map(list.map(r => [r.id, r]));
    el.querySelectorAll('.mag-card.focusing').forEach(async li => {
      const r = byId.get(li.dataset.id);
      try {
        const f = await PhotoFocus.get(r, 1, +li.dataset.zone);
        PhotoFocus.apply(li.querySelector('img'), f);
        li.classList.toggle('label-top', f.labelTop);
      } catch {}
      li.classList.remove('focusing');
    });
    if (hero) {
      const img = el.querySelector('.mh-photo img');
      const box = img.parentElement.clientWidth / Math.max(1, img.parentElement.clientHeight);
      PhotoFocus.get(hero, box).then(f => PhotoFocus.apply(img, f)).catch(() => {});
      if (opts.onHero) opts.onHero(hero, img);
    }
  }

  return { render, shuffle, order, _plan: plan }; // _plan: voor de tests
})();

/* ---------- Detail ---------- */

let wakeLock = null;
async function setWakeLock(on) {
  on = on || (typeof Timers !== 'undefined' && Timers.active());
  try {
    if (on && 'wakeLock' in navigator) {
      if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock.request('screen');
    }
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    return true;
  } catch { return false; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') setWakeLock(!!state.cookMode);
});

/* Animaties (feestje bij een volle mand, Eet smakelijk na de laatste stap, de verrassing in het logo) aan of uit; staat standaard aan. Per toestel. */
const Anim = {
  on() { try { return localStorage.getItem('ricetta-anim') !== '0'; } catch { return true; } },
  set(v) { try { if (v) localStorage.removeItem('ricetta-anim'); else localStorage.setItem('ricetta-anim', '0'); } catch { /* geen opslag */ } },
};

/* Zwevende knoppen als pil met tekst ('Start koken' bij een recept, 'Voeg toe' bij Recepten en Menu's).
   Bij het eerste scrollen, of na 1,5 seconde, worden ze een rondje. Kom je opnieuw op de pagina, dan weer een pil. */
const cookFabWatch = {}, addFabWatch = {};
let cookFabMini = null, addFabKey = null;
addEventListener('hashchange', () => { if (cookFabMini && location.hash.split('?')[0] !== '#/r/' + cookFabMini) cookFabMini = null; });
function watchPill(w, alive, shrink) {
  const stop = () => { if (w.scroll) removeEventListener('scroll', w.scroll, true); clearTimeout(w.timer); w.scroll = w.timer = null; };
  stop();
  const go = () => { stop(); if (alive()) shrink(); };
  w.timer = setTimeout(go, 1500);
  const y0 = scrollY, t0 = Date.now();
  w.scroll = e => {
    if (!alive()) return stop();
    if (Date.now() - t0 < 500) return;   // terugzetten van de scrollplek bij openen telt niet
    const el = e.target;
    const moved = el === document || el === document.documentElement ? Math.abs(scrollY - y0) > 8 : el.scrollTop > 8;
    if (moved) go();
  };
  addEventListener('scroll', w.scroll, { passive: true, capture: true });
}
function watchCookFab(id) {
  watchPill(cookFabWatch, () => !!document.querySelector('body > .cook-fab'), () => { document.querySelector('body > .cook-fab').classList.add('mini'); cookFabMini = id; });
}

/* ---------- Kookstand met twee schermen ---------- */

function setCookMode(on) {
  if (!on && state.cookMode) cookScroll[state.cookTab] = scrollY;   // onthoud waar je was
  state.cookMode = on;
  // Zelfde recept nog open: verder op de kant (ingrediënten/bereiding) waar je was; ander recept: opnieuw beginnen
  if (on && state.cookTabFor !== location.hash) { state.cookTab = 'ingr'; for (const k in cookScroll) delete cookScroll[k]; }
  if (on) state.cookTabFor = location.hash;
  document.body.classList.toggle('cook', on);
  // bovenbalk altijd terug bij aan/uit (was hij weggeschoven door omlaag scrollen, dan zag je de kookbalk niet)
  document.body.classList.remove('tabs-hidden'); state.quietScrollUntil = Date.now() + 500;
  { const [, pg, , sb] = (location.hash || '#/').split('/'); updateTabs(pg, sb); if (!on && document.body.classList.contains('brand-head')) { $('#title').textContent = 'Ricetta'; } }
  $('#cookTabs').hidden = !on;
  $('#cookSwitch').hidden = !on;
  document.querySelectorAll('[data-cook]').forEach(btn => { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); });
  showCookTab(state.cookTab || 'ingr');
  // Aanzetten: bovenaan de pagina beginnen; zelfde recept opnieuw: terug naar waar je op die kant was
  if (on) { const y = detailWideMQ.matches ? 0 : (cookScroll[state.cookTab] || 0); requestAnimationFrame(() => window.scrollTo(0, y)); }
  if (!on) setWakeLock(false);
}

// Zet een stap midden in het zichtbare deel (onder de vaste balk)
function centerStep(li) {
  if (!li) return;
  requestAnimationFrame(() => {
    const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    // iPad/laptop: de bereiding scrolt in een eigen kolom; centreer daarin
    const box = li.closest('.part-steps');
    if (box && getComputedStyle(box).overflowY === 'auto') {
      const b = box.getBoundingClientRect(), r = li.getBoundingClientRect();
      box.scrollTo({ top: Math.max(0, box.scrollTop + r.top - b.top + r.height / 2 - box.clientHeight / 2), behavior: smooth });
      return;
    }
    const sw = document.querySelector('#cookSwitch');
    const barBottom = Math.max(document.querySelector('.topbar').getBoundingClientRect().bottom, sw && !sw.hidden && sw.offsetHeight ? sw.getBoundingClientRect().bottom : 0);
    const r = li.getBoundingClientRect();
    const target = scrollY + r.top + r.height / 2 - (barBottom + (innerHeight - barBottom) / 2);
    window.scrollTo({ top: Math.max(0, target), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}

function showCookTab(tab) {
  state.cookTab = tab;
  document.body.classList.toggle('cook-tab-steps', tab === 'steps');
  document.querySelectorAll('#cookSwitch [data-tab]').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    b.setAttribute('aria-selected', b.dataset.tab === tab);
  });
}

$('#cookOff').innerHTML = ICONS.cook;
// Kookstand: tekst kleiner/groter (links van de portiekiezer); onthouden op dit toestel
const COOK_FS = [0.8, 0.9, 1, 1.15, 1.3, 1.5], COOK_FS_KEY = 'ricetta-cook-fs';
{ let i = (() => { try { const v = +localStorage.getItem(COOK_FS_KEY); return COOK_FS.includes(v) ? COOK_FS.indexOf(v) : 2; } catch { return 2; } })();
  const box = document.createElement('div'); box.className = 'stepper cook-fs'; box.id = 'cookFs'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', tt('Tekstgrootte'));
  box.innerHTML = `<button type="button" data-fs="-1" aria-label="${tt('Tekst kleiner')}" title="${tt('Tekst kleiner')}"><span class="fs-s">A</span></button><button type="button" data-fs="1" aria-label="${tt('Tekst groter')}" title="${tt('Tekst groter')}"><span class="fs-l">A</span></button>`;
  const apply = () => {
    document.documentElement.style.setProperty('--cook-fs', COOK_FS[i]);
    box.querySelector('[data-fs="-1"]').disabled = i === 0; box.querySelector('[data-fs="1"]').disabled = i === COOK_FS.length - 1;
  };
  box.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => {
    i = Math.max(0, Math.min(COOK_FS.length - 1, i + +b.dataset.fs)); apply();
    try { localStorage.setItem(COOK_FS_KEY, COOK_FS[i]); } catch { /* geen opslag */ }
    centerStep(document.querySelector('.steps li.current'));
  });
  apply(); $('#cookOff').before(box); }
// Kookstand: wekker met plusje links van de koksmuts
{ const t = document.createElement('button'); t.className = 'icon-btn cook-timer'; t.id = 'cookTimer'; t.setAttribute('aria-label', tt('Kookwekker zetten')); t.title = tt('Kookwekker zetten');
  t.innerHTML = ICONS.timerPlus; t.onclick = () => Timers.openSheet(document.querySelector('.detail-title')?.textContent || ''); $('#cookOff').before(t); }
// iPad/laptop: kruisje helemaal rechts om de kookstand te verlaten (in plaats van het pijltje links)
{ const x = document.createElement('button'); x.className = 'icon-btn cook-close'; x.id = 'cookClose'; x.setAttribute('aria-label', tt('Kookstand sluiten')); x.title = tt('Kookstand sluiten');
  x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>'; x.onclick = () => setCookMode(false); $('#cookOff').after(x); }
// iPhone: rood terugpijltje links naast Ingrediënten/Bereiding om de kookstand te verlaten (iPad heeft het kruisje)
{ const b = document.createElement('button'); b.type = 'button'; b.className = 'cook-back'; b.id = 'cookBack'; b.setAttribute('aria-label', tt('Kookstand sluiten')); b.title = tt('Kookstand sluiten');
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'; b.onclick = () => { state.cookBackAt = Date.now(); setCookMode(false); }; $('#cookSwitch').prepend(b); }
WIDE_MQ.addEventListener('change', () => { const [, pg, , sb] = (location.hash || '#/').split('/'); updateTabs(pg, sb); });
$('#cookOff').addEventListener('click', () => setCookMode(false));
document.querySelectorAll('#cookSwitch [data-tab]').forEach(b => b.addEventListener('click', () => {
  if (state.cookTab !== b.dataset.tab) switchCookTab(b.dataset.tab);
}));

// Wisselen tussen ingrediënten en bereiding zonder dat de pagina naar boven springt:
// elke kant onthoudt waar je was; de eerste keer blijft de pagina op dezelfde hoogte staan.
const cookScroll = {};
function switchCookTab(tab) {
  cookScroll[state.cookTab] = scrollY;
  const y = cookScroll[tab] ?? scrollY;
  showCookTab(tab);
  requestAnimationFrame(() => window.scrollTo(0, Math.min(y, document.documentElement.scrollHeight - innerHeight)));
}

// Vegen over het hele scherm bij een recept:
// - naar het volgende/vorige recept (vanuit een menu: de recepten van dat menu; anders je receptenlijst, met het filter van dat moment);
// - in de kookstand met de knoppen Ingrediënten/Bereiding (iPhone, iPad staand) eerst tussen die twee, daarna door naar het volgende recept.
// Alleen een duidelijke horizontale veeg telt; niet vanaf de schermrand en niet in een strook die zelf opzij scrolt.
function swipeNeighbour(id, dir) {
  const r = recipeById(id); if (!r) return null;
  const menu = menuList(r);
  const ids = menu ? menu.map(d => d.id) : (state.listOrder && state.listOrder.some(x => String(x) === String(id)) ? state.listOrder : state.recipes.map(x => x.id));
  const i = ids.findIndex(x => String(x) === String(id)), j = i + dir;   // id kan ook een getal zijn
  if (i < 0 || j < 0 || j >= ids.length) return null;
  return { id: ids[j], course: menu ? menu[j].course : '' };
}
{ let sx = null, sy = 0, st = 0;
  const onRecipe = () => /^#\/r\//.test(location.hash) && !document.querySelector('.sheet-backdrop, #mrPop');
  const hasSwitch = () => state.cookMode && !$('#cookSwitch').hidden && getComputedStyle($('#cookSwitch')).display !== 'none';
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    const skip = e.target.closest('.mr-rail, .chips, .ing-pop, input, textarea, select, [contenteditable], .timer-tray, .stepper, .cook-serv, .acts-pop, .acts-dim');
    sx = e.touches.length === 1 && onRecipe() && !skip && t.clientX > 24 && t.clientX < innerWidth - 24 ? t.clientX : null; sy = t.clientY; st = Date.now();
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (sx === null) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
    if (Date.now() - st > 700 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    const dir = dx < 0 ? 1 : -1;   // naar links vegen = volgende
    const slide = el => { if (el) { el.classList.remove('swipe-in-l', 'swipe-in-r'); void el.offsetWidth; el.classList.add(dir > 0 ? 'swipe-in-l' : 'swipe-in-r'); } };
    if (hasSwitch()) {
      const tab = dir > 0 ? 'steps' : 'ingr';
      if (state.cookTab !== tab) { switchCookTab(tab); slide(document.querySelector(tab === 'steps' ? '.part-steps' : '.part-ingr')); return; }
    }
    const id = decodeURIComponent(location.hash.split('/')[2] || '');
    const next = swipeNeighbour(id, dir);
    if (!next) { slide($('#view')); return; }
    if (next.course) state.fromMenuCourse = next.course;
    state.backStack = [];
    const hash = '#/r/' + encodeURIComponent(next.id);
    if (state.cookMode) { state.cookTab = dir > 0 ? 'ingr' : 'steps'; state.cookTabFor = hash; showCookTab(state.cookTab); }
    state.swipeDir = dir;
    location.hash = hash;
  }, { passive: true });
}

// opts.recipe: een recept dat (nog) niet van jou is, met opts.from (naam), opts.message,
// opts.saveLabel/onSave en optioneel opts.onDiscard (onderaan een balk met knoppen)
/* ---------- Ingrediënten herkennen in de bereiding ----------
   Woorden in de stappen die bij een ingrediënt horen worden licht gemarkeerd; aantikken toont de hoeveelheid
   (zoals die nu in de lijst staat, dus ook na het omrekenen van de porties). */
const ING_SKIP = new Set(['stuk', 'stuks', 'stukje', 'stukjes', 'blokjes', 'plakjes', 'reepjes', 'snuf', 'snufje', 'scheut', 'takje', 'takjes', 'teen', 'teentje', 'teentjes', 'blik', 'pot', 'potje', 'zak', 'zakje', 'bos', 'bosje', 'naar', 'smaak', 'evt', 'eventueel', 'gram', 'liter', 'en', 'of', 'met', 'van', 'de', 'het', 'een', 'vers', 'verse', 'fijn', 'grof', 'water', 'extra', 'plus', 'ongeveer', 'circa', 'zacht', 'zachte', 'gesmolten', 'gezouten', 'ongezouten', 'kamertemperatuur', 'optioneel', 'handvol', 'gehakte', 'geraspte', 'ook', 'nog', 'beetje', 'wat', 'kleine', 'grote', 'rijpe']);
function ingredientKeys(lines) {
  const out = [];
  lines.forEach((l, i) => {
    if (!l || isTool(l) || l.startsWith('#') || Shopping.isHeading(l)) return;
    const name = (Shopping.parse(l).name || '').toLowerCase()
      .replace(/\(.*?\)/g, ' ').split(/,|\+| \bvoor\b | \bom\b | \bin\b | \bnaar\b | \bals\b | \bvan\b /)[0]
      .replace(/[^a-zà-ÿ' -]/gi, ' ').replace(/\s+/g, ' ').trim();
    // "zout en peper", "tagliatelle of pappardelle": elk deel telt mee (steeds het laatste woord)
    const heads = name.split(/ (?:en|of) /).map(part => part.split(' ').filter(w => w.length > 1 && !ING_SKIP.has(w)).pop()).filter(Boolean);
    if (heads.length) out.push({ i, heads: heads.map(h => ({ w: h, f: Shopping.forms(h) })) });
  });
  return out;
}
function markStepIngredients(view, ingr) {
  const keys = ingredientKeys(ingr);
  if (!keys.length) return;
  // eerst precies (ook enkelvoud/meervoud), dan samengestelde woorden: "gehakt" bij rundergehakt, "laurier" bij laurierblaadjes
  const find = word => {
    const w = word.toLowerCase(), f = [...Shopping.forms(w)];
    return keys.find(k => k.heads.some(h => f.some(x => h.f.has(x))))
      || (w.length >= 5 && keys.find(k => k.heads.some(h => h.w.length > w.length && (h.w.endsWith(w) || h.w.startsWith(w) || [...h.f].some(x => x.endsWith(w) || x.startsWith(w))))))
      || (w.length >= 6 && keys.find(k => k.heads.some(h => w.length > h.w.length && h.w.length >= 4 && (w.endsWith(h.w) || w.startsWith(h.w)))));
  };
  view.querySelectorAll('.steps li[data-s] p').forEach(p => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('button, a, .ing-ref') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const txt = node.nodeValue, re = /[A-Za-zÀ-ÿ'-]{2,}/g; let m, last = 0, frag = null;
      while ((m = re.exec(txt))) {
        if (ING_SKIP.has(m[0].toLowerCase())) continue;
        const k = find(m[0]); if (!k) continue;
        frag = frag || document.createDocumentFragment();
        frag.append(txt.slice(last, m.index));
        const sp = document.createElement('span'); sp.className = 'ing-ref'; sp.dataset.ing = k.i; sp.textContent = m[0]; sp.tabIndex = 0; sp.setAttribute('role', 'button');
        frag.append(sp); last = m.index + m[0].length;
      }
      if (frag) { frag.append(txt.slice(last)); node.replaceWith(frag); }
    });
  });
}
addEventListener('scroll', () => document.querySelectorAll('.ing-pop').forEach(x => x.remove()), { passive: true, capture: true });
// Aantikken: hoeveelheid in een klein ballonnetje
document.addEventListener('click', e => {
  const t = e.target.closest('.ing-ref');
  document.querySelectorAll('.ing-pop').forEach(x => x.remove());
  if (!t) return;
  e.stopPropagation();
  const li = document.querySelector(`.ingredients li[data-i="${t.dataset.ing}"]`);
  if (!li) return;
  const pop = document.createElement('div'); pop.className = 'ing-pop'; pop.textContent = li.textContent.trim();
  document.body.append(pop);
  const tr = t.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  const left = Math.min(Math.max(8, tr.left + tr.width / 2 - pw / 2), innerWidth - pw - 8);
  const above = tr.top - ph - 10 > 70;
  Object.assign(pop.style, { left: left + 'px', top: (above ? tr.top - ph - 10 : tr.bottom + 10) + 'px' });
  pop.style.setProperty('--ax', (tr.left + tr.width / 2 - left) + 'px');
  pop.classList.toggle('below', !above);
  setTimeout(() => pop.remove(), 4000);
}, true);

async function renderDetail(id, opts = {}) {
  const seq = routeSeq;
  const foreign = !!opts.recipe, lent = !foreign && Omgeving.isId(id);   // lent: recept van iemand met wie je samen plant; koken kan, wijzigen niet
  Trace.add(`zoeken id=${JSON.stringify(id)}`);
  const r = foreign ? opts.recipe : await getRecipe(id);
  Trace.add(`gevonden: ${r ? 'ja, id-type ' + typeof r.id : 'nee'}`);
  if (isStale(seq)) { Trace.add(`afgebroken: nieuwer scherm (${seq} → ${routeSeq})`); return; }
  if (!r) throw new Error(`Recept niet gevonden (id ${JSON.stringify(id)}, ${state.recipes.length} recepten geladen)`);   // melding in beeld i.p.v. stil terug
  if (foreign) document.body.dataset.page = 'detail';
  if (!foreign && !String(r.id).startsWith('__')) Views.hit(r.id).catch(() => {});

  const base = Math.max(1, +r.servings || 1);
  // Porties: vanuit een menu het aantal personen van dat menu; anders het aantal dat je de vorige keer koos.
  // Het standaardaantal van het recept zelf blijft ongemoeid.
  const inMenu = !foreign && !!state.fromMenu && (state.fromMenuDishes || []).some(d => String(d.id) === String(r.id)) && +state.fromMenuPersons > 0;   // ook bij een menu met één recept
  let servings = inMenu ? +state.fromMenuPersons : (!foreign && servPref(r.id)) || base;
  const setServ = n => { servings = n; if (!inMenu && !foreign) servPref(r.id, n === base ? 0 : n); draw(); };
  const crumb = (location.hash || '').startsWith('#/deel/') ? null : opts.crumb || (foreign ? [tt('Recepten'), ''] : recipeCrumb());
  // iPad liggend en laptop: kruimelpad met alle knoppen boven de ingrediënten (crumb-ingr).
  // iPhone en iPad staand: terug en delen op de foto (zonder foto in de rij crumb-photo) en de rest
  // in de verzamelknop naast de naam. CSS kiest. Bij een recept van een ander is er alleen de wekker.
  // Met foto staat terug als pijltje op de foto (iPhone); zonder foto, en op iPad en laptop, in deze rij
  const heroBack = crumb ? `<button type="button" class="icon-btn hero-btn hero-back" data-back aria-label="${tt('Terug')}: ${esc(crumb[0])}" title="${tt('Terug')}"><svg viewBox="0 0 24 24"><path d="M15.5 3l-9 9 9 9"/></svg></button>` : '';
  const timerBtn = cls => `<button class="icon-btn${cls}" data-timer aria-label="${tt('Kookwekker zetten')}" title="${tt('Kookwekker zetten')}">${ICONS.timerPlus}</button>`;
  const favRow = foreign || lent ? '' : `<button class="icon-btn fav-btn${r.favorite ? ' active' : ''}" data-fav aria-label="${tt('Favoriet')}" title="${tt('Favoriet')}">${ICONS.heart}</button>`;
  const shareBtn = foreign || lent ? '' : `<button class="icon-btn" data-share aria-label="${tt('Delen')}" title="${tt('Delen')}">${ICONS.share}</button>`;
  const crumbRow = (cls, acts) => `<div class="crumb-row ${cls}">${crumb ? crumbHtml(crumb[0], crumb[1]) : '<span></span>'}<span class="crumb-acts">${acts}</span></div>`;
  const rowPhoto = r.photo ? '' : crumbRow('crumb-photo', shareBtn);
  const rowIngr = crumbRow('crumb-ingr', favRow + timerBtn('') + (foreign || lent ? '' : `<button class="icon-btn" data-tomenu aria-label="${tt('Toevoegen aan menu')}" title="${tt('Toevoegen aan menu')}">${Menus.MENU_PLUS}</button>`) + shareBtn + (foreign || lent ? '' : `
    <button class="icon-btn" data-adapt aria-label="${tt('Aanpassen met AI')}" title="${tt('Aanpassen met AI')}">${ICONS.sparkle}</button>
    <button class="icon-btn" data-go="#/edit/${esc(r.id)}" aria-label="${tt('Bewerken')}" title="${tt('Bewerken')}">${ICONS.edit}</button>`));
  const moreBtn = foreign || lent ? timerBtn(' title-act') : `<button type="button" class="icon-btn title-act" data-more aria-haspopup="menu" aria-expanded="false" aria-label="${tt('Meer')}" title="${tt('Meer')}"><svg viewBox="0 0 24 24"><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g></svg></button>`;
  const toggleFav = async () => {
    r.favorite = !r.favorite;
    await patchRecipe(r.id, { favorite: r.favorite });
    await loadRecipes();
    view.querySelectorAll('[data-fav]').forEach(x => { x.classList.toggle('active', r.favorite); x.setAttribute('aria-pressed', r.favorite); });
    toast(r.favorite ? tt('Toegevoegd aan favorieten') : tt('Verwijderd uit favorieten'));
  };
  // Knop Brigade of Privé bij een eigen recept: wie met niemand deelt, heeft hem niet nodig
  const seenBtn = () => {
    const vis = loggedIn() && !foreign && !lent ? shareCache().visibility || 'none' : 'none';
    if (vis === 'none') return '';
    const name = !r.shared ? tt('Privé') : vis === 'all' ? tt('Iedereen') : vis === 'some' ? tt('Gedeeld') : tt('Brigade');
    return `<button type="button" class="seen-btn${r.shared ? ' on' : ''}" data-seen aria-label="${r.shared ? tt('Gedeeld. Tik om dit recept op privé te zetten.') : tt('Privé. Tik om dit recept te delen.')}"><span class="pill">${r.shared ? ICONS.shared : ICONS.lock} ${name}</span></button>`;
  };
  const toggleSeen = async () => {
    const next = await patchRecipe(r.id, { shared: !r.shared });
    if (!next) return;
    r.shared = next.shared;
    await loadRecipes();
    const b = view.querySelector('[data-seen]'); if (b) { b.outerHTML = seenBtn(); const n = view.querySelector('[data-seen]'); if (n) { n.onclick = toggleSeen; n.focus({ preventScroll: true }); } }
    const vis = shareCache().visibility;
    toast(!r.shared ? tt('Dit recept is nu privé: alleen jij ziet het') : vis === 'all' ? tt('Iedereen in Ricetta kan dit recept nu zien') : vis === 'some' ? tt('Wie jij koos, kan dit recept nu zien') : tt('Je brigade kan dit recept nu zien'));
    if (r.shared) ensureThumbs();
  };
  const moreItems = () => [
    { icon: ICONS.heart, label: tt('Favoriet'), on: toggleFav, checked: !!r.favorite },
    { icon: ICONS.timerPlus, label: tt('Kookwekker zetten'), on: () => Timers.openSheet(r.title) },
    { icon: Menus.MENU_PLUS, label: tt('Toevoegen aan menu'), on: () => Menus.openAddSheet(r) },
    { icon: ICONS.sparkle, label: tt('Aanpassen met AI'), on: () => Adapt.open(r) },
    { icon: ICONS.edit, label: tt('Bewerken'), on: () => { location.hash = '#/edit/' + r.id; } },
  ];
  const lentBy = lent ? Plannen.nameById(r.om?.by) : '', mineToo = () => state.recipes.some(x => ['title', 'ingredients', 'steps'].every(k => String(x[k] || '').trim() === String(r[k] || '').trim()));
  const done = new Set();
  let curStep = null; // kookstand: de stap waar je nu bent (bijv. 's3')

  setHeader({
    title: r.title, back: !foreign || opts.back !== false, close: foreign && opts.back === false,   // kruisje alleen als er geen terugknop is (geopende deellink)
    timerLabel: r.title,
    actions: `
      ${foreign ? '' : `<button class="icon-btn cook-btn${state.cookMode ? ' on' : ''}" data-cook aria-pressed="${!!state.cookMode}" aria-label="${tt('Kookmodus: scherm blijft aan, grotere tekst')}" title="${tt('Kookmodus')}">${ICONS.cook}</button>`}
      ${foreign ? '' : accBtnHtml()}`,
  });
  // Kookstand: zwevende knop rechtsonder (op de plek van de plusknop); in de body, zodat vegen hem niet meeschuift
  // Eerst een pil met 'Start koken'; bij scrollen wordt het weer een rondje, tot je een ander recept opent
  if (!foreign) {
    const mini = cookFabMini === r.id;
    if (!mini) cookFabMini = null;
    document.body.insertAdjacentHTML('beforeend', `<button class="page-fab cook-fab cook-btn${mini ? ' mini' : ''}" data-cook aria-pressed="false" aria-label="${tt('Kookmodus: scherm blijft aan, grotere tekst')}" title="${tt('Kookmodus')}">${ICONS.cook}<span class="cf-label">${tt('Start koken')}</span></button>`);
    if (!mini) watchCookFab(r.id);
  }
  Shopping.updateBadge();

  const ingr = ingrForShow(r);
  // Vanuit een menu: eerder afgevinkte ingrediënten weer afvinken
  const tickMenu = foreign ? null : MenuTicks.menuFor(r), tickKeys = MenuTicks.lineKeys(ingr);
  if (tickMenu) { const old = MenuTicks.get(tickMenu, r.id); tickKeys.forEach((k, i) => { if (old.has(k)) done.add('i' + i); }); }
  const steps = lines(r.steps), stepLineKeys = MenuTicks.lineKeys(steps);
  const ingLinks = foreign ? new Map() : ingredientLinks(ingr, relatedOf(r).parts);
  // echte stappen (geen #kopje); als ze allemaal zijn afgestreept: 'Eet smakelijk!' (of 'Proost!')
  const stepKeys = steps.map((l, i) => l.startsWith('#') ? null : 's' + i).filter(Boolean);
  // Vanuit een menu: verder bij de kookstap waar je was
  if (tickMenu) {
    const old = MenuSteps.get(tickMenu, r.id);
    stepKeys.forEach(k => { if (old.has(stepLineKeys[k.slice(1)])) done.add(k); });
    if (stepKeys.some(k => done.has(k))) curStep = stepKeys.find(k => !done.has(k)) || null;
  }
  const allStepsDone = () => stepKeys.length > 0 && stepKeys.every(k => done.has(k));

  function draw() {
    const factor = servings / base;
    // scrollplek van de kolommen (kookstand iPad/laptop) bewaren bij opnieuw tekenen
    const keepScroll = ['.part-ingr', '.part-steps'].map(s => view.querySelector(s)?.scrollTop || 0);
    Trace.add('tekenen');
    view.innerHTML = `${foreign ? '' : menuRailHtml(r)}
      ${opts.from ? `<div class="from-strip"><div class="acc-avatar" aria-hidden="true">${esc(opts.from.charAt(0).toUpperCase())}</div><span><b>Van ${esc(opts.from)}</b>${opts.message ? ` · <q>${esc(opts.message)}</q>` : ''}</span></div>` : ''}
      ${r.photo ? `<div class="hero-acts">${heroBack}${foreign || lent ? '' : `<button class="icon-btn hero-btn" data-share aria-label="${tt('Delen')}" title="${tt('Delen')}">${ICONS.share}</button>`}</div>` : ''}
      <div class="photo-col${r.photo ? '' : ' no-photo'}">
        ${r.photo ? `<div class="hero-wrap"><img class="hero" src="${esc(r.photo)}" alt=""></div>` : ''}
        ${rowPhoto}
        <div class="photo-cap">
        <div class="title-row"><h2 class="detail-title">${esc(r.title)}</h2>${moreBtn}</div>
        ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ''}
        <div class="meta">
          ${seenBtn()}
          ${dietBadge(dietOf(r))}
          ${coursesOf(r).map(c => `<span class="pill pill-course">${esc(tt(c))}</span>`).join('')}
          ${catsOf(r).map(c => `<span class="pill">${esc(tt(c))}</span>`).join('')}
          ${r.prepTime ? `<span>${ICONS.clock} ${r.cookTime ? tt('Voorbereiden') : tt('Bereidingstijd')} ${formatTime(r.prepTime)}</span>` : ''}
          ${r.cookTime ? `<span>${ICONS.clock} ${tt('Koken')} ${formatTime(r.cookTime)}</span>` : ''}
          ${(r.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}
        </div>
        </div>
      </div>
      <section class="detail">

        <div class="part-ingr">
        ${rowIngr}
        <h2 class="page-title detail-name">${esc(r.title)}</h2>
        <div class="section-head">
          <h3>${tt('Ingrediënten')}</h3>
          <span class="ing-tools"><button class="icon-btn copy-btn" id="copyBtn" aria-label="${tt('Op de boodschappenlijst zetten')}" title="${tt('Op de boodschappenlijst')}">${ICONS.basketPlus}</button><button class="icon-btn copy-btn" id="ingShareBtn" aria-label="${tt('Ingrediënten delen')}" title="${tt('Ingrediënten delen (wat niet is afgevinkt)')}">${ICONS.basketShare}</button></span>
          <div class="stepper" aria-label="${tt('Aantal porties')}">
            <button id="minus" aria-label="${tt('Minder porties')}">−</button>
            <span>${ICONS.people} ${servings}</span>
            <button id="plus" aria-label="${tt('Meer porties')}">+</button>
          </div>
        </div>
        <ul class="ingredients">
          ${ingr.map((l, i) => l.startsWith('#')
            ? `<li class="sub${TOOL_HEAD.test(l) ? ' tools-head' : ''}">${esc(l.replace(/^#+\s*/, ''))}</li>`
            : l.startsWith('@') ? `<li data-i="${i}" class="tool${done.has('i' + i) ? ' done' : ''}"><span class="check"></span><span>${esc(l.replace(/^@\s*/, ''))}</span></li>`
            : `<li data-i="${i}" class="${done.has('i' + i) ? 'done' : ''}"><span class="check"></span><span>${ingLinks.has(i) ? linkIngredientHtml(scaleLine(l, factor), ingLinks.get(i)) : scaleLine(l, factor)}</span></li>`).join('')}
        </ul>
        ${Nutri.on() && !foreign && !lent ? '<div id="nutri"></div>' : ''}

        </div>

        <div class="part-steps">
        <h3>${tt('Bereiding')}</h3><button type="button" class="icon-btn timer-add" data-timer aria-label="${tt('Kookwekker zetten')}" title="${tt('Kookwekker zetten')}">${ICONS.timerPlus}</button>
        <ol class="steps">
          ${(() => {
            let n = 0; // nummering loopt door over de kopjes heen
            return steps.map((l, i) => l.startsWith('#')
              ? `<li class="sub">${esc(l.replace(/^#+\s*/, ''))}</li>`
              : `<li data-s="${i}" class="${done.has('s' + i) ? 'done' : ''}${curStep === 's' + i ? ' current' : ''}"><span class="num">${++n}</span><p>${Timers.linkify(esc(noAt(l)), esc(`${r.title} · stap ${n}`))}</p></li>`).join('');
          })()}
        </ol>
        <div class="bon-appetit${feestOf(r) ? ` feest feest-${feestOf(r)}` : ''}" id="bonApp" ${Anim.on() && allStepsDone() ? '' : 'hidden'} aria-live="polite">
          ${bonAppHtml(r)}
        </div>
        </div>

        ${foreign ? '' : relatedHtml(r)}

        ${r.notes ? `<h3 class="notes-head">${tt('Notities')}</h3><p class="notes">${esc(r.notes).replace(/\n/g, '<br>')}</p>` : ''}

        ${r.source ? `<p class="source">Bron: <a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(siteOf(r.source))}</a></p>` : ''}
        ${r.fromStarter && !foreign ? tt('<p class="source">Uit het startkookboek</p>') : r.fromUser && !foreign ? `<p class="source">Van ${esc(r.fromUser)}</p>` : ''}

        ${lent ? `<p class="source">${lentBy ? tt('Recept van {n}', { n: esc(lentBy) }) : tt('Recept van iemand anders')}</p><div class="detail-actions">${mineToo() ? `<p class="small-note">${tt('Dit recept staat ook in je eigen recepten.')}</p>` : `<button class="btn ghost" id="lentSave">${ICONS.plus} ${tt('Bewaar in mijn recepten')}</button>`}</div>` : foreign ? '' : `<div class="detail-actions">
          <button class="btn ghost" id="shareBtn">${ICONS.share} ${tt('Delen')}</button>
        </div>`}
      </section>
      ${opts.onSave ? `<div class="save-bar${opts.onDiscard ? '' : ' single'}"><button class="btn" id="saveCopy">${esc(opts.saveLabel || tt('Bewaar in mijn recepten'))}</button>${opts.onDiscard ? tt('<button class="btn ghost" id="discardCopy">Weg</button>') : ''}</div>` : ''}`;

    bindMenuRail(view, r);
    // iPad/laptop: titel op de foto passend maken (lange namen kleiner, woorden heel)
    const col = view.querySelector('.photo-col'), title = view.querySelector('.detail-title');
    $('#cookTitle').textContent = r.title || '';   // kookstand iPad: naam in de bovenbalk
    const fitPhotoTitle = () => {
      if (!detailWideMQ.matches) title.style.fontSize = '';
      else if (state.cookMode) fitText(title, [{ lines: 2, min: 30 }, { lines: 3, min: 22 }]);
      else fitText(title, [{ lines: 2, min: 40 }, { lines: 3, min: 30 }, { lines: 4, min: 22 }]);
    };
    // en de uitsnede van de foto: eten zo goed mogelijk in beeld, boven de titel
    const img = col.querySelector('.hero');
    const placePhoto = async () => {
      const wide = detailWideMQ.matches && !state.cookMode;
      if (!img || !wide) {
        if (img) { img.classList.remove('cropped'); img.removeAttribute('style'); }
        return;
      }
      const box = col.getBoundingClientRect(), cap = col.querySelector('.photo-cap').getBoundingClientRect();
      if (!box.width || !box.height) return;
      const zone = Math.min(.6, Math.max(.15, Math.round(cap.height / box.height * 20) / 20));
      try {
        const f = await PhotoFocus.get(r, box.width / box.height, zone);
        if (img.isConnected && detailWideMQ.matches && !state.cookMode) PhotoFocus.apply(img, f);
      } catch {}
    };
    let raf;
    const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { fitPhotoTitle(); placePhoto(); }); };
    document.fonts.ready.then(relayout);
    new ResizeObserver(relayout).observe(col);

    ['.part-ingr', '.part-steps'].forEach((s, i) => { const el = view.querySelector(s); if (el && keepScroll[i]) el.scrollTop = keepScroll[i]; });

    $('#minus').onclick = () => { if (servings > 1) setServ(servings - 1); };
    $('#plus').onclick = () => setServ(servings + 1);
    // Kookstand: aantal personen ook in de kopbalk, links van de koksmuts
    let cs = $('#cookServings');
    if (!cs) {
      cs = document.createElement('div');
      cs.className = 'stepper cook-stepper'; cs.id = 'cookServings'; cs.setAttribute('aria-label', tt('Aantal porties'));
      ($('#cookFs') || $('#cookTimer') || $('#cookOff')).before(cs);   // porties, dan tekstgrootte
    }
    cs.innerHTML = `<button aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} ${servings}</span><button aria-label="${tt('Meer porties')}">+</button>`;
    const [csMin, csPlus] = cs.querySelectorAll('button');
    csMin.onclick = () => { if (servings > 1) setServ(servings - 1); };
    csPlus.onclick = () => setServ(servings + 1);
    view.querySelectorAll('[data-i]').forEach(li => li.onclick = () => {
      const k = 'i' + li.dataset.i; done.has(k) ? done.delete(k) : done.add(k); li.classList.toggle('done');
      if (tickMenu) MenuTicks.set(tickMenu, r.id, tickKeys.filter((_, i) => done.has('i' + i)));
      updateMenuBadge(r);
    });
    // Gekoppelde recepten: openen (in de kookstand als spiekvenster)
    view.querySelectorAll('[data-link]').forEach(el => el.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      const x = recipeById(el.dataset.link);
      if (!x) return;
      if (state.cookMode) openPeek(x, r.id); else goRecipe(x.id, r.id);
    });
    view.querySelectorAll('[data-s]').forEach(li => li.onclick = () => {
      const k = 's' + li.dataset.s;
      if (state.cookMode) {
        // Kookstand: aangetikte stap wordt de huidige, alles ervoor is klaar.
        // Tik je de huidige stap nog eens aan, dan ga je door naar de volgende.
        let p = stepKeys.indexOf(k);
        if (curStep === k) p++;
        curStep = stepKeys[p] || null;
        stepKeys.forEach((s, j) => j < p ? done.add(s) : done.delete(s));
        view.querySelectorAll('[data-s]').forEach(el => {
          const s = 's' + el.dataset.s;
          el.classList.toggle('done', done.has(s));
          el.classList.toggle('current', s === curStep);
        });
        if (tickMenu) MenuSteps.set(tickMenu, r.id, stepLineKeys.filter((_, i) => done.has('s' + i)));
        updateMenuBadge(r);
        if (curStep) centerStep(view.querySelector(`[data-s="${curStep.slice(1)}"]`));
      } else return;   // buiten de kookstand: stappen niet afvinken
      const ba = $('#bonApp'), show = Anim.on() && allStepsDone();   // uit als animaties uit staan (Instellingen › App)
      if (ba.hidden === show) {
        ba.hidden = !show;
        if (show) requestAnimationFrame(() => ba.scrollIntoView({ behavior: 'smooth', block: state.cookMode ? 'end' : 'nearest' }));
      }
    });
    view.querySelectorAll('[data-timer]').forEach(b => b.onclick = () => Timers.openSheet(r.title));
    document.querySelectorAll('#topActions [data-cook], .crumb-acts [data-cook], body > .cook-fab').forEach(b => b.onclick = async () => {
      setCookMode(!state.cookMode);
      const ok = await setWakeLock(state.cookMode);
      if (state.cookMode && (!ok || !('wakeLock' in navigator))) toast(tt('Scherm-aan wordt niet ondersteund op dit toestel'));
    });
    if (state.startCook) { state.startCook = false; if (!state.cookMode) setCookMode(true); setWakeLock(true); }   // vanuit de weekplanning: meteen de kookstand
    view.querySelectorAll('[data-fav]').forEach(b => b.onclick = toggleFav);
    if (view.querySelector('[data-seen]')) view.querySelector('[data-seen]').onclick = toggleSeen;
    if ($('#shareBtn')) $('#shareBtn').onclick = () => openShareSheet(r, servings, factor);
    view.querySelectorAll('[data-share]').forEach(b => b.onclick = () => openShareSheet(r, servings, factor));
    view.querySelectorAll('[data-tomenu]').forEach(b => b.onclick = () => Menus.openAddSheet(r));
    view.querySelectorAll('[data-more]').forEach(b => b.onclick = () => openActsMenu(b, moreItems()));
    view.querySelectorAll('[data-adapt]').forEach(b => b.onclick = () => Adapt.open(r));
    Nutri.mount(view.querySelector('#nutri'), r);
    if ($('#lentSave')) $('#lentSave').onclick = async e => { e.currentTarget.disabled = true; try { await saveCopy(r, lentBy); draw(); toast(tt('Bewaard in je recepten')); } catch (err) { toast(err.message); } };
    if ($('#saveCopy')) $('#saveCopy').onclick = async e => { e.currentTarget.disabled = true; try { await opts.onSave(); } catch (err) { toast(err.message); e.currentTarget.disabled = false; } };
    if ($('#discardCopy')) $('#discardCopy').onclick = () => opts.onDiscard();
    $('#copyBtn').onclick = () => openShopSheet(r, ingr, done, factor);
    $('#ingShareBtn').onclick = () => shareIngredients(r, ingr, done, servings, factor);
    markStepIngredients(view, ingr);
    Trace.add('getekend');
  }

  draw();
  Trace.add('klaar');
}

// Mandje bij een recept: venster met alle ingrediënten om op de boodschappenlijst te zetten.
// Een vinkje op de receptpagina betekent overal 'geregeld' (gebruikt / al in huis): die staan hier uit.
// De app onthoudt wat je vaak wegtikt (zout, peper…) en zet dat de volgende keer al uit.
const PANTRY_MIN = 2;   // zo vaak achter elkaar weggetikt = 'meestal in huis'
const pantryKey = line => { const p = Shopping.parse(line); return (p.name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim(); };
const pantry = () => AppSettings.data.pantry || {};
const inPantry = line => (pantry()[pantryKey(line)] || 0) >= PANTRY_MIN;
async function rememberPantry(rows) {
  const p = { ...pantry() };
  // per ingrediënt één keer tellen (zout kan in recept én onderdeel staan); één keer kopen = vergeten
  const buy = new Map();
  for (const r of rows) { const k = pantryKey(r.line); if (k) buy.set(k, (buy.get(k) || false) || r.buy); }
  for (const [k, b] of buy) { if (b) delete p[k]; else p[k] = Math.min(9, (p[k] || 0) + 1); }
  AppSettings.data.pantry = p;
  await AppSettings.save();
}

function openShopSheet(r, ingr, done, factor) {
  const tmp = document.createElement('div');
  const show = (l, f) => { tmp.innerHTML = scaleLine(l, f); return tmp.textContent; };
  const parts = relatedOf(r).parts;
  const partOfLine = ingredientLinks(ingr, parts);   // regelnummer → onderdeel (bijv. '1 portie pizzadeeg')
  // Porties per recept: het hoofdrecept begint bij de porties van de receptpagina, een onderdeel bij die van zichzelf
  const baseOf = { main: Math.max(1, +r.servings || 1) };
  parts.forEach(p => { baseOf[p.id] = Math.max(1, +p.servings || 1); });
  const serv = { main: Math.max(1, Math.round(baseOf.main * factor)) };
  parts.forEach(p => { serv[p.id] = baseOf[p.id]; });
  const fac = g => serv[g] / baseOf[g];
  // Alle regels: hoofdrecept (g = 'main') en per onderdeel (g = id van het onderdeel)
  const rows = [];
  ingr.forEach((l, i) => {
    if (isTool(l)) return;   // benodigdheden koop je niet
    if (l.startsWith('#')) { rows.push({ g: 'main', sub: l.replace(/^#+\s*/, '') }); return; }
    if (Shopping.isHeading(l)) { rows.push({ g: 'main', sub: l.replace(/:\s*$/, '') }); return; }
    const used = done.has('i' + i), home = !used && inPantry(l);
    rows.push({ g: 'main', key: 'm' + i, line: l, f: factor, text: show(l, factor), buy: !used && !home, used, home, part: partOfLine.get(i)?.recipe });
  });
  const partOn = new Set(parts.map(p => p.id));
  for (const p of parts) {
    ingrNoTools(p.ingredients).forEach((l, j) => {
      if (l.startsWith('#')) { rows.push({ g: p.id, sub: l.replace(/^#+\s*/, '') }); return; }
      if (Shopping.isHeading(l)) { rows.push({ g: p.id, sub: l.replace(/:\s*$/, '') }); return; }
      const home = inPantry(l);
      rows.push({ g: p.id, key: p.id + ':' + j, line: l, f: 1, text: show(l, 1), buy: !home, home });
    });
  }
  // Is een onderdeel aan, dan hoeft de regel '1 portie pizzadeeg' zelf niet op de lijst
  const syncPartLines = () => rows.forEach(x => { if (x.part) x.buy = !partOn.has(x.part.id) && !x.used && !x.home; });
  syncPartLines();

  const s = openAccSheet(`
    <div class="sheet-head shop-sheet-head"><button class="text-btn" data-close>${tt('Annuleer')}</button><button class="btn small" id="shopAddTop"></button></div>
    <h3 class="shop-title">${tt('Op de boodschappenlijst')}</h3>
    <p class="acc-sheet-text">${tt('Tik weg wat je al in huis hebt.')}</p>
    ${Shopping.pickerHtml()}<div class="shop-pick" id="shopPick"></div>
    <button class="btn" id="shopAdd"></button>`, tt('Op de boodschappenlijst'));
  const draw = () => {
    rows.forEach(x => { if (x.key) x.text = show(x.line, fac(x.g)); });
    const stepper = g => `<span class="stepper shop-stepper" aria-label="${tt('Aantal porties')}">
      <button type="button" data-min="${esc(g)}" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} ${serv[g]}</span><button type="button" data-plus="${esc(g)}" aria-label="${tt('Meer porties')}">+</button></span>`;
    const row = x => x.sub != null
      ? `<p class="shop-sub">${esc(x.sub)}</p>`
      : `<button type="button" class="shop-row${x.buy ? ' on' : ''}" data-k="${esc(x.key)}" role="checkbox" aria-checked="${x.buy}">
          <span class="tick" aria-hidden="true">${x.buy ? '✓' : ''}</span><span class="shop-text"><span class="shop-name">${esc(x.text)}</span>
          ${x.used ? '<small>afgestreept</small>' : x.home && !x.buy ? '<small>meestal in huis</small>' : x.part && partOn.has(x.part.id) ? `<small>via ${esc(x.part.title)} hieronder</small>` : ''}</span></button>`;
    const group = g => rows.filter(x => x.g === g);
    const allBtn = g => { const list = group(g).filter(x => x.key); const all = list.every(x => x.buy); return `<button type="button" class="link shop-all" data-all="${esc(g)}">${all ? tt('Niets') : tt('Alles')}</button>`; };
    s.$('#shopPick').innerHTML = `
      <div class="shop-group"><div class="shop-head"><b>${esc(r.title)}</b>${stepper('main')}</div><div class="shop-tools">${allBtn('main')}</div>${group('main').map(row).join('')}</div>
      ${parts.map(p => `<div class="shop-group${partOn.has(p.id) ? '' : ' off'}">
        <div class="shop-head"><label class="shop-part"><input type="checkbox" data-part="${esc(p.id)}"${partOn.has(p.id) ? ' checked' : ''}><b>Onderdeel: ${esc(p.title)}</b></label>${partOn.has(p.id) ? stepper(p.id) : ''}</div>
        ${partOn.has(p.id) ? `<div class="shop-tools">${allBtn(p.id)}</div>${group(p.id).map(row).join('')}` : ''}</div>`).join('')}`;
    const n = rows.filter(x => x.key && x.buy && (x.g === 'main' || partOn.has(x.g))).length;
    for (const id of ['#shopAdd', '#shopAddTop']) { s.$(id).textContent = n ? `${tt('Toevoegen')} (${n})` : tt('Niets toevoegen'); s.$(id).disabled = !n; }
    s.el.querySelectorAll('.shop-row').forEach(b => b.onclick = () => { const x = rows.find(y => y.key === b.dataset.k); x.buy = !x.buy; draw(); });
    s.el.querySelectorAll('[data-all]').forEach(b => b.onclick = () => {
      const list = group(b.dataset.all).filter(x => x.key), all = list.every(x => x.buy);
      list.forEach(x => { x.buy = !all; }); draw();
    });
    s.el.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { const g = b.dataset.min; if (serv[g] > 1) { serv[g]--; draw(); } });
    s.el.querySelectorAll('[data-plus]').forEach(b => b.onclick = () => { serv[b.dataset.plus]++; draw(); });
    s.el.querySelectorAll('[data-part]').forEach(c => c.onchange = () => { c.checked ? partOn.add(c.dataset.part) : partOn.delete(c.dataset.part); syncPartLines(); draw(); });
  };
  draw();
  s.$('#shopAddTop').onclick = () => s.$('#shopAdd').click();
  const target = Shopping.bindPicker(s.el);
  s.$('#shopAdd').onclick = async () => {
    const active = rows.filter(x => x.key && (x.g === 'main' || partOn.has(x.g)));
    const pick = active.filter(x => x.buy);
    await Shopping.addFromRecipe(pick.filter(x => x.g === 'main').map(x => x.line), fac('main'), r.title, { recipeId: r.id, servings: serv.main }, target());
    for (const p of parts.filter(p => partOn.has(p.id))) {
      const ls = pick.filter(x => x.g === p.id).map(x => x.line);
      if (ls.length) await Shopping.addFromRecipe(ls, fac(p.id), p.title, { recipeId: p.id, servings: serv[p.id], sub: tt('onderdeel van {t}', { t: r.title }) }, target());
    }
    // Onthouden wat je wegtikt (niet wat je tijdens het koken hebt afgestreept, en niet de onderdeel-regel zelf)
    await rememberPantry(active.filter(x => !x.used && !(x.part && partOn.has(x.part.id))).map(x => ({ line: x.line, buy: x.buy })));
    s.close();
    Shopping.updateBadge();
    toast(tn(pick.length, '{n} item op de lijst', '{n} items op de lijst'));
    const btn = $('#copyBtn');
    if (btn) {
      btn.innerHTML = ICONS.check; btn.classList.add('copied');
      setTimeout(() => { btn.innerHTML = ICONS.basketPlus; btn.classList.remove('copied'); }, 1200);
    }
  };
}

function recipeAsText(r, servings, factor) {
  const tmp = document.createElement('div');
  const ingr = ingrForShow(r).map(l => {
    if (l.startsWith('#')) return '\n' + l.replace(/^#+\s*/, '') + ':';
    if (l.startsWith('@')) return '• ' + l.replace(/^@\s*/, '');
    tmp.innerHTML = scaleLine(l, factor);
    return '• ' + tmp.textContent;
  });
  return [
    r.title,
    dietOf(r) ? DIETS[dietOf(r)].label : '',
    r.description,
    `\n${tn(servings, 'Ingrediënten ({n} portie)', 'Ingrediënten ({n} porties)')}:`,
    ...ingr,
    '\nBereiding:',
    ...(() => {
      let n = 0;
      return lines(r.steps).map(s => s.startsWith('#') ? '\n' + s.replace(/^#+\s*/, '') + ':' : `${++n}. ${noAt(s)}`);
    })(),
    r.notes ? `\nNotities:\n${r.notes}` : '',
    (() => { const { parts, withs } = relatedOf(r); const all = [...parts, ...withs]; return all.length ? `\n${tt('Zie ook:')} ${all.map(x => x.title).join(', ')}` : ''; })(),
  ].filter(Boolean).join('\n');
}

// Bovenaan de gedeelde tekst: de deellink (als die er is) en een klein reclamezinnetje voor Ricetta
// Adres voor deellinks en QR-codes: het vaste adres uit config.js (publicUrl), anders het huidige adres
const publicBase = (typeof SYNC_CONFIG !== 'undefined' && SYNC_CONFIG.publicUrl) || `${location.origin}${location.pathname}`;
const APP_URL = () => publicBase;
const shortUrl = u => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
function shareIntro(link) {
  const pitch = tt('Ricetta, de receptenapp met kookstand, timers en een slimme boodschappenlijst');
  return `${link ? `🍝 ${tt('Open dit recept direct in {p}:', { p: pitch })}\n${link}` : `🍝 ${tt('Gedeeld met {p}:', { p: pitch })} ${shortUrl(APP_URL())}`}\n\n────────────`;
}
// Ingrediënten delen (bijv. via WhatsApp): alleen wat je nog niet hebt afgevinkt, voor het gekozen aantal porties
async function shareIngredients(r, ingr, done, servings, factor) {
  const tmp = document.createElement('div');
  const out = [];
  let head = null;
  ingr.forEach((l, i) => {
    if (isTool(l)) return;
    if (l.startsWith('#')) { head = l.replace(/^#+\s*/, ''); return; }
    if (done.has('i' + i)) return;
    if (head) { out.push(`\n${head}:`); head = null; }
    tmp.innerHTML = scaleLine(l, factor);
    out.push('• ' + tmp.textContent.trim());
  });
  if (!out.length) { toast(tt('Je hebt alles al afgevinkt')); return; }
  const text = `${r.title} (${tn(servings, '{n} portie', '{n} porties')}):\n${out.join('\n')}`;
  if (navigator.share) {
    try { await navigator.share({ text }); } catch { /* geannuleerd */ }
  } else {
    try { await navigator.clipboard.writeText(text); toast(tt('Ingrediënten gekopieerd')); } catch { toast(tt('Kopiëren lukte niet')); }
  }
}

// Geeft false als het toestel het (nog) niet toestond, bijvoorbeeld omdat de tik te lang geleden was
async function shareRecipe(r, servings, factor, link = '') {
  const text = `${shareIntro(link)}\n\n${recipeAsText(r, servings, factor)}`;
  if (navigator.share) {
    try { await navigator.share({ title: r.title, text }); } catch (err) { return err.name !== 'NotAllowedError'; }   // anders: geannuleerd
  } else {
    try { await navigator.clipboard.writeText(text); } catch { toast(tt('Kopiëren lukte niet')); return false; }
    toast(tt('Recept gekopieerd'));
  }
  return true;
}

/* ---------- Bewerken ---------- */

async function renderEdit(id) {
  const seq = routeSeq;
  // Een geïmporteerd recept (state.draft) opent hier eerst, zodat je het kunt nakijken
  const draft = !id && state.draft; state.draft = null;
  const r = id ? await getRecipe(id) : {
    id: uid(), title: '', description: '', categories: [], tags: [], servings: 4,
    prepTime: '', cookTime: '', ingredients: '', steps: '', notes: '', photo: '', favorite: false,
    ...(draft || {}),
  };
  if (isStale(seq)) return;
  if (!r) { location.hash = '#/'; return; }
  let photo = r.photo || '';

  // iPad en laptop: Annuleer en Bewaar boven het formulier (net als bij Menu aanpassen), het accountrondje blijft in de menubalk
  const edWide = WIDE_MQ.matches;
  const edBtns = edWide ? `<button type="button" class="btn ghost" id="cancelBtn">${tt('Annuleer')}</button><button type="button" class="btn" id="saveBtn">${ICONS.check} ${tt('Bewaar')}</button>`
    : `<button class="text-btn cancel-btn" id="cancelBtn">${tt('Annuleer')}</button><button class="text-btn" id="saveBtn">${tt('Bewaar')}</button>`;
  if (edWide) setHeader({ docTitle: id ? tt('Recept aanpassen') : tt('Nieuw recept'), timer: false, actions: `${accBtnHtml()}` });
  else setHeader({ title: id ? tt('Bewerken') : tt('Nieuw recept'), back: true, timer: false, actions: edBtns });
  // Annuleer: terug zonder bewaren (naar het recept, of bij een nieuw recept naar het overzicht)
  const bindCancel = () => $('#cancelBtn').onclick = () => { location.hash = id ? '#/r/' + encodeURIComponent(id) : '#/'; };

  // Je eigen categorieën; zolang je er nog geen hebt, een paar standaardsuggesties.
  const used = catsByUse();
  const catChoices = used.length ? used : CATEGORIES;

  view.innerHTML = `
    <form class="ed" id="form" autocomplete="off">
      ${edWide ? `<div class="ed-head"><div class="ed-kick">${id ? tt('Recept aanpassen') : tt('Nieuw recept')}</div><div class="ed-acts">${edBtns}</div></div>` : ''}
      <div class="ed-side" id="edSide">
        <label class="ed-photo" id="photoPick">
          <input type="file" accept="image/*" id="photoInput" hidden>
          <div class="ed-photo-img" id="photoPreview"></div>
          <span class="ph-btns"><button type="button" class="ph-btn ph-paste" id="photoPaste" aria-label="${tt('Foto plakken van het klembord')}" title="${tt('Foto plakken van het klembord')}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5V3.6c0-.3.3-.6.6-.6h4.8c.3 0 .6.3.6.6v.9"/><path d="M9.5 13.5l2.5-2.5 2.5 2.5M12 11v6"/></svg><span>${tt('Plak')}</span></button><span class="ph-btn" id="photoChange">${ICONS.camera}<span>${tt('Wijzig')}</span></span><button type="button" class="ph-btn" id="removePhoto" aria-label="${tt('Foto verwijderen')}" title="${tt('Foto verwijderen')}">${ICONS.trash}</button></span>
        </label>
        <div class="ed-title">
          <textarea name="title" class="ttl grow plain" rows="1" required placeholder="${tt('Naam van het recept')}" aria-label="${tt('Naam')}" enterkeyhint="next">${esc(r.title)}</textarea>
          <textarea name="description" class="desc grow plain" rows="1" placeholder="${tt('Korte omschrijving (optioneel)')}" aria-label="${tt('Korte omschrijving')}" enterkeyhint="done">${esc(r.description)}</textarea>
        </div>

        <section class="ed-sec"><h3>${tt('Soort gerecht')}</h3>
          <span class="ed-sub">${tt('Gang')}</span>
          <div class="chips" id="courseChoices">
            ${courseList().map(c => `<button type="button" class="chip chip-course${coursesOf(r).includes(c) ? ' on' : ''}" data-course-pick="${esc(c)}">${esc(tt(c))}</button>`).join('')}
          </div>
          <span class="ed-sub">${tt('Categorie')}</span>
          <input type="hidden" name="category" value="${esc(catsOf(r).join(', '))}">
          <div class="chips cat-choices" id="catChoices">
            ${[...new Set([...catChoices, ...catsOf(r)])].map(c => `<button type="button" class="chip" data-cat="${esc(c)}">${esc(tt(c))}</button>`).join('')}
            <input class="chip chip-new" id="catNew" placeholder="${tt('+ Nieuwe')}" aria-label="${tt('Nieuwe categorie')}" enterkeyhint="done" autocapitalize="sentences" autocomplete="off">
          </div>
          <span class="ed-sub">${tt('Dieet')}</span>
          <div class="chips diet-pick" role="group" aria-label="${tt('Vegetarisch of vegan')}">
            ${Object.keys(DIETS).map(k => `<label class="chip diet-check"><input type="checkbox" name="diet" value="${k}"${dietOf(r) === k ? ' checked' : ''}>${dietBadge(k, { tip: false })}<span class="diet-on" aria-hidden="true">${ICONS.check}</span></label>`).join('')}
          </div>
        </section>

        <section class="ed-sec"><h3>${tt('Porties en tijd')}</h3>
          <div class="stats">
            <div class="stat stat-serv"><label for="edServ">${tt('Porties')}</label><span class="serv-pm"><button type="button" class="serv-link" id="servLink" aria-pressed="false"></button><input id="edServ" name="servings" type="number" inputmode="numeric" min="1" value="${esc(r.servings)}"><span class="pm-col"><button type="button" class="pm" data-pm="1" aria-label="${tt('Meer porties')}">+</button><button type="button" class="pm" data-pm="-1" aria-label="${tt('Minder porties')}">−</button></span></span></div>
            <label class="stat"><span>${tt('Voorbereiden')}</span><b><input name="prepTime" type="number" inputmode="numeric" min="0" value="${esc(r.prepTime)}" placeholder="0"><small>min</small></b></label>
            <label class="stat"><span>${tt('Koken')}</span><b><input name="cookTime" type="number" inputmode="numeric" min="0" value="${esc(r.cookTime)}" placeholder="0"><small>min</small></b></label>
          </div>
        </section>

        ${loggedIn() ? `<section class="ed-sec"><h3>${tt('Delen')}</h3>
          <label class="switch-row share-check"><span>${shareCache().visibility === 'brigade' ? tt('<b>Zichtbaar voor je brigade</b>') : tt('<b>Zichtbaar voor anderen</b>')}<small>${({
            none: tt('Je recepten zijn nu privé; dit telt zodra je ze deelt (Instellingen).'), brigade: tt('Uit betekent privé: dan zie alleen jij dit recept.'), all: tt('Iedereen in Ricetta kan dit recept dan zien.'),
          })[shareCache().visibility || 'none'] || tt('Mensen met wie je je Ricette deelt, zien dit recept.')}</small></span>
            <span class="switch"><input type="checkbox" name="shared" role="switch"${(id ? r.shared : true) ? ' checked' : ''}></span></label>
        </section>` : ''}
      </div>

      <div class="ed-main">
        <div class="ed-two">
          <section class="ed-sec"><h3>${tt('Ingrediënten')}</h3>
            <textarea name="ingredients" class="grow" rows="6" aria-label="${tt('Ingrediënten')}" placeholder="${tt('250 g bloem&#10;2 eieren&#10;# Voor de saus&#10;1/2 l melk')}">${esc(r.ingredients)}</textarea>
            <p class="hint">${tt('Eén per regel. Begin met <code>#</code> voor een kopje, en met <code>@</code> voor benodigdheden (<code>@ vergiet</code>).')}</p>
          </section>
          <section class="ed-sec"><h3>${tt('Bereiding')}</h3>
            <div class="ed-text" id="stepsEd" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="${tt('Bereiding')}" spellcheck="true" data-placeholder="${tt('Verwarm de oven voor.&#10;Meng de bloem met de eieren.&#10;# Voor de saus&#10;Smelt de boter in een pan.')}">${esc(r.steps)}</div>
            <p class="hint">${tt('Eén stap per regel. Begin met <code>#</code> voor een kopje. Zet <code>@</code> voor benodigdheden (<code>@mandoline</code>), die komen onder de ingrediënten.')}</p>
          </section>
        </div>

        <section class="ed-sec field-links"><h3>${tt('Hoort bij dit recept')}</h3>
          <div class="edit-links" id="editLinks"></div>
          <p class="hint">${tt('Onderdelen, zoals de saus of het deeg, en recepten die er lekker bij passen.')}</p>
        </section>

        <section class="ed-sec"><h3>${tt('Extra')}</h3>
          <label class="ed-sub" for="edNotes">${tt('Notities')}</label>
          <textarea name="notes" id="edNotes" class="plain grow" rows="3" placeholder="${tt('Tips, variaties, bron…')}">${esc(r.notes)}</textarea>
          <label class="ed-sub" for="edTags">${tt('Tags')}</label>
          <input name="tags" id="edTags" class="plain" value="${esc((r.tags || []).join(', '))}" placeholder="${tt('Gescheiden door komma\'s, bijv. snel, feest')}">
        </section>

        ${id ? `<button type="button" class="ed-del" id="deleteBtn">${tt('Recept verwijderen')}</button>` : ''}
      </div>
    </form>`;
  bindCancel();

  // Porties aanpassen rekent de ingrediënten mee om, tenzij ze vastgezet zijn
  {
    const servIn = view.querySelector('[name=servings]'), ingTa = view.querySelector('[name=ingredients]');
    const linkBtn = view.querySelector('#servLink');
    let linked = false; // standaard los: porties aanpassen laat de ingrediënten staan
    let baseText = ingTa.value, baseServ = parseInt(servIn.value, 10) || 0;
    const rebase = () => { baseText = ingTa.value; baseServ = parseInt(servIn.value, 10) || 0; };
    const tmp = document.createElement('div');
    const plain = (l, f) => { if (/^\s*#/.test(l) || !l.trim()) return l; tmp.innerHTML = scaleLine(l.trim(), f); return l.match(/^\s*/)[0] + tmp.textContent; };
    const showLink = () => {
      linkBtn.setAttribute('aria-pressed', linked);
      linkBtn.classList.toggle('on', linked);
      linkBtn.innerHTML = linked ? ICONS.chain : ICONS.unchain;
      linkBtn.title = linkBtn.ariaLabel = linked ? tt('Gekoppeld: ingrediënten rekenen mee met de porties') : tt('Niet gekoppeld: ingrediënten blijven gelijk');
    };
    showLink();
    linkBtn.addEventListener('click', () => {
      linked = !linked; rebase(); showLink();
      toast(linked ? tt('Gekoppeld: ingrediënten rekenen mee met de porties') : tt('Ontkoppeld: ingrediënten blijven gelijk'));
    });
    ingTa.addEventListener('input', e => { if (e.isTrusted) rebase(); });
    view.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', () => {
      servIn.value = Math.max(1, (parseInt(servIn.value, 10) || 1) + Number(b.dataset.pm));
      servIn.dispatchEvent(new Event('input'));
    }));
    servIn.addEventListener('input', () => {
      const n = parseInt(servIn.value, 10);
      if (!linked || !n || n < 1 || !baseServ) return;
      ingTa.value = n === baseServ ? baseText : baseText.split('\n').map(l => plain(l, n / baseServ)).join('\n');
      ingTa.dispatchEvent(new Event('input'));
    });
  }

  // Categorie kiezen met knopjes (de keuzelijst van iOS werkt niet betrouwbaar)
  const catInput = view.querySelector('[name=category]');
  view.querySelectorAll('[data-course-pick]').forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));
  // Vegetarisch of vegan: hooguit één van de twee
  const dietBoxes = [...view.querySelectorAll('input[name=diet]')];
  const markDiet = () => dietBoxes.forEach(o => o.closest('.chip').classList.toggle('on', o.checked));
  dietBoxes.forEach(cb => cb.addEventListener('change', () => { if (cb.checked) dietBoxes.forEach(o => { if (o !== cb) o.checked = false; }); markDiet(); }));
  markDiet();
  // Minuten: het vakje is zo breed als het getal, zodat 'min' er direct achter staat
  view.querySelectorAll('.stat b input').forEach(i => { const fit = () => { i.style.width = `${Math.max(1, i.value.length) * 0.42 + 0.1}em`; }; i.addEventListener('input', fit); fit(); });

  // Bereiding is geen <textarea>: iOS herkende dat vak als betaalkaartveld (kaart-suggestie, en de spatiebalk
  // kon de cursor niet verplaatsen). Een bewerkbaar tekstblok krijgt geen automatisch invullen.
  const stepsEd = $('#stepsEd');
  if (stepsEd.contentEditable !== 'plaintext-only') {   // oudere browsers: gewone bewerkbare tekst, plakken als platte tekst
    stepsEd.contentEditable = 'true';
    stepsEd.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  }
  const stepsText = () => stepsEd.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, '');
  const stepsEmpty = () => stepsEd.classList.toggle('empty', !stepsEd.textContent.trim());
  stepsEd.addEventListener('input', stepsEmpty); stepsEmpty();
  // Tekstvakken groeien mee met de tekst (geen scrollen binnen een vakje)
  // Zonder het vak eerst in te klappen (dat liet de pagina verspringen en brak op iOS het verplaatsen van de cursor met de spatiebalk)
  const grow = t => {
    const want = () => `${t.scrollHeight + 3}px`;
    if (t.scrollHeight > t.clientHeight) { t.style.height = want(); return; }   // groter worden kan direct
    const y = scrollY, h = t.style.height; t.style.height = 'auto';
    const nh = want(); t.style.height = nh === h ? h : nh;
    if (scrollY !== y) scrollTo(0, y);
  };
  view.querySelectorAll('textarea.grow').forEach(t => { t.addEventListener('input', () => grow(t)); requestAnimationFrame(() => grow(t)); });
  // Omschrijving: één alinea die afbreekt; Enter sluit het toetsenbord in plaats van een nieuwe regel
  // Ook de titel breekt af; Enter gaat door naar de omschrijving
  const descTa = view.querySelector('textarea.desc'), titleTa = view.querySelector('textarea.ttl');
  [titleTa, descTa].forEach(ta => {
    ta.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ta === titleTa ? descTa.focus() : ta.blur(); } });
    ta.addEventListener('input', () => { if (/\n/.test(ta.value)) { ta.value = ta.value.replace(/\s*\n\s*/g, ' '); grow(ta); } });
  });
  // Linkerkolom (iPad/laptop) blijft staan; is hij hoger dan het scherm, dan blijft de onderkant staan
  const side = $('#edSide');
  const stick = () => { if (!side.isConnected) { removeEventListener('resize', stick); return; }
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 72;
    side.style.top = `${Math.min(top + 18, innerHeight - side.offsetHeight - 24)}px`;
  };
  // Alleen opnieuw meten als de breedte verandert; iOS geeft ook 'resize' bij het toetsenbord en de adresbalk
  let growW = innerWidth;
  addEventListener('resize', function g() { if (!side.isConnected) return removeEventListener('resize', g); if (innerWidth === growW) return; growW = innerWidth; view.querySelectorAll('textarea.grow').forEach(grow); });
  addEventListener('resize', stick); requestAnimationFrame(stick);
  if (window.ResizeObserver) new ResizeObserver(() => stick()).observe(side);

  // Bijbehorende recepten koppelen
  let links = linksOf(r).map(l => ({ id: l.id, kind: l.kind }));
  const drawLinks = () => {
    if (!view.contains($('#form')) || !$('#editLinks')) return;
    $('#editLinks').innerHTML = links.map(l => `<button type="button" class="chip link-chip" data-rm="${esc(l.id)}" aria-label="${tt('Koppeling met {t} weghalen', { t: esc(recipeById(l.id).title) })}">${esc(recipeById(l.id).title)} <i>· ${LINK_KINDS[l.kind].toLowerCase()}</i> <span aria-hidden="true">✕</span></button>`).join('')
      + `<button type="button" class="chip link-add" id="addLink">${tt('+ Recept koppelen')}</button>`
      + suggestHtml();
    view.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { links = links.filter(l => l.id !== b.dataset.rm); drawLinks(); });
    view.querySelectorAll('[data-suggest]').forEach(b => b.onclick = () => { links.push({ id: b.dataset.suggest, kind: 'part' }); drawLinks(); });
    $('#addLink').onclick = openLinkPicker;
  };
  // Noemt een ingrediënt een ander recept? Dan voorstellen om dat als onderdeel te koppelen.
  const suggestHtml = () => {
    const ingLines = lines($('#form').ingredients.value);
    const sug = state.recipes.filter(x => x.id !== r.id && !links.some(l => l.id === x.id) && findRecipeInLines(ingLines, x)).slice(0, 3);
    return sug.map(x => `<button type="button" class="chip link-suggest" data-suggest="${esc(x.id)}">+ ${esc(x.title)} <i>· als onderdeel koppelen</i></button>`).join('');
  };
  let sugTimer;
  $('#form').ingredients.addEventListener('input', () => { clearTimeout(sugTimer); sugTimer = setTimeout(drawLinks, 500); });
  const openLinkPicker = () => {
    const others = state.recipes.filter(x => x.id !== r.id);
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Recept koppelen')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
      <input type="search" id="linkSearch" placeholder="${tt('Zoek een recept')}" autocomplete="off">
      <ul class="pick" id="pickList"></ul>`, tt('Recept koppelen'));
    s.el.querySelector('.sheet').classList.add('tall');
    const drawPick = () => {
      const q = searchKey(s.$('#linkSearch').value.trim());
      const list = others.filter(x => !q || searchKey(x.title).includes(q));
      s.$('#pickList').innerHTML = list.length ? list.map(x => {
        const cur = links.find(l => l.id === x.id)?.kind;
        return `<li><img src="${esc(x.photo || placeholder(x.id))}" alt="" loading="lazy"><b>${esc(x.title)}</b>
          <span class="seg">${Object.entries(LINK_KINDS).map(([k, label]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-pick="${esc(x.id)}" data-kind="${k}" aria-pressed="${cur === k}">${label}</button>`).join('')}</span></li>`;
      }).join('') : `<li class="pick-none">${tt('Geen recepten gevonden.')}</li>`;
      s.el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
        const { pick, kind } = b.dataset, cur = links.find(l => l.id === pick);
        if (cur && cur.kind === kind) links = links.filter(l => l.id !== pick);   // nog eens tikken = weghalen
        else if (cur) cur.kind = kind;
        else links.push({ id: pick, kind });
        drawPick(); drawLinks();
      });
    };
    s.$('#linkSearch').oninput = drawPick;
    drawPick();
    // Meteen kunnen typen. Direct (niet later) focussen: alleen dan opent de iPhone het toetsenbord.
    s.$('#linkSearch').focus({ preventScroll: true });
  };
  drawLinks();

  const markCat = () => {
    const chosen = splitCats(catInput.value).map(c => c.toLowerCase());
    view.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', chosen.includes(b.dataset.cat.toLowerCase())));
  };
  const bindCat = b => b.addEventListener('click', () => {
    const key = b.dataset.cat.toLowerCase(), list = splitCats(catInput.value);
    catInput.value = (b.classList.contains('on') ? list.filter(c => c.toLowerCase() !== key) : [...list, b.dataset.cat]).join(', ');
    markCat();
  });
  view.querySelectorAll('[data-cat]').forEach(bindCat);
  markCat();
  // Nieuwe categorie: typ in het knopje '+ Nieuwe', Enter of ergens anders tikken voegt hem toe
  const catNew = $('#catNew');
  const addCat = () => {
    splitCats(catNew.value).forEach(c => {
      let chip = [...view.querySelectorAll('[data-cat]')].find(x => x.dataset.cat.toLowerCase() === c.toLowerCase());
      if (!chip) { chip = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: c }); chip.dataset.cat = c; catNew.before(chip); bindCat(chip); }
      if (!chip.classList.contains('on')) chip.click();
    });
    catNew.value = '';
  };
  catNew.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCat(); catNew.blur(); } if (e.key === 'Escape') { catNew.value = ''; catNew.blur(); } });
  catNew.addEventListener('focus', () => { catNew.placeholder = tt('Naam van de categorie'); });
  catNew.addEventListener('blur', () => { addCat(); catNew.placeholder = tt('+ Nieuwe'); });

  const preview = $('#photoPreview');
  const drawPhoto = () => {
    preview.innerHTML = photo
      ? `<img src="${esc(photo)}" alt="">`
      : `<div class="photo-empty">${ICONS.camera}<span>${tt('Foto toevoegen')}</span></div>`;
    $('#removePhoto').hidden = !photo;
    $('#photoChange').hidden = !photo;
  };
  drawPhoto();

  $('#photoInput').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try { photo = await resizeImage(f); drawPhoto(); } catch (err) { toast(err.message); }
  });
  $('#removePhoto').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); photo = ''; $('#photoInput').value = ''; drawPhoto(); });
  // Foto uit het klembord: met de knop Plak, of met plakken (⌘V) zolang je niet in een tekstveld typt.
  // Een afbeelding die je in een tekstveld plakt (zonder tekst erbij) wordt ook de foto.
  const usePhoto = async blob => { try { photo = await resizeImage(blob); drawPhoto(); toast(tt('Foto geplakt')); } catch (err) { toast(err.message); } };
  $('#photoPaste').addEventListener('click', async e => {
    e.preventDefault(); e.stopPropagation();
    try {
      if (!navigator.clipboard?.read) throw new Error('nosupport');
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find(t => t.startsWith('image/'));
        if (type) return usePhoto(await item.getType(type));
      }
      toast(tt('Er staat geen afbeelding op het klembord. Kopieer eerst een foto.'));
    } catch (err) {
      toast(err.message === 'nosupport' ? tt('Plakken van een foto lukt hier niet; kies hem via Foto toevoegen.') : tt('Er staat geen afbeelding op het klembord. Kopieer eerst een foto.'));
    }
  });
  const onPaste = e => {
    if (!document.body.contains(form)) return document.removeEventListener('paste', onPaste);
    const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    if (!files.length) return;
    const inText = e.target.closest?.('input, textarea, [contenteditable]');
    if (inText && (e.clipboardData.getData('text/plain') || '').trim()) return;   // tekst plakken gaat gewoon door
    e.preventDefault();
    usePhoto(files[0]);
  };
  document.addEventListener('paste', onPaste);

  const form = $('#form');
  const save = async () => {
    const d = Object.fromEntries(new FormData(form));
    if (!d.title.trim()) { titleTa.focus(); toast(tt('Geef het recept een naam')); return; }
    const updated = {
      ...r,
      title: d.title.trim(),
      description: d.description.trim(),
      categories: splitCats(d.category),
      courses: [...(r.courses || []).filter(c => !courseList().includes(c)),
        ...[...view.querySelectorAll('[data-course-pick].on')].map(b => b.dataset.coursePick)],
      category: undefined, // oud veld, vervangen door 'categories'
      servings: Math.max(1, parseInt(d.servings, 10) || 1),
      diet: view.querySelector('input[name=diet]:checked')?.value || '',
      shared: view.querySelector('input[name=shared]') ? view.querySelector('input[name=shared]').checked : id ? !!r.shared : true,   // nieuw: standaard delen, ook als je pas later een account maakt
      prepTime: parseInt(d.prepTime, 10) || '',
      cookTime: parseInt(d.cookTime, 10) || '',
      ingredients: d.ingredients.trim(),
      steps: stepsText().trim(),
      notes: d.notes.trim(),
      tags: d.tags.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean),
      links: links.filter(l => recipeById(l.id)),
      photo,
      thumb: photo === r.photo ? r.thumb : '',   // nieuwe foto: nieuwe kleine versie maken
      thumbS: photo === r.photo ? r.thumbS : '',
      thumbV: photo === r.photo ? r.thumbV : 0,
      createdAt: r.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    const inboxId = updated._inboxId;
    delete updated._inboxId;
    await DB.put(updated);
    if (inboxId) await Importer.doneInbox(inboxId);
    await loadRecipes();
    if (updated.shared && updated.photo && !updated.thumb) ensureThumbs();
    toast(tt('Opgeslagen'));
    if (id && state.navigated) history.back();
    else location.replace(`#/r/${updated.id}`);
  };
  $('#saveBtn').addEventListener('click', save);
  form.addEventListener('submit', e => { e.preventDefault(); save(); });

  const del = $('#deleteBtn');
  if (del) del.addEventListener('click', async () => {
    if (!confirm(`"${r.title}" verwijderen?`)) return;
    await DB.remove(r.id);
    await loadRecipes();
    toast(tt('Recept verwijderd'));
    location.replace('#/');
  });
}

/* ---------- Instellingen / back-up ---------- */

// Beheerder: openstaande meldingen (fouten en ideeën)
function feedbackBadge() {
  const s = Sync.status(), n = (s.user?.admin && s.me?.feedback) || 0;
  return n ? `<span class="badge-bad">${tn(n, '{n} melding', '{n} meldingen')}</span>` : '';
}
const FB_KINDS = { fout: { label: tt('Er gaat iets mis'), short: tt('Fout'), q: tt('Wat ging er mis?'), ph: tt('Bijv. wat je deed, wat je verwachtte en wat er gebeurde.') },
  idee: { label: tt('Idee voor iets nieuws'), short: tt('Idee'), q: tt('Wat zou je graag willen?'), ph: tt('Bijv. wat je zou willen kunnen en waarom.') } };
function deviceInfo() {
  const os = isIOS ? (/iPad/.test(ua) || navigator.maxTouchPoints > 1 && !/iPhone/.test(ua) ? 'iPad' : 'iPhone') : isAndroid ? 'Android' : isMac ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Computer';
  const br = /CriOS|Chrome/.test(ua) ? (/Edg\//.test(ua) ? 'Edge' : 'Chrome') : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : '';
  return `${os}${br ? ` · ${br}` : ''}${isStandalone() ? ' · geïnstalleerd' : ''} · ${innerWidth}×${innerHeight}`;
}
function openFeedbackSheet() {
  let kind = 'fout';
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Fout of idee')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    <div class="fb-kinds" role="radiogroup">${Object.entries(FB_KINDS).map(([k, d]) => `<button type="button" role="radio" data-kind="${k}">${k === 'fout' ? ICONS.bug : ICONS.news}${d.label}</button>`).join('')}</div>
    <label class="sheet-label"><span id="fbQ"></span><textarea id="fbText" rows="6" maxlength="4000"></textarea></label>
    <p class="small-note">${tt('We sturen je naam, de versie van Ricetta ({v}) en je soort toestel mee.', { v: esc(APP_VERSION.split(' ')[0]) })}</p>
    <p class="sync-msg" id="fbMsg" hidden></p>
    <button class="btn" id="fbSend">${tt('Versturen')}</button>`, tt('Fout of idee'));
  const draw = () => {
    s.el.querySelectorAll('[data-kind]').forEach(b => { b.classList.toggle('on', b.dataset.kind === kind); b.setAttribute('aria-checked', b.dataset.kind === kind); });
    s.$('#fbQ').textContent = FB_KINDS[kind].q;
    s.$('#fbText').placeholder = FB_KINDS[kind].ph;
  };
  s.el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; draw(); s.$('#fbText').focus(); });
  s.$('#fbText').oninput = () => { s.$('#fbMsg').hidden = true; };
  draw();
  s.$('#fbSend').onclick = async () => {
    const text = s.$('#fbText').value.trim(), msg = s.$('#fbMsg');
    if (text.length < 3) { msg.hidden = false; msg.textContent = tt('Schrijf even wat er aan de hand is.'); s.$('#fbText').focus(); return; }
    s.$('#fbSend').disabled = true;
    try {
      await Sync.call('feedback_send', { kind, text, version: APP_VERSION.split(' ')[0], device: deviceInfo() });
      s.close(); toast(kind === 'idee' ? tt('Bedankt voor je idee!') : tt('Bedankt, je melding is verstuurd'));
      if (Sync.status().user?.admin) { Sync.refreshMe().catch(() => {}); drawFeedbackAdmin(); }
    } catch (err) {
      msg.hidden = false; msg.textContent = /Onbekende actie/.test(err.message) ? tt('Dit werkt pas als de server is bijgewerkt (nieuwe api.php).') : err.message;
      s.$('#fbSend').disabled = false;
    }
  };
}
// Beheerder: alle meldingen in Instellingen → Wat is er nieuw
async function drawFeedbackAdmin() {
  const box = $('#fbAdmin');
  if (!box || !Sync.status().user?.admin) return;
  let list;
  try { list = await Sync.call('feedback_list'); } catch { box.innerHTML = ''; return; }
  if (!box.isConnected) return;
  const open = list.filter(f => !f.done).length;
  const day = t => new Date(t).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  box.innerHTML = `<h4 class="fb-head">${tt('Meldingen')} <small>${list.length ? `${open} open · ${list.length - open} afgehandeld` : tt('nog geen')}</small></h4>
    ${list.length ? `<ul class="fb-list">${list.map(f => `
      <li class="fb-item${f.done ? ' done' : ''}">
        <div class="fb-meta"><span class="fb-tag fb-${f.kind}">${FB_KINDS[f.kind]?.short || f.kind}</span><b>${esc(f.name)}</b><span>${day(f.created)}${f.version ? ` · ${esc(f.version)}` : ''}</span></div>
        <p>${esc(f.text).replace(/\n/g, '<br>')}</p>
        ${f.device ? `<small class="fb-device">${esc(f.device)}</small>` : ''}
        ${f.email ? `<a class="fb-mail" href="mailto:${esc(f.email)}?subject=${encodeURIComponent('Je ' + (f.kind === 'idee' ? 'idee' : 'melding') + ' over Ricetta')}">✉ ${esc(f.email)}</a>` : ''}
        <div class="fb-actions"><button type="button" class="link" data-fb-done="${f.id}" data-v="${f.done ? 0 : 1}">${f.done ? tt('Weer open zetten') : tt('Afgehandeld')}</button>
          <button type="button" class="link danger" data-fb-del="${f.id}">Verwijderen</button></div>
      </li>`).join('')}</ul>` : ''}`;
  const after = () => { Sync.refreshMe().catch(() => {}); drawFeedbackAdmin(); };
  box.querySelectorAll('[data-fb-done]').forEach(b => b.onclick = async () => { await Sync.call('feedback_set', { id: +b.dataset.fbDone, done: b.dataset.v === '1' }).catch(e => toast(e.message)); after(); });
  box.querySelectorAll('[data-fb-del]').forEach(b => b.onclick = async () => {
    if (!confirm(tt('Deze melding verwijderen?'))) return;
    await Sync.call('feedback_set', { id: +b.dataset.fbDel, delete: true }).catch(e => toast(e.message)); after();
  });
}

// Beheerder: openstaande accountaanvragen
function usersBadge() {
  const n = Sync.status().me?.requests || 0;
  return n ? `<span class="badge-bad">${tn(n, '{n} aanvraag', '{n} aanvragen')}</span>` : '';
}

function syncBadge() {
  const s = Sync.status();
  if (s.state === 'off') return '<span class="badge-muted">uit</span>';
  if (s.state === 'loggedout') return tt('<span class="badge-muted">niet ingelogd</span>');
  if (s.error) return '<span class="badge-bad">⚠️ probleem</span>';
  return `<span class="badge-good">✓ ${esc(s.user?.name || 'aan')}</span>`;
}

// Instellingen: groepen met elk een eigen adres (#/settings/<groep>/<onderdeel>).
// iPhone: lagen (overzicht → groep → onderdeel). Laptop: zijbalk met groepen, inhoud ernaast.
const ST_ICONS = {
  import: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 10.5 12 15l4.5-4.5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.3 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.3-3.8-8.5s1.2-6.1 3.8-8.5z"/></svg>',
  device: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  inbox: '<svg viewBox="0 0 24 24"><path d="M3 13l2.5-8h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>',
  logout: '<svg viewBox="0 0 24 24"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6"/></svg>',
  servings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  scale: '<svg viewBox="0 0 24 24"><path d="M5 20h14M12 4v16M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z"/></svg>',
};
function stGroups() {
  const s = Sync.status(), me = s.me || {};
  const adminN = (me.requests || 0) + (me.feedback || 0);
  const vis = visName(shareCache().visibility);
  return [
    { k: 'account', icon: ICONS.user, t: tt('Account & back-up'), sub: s.state === 'on' ? tt('Naam, e-mail, wachtwoord, back-up') : s.state === 'off' ? tt('Nog niet ingesteld') : tt('Inloggen of account aanvragen') },
    { k: 'koken', icon: ICONS.pot, t: tt('Boodschappen & koken'), sub: 'Supermarktroute, gangen, kookwekker' },
    { k: 'delen', icon: ICONS.shared, t: tt('Toevoegen & delen'), n: Connecties.count(), sub: s.state === 'on' ? tt('iPhone-opdracht · wie je recepten ziet: {v}', { v: vis }) : tt('iPhone-opdracht, recepten delen') },
    { k: 'meldingen', icon: ST_ICONS.bell, t: tt('Meldingen'), sub: s.user?.admin ? tt('Boodschappen, wekker, beheer') : tt('Boodschappen, wekker') },
    { k: 'app', icon: ST_ICONS.device, t: 'App', sub: tt('Beginscherm, wat is er nieuw, privacy') },
    ...(s.user?.admin ? [{ k: 'beheer', icon: ST_ICONS.shield, t: tt('Beheer'), n: adminN,
      sub: [me.requests ? `${tn(me.requests, '{n} aanvraag', '{n} aanvragen')}` : '', me.feedback ? `${tn(me.feedback, '{n} melding', '{n} meldingen')}` : ''].filter(Boolean).join(' · ') || tt('Gebruikers, meldingen, imports') }] : []),
  ];
}
// Eén regel: icoon, naam, uitleg en rechts een pijltje, schakelaar of keuze
function stRow({ icon = '', t, sub = '', href = '', id = '', right, cls = '', tag = 'a', attrs = '' }) {
  const r = right === undefined ? `<span class="st-chev">${ST_ICONS.next}</span>` : right;
  const el = href ? 'a' : tag;
  return `<li><${el} class="st-row ${cls}"${href ? ` href="${href}"` : ''}${id ? ` id="${id}"` : ''}${el === 'button' ? ' type="button"' : ''} ${attrs}>
    ${icon ? `<span class="st-ic">${icon}</span>` : ''}<span class="st-tx"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${r ? `<span class="st-right">${r}</span>` : ''}</${el}></li>`;
}
const stList = (rows, head = '') => `${head ? `<h3 class="st-sec">${head}</h3>` : ''}<ul class="st-list">${rows.join('')}</ul>`;
const stSoon = (icon, t, sub) => stRow({ icon, t: `${t}<span class="soon-tag">later</span>`, sub, tag: 'div', right: '', cls: 'soon' });
function stMeHtml() {
  const s = Sync.status(), u = s.user;
  if (s.state !== 'on') return `<a class="st-me" href="#/settings/account"><span class="st-av">${ICONS.user}</span><span class="st-tx"><b>${s.state === 'off' ? 'Ricetta' : tt('Inloggen')}</b><small>${s.state === 'off' ? tt('Online bewaren is nog niet ingesteld') : tt('Bewaar je recepten online en deel ze')}</small></span><span class="st-chev">${ST_ICONS.next}</span></a>`;
  const mail = s.me?.email;
  return `<a class="st-me" href="#/settings/account"><span class="st-av">${esc((u.name || '?').charAt(0).toUpperCase())}</span><span class="st-tx"><b>${esc(u.name)}</b><small>${[mail ? esc(mail) : '', u.admin ? tt('beheerder') : ''].filter(Boolean).join(' · ') || tt('Je account')}</small></span>${s.error ? '<span class="st-warn">⚠️</span>' : ''}<span class="st-chev">${ST_ICONS.next}</span></a>`;
}
function stNewsHtml() {
  const c = CHANGELOG[0], first = tt(c.sections[0]?.items[0] || '').replace(/<[^>]+>/g, '').replace(/\s*\([^)]*\)/g, '');
  const short = first.length > 90 ? first.slice(0, 88).replace(/\s+\S*$/, '') + '…' : first;
  const fb = loggedIn() ? `<button type="button" class="st-new st-fb" data-fb><span class="st-fb-t">${tt('Idee insturen of fout melden')}</span><span class="st-chev">${ST_ICONS.next}</span></button>` : '';
  return `<div class="st-newbox"><a class="st-new" href="#/settings/nieuw"><span class="st-new-ic">${ICONS.news}</span><span class="st-tx"><b>${tt('Nieuw in versie {v}', { v: c.v.split('.').slice(0, 2).join('.') })}</b><small>${esc(short)}</small></span><span class="st-chev">${ST_ICONS.next}</span></a>${fb}</div>`;
}
function stNav(active) {
  return `<ul class="st-list st-groups">${stGroups().map(g => stRow({ icon: g.icon, t: g.t, sub: g.sub, href: `#/settings/${g.k}`, cls: g.k === active ? 'on' : '', attrs: `data-g="${g.k}"${g.k === active ? ' aria-current="page"' : ''}`,
    right: g.k === 'delen' ? `<span class="st-dot" data-connects${g.n ? '' : ' hidden'}>${g.n || ''}</span><span class="st-chev">${ST_ICONS.next}</span>` : g.n ? `<span class="st-dot">${g.n}</span>` : undefined })).join('')}</ul>`;
}
const stHead = (icon, t, intro = '') => `<div class="st-h">${icon ? `<span class="st-h-ic">${icon}</span>` : ''}<h2>${t}</h2></div>${intro ? `<p class="st-intro">${intro}</p>` : ''}`;
const stCrumb = (g, t) => `<p class="st-crumb"><a href="#/settings/${g.k}">${g.t}</a> › ${t}</p>`;

// Inhoud per groep (en onderdeel). Geeft html terug; bind() hangt de knoppen eraan.
function stPage(k, sub) {
  const sync = Sync.status(), g = stGroups().find(x => x.k === k) || { k, t: '' };
  const standalone = isStandalone();
  if (k === 'nieuw') return `${stHead(ICONS.news, tt('Wat is er nieuw'))}
    ${loggedIn() ? stList([stRow({ icon: ICONS.idea, t: tt('Idee insturen of fout melden'), sub: tt('Wij lezen alles'), tag: 'button', id: 'fbOpen' })]) : ''}
    <div class="changelog st-changelog">${changelogHtml()}</div>`;
  if (k === 'account') return `${stHead(ICONS.user, tt('Account & back-up'))}<div class="card-box st-card" id="syncCard">${Sync.cardHtml()}</div>
    ${stList([
      stRow({ icon: ICONS.cloud, t: tt('Back-up exporteren'), sub: tn(state.recipes.length, 'Je {n} recept als bestand, bijv. voor iCloud Drive', 'Je {n} recepten als bestand, bijv. voor iCloud Drive'), tag: 'button', id: 'exportBtn' }),
      `<li><label class="st-row"><span class="st-ic">${ST_ICONS.import}</span><span class="st-tx">${tt('<b>Back-up importeren</b>')}<small>${tt('Recepten uit een back-upbestand terugzetten')}</small></span><span class="st-right"><span class="st-chev">${ST_ICONS.next}</span></span><input type="file" accept="application/json,.json" id="importInput" hidden></label></li>`,
    ], 'Back-up als bestand')}
    <p class="small-note st-note">${tt('Ben je ingelogd, dan worden je recepten ook al automatisch online bewaard.')}</p>`;
  if (k === 'delen' && !sub) return `${stHead(ICONS.shared, tt('Toevoegen & delen'))}
    ${stList([stRow({ icon: ICONS.share, t: tt('iPhone-opdracht'), sub: tt('Recepten toevoegen vanuit Safari en Chrome'), href: '#/settings/delen/opdracht' })], tt('Toevoegen'))}
    <h3 class="st-sec">${tt('Delen')}</h3>
    <p class="st-intro">${tt('Bepaal wie jouw recepten mag zien en wat je van anderen ontvangt.')}</p>
    ${sync.state === 'on' ? `${stList([stRow({ icon: ST_ICONS.people, t: tt('Mijn brigade'), sub: tt('Met wie je kookt en deelt'), href: Connecties.PAGE,
      right: `<span class="st-dot" data-connects${Connecties.count() ? '' : ' hidden'}>${Connecties.count() || ''}</span><span class="st-chev">${ST_ICONS.next}</span>` })])}
      <p class="con-code"><button type="button" class="link" id="delenCode">${tt('Code invullen')}</button></p>
      <div class="card-box st-card">${shareSettingsHtml()}</div>` : `<div class="card-box st-card"><p>${tt('Log eerst in om recepten met anderen te delen.')}</p>${tt('<a class="btn" href="#/settings/account">Naar Account</a>')}</div>`}
    ${stList([stSoon(Menus.MENU_ICON, tt('Menu’s delen'), tt('Een menu met je gasten delen')), stSoon(ICONS.basket, tt('Gedeelde boodschappenlijst'), tt('Samen boodschappen doen'))], tt('Binnenkort'))}`;
  if (k === 'koken' && sub === 'route') return `${stCrumb(g, tt('Supermarktroute'))}${stHead('', tt('Supermarktroute'))}<div class="card-box st-card"><div id="aisleSettings"></div></div>`;
  if (k === 'koken' && sub === 'paklijst' && sync.user?.admin) return `${stCrumb(g, tt('Paklijst'))}${stHead('', tt('Koppelen met de Paklijst'))}
    <div class="card-box st-card">
      <p>${tt('Wat je in de Paklijst bij een reis op Nog kopen zet, komt vanzelf op het lijstje Vakantie. Alleen jij als beheerder ziet deze koppeling.')}</p>
      <ol class="howto">
        <li>${tt('Tik hieronder op <strong>Kopieer je deelsleutel</strong>.')}</li>
        <li>${tt('Open de Paklijst, ga naar <strong>Instellingen → 🛒 Ricetta</strong>, plak de sleutel en tik op <strong>Koppelen</strong>.')}</li>
        <li>${tt('Zet in de Paklijst iets bij <strong>Nog kopen</strong> en open daarna Ricetta: het staat op het lijstje Vakantie. Verwijder je het in de Paklijst, dan gaat het hier ook weg.')}</li>
      </ol>
      <button class="btn" id="copyShareKey">${tt('Kopieer je deelsleutel')}</button>
      <label class="small-note" style="display:block;margin-top:12px">${tt('Lukt kopiëren niet? Houd de sleutel hieronder ingedrukt en kies Kopieer.')}
        <input id="shareKeyField" readonly value="${esc(Sync.status().me?.shareKey || '')}" placeholder="${tt('Log eerst in (Account)')}" style="width:100%;margin-top:6px;font-family:monospace;font-size:15px"></label>
      <p class="small-note">${tt('Je deelsleutel hoort bij jouw account. Deel hem niet met anderen.')}</p>
    </div>`;
  if (k === 'koken' && sub === 'gangen') return `${stCrumb(g, tt('Gangen'))}${stHead('', tt('Gangen'))}<div class="card-box st-card"><div id="courseSettings"></div></div>`;
  if (k === 'koken' && sub === 'klok') return `${stCrumb(g, 'Klok-app')}${stHead('', tt('Wekker in de Klok-app'))}
    <div class="card-box st-card"><p>${tt('Eenmalig instellen, daarna zet Ricetta je wekkers in de Klok-app. Die gaan ook af met je scherm op slot.')}</p>
      ${klokHowto()}
      <button class="btn ghost" id="testClock">${tt('Test: wekker van 1 minuut in de Klok-app')}</button>
      <p class="small-note">${tt('De eerste keer vraagt je iPhone mogelijk of de opdracht de Klok-app mag gebruiken. Kies <strong>Sta toe</strong>.')}</p></div>`;
  if (k === 'koken') {
    const n = courseList().length, cl = courseList();
    return `${stHead(ICONS.pot, tt('Boodschappen & koken'))}
      ${stList([stRow({ icon: ICONS.basket, t: tt('Supermarktroute'), sub: `${tt('Volgorde van de afdelingen')}${Array.isArray(AppSettings.data.aisles) && AppSettings.data.aisles.length ? ' · ' + tt('eigen volgorde') : ''}`, href: '#/settings/koken/route' }),
        ...(sync.user?.admin ? [stRow({ icon: ICONS.basket, t: tt('Paklijst koppelen'), sub: tt('Boodschappen voor de vakantie hier laten binnenkomen'), href: '#/settings/koken/paklijst' })] : [])], tt('Boodschappen'))}
      ${stList([stRow({ icon: ICONS.plate, t: tt('Gangen'), sub: `${cl.slice(0, 3).join(', ')}${n > 3 ? ` en ${n - 3} meer` : ''}`, href: '#/settings/koken/gangen' })], tt('Gangen'))}
      ${stList([
        stRow({ icon: ICONS.timer, t: tt('Kookwekker'), sub: tt('Waar gaat de wekker af?'), tag: 'div', cls: 'stack',
          right: `<span class="seg3" role="radiogroup" aria-label="${tt('Kookwekker')}">${[['app', tt('In de app')], ['klok', tt('Klok-app')]].map(([v, l]) => `<button type="button" role="radio" data-tmode="${v}" class="${Timers.getMode() === v ? 'on' : ''}" aria-checked="${Timers.getMode() === v}">${l}</button>`).join('')}</span>` }),
        stRow({ icon: ICONS.clock, t: tt('Klok-app instellen'), sub: tt('Eenmalig, via de app Opdrachten'), href: '#/settings/koken/klok' }),
        stRow({ icon: ST_ICONS.bell, t: tt('Melding als de wekker afgaat'), sub: `${Push.on('timer') ? tt('Staat aan') : tt('Staat uit')} · ${tt('instellen bij Meldingen')}`, href: '#/settings/meldingen' }),
      ], tt('Kookwekker'))}
      ${stList([stRow({ icon: ST_ICONS.scale, t: tt('Voedingswaarde per portie'), sub: tt('Calorieën, eiwit, koolhydraten, vet, suikers en zout bij elk recept (schatting met de NEVO-tabel van het RIVM)'), tag: 'label',
        right: `<span class="switch"><input type="checkbox" id="nutriToggle" role="switch"${Nutri.on() ? ' checked' : ''}></span>` })], tt('Recepten'))}
      ${stList([stSoon(ST_ICONS.scale, tt('Eenheden'), tt('Cups en ounces omrekenen naar gram'))], tt('Binnenkort'))}`;
  }
  if (k === 'delen' && sub === 'opdracht') return `${stCrumb(g, 'iPhone-opdracht')}${stHead('', tt('Importeren vanuit Safari en Chrome'))}
    <div class="card-box st-card">
      <p>${tt('Met een opdracht zet je een recept met <strong>Deel → Ricetta importeren</strong> klaar in de app. Je iPhone haalt de pagina zelf op, dus dat werkt vaak ook bij sites die automatisch ophalen blokkeren. Je moet hiervoor ingelogd zijn.')}</p>
      <ol class="howto">
        <li>${tt('Open de app <strong>Opdrachten</strong>, tik op <strong>+</strong> en noem de opdracht <strong>Ricetta importeren</strong>.')}</li>
        <li>${tt('Tik onderaan op <strong>ⓘ</strong> (Details) en zet <strong>Toon in deelpaneel</strong> aan. Kies bij de soorten <strong>URL\'s</strong> en <strong>Safari-webpagina\'s</strong>.')}</li>
        <li>${tt('Voeg de taak <strong>Haal inhoud op van URL</strong> toe, met als URL de <em>Opdrachtinvoer</em>. Zo haalt je iPhone de receptpagina op.')}</li>
        <li>${tt('Voeg nog een keer <strong>Haal inhoud op van URL</strong> toe. Plak als URL het adres van de knop hieronder. Tik op het pijltje: <strong>Methode POST</strong>, <strong>Verzoekhoofdtekst Formulier</strong>. Voeg drie velden toe: <code>key</code> (tekst) = je <strong>persoonlijke deelsleutel</strong> (knop hieronder), <code>url</code> (tekst) = <em>Opdrachtinvoer</em>, en <code>html</code> (<strong>bestand</strong>) = de <em>Inhoud van URL</em> van stap 3.')}</li>
        <li>${tt('Voeg de taak <strong>Toon melding</strong> toe, met de variabele <em>Inhoud van URL</em> van stap 4.')}</li>
      </ol>
      <button class="btn ghost" id="copyShareUrl">${tt('Kopieer het adres')}</button>
      <button class="btn ghost" id="copyShareKey">${tt('Kopieer je deelsleutel')}</button>
      <p class="small-note">${tt('Je deelsleutel hoort bij jouw account, zodat gedeelde recepten in jouw verzameling komen. Deel hem niet met anderen.')}</p>
      <p class="small-note">${tt('In Chrome vind je <strong>Deel</strong> via het deelicoon of het menu <strong>⋯</strong>. De eerste keer vraagt je iPhone of de opdracht de website en api.ricetta-app.nl mag gebruiken: kies <strong>Sta toe</strong>. De namen van knoppen in Opdrachten kunnen iets afwijken.')}</p>
      <details class="howto-box">
        <summary>${tt('Alleen Safari: werkt ook bij delicious.')}</summary>
        <p class="small-note">${tt('Sommige sites (zoals delicious.) laten ook je iPhone de pagina niet los ophalen. In Safari kan een opdracht het recept uit de al geladen pagina lezen. Maak dan een tweede opdracht:')}</p>
        <ol class="howto">
          <li>${tt('Nieuwe opdracht <strong>Ricetta (Safari)</strong>, <strong>Toon in deelpaneel</strong> aan, soort alleen <strong>Safari-webpagina\'s</strong>.')}</li>
          <li>${tt('Taak <strong>Voer JavaScript uit op webpagina</strong> met de code van de knop hieronder.')}</li>
          <li>${tt('Taak <strong>Haal inhoud op van URL</strong> met het adres hierboven: <strong>POST</strong>, <strong>JSON</strong>, velden <code>key</code> = je deelsleutel en <code>data</code> = <em>Resultaat JavaScript</em>.')}</li>
          <li>${tt('Taak <strong>Toon melding</strong> met <em>Inhoud van URL</em>.')}</li>
          <li>${tt('iPhone-instellingen → <strong>Apps → Opdrachten → Geavanceerd</strong> → <strong>Sta uitvoeren scripts toe</strong> aan.')}</li>
        </ol>
        <button class="btn ghost" id="copyShareJs">${tt('Kopieer de code')}</button>
      </details></div>`;
  if (k === 'app' && sub === 'privacy') return `${stCrumb(g, 'Privacy')}${stHead('', 'Privacy')}<div class="card-box st-card">${privacyHtml()}</div>`;
  if (k === 'app' && sub === 'beginscherm') return `${stCrumb(g, tt('Op je beginscherm'))}${stHead('', tt('Op je beginscherm zetten'))}
    <div class="card-box st-card"><ol class="howto">
      ${iosOtherBrowser ? '' : `<li>${tt('Open deze pagina in <strong>Safari</strong>.')}</li>`}
      ${iosInstallSteps(s => OS_ICONS[s]).map(s => `<li>${s}</li>`).join('')}
    </ol></div>`;
  if (k === 'app') return `${stHead(ST_ICONS.device, 'App')}
    ${stList([
      stRow({ icon: ST_ICONS.globe, t: 'Taal · Language', sub: I18N.LANGS[I18N.lang], tag: 'div', cls: 'stack',
        right: `<span class="seg3" role="radiogroup" aria-label="Taal · Language">${Object.entries(I18N.LANGS).map(([v, l]) => `<button type="button" role="radio" data-lang="${v}" lang="${v}" class="${I18N.lang === v ? 'on' : ''}" aria-checked="${I18N.lang === v}">${l}</button>`).join('')}</span>` }),
      ...(standalone ? [stRow({ icon: ICONS.check, t: tt('Op je beginscherm'), sub: tt('Ricetta is als app geïnstalleerd'), tag: 'div', right: '' })]
        : [stRow({ icon: ICONS.phone, t: tt('Op je beginscherm zetten'), sub: tt('Ricetta openen als een gewone app'), href: '#/settings/app/beginscherm' })]),
      stRow({ icon: ICONS.bounce, t: tt('Animaties'), sub: tt('Feestjes, zoals Eet smakelijk na het laatste stapje en de mand als je alles hebt afgevinkt'), tag: 'label',
        right: `<span class="switch"><input type="checkbox" id="animToggle" role="switch"${Anim.on() ? ' checked' : ''}></span>` }),
      stRow({ icon: ICONS.news, t: tt('Wat is er nieuw'), sub: `${tt('Versie')} ${CHANGELOG[0].v.split('.').slice(0, 2).join('.')}`, href: '#/settings/nieuw' }),
      stRow({ icon: ICONS.shared, t: tt('Over Ricetta'), sub: tt('Wat de app allemaal kan, om te delen met anderen'), href: I18N.lang === 'en' ? '/over/en/?app=1' : '/over/?app=1' }),
      stRow({ icon: ST_ICONS.shield, t: 'Privacy', sub: tt('Welke gegevens Ricetta bewaart en waarom'), href: '#/settings/app/privacy' }),
    ])}
    <p class="version">${tt('Versie')} ${I18N.date(APP_VERSION)}<br>© 2026 Coen Lips · ${tt('alle rechten voorbehouden')}</p>`;
  if (k === 'meldingen') {
    const push = loggedIn() && Push.supported();
    const sw = kind => `<span class="switch"><input type="checkbox" class="push-toggle" data-kind="${kind}" role="switch"${Push.on(kind) ? ' checked' : ''}></span>`;
    const why = !Push.supported()
      ? (isStandalone() ? tt('Dit toestel ondersteunt geen meldingen van Ricetta.') : tt('Meldingen werken alleen als Ricetta op je beginscherm staat. Zet hem erop via <a class="link" href="#/settings/app/beginscherm">App → Op je beginscherm</a> en open de app van daaruit.'))
      : !loggedIn() ? tt('Log in om meldingen te krijgen. Ze komen via je account binnen, ook op je andere toestellen.') : '';
    return `${stHead(ST_ICONS.bell, tt('Meldingen'), tt('Kies waarvoor Ricetta een melding stuurt, ook als de app dicht is.'))}
      ${why ? `<div class="card-box st-card"><p>${why}</p></div>` : ''}
      ${AppBadge.supported() || push ? stList([
        ...(AppBadge.supported() ? [stRow({ icon: ICONS.basket, t: tt('Bolletje op het app-icoon'), sub: tt('Aantal boodschappen dat nog op je lijst staat'), tag: 'label',
          right: `<span class="switch"><input type="checkbox" id="badgeToggle" role="switch"${AppBadge.on() ? ' checked' : ''}></span>` })] : []),
        ...(push ? [stRow({ icon: ICONS.basket, t: tt('Nieuwe boodschappen'), sub: tt('Als er boodschappen bijkomen op een ander toestel'), tag: 'label', right: sw('shop') })] : []),
      ], tt('Boodschappen')) : ''}
      ${push ? stList([stRow({ icon: ICONS.timer, t: tt('Als de wekker afgaat'), sub: tt('Ook als de app dicht is of je scherm op slot staat (bij kookwekker ‘In de app’)'), tag: 'label', right: sw('timer') })], tt('Koken')) : ''}
      ${push ? stList([stRow({ icon: ST_ICONS.people, t: tt('Nieuwe uitnodiging'), sub: tt('Als iemand bij je brigade wil'), tag: 'label', right: sw('connect') })], tt('Mijn brigade')) : ''}
      ${push && Sync.status().user?.admin ? stList([stRow({ icon: ST_ICONS.shield, t: tt('Meldingen voor de beheerder'), sub: tt('Bij een nieuw account, een foutmelding of een idee'), tag: 'label', right: sw('admin') })], tt('Beheer')) : ''}
      ${push ? stList([stRow({ icon: ST_ICONS.bell, t: tt('Testmelding sturen'), sub: tt('Naar dit toestel'), tag: 'button', id: 'pushTest' })]) : ''}`;
  }
  if (k === 'beheer' && sub === 'meldingen') return `${stCrumb(g, tt('Meldingen'))}${stHead('', tt('Meldingen'))}<div class="card-box st-card"><div id="fbAdmin">${loaderHtml()}</div></div>`;
  if (k === 'beheer') {
    return `${stHead(ST_ICONS.shield, tt('Beheer'))}
      <div id="usersHost" class="st-users">${loaderHtml(tt('Gebruikers ophalen…'))}</div>`;
  }
  return '';
}

// Schakelaars voor meldingen op dit toestel (Instellingen en het tabblad Brigade)
function bindPushToggles() {
  view.querySelectorAll('.push-toggle').forEach(t => t.onchange = async () => {
    const on = t.checked; t.disabled = true;
    try {
      await Push.set(t.dataset.kind, on);
      if (on && t.dataset.kind === 'timer') Timers.resync();
      if (on && t.dataset.kind === 'shop') { await AppBadge.enable(true); const b = $('#badgeToggle'); if (b) b.checked = AppBadge.on(); }
      toast(on ? tt('Meldingen staan aan op dit toestel') : tt('Meldingen staan uit op dit toestel'));
    } catch (e) { t.checked = !on; toast(/Onbekende actie/.test(e.message) ? tt('De server moet nog worden bijgewerkt (nieuwe api.php).') : e.message); }
    t.disabled = false;
  });
}
function renderSettings(k = '', sub = '') {
  const groups = stGroups();
  if (k === 'delen' && sub === 'connecties') { location.replace(Connecties.PAGE); return; }   // oud adres, ook van meldingen: nu het tabblad Brigade
  if (k === 'import') { location.replace(`#/settings/delen${sub ? '/' + sub : ''}`); return; }   // oude adressen
  if (k && k !== 'nieuw' && !groups.some(g => g.k === k)) { location.replace('#/settings'); return; }
  const wide = matchMedia('(min-width: 700px)').matches;
  // Laptop zonder gekozen groep: toon Account (de zijbalk staat er al naast)
  const active = k || (wide ? 'account' : '');
  const g = groups.find(x => x.k === active);
  setHeader({ title: 'Ricetta', docTitle: g ? `${g.t} · ${tt('Instellingen')}` : k === 'nieuw' ? tt('Wat is er nieuw') : tt('Instellingen'), back: true, timer: false,
    actions: `${accBtnHtml(true)}` });
  // Tandwiel nog een keer: terug naar het scherm waar je vandaan kwam
  $('#settingsClose').onclick = () => { location.hash = state.settingsFrom || '#/'; };
  view.innerHTML = `
    <section class="st-wrap ${k ? 'st-in' : 'st-root'}">
      <aside class="st-side">
        ${crumbHtml(tt('Terug'), '', 'crumb-st')}
        <div id="stMe">${stMeHtml()}</div>
        ${wide ? '' : stNewsHtml()}
        <div id="stNav">${stNav(active)}</div>
        <p class="st-ver">Ricetta ${esc(APP_VERSION.split(' ')[0])}</p>
      </aside>
      <div class="st-main">${k && !sub ? crumbHtml(tt('Instellingen'), '', 'crumb-st') : ''}${wide && k !== 'nieuw' && !sub ? stNewsHtml() : ''}${active ? stPage(active, sub) : ''}</div>
    </section>`;

  if ($('#syncCard')) Sync.bindCard($('#syncCard'));
  Sync.refreshMe().then(m => { const f = $('#shareKeyField'); if (f && m?.shareKey) f.value = m.shareKey; }).catch(() => {});   // actueel aantal recepten, meldingen en deelsleutel
  const me = $('#stMe');
  Sync.onChange(function update() {
    if (!me.isConnected) return false;
    me.innerHTML = stMeHtml();
    $('#stNav').innerHTML = stNav(active);
  });
  if ($('#fbOpen')) $('#fbOpen').onclick = openFeedbackSheet;
  view.querySelectorAll('[data-fb]').forEach(b => b.onclick = openFeedbackSheet);
  if ($('#fbAdmin')) drawFeedbackAdmin();
  if ($('#usersHost')) renderUsers($('#usersHost'));
  if ($('#shareSettings')) bindShareSettings();
  if ($('#delenCode')) $('#delenCode').onclick = () => openInviteCodeSheet(() => { location.hash = Connecties.PAGE; });
  if ($('#exportBtn')) $('#exportBtn').onclick = exportBackup;
  if ($('#importInput')) $('#importInput').onchange = e => importBackup(e.target.files[0]);
  view.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
    if (b.dataset.lang === I18N.lang) return;
    I18N.set(b.dataset.lang);
    // Opnieuw laden in de nieuwe taal (zonder ?lang= in het adres)
    setTimeout(() => { const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); location.replace(u.toString()); } else location.reload(); }, 150);
  });
  view.querySelectorAll('[data-tmode]').forEach(b => b.onclick = () => {
    Timers.setMode(b.dataset.tmode);
    view.querySelectorAll('[data-tmode]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
  });
  bindPushToggles();
  if ($('#pushTest')) $('#pushTest').onclick = async () => { try { await Push.test(); toast(tt('Testmelding verstuurd')); } catch (e) { toast(e.message); } };
  if ($('#animToggle')) $('#animToggle').onchange = e => { Anim.set(e.target.checked); toast(e.target.checked ? tt('Animaties staan aan') : tt('Animaties staan uit')); };
  if ($('#nutriToggle')) $('#nutriToggle').onchange = async e => {
    const v = e.target.checked;
    if (v && !(await Nutri.load())) { e.target.checked = false; toast(tt('De voedingstabel kon niet geladen worden. Probeer het later nog eens.')); return; }
    await Nutri.set(v);
    toast(v ? tt('Voedingswaarde staat aan') : tt('Voedingswaarde staat uit'));
  };
  if ($('#badgeToggle')) $('#badgeToggle').onchange = async e => {
    const ok = await AppBadge.enable(e.target.checked);
    if (e.target.checked && !ok) { e.target.checked = false; toast(AppBadge.denied() ? tt('Sta meldingen voor Ricetta toe in de Instellingen van je iPhone') : tt('Zet Ricetta eerst op je beginscherm')); }
  };
  if ($('#testClock')) $('#testClock').onclick = () => Timers.startClock(1);
  renderCourseSettings();
  renderAisleSettings();
  const copyBtn = (sel, text, label) => { const b = $(sel); if (b) b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = tt('✓ Gekopieerd'); setTimeout(() => { b.textContent = label; }, 1500); } catch { toast(tt('Kopiëren lukte niet')); }
  }; };
  copyBtn('#copyShareJs', Importer.SHARE_JS, tt('Kopieer de code'));
  const keyBtn = $('#copyShareKey');
  if (keyBtn) keyBtn.onclick = async () => {
    const key = Sync.status().me?.shareKey;
    if (!key) { toast(tt('Log eerst in (Account) om je deelsleutel te zien')); return; }
    if ($('#shareKeyField')) $('#shareKeyField').value = key;
    try { await navigator.clipboard.writeText(key); keyBtn.textContent = tt('✓ Gekopieerd'); setTimeout(() => { keyBtn.textContent = tt('Kopieer je deelsleutel'); }, 1500); } catch { toast(tt('Kopiëren lukte niet')); }
  };
  copyBtn('#copyShareUrl', (typeof SYNC_CONFIG !== 'undefined' && SYNC_CONFIG.api ? SYNC_CONFIG.api : '') + '?action=inbox_add', tt('Kopieer het adres'));
}

// Instellingen → Gangen: toevoegen, volgorde aanpassen, verwijderen
// Supermarktroute: de volgorde van de afdelingen zoals jij door jouw winkel loopt
function renderAisleSettings() {
  const el = $('#aisleSettings');
  if (!el) return;
  const list = Shopping.aisleOrder(), own = Array.isArray(AppSettings.data.aisles) && AppSettings.data.aisles.length;
  el.innerHTML = `
    <p>${tt('Zet de afdelingen in de volgorde waarin je door jouw supermarkt loopt. Zet je bij de boodschappen de supermarktroute aan, dan staat je lijst in deze volgorde.')}</p>
    <ul class="course-admin aisle-admin">
      ${list.map((a, i) => `
        <li data-i="${i}">
          <span class="aa-n">${i + 1}</span><span class="ca-name">${esc(tt(a))}</span>
          <button class="ca-btn" data-act="up" aria-label="${tt('{n} omhoog', { n: esc(tt(a)) })}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="ca-btn" data-act="down" aria-label="${tt('{n} omlaag', { n: esc(tt(a)) })}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
        </li>`).join('')}
    </ul>
    ${own ? `<button class="link" id="aisleReset">${tt('Standaardvolgorde terugzetten')}</button>` : ''}`;
  el.querySelectorAll('.aisle-admin li').forEach(li => li.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
    const i = +li.dataset.i, j = btn.dataset.act === 'up' ? i - 1 : i + 1;
    [list[i], list[j]] = [list[j], list[i]];
    AppSettings.data.aisles = list.join('|') === Shopping.ROUTE_DEFAULT.join('|') ? [] : list;
    await AppSettings.save();
    renderAisleSettings();
    el.querySelector(`.aisle-admin li[data-i="${j}"] [data-act="${btn.dataset.act}"]:not([disabled])`)?.focus();
  }));
  const reset = $('#aisleReset');
  if (reset) reset.onclick = async () => { AppSettings.data.aisles = []; await AppSettings.save(); renderAisleSettings(); toast(tt('Standaardvolgorde teruggezet')); };
}
function renderCourseSettings() {
  const el = $('#courseSettings');
  if (!el) return;
  const list = courseList();
  const used = c => state.recipes.filter(r => (r.courses || []).includes(c)).length;
  el.innerHTML = `
    <p>${tt('De gangen waaruit je kiest bij een recept, in deze volgorde.')}</p>
    <ul class="course-admin">
      ${list.map((c, i) => `
        <li data-i="${i}">
          <span class="ca-name">${esc(tt(c))}<small>${used(c) ? tn(used(c), '{n} recept', '{n} recepten') : ''}</small></span>
          <button class="ca-btn ca-edit" data-act="edit" aria-label="${tt('Naam aanpassen')}">${ICONS.edit}</button>
          <button class="ca-btn" data-act="up" aria-label="${tt('Omhoog')}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="ca-btn" data-act="down" aria-label="${tt('Omlaag')}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="ca-btn ca-del" data-act="del" aria-label="${tt('Verwijderen')}">×</button>
        </li>`).join('')}
    </ul>
    <form class="shop-add" id="courseAdd" autocomplete="off">
      <input name="course" placeholder="${tt('Nieuwe gang, bijv. Borrelhapje')}" autocapitalize="sentences" enterkeyhint="done">
      <button class="btn small" aria-label="${tt('Toevoegen')}">+</button>
    </form>`;
  const changed = async () => {
    await AppSettings.save();
    renderCourseSettings();
    const b = $('#badge-courses'); if (b) b.innerHTML = `<span class="badge-muted">${courseList().length}</span>`;
  };
  el.querySelectorAll('.course-admin li').forEach(li => li.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
    const i = +li.dataset.i, c = list[i];
    if (btn.dataset.act === 'edit') { editCourse(li, i); return; }
    if (btn.dataset.act === 'up') [list[i - 1], list[i]] = [list[i], list[i - 1]];
    if (btn.dataset.act === 'down') [list[i + 1], list[i]] = [list[i], list[i + 1]];
    if (btn.dataset.act === 'del') {
      const n = used(c);
      if (n && !confirm(tn(n, '"{c}" wordt gebruikt bij {n} recept. Verwijderen? Voeg je de gang later opnieuw toe, dan komt het label terug.', '"{c}" wordt gebruikt bij {n} recepten. Verwijderen? Voeg je de gang later opnieuw toe, dan komt het label terug.', { c }))) return;
      list.splice(i, 1);
    }
    await changed();
  }));
  // Naam van een gang aanpassen; recepten met die gang gaan mee
  function editCourse(li, i) {
    const old = list[i];
    li.innerHTML = `
      <form class="ca-rename" autocomplete="off">
        <input name="name" value="${esc(old)}" aria-label="${tt('Nieuwe naam')}" autocapitalize="sentences" enterkeyhint="done">
        <button class="ca-btn ca-ok" aria-label="${tt('Opslaan')}">✓</button>
        <button type="button" class="ca-btn" data-cancel aria-label="${tt('Annuleren')}">×</button>
      </form>`;
    const form = li.querySelector('form'), input = form.name;
    input.focus(); input.select();
    li.querySelector('[data-cancel]').onclick = () => renderCourseSettings();
    input.addEventListener('keydown', e => { if (e.key === 'Escape') renderCourseSettings(); });
    form.onsubmit = async e => {
      e.preventDefault();
      const raw = input.value.trim();
      if (!raw) { input.focus(); return; }
      const name = raw[0].toLocaleUpperCase('nl') + raw.slice(1);
      if (name === old) { renderCourseSettings(); return; }
      if (list.some((c, j) => j !== i && c.toLowerCase() === name.toLowerCase())) { toast(tt('"{n}" bestaat al', { n: name })); input.focus(); return; }
      list[i] = name;
      for (const r of state.recipes) {
        if (!(r.courses || []).includes(old)) continue;
        r.courses = [...new Set(r.courses.map(c => c === old ? name : c))];
        await DB.put(r);
      }
      if (state.course === old) state.course = name;
      await AppSettings.save();
      await loadRecipes();
      renderCourseSettings();
      toast(`"${old}" heet nu "${name}"`);
    };
  }

  el.querySelector('#courseAdd').onsubmit = async e => {
    e.preventDefault();
    const raw = e.target.course.value.trim();
    if (!raw) return;
    const name = raw[0].toLocaleUpperCase('nl') + raw.slice(1);
    if (list.some(c => c.toLowerCase() === name.toLowerCase())) { toast(tt('"{n}" staat er al', { n: name })); return; }
    list.push(name);
    await changed();
    // Recepten met een gelijknamige categorie kunnen meteen deze gang krijgen
    const withCat = state.recipes.filter(r => usesCategory(r, name)).length;
    if (withCat && confirm(tn(withCat, '{n} recept heeft de categorie "{c}". Wil je die als gang "{c}" markeren?', '{n} recepten hebben de categorie "{c}". Wil je die als gang "{c}" markeren?', { c: name }))) {
      await migrateCourses([name]);
      await loadRecipes();
      renderCourseSettings();
    }
    $('#courseSettings [name=course]').focus();
  };
}

async function exportBackup() {
  const data = JSON.stringify({ app: 'recepten', version: 1, exportedAt: new Date().toISOString(), recipes: state.recipes });
  const name = `ricetta-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([data], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Ricetta back-up' }); return; } catch { return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importBackup(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.recipes;
    if (!Array.isArray(list)) throw new Error();
    const valid = list.filter(r => r && r.id && r.title);
    await DB.putMany(valid);
    await loadRecipes();
    toast(tn(valid.length, '{n} recept geïmporteerd', '{n} recepten geïmporteerd'));
    route();
  } catch {
    toast(tt('Dit is geen geldig back-upbestand'));
  }
}

/* ---------- Voorbeeld ---------- */

// Het voorbeeldrecept in het Engels
const SAMPLE_EN = {
  ingredients: ['# Sauce', '250 g pancetta (or bacon lardons)', '2 carrots (cut into small cubes)', '4 celery sticks (cut into small cubes)', '2 onions (finely chopped)',
    '400 g minced beef', '400 g minced veal (optional, otherwise use 800 g minced beef in total)', '300 ml white wine', '1000 g peeled tomatoes (tinned is fine)',
    '2 beef stock cubes', 'pepper', 'salt', 'olive oil', 'milk (a splash)', '# To serve', 'Parmesan (shaved or grated)', 'tagliatelle or pappardelle pasta (preferably fresh!)',
    '# Equipment', 'Large casserole or slow cooker.', 'pasta plates'],
  steps: ['# Sauce', 'Cut the onion, carrot and celery into small cubes of about half a centimetre.', 'Heat a layer of olive oil in a large casserole.',
    'Once the oil is hot, add the chopped vegetables together with the pancetta (or bacon). Fry everything for about 10 minutes over low heat, until the vegetables are soft.',
    'Add the minced beef and veal and fry for another ten minutes over low heat, until the meat is cooked. Break up the mince by stirring regularly with a wooden spoon. Season with some pepper and salt.',
    'Pour in the white wine. Let everything simmer gently over low heat until the liquid has evaporated.',
    'Cut the tomatoes into pieces and add them to the pan. Now crumble in the stock cubes as well.',
    'Bring to the boil and let it reduce. Remember to stir regularly so the sauce doesn\'t burn.',
    'Now it\'s best to put the pan with the sauce in an oven at 150 degrees (Celsius). This way the sauce can simmer gently, which is very important for developing the right flavour.',
    'After 2 to 3 hours, take the pan out of the oven. If needed, reduce the sauce a little more over medium heat. Then stir a splash of milk into the sauce and let it simmer gently for a little longer.',
    'No oven? You can also let this sauce simmer over low heat on the hob with a simmer plate or heat diffuser.',
    'You can also make the bolognese sauce in a slow cooker. A slow cooker has the advantage that you can leave it on more easily while you\'re out. And it uses a lot less energy than your oven, so it\'s more sustainable too!',
    '# Pasta', 'Bring a large pan of water to the boil. Add plenty of salt; the water should be as salty as the sea.',
    'Add the pasta (tagliatelle or pappardelle) and cook it according to the instructions on the packet. Dried tagliatelle takes 7 to 10 minutes. Fresh tagliatelle only takes a few minutes, so keep an eye on it.',
    'Drain the pasta. Now add the bolognese sauce and mix it with the pasta.',
    'Serve the pasta with bolognese sauce preferably on nice deep pasta plates, ideally warmed. Sprinkle with grated or shaved Parmesan.', 'Buon appetito!'],
};
const SAMPLE_TITLE = 'Ragù alla Bolognese';
async function addSample() {
  // De foto staat bij de app; als data-URL opslaan zodat hij net als je eigen foto's meesynct
  const photo = await resizeImage('images/bolognese.jpg').catch(() => '');
  await DB.put({
    id: uid(),
    title: SAMPLE_TITLE,
    sample: true,   // telt niet mee als eigen recept (ownGroup)
    description: I18N.lang === 'en' ? 'Bolognese sauce, the original recipe' : 'Bolognesesaus, hét originele recept',
    categories: ['Italiaans'],
    courses: ['Hoofdgerecht'],
    tags: [I18N.lang === 'en' ? 'classic' : 'klassieker'],
    servings: 8,
    prepTime: 30,
    cookTime: 180,
    ingredients: (I18N.lang === 'en' ? SAMPLE_EN.ingredients : [
      '# Saus',
      '250 g pancetta (alternatief: spekblokjes)',
      '2 st winterpeen (in kleine blokjes gesneden)',
      '4 stengels bleekselderij (in kleine blokjes gesneden)',
      '2 st ui (fijn gesnipperd)',
      '400 g rundergehakt',
      '400 g kalfsgehakt (optioneel, anders 800 g rundergehakt in totaal gebruiken)',
      '300 ml witte wijn',
      '1000 g gepelde tomaten (kan ook uit blik)',
      '2 blokjes runderbouillon',
      'peper',
      'zout',
      'olijfolie',
      'melk (een scheut)',
      '# Serveren',
      'Parmezaanse kaas (geschaafd of geraspt)',
      'tagliatelle of pappardelle pasta (liefst vers!)',
      '# Benodigdheden',
      'Grote braadpan of slowcooker.',
      'pasta borden',
    ]).join('\n'),
    steps: (I18N.lang === 'en' ? SAMPLE_EN.steps : [
      '# Saus',
      "Snij de ui, de winterpeen en bleekselderij in kleine blokjes, van zo'n halve centimeter.",
      'Verhit een laagje olijfolie in een grote braadpan.',
      'Zodra de olie heet is, voeg je er de fijngesneden groente aan toe samen met de pancetta (of spekblokjes). Bak alles samen ongeveer 10 minuten op laag vuur, zodat de groenten zacht worden.',
      'Voeg het runder- en kalfsgehakt toe en bak het geheel nog eens tien minuten op zacht vuur, totdat het vlees gaar is. Rul het gehakt door regelmatig met een houten lepel te roeren. Breng het geheel op smaak met wat peper en zout.',
      'Giet de witte wijn erbij. Laat alles rustig koken op laag vuur tot het vocht is ingedampt.',
      'Snij de tomaten in stukjes en voeg ze toe aan de pan. Verkruimel nu ook de bouillonblokjes en voeg deze ook toe.',
      'Breng het geheel aan de kook en laat het geheel inkoken. Vergeet niet om regelmatig te roeren om aanbranden van de saus te voorkomen.',
      'Je kunt nu de pan met de saus het beste in een oven op 150 graden (Celsius) plaatsen. De saus kan zo rustig doorsudderen en dit is erg belangrijk voor het ontwikkelen van de juiste smaak.',
      'Haal na 2 á 3 uur de pan uit de oven. Indien het nodig is kun je de saus nog enigszins inkoken op een medium vuur. Roer hierna een scheut melk door de saus en laat deze nog even zachtjes koken.',
      'Heb je geen oven? Je kunt deze saus ook goed op laag vuur laten sudderen met een sudderplaatje of vlamverdeler op het fornuis.',
      'Je kunt de bolognesesaus ook bereiden in een slowcooker. Een slowcooker heeft als voordeel dat je deze wat makkelijker aan kunt laten staan als je zelf weg bent. En hij gebruikt ook een stuk minder energie dan je oven, dus dat is ook direct een stuk duurzamer!',
      '# Pasta',
      'Breng een grote pan met water aan de kook. Voeg ruim zout toe, het water moet zo zout zijn als de zee.',
      'Voeg de pasta (tagliatelle of pappardelle) toe en kook de pasta volgens de instructies op de verpakking. Gedroogde tagliatelle heeft een kooktijd van 7 tot 10 minuten. Voor verse tagliatelle is dit maar een paar minuten. Let hier dus goed op.',
      'Giet de pasta af. Voeg nu de bolognesesaus toe en meng deze met de pasta.',
      'Serveer de pasta met bolognesesaus bij voorkeur op mooie diepe pastaborden, liefst voorverwarmd. Strooi er geraspte / geschaafde Parmezaanse kaas over.',
      'Buon appetito!',
    ]).join('\n'),
    notes: '',
    photo,
    favorite: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  await loadRecipes();
  renderList();
}

/* ---------- Account: welkom, wachtwoord, gebruikers ---------- */

// 'Eerst zonder account proberen': dan geen welkomstscherm meer (tot iemand uitlogt)
const TRY_KEY = 'ricetta-try';
const tryMode = () => { try { return localStorage.getItem(TRY_KEY) === '1'; } catch { return true; } };
const setTryMode = on => { try { on ? localStorage.setItem(TRY_KEY, '1') : localStorage.removeItem(TRY_KEY); } catch { /* */ } };

// Hoeft deze gebruiker eerst iets te doen (inloggen of een eigen wachtwoord kiezen)?
function accountGate() {
  const s = Sync.status();
  if (s.state === 'loggedout' && !tryMode()) return renderWelcome;
  if (s.state === 'on' && s.user && s.user.mustChange) return renderSetPassword;
  return null;
}

function bareHeader() {
  setHeader({ title: 'Ricetta', back: false, timer: false });
  $('#addBtn').hidden = true;
  document.body.classList.add('no-fab');
}

const flagHtml = text => `<div class="acc-flag"><span>${esc(text)}</span></div>`;

/* ---------- Op je beginscherm zetten (inlogscherm) ---------- */
const OS_ICONS = {
  apple: '<svg viewBox="0 0 24 24" class="os-logo" aria-hidden="true"><path fill="currentColor" stroke="none" d="M16.4 12.6c0-2.4 2-3.5 2-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.9-.9-3.1-.8c-1.6 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.4-.9-2.4-3.7zM14.2 5.6c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1 .1 2.1-.5 2.7-1.2z"/></svg>',
  android: '<svg viewBox="0 0 24 24" class="os-logo" aria-hidden="true"><path fill="currentColor" stroke="none" d="M6.6 9.6a5.4 5.4 0 0 1 10.8 0zM6.6 10.4h10.8v6.4a1 1 0 0 1-1 1h-1v2.5a1 1 0 0 1-2 0v-2.5h-2.8v2.5a1 1 0 0 1-2 0v-2.5h-1a1 1 0 0 1-1-1zM4.4 10.6a1 1 0 0 1 1 1v4a1 1 0 0 1-2 0v-4a1 1 0 0 1 1-1zM19.6 10.6a1 1 0 0 1 1 1v4a1 1 0 0 1-2 0v-4a1 1 0 0 1 1-1z"/><path d="M7.9 4.3l1.2 1.7M16.1 4.3l-1.2 1.7" stroke="currentColor" stroke-width="1"/><circle cx="9.4" cy="7.5" r=".7" fill="var(--surface)" stroke="none"/><circle cx="14.6" cy="7.5" r=".7" fill="var(--surface)" stroke="none"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>',
  plusSq: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
  install: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 8v7M9 12.5l3 3 3-3"/></svg>',
  monitor: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/><path d="M12 7v5M9.5 9.5 12 12l2.5-2.5"/></svg>',
  dotsH: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
  windows: '<svg viewBox="0 0 24 24" class="os-logo" aria-hidden="true"><path fill="currentColor" stroke="none" d="M3 5.2l7.4-1v7.2H3zM11.4 4l9.6-1.4v8.8h-9.6zM3 12.6h7.4v7.2l-7.4-1zM11.4 12.6H21v8.8L11.4 20z"/></svg>',
};
OS_ICONS.dotsV = OS_ICONS.dots;
OS_ICONS.lines = '<svg viewBox="0 0 24 24"><path d="M5 7.5h14M5 12h14M5 16.5h14"/></svg>';
OS_ICONS.more = '<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>';
const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const iosOtherBrowser = isIOS && /CriOS|FxiOS|EdgiOS/.test(ua);
// Versie van Safari. Niet het nummer van iOS in de user agent: dat staat sinds iOS 26 stil. 0 = niet te zien (bijv. een andere app of een ander toestel)
const safariVersion = isIOS && !iosOtherBrowser ? +(/Version\/(\d+)/.exec(ua)?.[1] || 0) : 0;
const isIPad = isIOS && !/iPhone|iPod/.test(ua);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// Chrome op Android: eigen installatievenster (bewaren tot iemand op de knop tikt)
let installPrompt = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installPrompt = e;
  document.querySelectorAll('.install-now').forEach(b => { b.hidden = false; });
});
addEventListener('appinstalled', () => { document.querySelectorAll('.install-card').forEach(c => c.remove()); });
// De stappen om Ricetta op het beginscherm te zetten (inlogscherm, rondleiding en Instellingen). De deelknop zit per Safari ergens anders:
// tot en met 18 onderin, in 26 achter ⋯ rechts van de adresbalk, vanaf 27 achter ≡ links ervan, op de iPad altijd rechtsboven.
// Wie de tabbladen anders heeft ingesteld, ziet Deel ook in 26 en 27 meteen staan. key(naam) geeft het icoon in de opmaak van dat scherm.
function iosInstallSteps(key) {
  const k = key('share'), old = safariVersion > 0 && safariVersion < 26;
  const seen = ` ${tt('Zie je {k} al staan? Tik daar dan meteen op.', { k })}`;
  const share = iosOtherBrowser ? tt('Tik rechtsboven op {k} <b>Deel</b>', { k })
    : isIPad ? tt('Tik in Safari rechtsboven op {k} <b>Deel</b>', { k })
    : old ? tt('Tik in Safari onderin op {k} <b>Deel</b>', { k })
    : safariVersion === 26 ? tt('Tik in Safari rechts naast de adresbalk op {m} en dan op {k} <b>Deel</b>.', { m: key('dotsH'), k }) + seen
    : safariVersion ? tt('Tik in Safari links naast de adresbalk op {m} en dan op {k} <b>Deel</b>.', { m: key('lines'), k }) + seen
    : tt('Tik in Safari naast de adresbalk op {m} of {d} en dan op {k} <b>Deel</b>.', { m: key('lines'), d: key('dotsH'), k }) + seen;
  return [share,
    old ? tt('Scroll omlaag en kies {k} <b>Zet op beginscherm</b>', { k: key('plusSq') })
      : tt('Kies {k} <b>Zet op beginscherm</b>. Niet te zien? Tik op {m} <b>Meer</b> of scroll omlaag.', { k: key('plusSq'), m: key('more') }),
    old || iosOtherBrowser ? tt('Tik rechtsboven op <b>Voeg toe</b>') : tt('Laat <b>Open als webapp</b> aan staan en tik op <b>Voeg toe</b>')];
}
const INSTALL_OPEN = 'ricetta-install-open';   // in- of uitgeklapt (onthouden)

const isMac = !isIOS && /Mac/.test(ua + ' ' + (navigator.platform || ''));
const isDesktop = !isIOS && !isAndroid;
const isSafariDesktop = isMac && /Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
function installCardHtml() {
  if (isStandalone()) return '';
  let open = true;
  try { open = localStorage.getItem(INSTALL_OPEN) !== '0'; } catch { /* */ }
  const os = isAndroid ? 'android' : isIOS ? 'ios' : isMac ? 'mac' : 'win';
  return `<details class="install-card${isDesktop ? ' install-desktop' : ''}" id="installCard" data-os="${os}"${open ? ' open' : ''}></details>`;
}
function bindInstallCard() {
  const card = $('#installCard');
  if (!card) return;
  const key = s => `<span class="key" aria-hidden="true">${OS_ICONS[s]}</span>`;
  const tab = (id, icon, label) => `<button type="button" role="tab" data-os="${id}" class="${card.dataset.os === id ? 'on' : ''}" aria-selected="${card.dataset.os === id}">${OS_ICONS[icon]}${label}</button>`;
  const installBtn = label => `<button type="button" class="btn install-now"${installPrompt ? '' : ' hidden'}>${OS_ICONS[isDesktop ? 'monitor' : 'install']} ${label}</button>`;
  const draw = () => {
    const os = card.dataset.os;
    const desktop = os === 'win' || os === 'mac';
    const where = os === 'ios' ? 'beginscherm' : os === 'android' ? 'startscherm' : '';
    const chromeSteps = `<ol class="install-steps">
          <li><span>${tt('Klik rechts in de adresbalk op {k} <b>Installeren</b>', { k: key('monitor') })}</span></li>
          <li><span>${tt('Klik in het venster dat verschijnt op <b>Installeren</b>')}</span></li>
        </ol>
        <p class="why install-more">${tt('Geen icoon in de adresbalk? Open het menu {k} en kies <b>Opslaan en delen → Ricetta installeren</b> (Chrome)', { k: key(os === 'mac' ? 'dotsV' : 'dotsH') })}${os === 'win' ? tt(' of <b>Apps → Deze site als app installeren</b> (Edge)') : ''}.</p>`;
    let body;
    if (os === 'ios') body = `<ol class="install-steps">
          ${iosInstallSteps(key).map(s => `<li><span>${s}</span></li>`).join('')}
        </ol>`;
    else if (os === 'android') body = `${installBtn(tt('Ricetta installeren'))}
        <p class="why install-or">${installPrompt ? tt('Of zelf in Chrome:') : tt('In Chrome:')}</p>
        <ol class="install-steps">
          <li><span>Tik rechtsboven op ${key('dots')} <b>Menu</b></span></li>
          <li><span>${tt('Kies {k} <b>App installeren</b> of <b>Toevoegen aan startscherm</b>', { k: key('install') })}</span></li>
        </ol>`;
    else if (os === 'win') body = `${installBtn(tt('Ricetta installeren'))}
        <p class="why install-or">${installPrompt ? tt('Of zelf in Chrome of Edge:') : tt('In Chrome of Edge:')}</p>${chromeSteps}
        <div class="addr" aria-hidden="true"><span>${esc(location.host || 'ricetta-app.nl')}</span>${key('monitor')}</div>
        <p class="addr-note">${tt('↑ zo ziet het icoon in de adresbalk eruit')}</p>`;
    else body = `${installBtn(tt('Ricetta installeren'))}
        <p class="why install-or">In Safari${isSafariDesktop ? '' : ' (vanaf macOS Sonoma)'}:</p>
        <ol class="install-steps">
          <li><span>${tt('Kies in de menubalk <b>Archief → Voeg toe aan Dock</b>')}</span></li>
          <li><span>${tt('Klik op <b>Voeg toe</b>')}</span></li>
        </ol>
        <p class="why install-or">${tt('In Chrome:')}</p>${chromeSteps}`;
    card.innerHTML = `
      <summary><span class="install-ic" aria-hidden="true">${desktop ? ICONS.download || ICONS.phone : ICONS.phone}</span><h3>${desktop ? tt('Installeer Ricetta op je computer') : tt('Op je {w} zetten', { w: tt(where) })}</h3><span class="fold-chevron" aria-hidden="true">${ICONS.chevron}</span></summary>
      <div class="install-body">
      <div class="install-head"><div class="os-tabs" role="tablist">
        ${desktop ? tab('win', 'windows', 'Windows') + tab('mac', 'apple', 'Mac') : tab('ios', 'apple', 'iPhone') + tab('android', 'android', 'Android')}
      </div></div>
      <p class="why"><strong>${desktop ? tt('Ricetta werkt het beste als je hem installeert:') : tt('Ricetta werkt het beste als je hem op je {w} installeert:', { w: tt(where) })}</strong> ${desktop
        ? tt('dan staat hij {w} en opent hij in een eigen venster, net als een gewoon programma. Ook zonder internet.', { w: os === 'mac' ? tt('in je Dock en Launchpad') : tt('in je Startmenu en op je taakbalk') })
        : tt('dan open je hem als een gewone app, schermvullend en ook zonder internet.')}</p>
      ${body}
      </div>`;
    card.querySelectorAll('[data-os]').forEach(b => b.onclick = () => { card.dataset.os = b.dataset.os; draw(); });
    const now = card.querySelector('.install-now');
    if (now) now.onclick = async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => null);
      installPrompt = null;
      if (choice && choice.outcome === 'accepted') card.remove(); else draw();
    };
  };
  draw();
  card.addEventListener('toggle', () => { try { localStorage.setItem(INSTALL_OPEN, card.open ? '1' : '0'); } catch { /* */ } });
}

function renderWelcome() {
  document.body.dataset.page = 'welcome';
  bareHeader();
  view.innerHTML = `
    <section class="acc-welcome${isDesktop ? ' acc-split' : ''}">
      <h1 class="welcome-logo">Ricetta</h1>
      <div class="acc-new">
        <p class="acc-new-kick">${tt('Nieuw bij Ricetta?')} <span class="acc-free">${tt('Gratis')}</span></p>
        <p class="acc-new-text">${tt('Al je recepten op één plek, menu\'s samenstellen en de boodschappen met één tik op je lijst. Een account is helemaal gratis, zonder advertenties, en in een minuut klaar.')}</p>
        <button class="btn" id="requestBtnTop">${tt('Gratis account aanmaken')}</button>
      </div>
      ${installCardHtml()}
      <div class="login-col">
      <p class="acc-have">${tt('Heb je al een account?')}</p>
      <h2 class="login-title">${tt('Inloggen')}</h2>
      <p class="acc-lead">${tt('Log in om je eigen receptenverzameling te openen.')}</p>
      ${Sync.loginFormHtml()}
      <div class="acc-request">
        <p>${tt('Nog geen account? Aanmaken is gratis.')}</p>
        <button class="btn ghost" id="requestBtn">${tt('Gratis account aanmaken')}</button>
      </div>
      <p class="acc-note"><button class="link" id="tryBtn">${tt('Eerst zonder account proberen')}</button></p>
      <p class="acc-note">${tt('<a class="link" href="/over/?app=1">Meer over Ricetta</a>')}</p>
      <p class="acc-note pv-link"><button type="button" class="link" data-privacy>Privacy</button></p>
      </div>
    </section>`;
  Sync.bindLoginForm($('#syncForm'), user => Sync.onSignIn(user));
  $('#requestBtn').onclick = () => openSignupSheet();
  $('#requestBtnTop').onclick = () => openSignupSheet();
  $('#tryBtn').onclick = () => { setTryMode(true); route(); };
  bindInstallCard();
}

// Na een tijdelijk wachtwoord van de beheerder: zelf een wachtwoord kiezen
function renderSetPassword() {
  document.body.dataset.page = 'welcome';
  bareHeader();
  const name = Sync.status().user?.name || '';
  view.innerHTML = `
    <section class="acc-welcome">
      ${flagHtml(tt('Welkom'))}
      <p class="acc-lead">${tt('Hoi {n}! Kies een eigen wachtwoord, dan kun je beginnen.', { n: esc(name) })}</p>
      <form class="acc-form" id="setPwForm" autocomplete="on">
        <input type="text" name="username" value="${esc(name)}" autocomplete="username" hidden>
        <label>${tt('Nieuw wachtwoord')}<input type="password" name="pw" autocomplete="new-password" minlength="8" required></label>
        <label>${tt('Nog een keer')}<input type="password" name="pw2" autocomplete="new-password" minlength="8" required></label>
        <button class="btn" type="submit">${tt('Opslaan en beginnen')}</button>
        <p class="sync-msg" id="pwMsg" hidden></p>
      </form>
      <p class="acc-note">${tt('Minstens 8 tekens.<br>')}<button class="link" id="outBtn">${tt('Uitloggen')}</button></p>
    </section>`;
  const form = $('#setPwForm'), msg = $('#pwMsg');
  form.onsubmit = async e => {
    e.preventDefault();
    const pw = form.pw.value, pw2 = form.pw2.value;
    msg.hidden = false;
    if (pw.length < 8) { msg.textContent = tt('Kies minstens 8 tekens.'); return; }
    if (pw !== pw2) { msg.textContent = tt('De twee wachtwoorden zijn niet hetzelfde.'); return; }
    const btn = form.querySelector('button'); btn.disabled = true; msg.textContent = tt('Opslaan…');
    try { await Sync.changePassword(null, pw); toast(tt('Je wachtwoord is opgeslagen')); route(); }
    catch (err) { msg.textContent = err.message; btn.disabled = false; }
  };
  $('#outBtn').onclick = async () => { await Sync.signOut({ force: true }); afterSignOut(); };
}

// Eenvoudig venster van onderen (zelfde stijl als de andere vensters)
/* Wijzigingsregister: één item per tiende versie (1.1, 1.2 …); kleine aanpassingen (honderdsten) krijgen geen eigen item. Nieuwste bovenaan. 'news' = melding bij het openen tot en met die datum (één keer per gebruiker). */
const CHANGELOG = [
  { v: '1.95.0', date: '1 januari 2027', sections: [{ items: [
    'Je recepten deel je nu standaard met je hele <b>keukenbrigade</b>, ook met wie er later bij komt. Notities bij een recept gaan mee.',
    'Een recept liever voor jezelf? Tik bij het recept op <b>Brigade</b>, dan staat het op <b>Privé</b>. Helemaal niet delen kan bij Instellingen → Toevoegen & delen.',
  ] }] },
  { v: '1.94.0', date: '1 januari 2027', sections: [{ items: [
    'Alles van je keukenbrigade staat nu op het tabblad <b>Brigade</b>: wie erbij hoort, wat ze met je delen, uitnodigen en weghalen.',
  ] }] },
  { v: '1.93.0', date: '1 januari 2027', sections: [{ items: [
    'Het tabblad Gedeeld heet nu <b>Brigade</b>. Je nodigt er ook meteen iemand uit voor je keukenbrigade.',
  ] }] },
  { v: '1.92.0', date: '1 januari 2027', sections: [{ items: [
    'Nieuw: je <b>keukenbrigade</b>, het team met wie jij kookt. Nodig iemand uit met een link, een code of een e-mailadres. Zegt de ander ja, dan kunnen jullie elkaar recepten sturen en samen plannen. Je vindt het bij Instellingen → Toevoegen & delen.',
    'Wie je al kende in Ricetta, hoort vanzelf bij je brigade. Een link of code werkt voortaan voor één persoon.',
    'Je kiest zelf of je bij een nieuwe uitnodiging een mail krijgt, een melding op je toestel, allebei of niets.',
    'Haal je iemand uit je brigade met wie je nog samen plant of een boodschappenlijst deelt, dan kies je of je daar ook mee stopt.',
  ] }] },
  { v: '1.91.0', date: '31 december 2026', sections: [{ items: [
    'Samen plannen (proef): plan met meer mensen samen (hooguit 6), haal een verwijderde week of verwijderd diner tot 30 dagen later terug, en kies ook recepten van anderen die in jullie weken of diners staan.',
  ] }] },
  { v: '1.90.0', date: '31 december 2026', sections: [{ items: [
    'Samen plannen (proef): ook diners maak je nu samen. Een nieuw diner staat vanzelf bij allebei, of je houdt het voor jezelf met de schakelaar bij <b>Menu aanpassen</b>.',
  ] }] },
  { v: '1.89.0', date: '31 december 2026', sections: [{ items: [
    'Samen plannen (proef): vraagt iemand je om samen te plannen, dan maken jullie de weekplanning voortaan samen. Een nieuwe week staat vanzelf bij allebei, je kunt allebei alles veranderen, en er is een gezamenlijke boodschappenlijst.',
    'Je weken van daarvoor blijven van jou alleen, en een nieuwe week kun je ook voor jezelf houden. Een losse kopie van je week sturen kan nog steeds.',
  ] }] },
  { v: '1.88.0', date: '31 december 2026', sections: [{ items: [
    'Stuur je weekplanning naar iemand in Ricetta: tik bij je week op delen en kies een naam. De ander krijgt een eigen kopie, met de recepten erbij.',
    'Nieuwe rode knoppen: <b>Voeg toe aan dag</b> onderin als je gerechten kiest, en <b>Bewaar</b> bij de week om terug te gaan naar je menu’s.',
    'In de balk met gerechten boven een recept zie je nu altijd een stukje van het volgende gerecht.',
  ] }] },
  { v: '1.87.0', date: '31 december 2026', sections: [{ items: [
    'Nieuw: een weekplanning. Tik bij Menu’s op de plusknop, kies <b>Weekplanning</b> en kies per dag een of meer gerechten en het aantal porties. Je aantal porties wordt onthouden voor je volgende week.',
    'Eet je iets zonder recept, zoals pizza? Voeg dan alleen een naam en een foto toe. Je kunt het elke week opnieuw kiezen.',
    'Draai je iPhone om de dagen naast elkaar te zien. Houd een dag of gerecht even vast om te slepen. Wat niet meer past, zet je in het vakje <b>Later</b>.',
    'Alle boodschappen van de week zet je in één keer op je lijst. Je kiest zelf voor welke dagen.',
    'Bovenaan Menu’s zie je wat je vandaag eet, met een knop om meteen te koken.',
    'Deel je week via WhatsApp, als foto of als pdf, met of zonder alle recepten.',
    'Weinig inspiratie? Kopieer een eerdere week, of tik op <b>Vul lege dagen</b> voor een voorstel uit je eigen hoofdgerechten.',
    'Je diners en weken staan in één lijst, met een filter. Kerst, Pasen en Etentje kies je voortaan in het menu zelf.',
  ] }] },
  { v: '1.86.0', date: '30 december 2026', sections: [{ items: [
    'Recept toevoegen ziet er nu uit als het deelmenu: bovenaan plak je een link, daaronder staan knoppen voor een screenshot, geplakte tekst en zelf invullen. Je sluit het menu ook door het omlaag te trekken.',
  ] }] },
  { v: '1.85.0', date: '30 december 2026', sections: [{ items: [
    'Nieuw: plak bij Recept toevoegen een link van een video op Instagram of TikTok. Staat het recept in de tekst onder de video, dan zet Ricetta de ingrediënten en de bereiding op hun plek, met de foto en de link erbij.',
    'Staat er geen recept onder, dan zegt Ricetta dat. Je kunt de video dan toch bewaren met de naam, de foto en de link.',
    'Ook een geplakte tekst zonder nette kopjes, met hashtags en emoji’s, wordt nu veel beter gelezen.',
  ] }] },
  { v: '1.84.0', date: '30 december 2026', sections: [{ items: [
    'Nieuw deelmenu bij een recept: bovenaan een rij met de mensen die je kent in Ricetta, daaronder knoppen voor WhatsApp, Mail, link kopiëren en pdf. <b>Meer</b> opent het deelmenu van je toestel.',
  ] }] },
  { v: '1.82.0', date: '30 december 2026', sections: [{ items: [
    'Bij delen zie je alleen nog mensen die je kent, en niet meer iedereen met een account. Je eigen naam staat dus ook niet meer bij onbekenden in de lijst. Deel je met iedereen in Ricetta? Dan blijft je naam bij je recepten staan. Dat verander je bij Instellingen → Toevoegen & delen.',
    'Nieuw: nodig iemand uit met een link of een code. Tik bij delen op <b>Iemand uitnodigen</b>, of ga naar Instellingen → Toevoegen & delen. Met wie je al eens iets deelde, blijf je verbonden.',
  ] }] },
  { v: '1.81.0', date: '29 december 2026', sections: [{ items: [
    'Nieuw: deel je een recept via WhatsApp, dan staan de foto en de naam van het gerecht onder de link.',
    'Nieuwe accounts delen hun recepten standaard met niemand. Bij de rondleiding kies je zelf of je wilt delen, en met wie.',
    'Beheer → Gebruik laat ook zien via welk kanaal nieuwe mensen komen, zoals Google of Instagram. Anoniem geteld, alleen de naam van het kanaal. De privacyverklaring is bijgewerkt.',
  ] }] },
  { v: '1.80.0', date: '27 december 2026', sections: [{ items: [
    'Beheer → Gebruik laat ook zien hoeveel eigen recepten er staan op toestellen zonder account. Anoniem geteld en alleen in groepjes: geen, 1 tot 5, of meer dan 5. Welke recepten het zijn, gaat nooit mee. De privacyverklaring is bijgewerkt.',
  ] }] },
  { v: '1.79.0', date: '25 december 2026', sections: [{ items: [
    'Nieuw: zie bovenin een menu hoe ver je bent. Op de foto van elk recept staat in een rood bolletje hoeveel ingrediënten je nog moet afvinken. Alles afgevinkt? Dan zie je één groen vinkje, en twee als je in de kookstand alle stappen hebt doorlopen. Ricetta onthoudt per menu ook bij welke stap je was.',
  ] }] },
  { v: '1.78.0', date: '25 december 2026', sections: [{ items: [
    'Nieuw: vink je ingrediënten af bij een recept in een menu, dan onthoudt Ricetta dat. Open je het menu later weer, dan staan de vinkjes er op dit toestel nog. Tik nog een keer om een vinkje weg te halen.',
  ] }] },
  { v: '1.77.0', date: '20 december 2026', sections: [{ items: [
    'Nieuw: een rustigere boodschappenlijst. Tik op een aantal om het aan te passen met plus en min. Verwijderen doe je nu door een boodschap naar links te vegen.',
  ] }] },
  { v: '1.76.0', date: '20 december 2026', sections: [{ items: [
    'Nieuw: zet je boodschappen in je eigen volgorde. Blijf even op een boodschap drukken en sleep hem naar een andere plek. Laat je hem los op een andere boodschap, dan worden ze samen één boodschap en tellen de hoeveelheden op. Per ongeluk? Tik in de melding op <b>Ongedaan maken</b>.',
  ] }] },
  { v: '1.75.0', date: '19 december 2026', sections: [{ items: [
    'Nieuw: deel de menukaart van een menu als afbeelding, bijvoorbeeld in WhatsApp. Tik in een menu op de deelknop en kies <b>Menukaart als afbeelding</b>. Een afbeelding met naam komt nu ook als één boodschap op je lijst.',
  ] }] },
  { v: '1.74.0', date: '19 december 2026', sections: [{ items: [
    'Nieuw: in een menu kun je nu ook iets zonder recept zetten, zoals een kaasplank of gekocht ijs. Kies bij een gang <b>Afbeelding met naam</b>, kies een foto en typ een naam. Het staat in het menu en op de menukaart.',
  ] }] },
  { v: '1.73.0', date: '16 december 2026', sections: [{ items: [
    'Nieuw: benodigdheden. Zet <code>@</code> voor een regel bij de ingrediënten (<code>@ vergiet</code>) of voor een woord in de bereiding (<code>@mandoline</code>). Ze komen onder een eigen kopje onder de ingrediënten en niet op je boodschappenlijst.',
  ] }] },
  { v: '1.72.0', date: '16 december 2026', sections: [{ items: [
    'Beter: een recept uit een tijdschrift inlezen werkt nu ook met twee kolommen naast elkaar. Benodigdheden en de tip onderaan komen in je notities.',
  ] }] },
  { v: '1.71.0', date: '13 december 2026', sections: [{ items: [
    'Nieuw: de tabbalk onderin op de iPhone zweeft nu als een doorschijnende pil boven je recepten. Het tabblad waar je bent krijgt een turquoise pilletje.',
  ] }] },
  { v: '1.70.0', date: '13 december 2026', sections: [{ items: [
    'Nieuw: vink je de laatste boodschap op je lijst af, dan springen je producten in een mand die met een hupje wegrolt, en krijg je een stempel. Bravo!',
  ] }] },
  { v: '1.69.0', date: '13 december 2026', sections: [{ items: [
    'Nieuw: scan de streepjescode van een product bij Boodschappen. Tik op het streepjescode-icoon in het invoerveld en houd het product voor de camera. De naam en een plaatje van het product komen op je lijst; scan je hetzelfde product nog eens, dan telt Ricetta het op. De productgegevens komen uit Open Food Facts; alleen de streepjescode gaat daarheen.',
  ] }] },
  { v: '1.68.0', date: '12 december 2026', sections: [{ items: [
    'Nieuw: er zit ergens in Ricetta een kleine verrassing verstopt. Kun je hem vinden? Tip: kijk eens goed naar het logo.',
  ] }] },
  { v: '1.67.0', date: '12 december 2026', sections: [{ items: [
    'Nieuw: meerdere boodschappenlijstjes. Tik bij Boodschappen op het lijstjes-icoon in de bovenbalk om een lijstje te maken, te wisselen of een naam te geven, of veeg over de lijst. Het lijstje met de ster is het standaardlijstje; bij het toevoegen vanuit een recept of menu kies je zelf op welk lijstje het komt.',
  ] }] },
  { v: '1.66.0', date: '11 december 2026', sections: [{ items: [
    'Nieuw: voedingswaarde per portie. Zet het aan bij Instellingen → Boodschappen & koken. Bij elk recept zie je dan calorieën, eiwit, koolhydraten, vet, suikers en zout, berekend met de Nederlandse voedingsmiddelentabel (NEVO) van het RIVM. Onder "Bekijk" kies je zelf een ander product als een ingrediënt niet goed herkend is.',
  ] }] },
  { v: '1.65.0', date: '11 december 2026', sections: [{ items: [
    'Nieuw: recept aanpassen met AI. Tik bij een recept op het sterretje, kies wat je anders wilt (bijvoorbeeld vegetarisch of sneller) en vraag het gratis aan Claude of een andere AI. Je ziet eerst een voorstel en bewaart het als nieuw recept of in plaats van het origineel.',
  ] }] },
  { v: '1.64.0', date: '11 december 2026', sections: [{ items: [
    'Extra beveiliging: de app voert alleen nog eigen code uit, ook als er iets vreemds in een gedeeld recept staat.',
  ] }] },
  { v: '1.63.0', date: '6 december 2026', sections: [{ items: [
    'Op de iPhone staat bij de sortering Verrassend bovenaan een uitgelicht recept, in een gouden lijst.',
    'Op het overzicht met de sortering Verrassend: omlaag trekken en loslaten geeft een nieuwe volgorde.',
  ] }] },
  { v: '1.62.0', date: '6 december 2026', sections: [{ items: [
    'Nieuwe laadanimatie: het pannetje gaat open en er komt stoom uit.',
  ] }] },
  { v: '1.61.0', date: '6 december 2026', sections: [{ items: [
    'Rustiger recept: hartje en delen staan bovenin de foto, de kookstand start je met de ronde knop rechtsonder.',
  ] }] },
  { v: '1.60.0', date: '6 december 2026', sections: [{ items: [
    'Ricetta in het Engels: de app kiest vanzelf de taal van je browser (Nederlands bij een Nederlandse browser, anders Engels). Wisselen kan bij Instellingen → App → Taal.',
    'In het Engels begrijpt Ricetta ook Engelse ingrediënten: cups, tablespoons, ounces en meer, en de boodschappenlijst voegt ze samen en zet ze op de juiste afdeling.',
    'Mails (zoals je code en de welkomstmail) en meldingen krijg je in de taal van de app.',
    'Het startkookboek heeft een Nederlandse en een Engelse versie; nieuwe gebruikers krijgen die in hun eigen taal.',
    'De pagina Over Ricetta is er nu ook in het Engels.',
  ] }] },
  { v: '1.59.0', date: '6 december 2026', sections: [{ items: [
    'Nieuwe rondleiding voor nieuwe accounts: in Safari begint die met Ricetta op je beginscherm zetten, daarna gaat de rondleiding in de app verder.',
    'Kies je bij delen Alleen bepaalde mensen, dan kies je die mensen meteen in de rondleiding.',
    'Kookwekker in de rondleiding: kies In Ricetta (met een melding als Ricetta dicht is) of de Klok-app. Bij de Klok-app krijg je meteen de uitleg om de opdracht in te stellen, met een testknop.',
    'Overslaan slaat alleen die stap over; de rondleiding gaat door.',
  ] }] },
  { v: '1.58.0', date: '5 december 2026', sections: [{ items: [
    'Je recepten sorteren: tik op het pijltjes-icoon naast het filtericoon en kies Verrassend, Naam, Datum toegevoegd of Meest bekeken. Tik nog eens op dezelfde keuze om de volgorde om te draaien (bijvoorbeeld Z tot A of oudste eerst). Op de iPhone staat het standaard op A tot Z, op de iPad en computer op Verrassend.',
    'Meest bekeken telt hoe vaak je een recept opent, op al je toestellen samen.',
  ] }] },
  { v: '1.57.0', date: '5 december 2026', sections: [{ items: [
    'Nieuw account aanmaken: je kiest meteen je eigen wachtwoord en bevestigt je e-mailadres met een code van 6 cijfers uit de mail (of met de knop in de mail). Geen tijdelijk wachtwoord meer.',
    'Inloggen doe je voortaan met je e-mailadres. Inloggen met je naam werkt nog voor bestaande accounts.',
    'Een ander e-mailadres instellen gaat ook met een code, zodat het adres altijd klopt.',
    'De rondleiding voor nieuwe gebruikers in een logischere volgorde: eerst je kookboek (met het startkookboek), dan delen, de kookwekker met melding, en tot slot op je beginscherm zetten.',
  ] }] },
  { v: '1.56.0', date: '5 december 2026', sections: [{ items: [
    'Een lijstje plakken bij de boodschappen: kopieer een lijstje uit Notities, WhatsApp of een mail en plak het in het invoerveld. Elke regel wordt een eigen boodschap; streepjes, bolletjes, vinkjes en nummers vooraan vallen weg. Een lijstje op één regel met komma’s (melk, eieren, brood) werkt ook.',
    'Instellingen opnieuw ingedeeld: Account & back-up, Boodschappen & koken, Toevoegen & delen, Meldingen en App. Idee insturen of fout melden staat nu op het hoofdscherm.',
  ] }] },
  { v: '1.55.0', date: '5 december 2026', sections: [{ items: [
    'De wekker als melding: ook als Ricetta dicht is of je scherm op slot staat, krijg je een melding als de wekker afloopt. Zet het aan bij Instellingen → Recepten & koken → Melding als de wekker afgaat.',
  ] }] },
  { v: '1.54.0', date: '5 december 2026', sections: [{ items: [
    'Meldingen bij nieuwe boodschappen: komen er boodschappen bij op een ander toestel, dan krijg je een melding en klopt het bolletje op het app-icoon meteen, ook als Ricetta dicht is. Zet het aan bij Instellingen → Recepten & koken.',
  ] }] },
  { v: '1.53.0', date: '4 december 2026', sections: [{ items: [
    'Kookplanning met je eigen AI: tik bij een menu op het klembord-icoon. Ricetta zet het menu en alle recepten (voor het aantal personen van het menu) in één prompt. Plak die in ChatGPT, Claude of Gemini en je krijgt een planning terug: wat je de dagen vooraf al kunt doen en een tijdschema voor de dag zelf. Ricetta stuurt zelf niets naar een AI.',
  ] }] },
  { v: '1.52.0', date: '4 december 2026', sections: [{ items: [
    'Rood bolletje op het app-icoon met het aantal boodschappen dat nog op je lijst staat. Zet het aan bij Instellingen → Recepten & koken. Op iPhone en iPad vraagt Ricetta daarvoor eenmalig toestemming voor meldingen; de app moet op je beginscherm staan.',
  ] }] },
  { v: '1.51.0', date: '4 december 2026', sections: [{ items: [
    'Recept van een screenshot: maak een of meer screenshots van een recept (bijvoorbeeld van Allerhande) en kies of plak ze bij Recept toevoegen. Ricetta leest de tekst en maakt er een recept van. Dat gebeurt op je eigen toestel, zonder AI-dienst.',
  ] }] },
  { v: '1.50.0', date: '4 december 2026', sections: [{ items: [
    'Recepttekst plakken werkt nu ook met een hele webpagina, zoals een recept van Allerhande: menu, reclame en knoppen worden eruit gehaald, en personen, tijd, ingrediënten en stappen komen op de goede plek.',
    'Een foto uit het klembord plakken bij een recept: tik in het bewerkscherm op Plak bij de foto, of plak met het toetsenbord.',
  ] }] },
  { v: '1.47.0', date: '2 december 2026', sections: [{ items: [
    'Tik twee keer snel ergens in een recept om de kookstand aan te zetten.',
  ] }] },
  { v: '1.46.0', date: '2 december 2026', sections: [{ items: [
    'Trek een recept bovenaan omlaag en laat los om terug te gaan: naar je overzicht, of terug naar het menu waar je vandaan kwam. Dat werkt ook in het kookboek van iemand anders.',
  ] }] },
  { v: '1.45.0', date: '2 december 2026', sections: [{ items: [
    'iPhone: bij naar beneden scrollen schuift de bovenbalk weg, zodat je meer van je recepten en boodschappen ziet. Scrol een stukje terug en hij is er weer.',
    'Filters en klantkaarten schuiven mee met scrollen, zolang hun knop in de bovenbalk aan staat. Bij de boodschappen klap je de klantkaarten open en dicht door bovenaan omlaag te trekken.',
    'De ronde plusknoppen bij Recepten, Menu’s en Boodschappen zijn even groot en staan op dezelfde plek. Het invoerveld van de boodschappen blijft altijd in beeld.',
    'Nieuw: een infopagina over Ricetta om met anderen te delen, via Instellingen → App → Over Ricetta.',
  ] }] },
  { v: '1.44.0', date: '2 december 2026', sections: [{ items: [
    'Veeg over het scherm naar het volgende of vorige recept, ook binnen een menu. In de kookstand veeg je eerst van ingrediënten naar bereiding en daarna door naar het volgende recept.',
    'Ricetta onthoudt per recept hoeveel porties je kiest. Vanuit een menu krijg je het aantal personen van het menu.',
    'Een menu als één pdf: de menukaart met daarachter alle volledige recepten.',
    'iPhone: de tabbalk verdwijnt bij het scrollen, het invoerveld van de boodschappen staat onderaan met de microfoon erin en een lopende kookwekker staat bovenin.',
    'Het tabblad Recepten brengt je eerst terug naar het recept dat je open had.',
  ] }] },
  { v: '1.42.0', date: '29 november 2026', sections: [{ items: [
    'Bepaal zelf de volgorde van de afdelingen in jouw supermarkt: Instellingen → Recepten & koken → Supermarktroute.',
  ] }] },
  { v: '1.41.0', date: '29 november 2026', sections: [{ items: [
    'Sorteer je boodschappenlijst op de route door de supermarkt, per afdeling. Zet het aan of uit met de routeknop bij de boodschappen.',
  ] }] },
  { v: '1.40.0', date: '29 november 2026', sections: [{ items: [
    'Kom je via een menu bij een recept, dan veeg je bovenin snel naar de andere recepten van dat menu. Handig als je meerdere gerechten tegelijk kookt, ook in de kookstand.',
    'Spreek je boodschappen in met de microfoon naast het deel-icoon.',
  ] }] },
  { v: '1.38.0', date: '29 november 2026', sections: [{ items: [
    'In de bereiding zijn de ingrediënten gemarkeerd. Tik erop en je ziet meteen hoeveel je nodig hebt.',
  ] }] },
  { v: '1.37.0', date: '29 november 2026', sections: [{ items: [
    'Een nieuw app-icoon met de vork en de R. Zie je nog het oude? Haal Ricetta van je beginscherm en zet hem er opnieuw op.',
  ] }] },
  { v: '1.36.0', date: '29 november 2026', sections: [{ items: [
    'Na de eerste keer inloggen helpt een korte rondleiding je op weg: delen, kookwekker en de app op je beginscherm.',
    'Nieuwe accounts delen hun recepten standaard met iedereen in Ricetta. Dat pas je aan bij Instellingen → Delen.',
  ] }] },
  { v: '1.35.0', date: '29 november 2026', sections: [{ items: [
    'Een account maak je nu meteen zelf aan: je krijgt direct een mail met je inloggegevens, in een nieuw ontwerp.',
  ] }] },
  { v: '1.33.0', date: '28 november 2026', sections: [{ items: [
    'Wachtwoord vergeten? Vraag op het inlogscherm een mail aan met een link om zelf een nieuw wachtwoord te kiezen.',
  ] }] },
  { v: '1.32.0', date: '28 november 2026', sections: [{ items: [
    'Beheer → Gebruik: zie hoeveel toestellen Ricetta gebruiken, met en zonder account. Anoniem geteld, zonder namen of IP-adressen.',
  ] }] },
  { v: '1.31.0', date: '28 november 2026', sections: [{ items: [
    'Privacyverklaring: lees welke gegevens Ricetta bewaart en waarom, bij Instellingen → App → Privacy.',
  ] }] },
  { v: '1.30.0', date: '28 november 2026', sections: [{ items: [
    'Startkookboek: de beheerder kiest in Beheer welke recepten nieuwe gebruikers in één keer kunnen overnemen. Alleen die recepten worden voorgesteld bij een leeg receptenboek.',
  ] }] },
  { v: '1.29.0', date: '28 november 2026', sections: [{ items: [
    'Nog geen recepten? Dan zie je het kookboek van de beheerder, om te bekijken of in één keer helemaal over te nemen.',
  ] }] },
  { v: '1.28.0', date: '28 november 2026', sections: [{ items: [
    'Menu aanpassen op iPad en laptop: links staan al je gerechten. Sleep ze naar de juiste gang, of versleep een gerecht naar een andere gang.',
  ] }] },
  { v: '1.27.0', date: '28 november 2026', sections: [{ items: [
    'Menu\'s en Gedeeld hebben nu ook op de iPhone dezelfde stijl als op de laptop.',
    'Nieuw in het accountmenu: Ricetta aanbevelen. Stuur iemand met één tik een berichtje over de app.',
  ] }] },
  { v: '1.26.0', date: '28 november 2026', sections: [{ items: [
    'Gedeeld op iPad en laptop: links een strook met alle kookboeken, rechts het gekozen kookboek als magazine.',
    'Klantkaarten hebben een nieuw icoon: een portemonnee met pasje.',
  ] }] },
  { v: '1.25.0', date: '28 november 2026', sections: [{ items: [
    'Menu\'s op iPad en laptop: links een strook met al je menu\'s, rechts alle gerechten van het gekozen menu per gang. Met het mandje zet je de boodschappen van het hele menu op je lijst.',
  ] }] },
  { v: '1.24.0', date: '28 november 2026', sections: [{ items: [
    'Het tandwieltje is een rondje met je eerste letter geworden. Tik erop en je ziet je accountgegevens, met een link naar de instellingen en een knop om uit te loggen.',
    'De plusknop rechtsonder heeft een pannetje bij je recepten en een stolp bij Menu\'s, waarmee je een nieuw menu begint. Ook op iPad en laptop staat hij nu rechtsonder.',
  ] }] },
  { v: '1.23.0', date: '27 november 2026', sections: [{ items: [
    'Op laptop en iPad zie je naast je boodschappenlijst voor welke gerechten je boodschappen doet, per menu en per gang. Wijs een gerecht aan en de boodschappen ervan lichten op; met het kruisje haal je ze in één keer van de lijst.',
    'Op laptop en iPad staan je klantkaarten klein in een strook over de hele breedte en zijn ze bij openen ingeklapt.',
  ] }] },
  { v: '1.22.0', date: '27 november 2026', sections: [{ items: [
    'Scan je klantkaart met de camera: tik bij Klantkaart toevoegen op Scan je kaart en houd de streepjescode in het kader. Lukt live scannen niet, maak dan een foto.',
  ] }] },
  { v: '1.21.0', date: '27 november 2026', sections: [{ items: [
    'Je klantkaarten staan nu direct bovenaan je boodschappenlijst, klaar om te scannen. Swipe naar je andere kaarten; de app onthoudt welke kaart je het laatst gebruikte.',
    'Geef elke kaart een kleur: die van je supermarkt, of kies zelf een kleur.',
  ] }] },
  { v: '1.20.0', date: '27 november 2026', sections: [{ items: [
    'Zet je klantkaart, zoals de Bonuskaart van AH, op je boodschappenlijst. Tik erop en de kassa scant de streepjescode van je scherm.',
  ] }] },
  { v: '1.19.0', date: '27 november 2026', sections: [{ items: [
    'Boodschappen: een afgestreept artikel blijft eerst even doorgestreept op zijn plek staan, zodat je ziet of je het goede hebt afgestreept. Daarna schuift het naar je mandje.',
    'Bekende artikelen op je boodschappenlijst krijgen een emoji, zoals 🧅 bij uien en 🥚 bij eieren.',
  ] }] },
  { v: '1.18.0', date: '27 november 2026', sections: [{ items: [
    'Ricetta krijgt een nieuw adres. Zodra het klaar is, zie je een melding met een knop die je ingelogd naar het nieuwe adres brengt.',
  ] }] },
  { v: '1.17.0', date: '27 november 2026', sections: [{ items: [
    'Bij het bewerken van een recept pas je het aantal porties aan met − en +. Tik je op de schakel in dat vakje, dan rekenen de ingrediënten mee met de porties.',
  ] }] },
  { v: '1.16.0', date: '26 november 2026', sections: [{ items: [
    'Zet een recept meteen in een menu: tik bij het recept op de serveerstolp met het plusje, kies het menu en de gang. Of begin een nieuw menu met dit recept.',
  ] }] },
  { v: '1.15.0', date: '26 november 2026', sections: [{ items: [
    'Kookstand op de iPhone: veeg naar links voor de bereiding en naar rechts voor de ingrediënten.',
  ] }] },
  { v: '1.14.0', date: '26 november 2026', sections: [{ items: [
    'Kookstand: met de twee A’s in de kopbalk maak je de tekst kleiner of groter. Ricetta onthoudt je keuze.',
  ] }] },
  { v: '1.13.0', date: '26 november 2026', sections: [{ items: [
    'Ricetta staat nu altijd bovenin, ook op de iPhone. Terug gaat via de rode regel bij het recept, die zegt waar je heen gaat (bijvoorbeeld ‹ Recepten of ‹ Kerstdiner). Tik op het logo om naar je recepten te gaan.',
    'De tabbladen staan nu ook bij een recept. Open je een recept vanuit een menu, dan staat het tabblad Menu’s aan.',
  ] }] },
  { v: '1.12.0', date: '26 november 2026', sections: [{ items: [
    'iPad en laptop: de menubalk met Ricetta staat nu overal, ook bij een recept. In de kookstand juist helemaal geen menu: alleen de porties, de koksmuts en een kruisje om te stoppen.',
  ] }] },
  { v: '1.11.0', date: '26 november 2026', sections: [{ items: [
    'Nieuwe instellingen: alles staat overzichtelijk in groepen (Account, Delen, Recepten & koken, Toevoegen & importeren en App). Op de iPhone tik je laag voor laag verder, op de laptop staan de groepen in een zijbalk.',
  ] }] },
  { v: '1.10.0', date: '25 november 2026', sections: [{ items: [
    'Je kunt nu je e-mailadres opgeven (Instellingen → Account). Dan kan de beheerder je bereiken als er iets misgaat. Alleen de beheerder ziet het.',
  ] }] },
  { v: '1.9.0', date: '25 november 2026', sections: [{ items: [
    'Rustiger menubalk: Recepten, Menu’s, Boodschappen en Gedeeld staan nu als tabbladen onderin (iPhone) of in de menubalk (iPad en laptop).',
  ] }] },
  { v: '1.8.0', date: '25 november 2026', sections: [{ items: [
    'Menu’s: stel via het menukaart-icoon bovenaan een menu samen voor Kerst, Pasen of een etentje, met recepten per gang.',
    'Met één tik alle boodschappen voor het hele menu, omgerekend naar het aantal personen, en een mooie menukaart als pdf voor op tafel.',
  ] }] },
  { v: '1.6.0', date: '25 november 2026', sections: [{ items: [
    'Deel een recept als mooie pdf, als een bladzijde uit een kookmagazine: Delen → Als pdf met QR-code.',
    'Wie de QR-code scant, ziet het recept en bewaart het met één tik in zijn eigen Ricetta. De link kun je altijd weer intrekken.',
  ] }] },
  { v: '1.5.0', date: '25 november 2026', sections: [{ items: [
    'Feestelijk koken: heb je alle stappen van een recept met de categorie Kerst of Sinterklaas afgestreept, dan krijg je een feestbanner.',
  ] }] },
  { v: '1.4.0', date: '25 november 2026', sections: [{ items: [
    'De gedeelde recepten van anderen laden veel sneller; de fotootjes verschijnen rustig.',
    'Recepten zonder foto krijgen een getekend bord, zodat het overzicht er mooi vol uitziet.',
  ] }] },
  { v: '1.3.0', date: '24 november 2026', sections: [{ items: [
    'Fout gezien of een idee? Bovenaan dit onderdeel staat nu een knop om een fout te melden of een idee in te sturen.',
  ] }] },
  { v: '1.2.0', date: '24 november 2026', sections: [{ items: [
    'Het scherm om een recept te bewerken is overzichtelijker: alles staat in groepen, zoals porties en tijd, soort gerecht, ingrediënten en bereiding.',
    'Categorieën en vegetarisch/vegan kies je met knopjes; een nieuwe categorie voeg je toe met + Nieuwe.',
    'De vakken voor ingrediënten en bereiding groeien mee met de tekst.',
    'Op iPad en laptop staan ingrediënten en bereiding naast elkaar.',
  ] }] },
  { v: '1.1.0', date: '24 november 2026', sections: [{ items: [
    'Na een grote update zie je bij het openen één keer wat er nieuw is.',
    'Bij Instellingen staat nu dit overzicht van alle wijzigingen.',
  ] }] },
  { v: '1.0.0', date: '24 november 2026', title: 'Nieuw in Ricetta', news: '2026-11-27',
    intro: '<span class="nowrap">Er is flink wat veranderd in Ricetta.</span><br>Dit is er nieuw:',
    sections: [
      { h: 'Recepten delen met elkaar', items: [
        '<b>Kijk in elkaars recepten.</b> Bij Instellingen → Delen kies je wie jouw recepten mag bekijken en welke recepten erbij horen. Per recept kun je dat later nog aan- of uitzetten.',
        '<b>Bekijk de recepten van anderen</b> via het tabblad Gedeeld. Je kunt erin zoeken en filteren, en met + Bewaar neem je een recept over in je eigen verzameling.',
        '<b>Stuur een recept naar iemand.</b> Het komt bij de ander binnen als bericht.',
      ] },
      { h: 'Vegetarisch en vegan', items: [
        'Vink bij een recept aan of het vegetarisch of vegan is. Je ziet het aan een groen logo, en je kunt er in het overzicht op filteren.',
      ] },
      { h: 'Recepten aan elkaar koppelen', items: [
        '<b>Onderdelen:</b> koppel een recept als onderdeel van een ander, bijvoorbeeld de saus of het deeg.',
        '<b>Lekker met:</b> koppel recepten die goed bij elkaar passen.',
        'Een ingrediënt dat zelf een recept is, wordt een link. Ricetta herkent dat ook bij een typefout of meervoud en stelt voor om te koppelen.',
      ] },
      { h: 'Boodschappen', items: [
        'Tik bij een recept op het mandje en kies zelf wat er op de lijst komt. Wat je al in huis hebt, streep je af; Ricetta onthoudt dat voor de volgende keer.',
        'Kies per recept, en per onderdeel, voor hoeveel personen je kookt.',
      ] },
      { h: 'Account aanvragen', items: [
        'Nog geen account? Op het inlogscherm kun je er nu zelf een aanvragen. Je krijgt een mail zodra het klaar is.',
      ] },
      { h: 'Ricetta installeren', items: [
        'Op het inlogscherm staat stap voor stap hoe je Ricetta op je iPhone, Android, Windows-computer of Mac zet. Dan werkt hij als een gewone app, ook zonder internet.',
      ] },
      { h: 'Nieuw uiterlijk', items: [
        'Een nieuw app-icoon. Zie je nog het oude? Verwijder Ricetta van je beginscherm en zet hem er opnieuw op.',
        'Verder veel verfijnd: een rustigere menubalk, een nieuwe laadanimatie, een vaste schakelknop in de kookstand, een nieuwe weergave van het uitgelichte recept en de gedeelde recepten van anderen als tijdschrift op iPad en laptop.',
      ] },
    ],
    outro: 'Veel kookplezier!' },
];
const NEWS_SEEN = 'ricetta-news-seen';
const changeHtml = c => `${c.intro ? `<p class="news-intro">${tt(c.intro)}</p>` : ''}${c.sections.map(s => `
  ${s.h ? `<h4>${tt(s.h)}</h4>` : ''}<ul>${s.items.map(i => `<li>${tt(i)}</li>`).join('')}</ul>`).join('')}${c.outro ? `<p class="news-outro">${tt(c.outro)}</p>` : ''}`;
function changelogHtml() {
  return CHANGELOG.map((c, i) => `
    <details class="change"${i === 0 ? ' open' : ''}><summary><b>${tt('Versie')} ${c.v.split('.').slice(0, 2).join('.')}</b><small>${I18N.date(c.date)}</small><span class="fold-chevron" aria-hidden="true">${ICONS.chevron}</span></summary>
      <div class="change-body">${changeHtml({ ...c, intro: '', outro: '' })}</div></details>`).join('');
}
// Eén keer de nieuwsmelding tonen (alleen als je ingelogd bent of de app uitprobeert, tot en met de einddatum).
let newsChecked = false;
function maybeShowNews() {
  if (newsChecked) return;
  newsChecked = true;
  const today = new Date().toLocaleDateString('sv');   // JJJJ-MM-DD, lokale tijd
  const c = CHANGELOG.find(x => x.news && today <= x.news);
  if (!c) return;
  try { if (localStorage.getItem(NEWS_SEEN) === c.v) return; localStorage.setItem(NEWS_SEEN, c.v); } catch { return; }
  setTimeout(() => {
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt(c.title)}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
      <div class="news">${changeHtml(c)}</div>
      <button class="btn" data-close>${tt('Aan de slag')}</button>
      <p class="small-note news-later">${tt('Dit overzicht vind je later terug bij')} <span class="nowrap">${tt('Instellingen → App → Wat is er nieuw.')}</span></p>`, tt(c.title));
    s.el.classList.add('news-sheet');
  }, 600);
}

function openAccSheet(html, label) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `<div class="sheet acc-sheet" role="dialog" aria-label="${esc(label)}">${html}</div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => { wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 200); };
  const t0 = Date.now();   // de tweede tik van dubbel tikken valt op de achtergrond: niet meteen weer sluiten
  wrap.addEventListener('click', e => { if ((e.target === wrap && Date.now() - t0 > 400) || e.target.closest('[data-close]')) close(); });
  return { el: wrap, close, $: s => wrap.querySelector(s) };
}

// Venster van onderen sluiten door het naar beneden te trekken (alleen als de inhoud bovenaan staat; anders gewoon scrollen)
function sheetDrag(s) {
  const sheet = s.el.querySelector('.sheet');
  if (!sheet) return;
  sheet.insertAdjacentHTML('afterbegin', '<div class="sheet-grab" aria-hidden="true"></div>');
  let y0 = null, dy = 0, t0 = 0, dragging = false;
  sheet.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('input, textarea, select, .ppl-row')) { y0 = null; return; }   // .ppl-row schuift zelf opzij
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); dragging = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const d = e.touches[0].clientY - y0;
    if (!dragging) {
      if (d <= 4 || sheet.scrollTop > 0) { if (d < -4 || sheet.scrollTop > 0) y0 = null; return; }
      dragging = true; sheet.style.transition = 'none';
    }
    dy = Math.max(0, d);
    sheet.style.transform = `translateY(${dy}px)`;
    e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = '';
    const fast = dy / Math.max(1, Date.now() - t0) > 0.6;
    if (dy > Math.min(140, sheet.offsetHeight * 0.3) || (fast && dy > 40)) { sheet.style.transform = 'translateY(100%)'; s.close(); }
    else sheet.style.transform = '';
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

function openPasswordSheet() {
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Wachtwoord wijzigen')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    <form id="pwForm" autocomplete="on">
      <input type="text" name="username" value="${esc(Sync.status().user?.name || '')}" autocomplete="username" hidden>
      <label class="sheet-label">${tt('Huidig wachtwoord')}<input type="password" name="cur" autocomplete="current-password" required></label>
      <label class="sheet-label">${tt('Nieuw wachtwoord')}<input type="password" name="pw" autocomplete="new-password" minlength="8" required></label>
      <label class="sheet-label">${tt('Nog een keer')}<input type="password" name="pw2" autocomplete="new-password" minlength="8" required></label>
      <p class="sync-msg" id="pwMsg" hidden></p>
      <button class="btn" type="submit">${tt('Opslaan')}</button>
    </form>`, tt('Wachtwoord wijzigen'));
  const form = s.$('#pwForm'), msg = s.$('#pwMsg');
  form.onsubmit = async e => {
    e.preventDefault();
    msg.hidden = false;
    if (form.pw.value.length < 8) { msg.textContent = tt('Kies minstens 8 tekens.'); return; }
    if (form.pw.value !== form.pw2.value) { msg.textContent = tt('De twee nieuwe wachtwoorden zijn niet hetzelfde.'); return; }
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; msg.textContent = tt('Opslaan…');
    try { await Sync.changePassword(form.cur.value, form.pw.value); s.close(); toast(tt('Je wachtwoord is gewijzigd')); }
    catch (err) { msg.textContent = err.message; btn.disabled = false; }
  };
}

// Account aanvragen: naam en e-mailadres naar de beheerder
// Privacyverklaring: in Instellingen → App, op het welkomstscherm en bij het aanvragen van een account
const PRIVACY_DATE = '1 januari 2027';
function privacyHtml() {
  return `<div class="privacy">
    <p class="pv-lead">${tt('Ricetta is een kleine, niet-commerciële receptenapp. We verzamelen zo weinig mogelijk, verkopen niets, tonen geen advertenties en volgen je niet.')}</p>
    <h4>${tt('Wie is verantwoordelijk?')}</h4>
    <p>${tt('Ricetta wordt beheerd door een particulier: Coen Lips. Vragen over je gegevens stel je via <a href="mailto:beheer@ricetta-app.nl">beheer@ricetta-app.nl</a>.')}</p>
    <h4>${tt('Welke gegevens en waarom?')}</h4>
    <ul>
      <li>${tt('<b>Account</b>: je naam, je e-mailadres, je wachtwoord en je taal. Het wachtwoord wordt alleen versleuteld (gehasht) bewaard; niemand kan het teruglezen. Per ingelogd toestel bewaren we een inlogcode, ook alleen versleuteld. We onthouden ook wanneer je de app voor het laatst gebruikte. Je e-mailadres gebruiken we om mee in te loggen, om het te bevestigen met een code en om je een link te sturen als je je wachtwoord kwijt bent. Ook mailen we je als iemand bij je brigade wil; dat staat aan en zet je uit bij Instellingen → Toevoegen &amp; delen → Mijn brigade. Bevestigingscodes en wachtwoordlinks worden versleuteld bewaard en zijn hooguit 24 uur geldig. Een nieuw account dat na 7 dagen nog niet is bevestigd, wordt helemaal verwijderd.')}</li>
      <li>${tt('<b>Wat je in de app zet</b>: recepten met foto\'s en notities, favorieten, menu\'s, je boodschappenlijst, klantkaarten (winkelnaam en kaartnummer) en je instellingen. Ben je ingelogd, dan wordt dit als back-up op onze server bewaard, zodat je het op al je toestellen hebt.')}</li>
      <li>${tt('<b>Delen</b>: je recepten zijn standaard zichtbaar voor je brigade: de mensen die jij uitnodigde of accepteerde. Je notities bij een recept gaan mee. Bij Instellingen kies je iets anders, en elk recept kun je op privé zetten. Deel je een recept met een link of QR-code, dan kan iedereen met die link dat recept en je naam bekijken; we tellen hoe vaak de link is geopend. Apps zoals WhatsApp en Facebook halen de naam en de foto van het gerecht op voor het voorbeeld onder de link, en kunnen die zelf bewaren. Stuur je iemand een recept, dan onthouden we naar wie, zodat die mensen bovenaan je lijst staan.')}</li>
      <li>${tt('<b>Keukenbrigade</b>: horen jij en iemand anders bij elkaars brigade, dan bewaren we dat, tot een van jullie de ander eruit haalt. Nodig je iemand uit met een e-mailadres, dan bewaren we dat adres hooguit 30 dagen, ook als er geen account bij hoort. Heeft iemand met dat adres een account, dan ziet diegene je naam in de app, in een mail (tenzij diegene die heeft uitgezet) en in een melding als diegene die heeft aangezet. Jij krijgt niet te zien of het adres een account heeft. Weiger je iemand of haal je iemand uit je brigade, dan onthouden we dat 90 dagen; de ander krijgt dat niet te horen. Wie je link of code gebruikt, ziet je naam. Een link of code werkt een week, voor één persoon, en wordt daarna gewist. Vult iemand een verkeerde code in, dan bewaren we het IP-adres 24 uur, onherkenbaar gemaakt, om raden tegen te gaan.')}</li>
      <li>${tt('<b>Gedeelde boodschappenlijst</b> (proef): gebruik je een lijst samen, dan zien de anderen op die lijst je naam, de boodschappen en voor welk gerecht ze zijn. We bewaren welk account een boodschap toevoegde. Stop je, dan gebruiken de anderen de lijst verder. Stopt de laatste, dan wordt de lijst gewist.')}</li>
      <li>${tt('<b>Samen plannen</b> (proef): plan je samen met iemand, dan zien de anderen je naam, jullie gezamenlijke weken, diners (met wat je bij de kookplanning invult) en boodschappenlijst, en de recepten die je daarin zet, zonder je notities. We bewaren wie een week of diner maakte en als laatste veranderde. Stop je, dan houdt ieder een eigen kopie; van jouw recepten houden de anderen de naam en de foto, of het hele recept als ze dat zelf hebben bewaard. Stopt de laatste, dan wordt alles van het samen plannen gewist.')}</li>
      <li>${tt('<b>Inloggen beveiligen</b>: bij een mislukte inlogpoging bewaren we de naam of het e-mailadres en het IP-adres, om raden van wachtwoorden tegen te gaan. Ook als je een account aanmaakt of een nieuw wachtwoord aanvraagt, bewaren we je IP-adres, om misbruik te beperken. Dit alles wordt na 24 uur gewist. Bij een oudere accountaanvraag (die de beheerder moest goedkeuren) bewaren we ook het IP-adres; dat verdwijnt samen met de aanvraag na goedkeuren of afwijzen.')}</li>
      <li>${tt('<b>Recepten van websites</b>: plak je een link, dan haalt onze server die pagina en de foto voor je op. Dat je iets ophaalde, onthouden we 24 uur, zonder welke pagina, om het aantal per dag te beperken. Lukt het ophalen niet, dan bewaren we het adres van de pagina en de reden, met je account, zodat we de app kunnen verbeteren. Dit wordt na 90 dagen gewist.')}</li>
      <li>${tt('<b>Video van Instagram of TikTok</b>: plak je zo’n link, dan haalt onze server de openbare tekst en de foto van die ene video voor je op. Instagram en TikTok zien daarbij onze server, niet jou. We bewaren alleen wat je zelf als recept opslaat. Dat je een video ophaalde, onthouden we 24 uur, zonder welke, om het aantal per dag te beperken. Lukt het ophalen niet, dan bewaren we 90 dagen, met je account, dat het bij Instagram of TikTok misging, ook zonder welke video.')}</li>
      <li>${tt('<b>Fouten en ideeën</b>: stuur je een melding, dan bewaren we je tekst, de versie van de app en het soort toestel en browser. De beheerder krijgt je naam en tekst ook per mail. De melding blijft bewaard tot de beheerder hem verwijdert, en uiterlijk tot je account wordt verwijderd.')}</li>
      <li>${tt('<b>Postvak</b>: recepten en boodschappen die je via een opdracht op je iPhone naar Ricetta stuurt, en recepten die anderen je sturen, staan in je postvak op de server tot je ze verwerkt of verwijdert.')}</li>
      <li>${tt('<b>Pushmeldingen</b>: zet je meldingen aan (bijvoorbeeld voor de boodschappenlijst of de kookwekker), dan bewaart de server per toestel een abonnement: het adres bij de pushdienst van Apple, Google, Mozilla of Microsoft en de sleutels van dat toestel. Van lopende wekkers bewaren we de naam en de eindtijd, tot de wekker is afgegaan. De meldingen gaan via die pushdiensten; de inhoud is versleuteld. Zet je de meldingen in de app uit, dan wordt het abonnement verwijderd.')}</li>
      <li>${tt('<b>Gebruik tellen</b>: om te weten hoeveel mensen Ricetta gebruiken, stuurt de app één keer per dag een willekeurige code van je toestel naar de server, met of je bent ingelogd en of de app op je beginscherm staat. Heb je geen account, dan gaat ook mee hoeveel eigen recepten je hebt, alleen als groepje: geen, 1 tot 5, of meer dan 5. Verandert dat groepje, of log je die dag voor het eerst in, dan stuurt de app het opnieuw. Nooit welke recepten dat zijn. Open je Ricetta voor het eerst via een link van bijvoorbeeld Instagram, Google of een gedeeld recept, dan gaat één keer de naam van dat kanaal mee, niet het bericht of wat je zocht. De code zegt niets over wie je bent; er gaat geen naam, account of IP-adres mee. We bewaren dit ruim een jaar.')}</li>
    </ul>
    <h4>${tt('Wat we niet doen')}</h4>
    <ul>
      <li>${tt('Geen advertenties, geen trackers en geen statistiekdiensten van anderen; we tellen alleen zelf, anoniem, hoe de app wordt gebruikt.')}</li>
      <li>${tt('We verkopen of geven je gegevens niet aan anderen.')}</li>
      <li>${tt('De camera wordt alleen gebruikt om een streepjescode te scannen (van een klantkaart of een product); de beelden blijven op je toestel.')}</li>
    </ul>
    <h4>${tt('Inspreken')}</h4>
    <p>${tt('Spreek je boodschappen in met de microfoonknop, dan zet de spraakherkenning van je toestel (Apple of Google) je stem om in tekst. Ricetta krijgt alleen die tekst, geen geluid.')}</p>
    <h4>${tt('Op je eigen toestel')}</h4>
    <p>${tt('De app bewaart je recepten en instellingen ook op je toestel (in de opslag van de browser), zodat hij snel en zonder internet werkt. Dat zijn geen trackingcookies. Gebruik je Ricetta zonder account, dan blijven je recepten en instellingen alleen op je toestel.')}</p>
    <h4>${tt('Waar staan de gegevens?')}</h4>
    <ul>
      <li>${tt('De server, de database en de mail draaien bij <b>Webreus</b>, een hostingbedrijf in Nederland.')}</li>
      <li>${tt('Scan je een product bij Boodschappen, dan vraagt de app de naam en het plaatje op bij <b>Open Food Facts</b>, een open productdatabase (Frankrijk). Alleen de streepjescode gaat daarheen, zonder account of naam; wel ziet Open Food Facts daarbij je IP-adres. Het plaatje wordt één keer van hun site gehaald en daarna klein bij je boodschappenlijst bewaard.')}</li>
      <li>${tt('De app zelf (de pagina\'s) wordt geleverd via <b>GitHub Pages</b> (GitHub, VS). GitHub kan daarbij technische gegevens zoals je IP-adres kort bewaren; daar staan geen recepten of accountgegevens.')}</li>
    </ul>
    <h4>${tt('Wie kan erbij?')}</h4>
    <p>${tt('Andere gebruikers zien alleen wat je met ze deelt. Je naam zien alleen je brigadeleden, mensen met wie je iets deelt en wie je een uitnodiging stuurt; deel je met iedereen in Ricetta, dan ziet iedereen met een account je naam. De beheerder ziet in de app de lijst met accounts (naam, e-mailadres, aantal recepten en laatste gebruik), de meldingen en de mislukte imports. De beheerder kan technisch bij de database, maar kijkt niet in je recepten zonder jouw vraag of een dringende reden, zoals het oplossen van een storing.')}</p>
    <h4>${tt('Hoe lang?')}</h4>
    <p>${tt('Zolang je account bestaat, tenzij hierboven een kortere termijn staat. Wordt je account verwijderd, dan verdwijnen ook je recepten, menu\'s, boodschappenlijst, postvak, foutmeldingen, deellinks, pushabonnementen en wat je hebt gedeeld van de server. Een aanvraag voor een account wordt na goedkeuren of afwijzen verwijderd.')}</p>
    <h4>${tt('Jouw rechten')}</h4>
    <p>${tt('Je mag vragen welke gegevens we van je hebben, ze laten aanpassen of laten verwijderen, ook je hele account. Mail naar <a href="mailto:beheer@ricetta-app.nl">beheer@ricetta-app.nl</a>. Je recepten kun je ook zelf als bestand downloaden via Instellingen → Toevoegen &amp; importeren → Back-up exporteren. Ben je het ergens niet mee eens, dan kun je een klacht indienen bij de <a href="https://autoriteitpersoonsgegevens.nl" target="_blank" rel="noopener">Autoriteit Persoonsgegevens</a>.')}</p>
    <p class="pv-date">${tt('Laatst bijgewerkt:')} ${I18N.date(PRIVACY_DATE)}</p>
  </div>`;
}
function openPrivacySheet() {
  const s = openAccSheet(`<div class="sheet-head"><h3>Privacy</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>${privacyHtml()}`, tt('Privacyverklaring'));
  s.el.querySelector('.sheet').classList.add('tall');
}
document.addEventListener('click', e => { if (e.target.closest('[data-privacy]')) { e.preventDefault(); openPrivacySheet(); } });

// Wachtwoord vergeten: naam of e-mailadres invullen, dan komt er een mail met een link
function openForgotSheet(name = '') {
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Wachtwoord vergeten')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    <form id="fgForm" class="req-form" autocomplete="on">
      <p class="acc-sheet-text">${tt('Vul je e-mailadres in. Je krijgt dan een mail met een link om een nieuw wachtwoord te kiezen.')}</p>
      <label class="sheet-label">${tt('E-mailadres')}<input name="who" value="${esc(name)}" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      <p class="sync-msg" id="fgMsg" hidden></p>
      <button class="btn" type="submit">${tt('Stuur mij een link')}</button>
    </form>`, tt('Wachtwoord vergeten'));
  const form = s.$('#fgForm'), msg = s.$('#fgMsg');
  setTimeout(() => form.who.focus({ preventScroll: true }), 250);
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; msg.hidden = false; msg.textContent = tt('Bezig…');
    try {
      await Sync.publicCall('forgot', { who: form.who.value.trim(), appUrl: location.origin + location.pathname });
      s.el.querySelector('.sheet').innerHTML = `<div class="sheet-head"><h3>${tt('Kijk in je mail')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
        <p class="acc-sheet-text">${tt('Als we een account met dat e-mailadres kennen, krijg je binnen een paar minuten een mail met een link. De link is een uur geldig.')}</p>
        <p class="acc-sheet-text small-note">${tt('Geen mail gekregen? Kijk ook in je spammap, of vraag de beheerder om je inloggegevens opnieuw te sturen.')}</p>
        <button class="btn" data-close>${tt('Klaar')}</button>`;
    } catch (err) { msg.textContent = /Onbekende actie/.test(err.message) ? tt('Dit werkt nog niet: vraag de beheerder om je een nieuw wachtwoord te sturen.') : err.message; btn.disabled = false; }
  };
}
Sync.onForgotButton = openForgotSheet;

// Nieuw wachtwoord kiezen via de link uit de mail
function renderResetPassword(token) {
  document.body.dataset.page = 'welcome';
  bareHeader();
  view.innerHTML = `
    <section class="acc-welcome acc-reset">
      <h1 class="welcome-logo">Ricetta</h1>
      <div class="login-col">
      <h2 class="login-title">${tt('Nieuw wachtwoord')}</h2>
      <p class="acc-lead">${tt('Kies een nieuw wachtwoord. Daarna ben je meteen ingelogd.')}</p>
      <form class="acc-form" id="rsForm" autocomplete="on">
        <input type="text" name="username" autocomplete="username" hidden>
        <label>${tt('Nieuw wachtwoord')}<input type="password" name="pw" autocomplete="new-password" minlength="8" required></label>
        <label>${tt('Nog een keer')}<input type="password" name="pw2" autocomplete="new-password" minlength="8" required></label>
        <button class="btn" type="submit">${tt('Opslaan en inloggen')}</button>
        <p class="sync-msg" id="rsMsg" hidden></p>
      </form>
      <p class="acc-note">${tt('Minstens 8 tekens.')}</p>
      </div>
    </section>`;
  const form = $('#rsForm'), msg = $('#rsMsg');
  form.onsubmit = async e => {
    e.preventDefault();
    const pw = form.pw.value, pw2 = form.pw2.value;
    msg.hidden = false;
    if (pw !== pw2) { msg.textContent = tt('De twee wachtwoorden zijn niet hetzelfde.'); return; }
    const btn = form.querySelector('button'); btn.disabled = true; msg.textContent = tt('Bezig…');
    try {
      const r = await Sync.publicCall('reset_password', { token, password: pw });
      if (Sync.status().state === 'on') await Sync.signOut({ force: true }).catch(() => {});
      await Sync.signIn(r.email || r.name, pw);
      toast(tt('Je nieuwe wachtwoord is opgeslagen'));
      if (typeof Sync.onSignIn === 'function') Sync.onSignIn(Sync.status().user); else { location.replace('#/'); }
      if (location.hash.startsWith('#/reset')) location.replace('#/');
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  };
}

/* ---------- Korte rondleiding na de eerste keer inloggen ----------
   Nieuwe gebruikers: delen, kookwekker en (op de telefoon) op het beginscherm zetten.
   Bestaande gebruikers krijgen alleen één keer de vraag over delen. Daarna onthoudt de server het (onboarded). */
let onbBusy = false;
// Uitleg om de opdracht voor de Klok-app te maken (Instellingen en rondleiding)
const klokHowto = () => `<ol class="howto">
        <li>${tt('Open de app <strong>Opdrachten</strong> en tik rechtsboven op <strong>+</strong>.')}</li>
        <li>${tt('Tik bovenaan op de naam en noem de opdracht precies <strong>{s}</strong>.', { s: Timers.SHORTCUT })}</li>
        <li>${tt('Tik op <strong>Zoek naar taken</strong>, typ <strong>timer</strong> en kies <strong>Start timer</strong>.')}</li>
        <li>${tt('Tik in die taak op het getal (<em>30</em>) en kies in de balk boven het toetsenbord <strong>Invoer opdracht</strong>. Laat de eenheid op <strong>minuten</strong> staan.')}</li>
        <li>${tt('Staat er bovenaan iets als <em>Ontvang … invoer van Nergens</em>? Tik dan op <em>Nergens</em> en zet <strong>Opdrachtenbalk</strong> of <strong>Deelpaneel</strong> aan.')}</li>
        <li>${tt('Tik op <strong>Gereed</strong>. Kom terug hier en tik op <strong>Test</strong>.')}</li>
      </ol>`;

async function maybeOnboard() {
  const u = Sync.status().user;
  if (onbBusy || !loggedIn() || !u || u.mustChange || u.onboarded !== false || $('.ob')) return;
  onbBusy = true;
  const isNew = !state.recipes.some(r => !r.fromStarter) && !Sync.status().me?.recipes;
  // Startkookboek van de beheerder (alleen voor wie nog niets heeft)
  let starter = null;
  if (isNew) {
    const d = await loadStarter().catch(() => null);
    if (d?.owner && d.recipes?.length && d.owner.id !== u.id && !state.recipes.length) starter = d;
  }
  // Je ziet de keuze die nu geldt (nieuw: je brigade); is die niet op te halen, dan vragen we het een volgende keer.
  const sharing = await Sync.call('share_get', { brigade: true }).catch(() => null);
  if (!sharing) { onbBusy = false; return; }
  openOnboarding(u, isNew, starter, sharing);
}
/* Volgorde: 1. op het beginscherm zetten (alleen in de browser op een telefoon; wie dat doet, krijgt de rest
   van de rondleiding in de app) · 2. welkom (je kookboek, eventueel het startkookboek) · 3. delen (+ mensen kiezen)
   · 4. kookwekker (+ melding, of de Klok-app instellen). Bestaande gebruikers: alleen delen. */
function openOnboarding(u, isNew, starter = null, sharing = null) {
  // Kies je 'Alleen wie ik kies', dan komt direct daarna een stap om die mensen te kiezen
  const inBrowser = !isStandalone() && !isDesktop;
  const stepsOf = () => [...(isNew && inBrowser ? ['home'] : []), ...(isNew ? ['welcome'] : []), 'share', ...(pick.share === 'some' ? ['people'] : []),
    ...(isNew ? ['timer'] : []), ...(isNew && isIOS && pick.timer === 'klok' ? ['klok'] : []), ...(isNew ? ['nutri'] : [])];
  let steps;
  const canPush = isNew && isStandalone() && typeof Push !== 'undefined' && Push.supported() && !Push.on('timer');
  const brigade = !!sharing?.brigade;   // een oudere api.php kent delen met je hele brigade niet: daar staat delen voor nieuwe mensen uit
  const share0 = isNew && !brigade ? 'none' : sharing?.visibility || 'none';
  const pick = { start: starter ? 'yes' : 'no', share: share0, timer: Timers.getMode() || 'app', push: canPush, people: new Set((sharing?.people || []).map(p => p.id)), nutri: Nutri.on() ? 'yes' : 'no' };
  let peopleData = null;
  const ov = document.createElement('div');
  ov.className = 'ob'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', tt('Welkom bij Ricetta'));
  document.body.append(ov); document.body.classList.add('ob-open');
  let i = 0;
  const opt = (group, v, t, sub, tag = '') => `<button type="button" class="ob-opt${pick[group] === v ? ' on' : ''}" data-g="${group}" data-v="${v}" role="radio" aria-checked="${pick[group] === v}">
    <span class="rd"></span><span><b>${t}${tag ? `<span class="ob-tag">${tag}</span>` : ''}</b><small>${sub}</small></span></button>`;
  const n = starter ? starter.recipes.length : 0;
  const draw = () => {
    steps = stepsOf();
    const k = steps[i], last = i === steps.length - 1;
    const body = k === 'people' ? `
        <div class="ob-ic">${ICONS.people}</div><p class="ob-kick">${tt('Delen')}</p><h2>${tt('Met wie deel je?')}</h2>
        <p class="lead">${tt('Kies wie uit je brigade jouw recepten mag bekijken. Staat iemand er niet bij? Stuur dan eerst een uitnodiging: na accepteren kun je diegene kiezen.')}</p>
        <div class="ob-people" id="obPeople"><p class="people-none">${tt('Laden…')}</p></div>
        <p class="ob-note" id="obPeopleNote">${pick.people.size ? `${pick.people.size} gekozen` : tt('Nog niemand gekozen')}</p>`
      : k === 'welcome' ? `
        <div class="ob-ic">${ICONS.book}</div><p class="ob-kick">Welkom, ${esc(u.name)}</p><h2>${tt('Dit is je kookboek')}</h2>
        <p class="lead">${tt('Bewaar al je recepten op één plek, stel menu\'s samen en zet de boodschappen met één tik op je lijst.')}</p>
        ${starter ? `<div class="ob-opts" role="radiogroup">${opt('start', 'yes', tn(n, 'Begin met {n} recept', 'Begin met {n} recepten'), tt('Uit het startkookboek van Ricetta. Aanpassen of weggooien kan altijd.'), tt('Aanbevolen'))}
          ${opt('start', 'no', tt('Begin met een leeg kookboek'), tt('Je voegt zelf je eerste recept toe.'))}</div>` : ''}
        <ul class="ob-ways">
          <li><span class="k">${ICONS.chain}</span><span>${tt('<b>Van een website</b> · plak de link')}</span></li>
          <li><span class="k">${ICONS.camera}</span><span>${tt('<b>Uit een kookboek of van screenshots</b> · maak een foto')}</span></li>
          <li><span class="k">${ICONS.edit}</span><span>${tt('<b>Zelf typen</b> · oma\'s recept')}</span></li>
        </ul>
        <p class="ob-note">${tt('Een recept toevoegen doe je altijd met de rode +.')}</p>`
      : k === 'share' ? `
        <div class="ob-ic">${ICONS.shared}</div><p class="ob-kick">${isNew ? tt('Samen koken') : tt('Nieuw in Ricetta')}</p><h2>${tt('Wil je je recepten delen?')}</h2>
        <p class="lead">${isNew ? tt('Je keukenbrigade is het team met wie jij kookt: pas als jullie allebei ja zeggen, kun je samen delen en plannen.') : tt('Met wie je deelt, kan jouw recepten bekijken bij Brigade en ze in één tik bewaren.')}</p>
        <div class="ob-opts" role="radiogroup">${brigade ? opt('share', 'brigade', tt('Mijn hele brigade'), tt('Ook wie er later bij komt. Een recept op privé ziet niemand.'), tt('Standaard')) : ''}
          ${opt('share', 'none', tt('Niemand'), tt('Je kookboek blijft helemaal van jou. Je kunt later altijd nog delen.'), brigade ? '' : tt('Standaard'))}
          ${opt('share', 'some', tt('Alleen wie ik kies'), tt('Deel alleen met wie jij kiest, bijvoorbeeld je familie of je kookclub.'))}
          ${opt('share', 'all', tt('Iedereen in Ricetta'), tt('Iedereen met een account ziet je naam en gedeelde recepten, ook onbekenden.'))}</div>
        ${isNew ? `<p class="ob-note">${tt('Met wie je deelt, kan jouw recepten bekijken bij Brigade en ze in één tik bewaren.')}</p>` : ''}
        <p class="ob-note">${tt('Per recept kun je ook later nog kiezen of het zichtbaar is.')}</p>`
      : k === 'timer' ? `
        <div class="ob-ic">${ICONS.timer}</div><p class="ob-kick">${tt('Koken')}</p><h2>${tt('Hoe hoor je je kookwekker?')}</h2>
        <p class="lead">${tt('Bij een recept zet je met één tik een wekker, bijvoorbeeld "pasta 9 minuten".')}</p>
        <div class="ob-opts" role="radiogroup">
          <div class="ob-opt-wrap${pick.timer === 'app' ? ' on' : ''}">${opt('timer', 'app', 'In Ricetta', tt('Werkt meteen. Je ziet de tijd aflopen en hoort een signaal.'), tt('Aanbevolen'))}
            ${pick.timer !== 'app' ? '' : canPush ? `<label class="ob-check ob-sub"><span class="switch"><input type="checkbox" id="obPush" role="switch"${pick.push ? ' checked' : ''}></span>
              <span>${tt('<b>Ook een melding</b>')}<small>${tt('Gaat ook af als Ricetta dicht is of je scherm op slot staat.')}</small></span></label>`
            : inBrowser ? `<p class="ob-sub ob-info">${tt('Een melding als Ricetta dicht is, kan zodra Ricetta op je beginscherm staat. Zet hem dan aan bij Instellingen → Meldingen.')}</p>` : ''}</div>
          ${isIOS ? opt('timer', 'klok', tt('In de Klok-app'), tt('De wekker loopt in de Klok-app, met je eigen wekkergeluid. Vraagt één keer een opdracht instellen.')) : ''}</div>
        <p class="ob-note">${tt('Dit pas je later aan bij Instellingen → Boodschappen &amp; koken.')}</p>`
      : k === 'nutri' ? `
        <div class="ob-ic">${ST_ICONS.scale}</div><p class="ob-kick">${tt('Koken')}</p><h2>${tt('Wil je de voedingswaarde zien?')}</h2>
        <p class="lead">${tt('Ricetta kan bij elk recept uitrekenen hoeveel calorieën, eiwit, koolhydraten, vet, suikers en zout er in een portie zitten.')}</p>
        <div class="ob-opts" role="radiogroup">${opt('nutri', 'yes', tt('Ja, toon de voedingswaarde'), tt('Een schatting met de Nederlandse voedingsmiddelentabel (NEVO) van het RIVM. Alles wordt op je toestel berekend.'))}
          ${opt('nutri', 'no', tt('Nee, liever niet'), tt('Je recepten blijven zoals ze zijn.'), tt('Standaard'))}</div>
        <p class="ob-note">${tt('Dit pas je later aan bij Instellingen → Boodschappen &amp; koken.')}</p>`
      : k === 'klok' ? `
        <div class="ob-ic">${ICONS.clock}</div><p class="ob-kick">${tt('Koken')}</p><h2>${tt('Klok-app instellen')}</h2>
        <p class="lead">${tt('Eén keer instellen, daarna zet Ricetta je wekkers in de Klok-app. Die gaan ook af met je scherm op slot.')}</p>
        <div class="ob-howto">${klokHowto()}</div>
        <button type="button" class="btn ghost" id="obTestClock">${tt('Test: wekker van 1 minuut')}</button>
        <p class="ob-note">${tt('Lukt het nu niet? Je vindt deze uitleg later bij Instellingen → Boodschappen &amp; koken → Klok-app.')}</p>`
      : `
        <div class="ob-ic">${ICONS.phone}</div><p class="ob-kick">${tt('Eerst dit')}</p><h2>${tt('Zet Ricetta op je beginscherm')}</h2>
        <p class="lead">${tt('Dan werkt Ricetta als een echte app: schermvullend, ook zonder internet en met meldingen voor je kookwekker.')}</p>
        <ol class="ob-steps">${isAndroid
          ? `<li><span class="n">1</span><span>${tt('Tik in Chrome op het menu <b>⋮</b>')}</span></li><li><span class="n">2</span><span>${tt('Kies <b>App installeren</b> of <b>Toevoegen aan startscherm</b>')}</span></li>`
          : iosInstallSteps(s => `<span class="k" aria-hidden="true">${OS_ICONS[s]}</span>`).map((s, n) => `<li><span class="n">${n + 1}</span><span>${s}</span></li>`).join('')}
          <li><span class="n">${isAndroid ? 3 : 4}</span><span>${isAndroid ? tt('Open Ricetta vanaf je startscherm en log in met je e-mailadres. Daar gaat de rondleiding verder.') : tt('Open Ricetta vanaf je beginscherm en log in. Tik op het e-mailveld: je iPhone vult je e-mailadres en wachtwoord voor je in. Daar gaat de rondleiding verder.')}</span></li></ol>
        <p class="ob-note">${tt('Liever eerst hier rondkijken? Tik op Volgende.')}</p>`;
    ov.innerHTML = `<div class="ob-card">
      <div class="ob-top"><button type="button" class="ob-back"${i ? '' : ' hidden'}>‹ ${tt('Terug')}</button><div class="ob-dots">${steps.length > 1 ? steps.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('') : ''}</div>
        <button type="button" class="ob-skip">${last ? '' : tt('Overslaan')}</button></div>
      ${body}
      <div class="ob-foot"><button type="button" class="btn ob-next">${last ? tt('Aan de slag') : tt('Volgende')}</button></div></div>`;
    ov.querySelectorAll('.ob-opt').forEach(b => b.onclick = () => { pick[b.dataset.g] = b.dataset.v; draw(); });
    const pushBox = ov.querySelector('#obPush');
    if (pushBox) pushBox.onchange = () => { pick.push = pushBox.checked; };
    // Terug: vorige stap; je eerdere keuze staat er nog en kun je aanpassen
    ov.querySelector('.ob-back').onclick = () => {
      if (!i) return;
      i--;
      if (stepsOf()[i] === 'share' && pick.share === 'skip') pick.share = share0;
      draw();
    };
    const testBtn = ov.querySelector('#obTestClock');
    if (testBtn) testBtn.onclick = () => Timers.startClock(1);
    ov.querySelector('.ob-next').onclick = async () => { await apply(k); if (last) finish(); else { i++; draw(); } };
    // Overslaan: deze stap niet toepassen en door naar de volgende stap (op de laatste stap: klaar)
    ov.querySelector('.ob-skip').onclick = () => {
      if (k === 'share') {
        // Overslaan laat staan wat de server heeft. Alleen bij een oudere server: nieuw account deelt dan echt met niemand
        if (isNew && brigade) setShareCache({ visibility: share0 });
        else if (isNew) { Sync.call('share_set', { visibility: 'none' }).catch(() => {}); setShareCache({ visibility: 'none' }); }
        pick.share = 'skip';   // dan ook geen stap om mensen te kiezen
      }
      if (last) finish(); else { i++; draw(); }
    };
    if (k === 'people') showPeople();
    else ov.querySelector('.ob-next').focus({ preventScroll: true });
  };
  const showPeople = async () => {
    const box = ov.querySelector('#obPeople');
    try { peopleData = peopleData || await loadPeople(); }
    catch (err) { if (box.isConnected) box.innerHTML = `<p class="people-none">${esc(shareErr(err))}</p>`; return; }
    if (!box.isConnected) return;
    if (!peopleData.people.length && !peopleData.invites) { box.innerHTML = tt('<p class="people-none">Er zijn nog geen andere mensen in Ricetta. Kies later bij Instellingen → Toevoegen &amp; delen.</p>'); return; }
    peoplePicker(box, { people: peopleData.people, top: peopleData.top, selected: pick.people, invites: peopleData.invites, onChange: () => {
      const n = ov.querySelector('#obPeopleNote'); if (n) n.textContent = pick.people.size ? `${pick.people.size} gekozen` : tt('Nog niemand gekozen');
    } });
  };
  let after = null, starterDone = false;
  const apply = async k => {
    if (k === 'welcome' && starter && pick.start === 'yes' && !starterDone) {
      starterDone = true;   // ook als je terug gaat en opnieuw op Volgende tikt maar één keer
      copyStarter(starter, starter.recipes, true).catch(() => {});   // op de achtergrond; de rondleiding gaat door
    }
    if (k === 'share') {
      await Sync.call('share_set', { visibility: pick.share }).catch(() => {});
      setShareCache({ visibility: pick.share });
      const own = state.recipes.filter(r => !r.fromStarter);
      if (pick.share !== 'none' && own.length && !own.some(r => r.shared)) {
        // al je eigen recepten zichtbaar maken (per recept later nog aan te passen)
        for (const r of own) await DB.put({ ...r, shared: true, updatedAt: Date.now() });
        await loadRecipes(); ensureThumbs(); Sync.syncNow && Sync.syncNow();
      }
    }
    if (k === 'people') await Sync.call('share_set', { people: [...pick.people] }).catch(() => {});
    if (k === 'nutri' && (pick.nutri === 'yes') !== Nutri.on()) {
      await Nutri.set(pick.nutri === 'yes');
      if (pick.nutri === 'yes') Nutri.load();   // tabel alvast ophalen, dan werkt het ook offline
    }
    if (k === 'timer') {
      Timers.setMode(pick.timer);
      if (pick.timer === 'app' && canPush && pick.push) { try { await Push.set('timer', true); Timers.resync(); } catch { /* geen toestemming: kan later bij Meldingen */ } }
    }
  };
  const finish = () => {
    Sync.call('onboarded', {}).catch(() => {});
    const s = Sync.status(); if (s.user) s.user.onboarded = true;
    try { const sess = JSON.parse(localStorage.getItem('recepten-sync-session') || 'null'); if (sess?.user) { sess.user.onboarded = true; localStorage.setItem('recepten-sync-session', JSON.stringify(sess)); } } catch { /* */ }
    ov.classList.add('out'); document.body.classList.remove('ob-open');
    setTimeout(() => ov.remove(), 200);
    onbBusy = false;
    if (after) location.hash = after;
  };
  draw();
}

// Account aanmaken: naam, e-mailadres en een eigen wachtwoord. Daarna een code uit de mail invullen.
function openSignupSheet(pre = {}) {
  const tip = isIOS && !isStandalone() ? `<p class="acc-tip"><span class="acc-tip-ic" aria-hidden="true">${ICONS.phone}</span><span>${tt('<b>Tip:</b> zet Ricetta eerst op je beginscherm en maak daar je account aan. Dan ben je in de app meteen ingelogd.')}</span></p>` : '';
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Account aanmaken')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    <form id="suForm" class="req-form" autocomplete="on">
      ${tip}
      <label class="sheet-label">${tt('Je naam')}<input name="name" maxlength="40" autocomplete="name" autocapitalize="words" value="${esc(pre.name || '')}" required><small class="field-hint">${tt('Zo zien anderen je als je recepten deelt.')}</small></label>
      <label class="sheet-label">${tt('E-mailadres')}<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(pre.email || '')}" required><small class="field-hint">${tt('Hiermee log je in. We sturen er een code naartoe.')}</small></label>
      <div class="sheet-label"><label for="suPw">${tt('Wachtwoord')}</label><div class="pw-wrap"><input id="suPw" name="password" type="password" autocomplete="new-password" minlength="8" value="${esc(pre.password || '')}" required><input class="pw-plain" type="text" tabindex="-1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${tt('Wachtwoord (zichtbaar)')}" hidden><button type="button" class="pw-eye" aria-controls="suPw" aria-pressed="false">${tt('Toon')}</button></div><small class="field-hint">${tt('Minstens 8 tekens.')}</small></div>
      <label class="hp" aria-hidden="true">${tt('Website')}<input name="website" tabindex="-1" autocomplete="off"></label>
      <p class="sync-msg" id="suMsg" hidden></p>
      <button class="btn" type="submit">${tt('Account aanmaken')}</button>
      <p class="small-note">${tt('Gratis en zonder reclame. Je e-mailadres gebruiken we om in te loggen, als je je wachtwoord kwijt bent en zodat iemand die je adres kent je kan uitnodigen voor een brigade. Lees ook de')} <button type="button" class="link" data-privacy>privacyverklaring</button>.</p>
    </form>`, tt('Account aanmaken'));
  const form = s.$('#suForm'), msg = s.$('#suMsg');
  const eye = s.$('.pw-eye');
  // Safari op de iPhone: een gewone tik sluit eerst het toetsenbord, het venster schuift en de tik mist de knop.
  // Daarom al bij het neerdrukken wisselen en de focus in het veld houden (toetsenbord blijft open).
  // Safari blijft bolletjes tonen als je alleen het type van een actief veld wijzigt, en vraagt om het wachtwoord
  // te bewaren zodra een wachtwoordveld uit het scherm verdwijnt. Daarom blijft het echte veld altijd staan en
  // leggen we er bij 'Toon' een gewoon tekstveld overheen dat dezelfde inhoud toont en bijhoudt.
  const pw = form.querySelector('#suPw'), plain = form.querySelector('.pw-plain');
  plain.addEventListener('input', () => { pw.value = plain.value; });
  const flip = () => {
    const show = plain.hidden, from = show ? pw : plain, to = show ? plain : pw;
    const had = document.activeElement === from, pos = from.value.length;
    if (show) plain.value = pw.value; else pw.value = plain.value;
    plain.hidden = !show;
    if (had) { to.focus({ preventScroll: true }); try { to.setSelectionRange(pos, pos); } catch { /* */ } }
    eye.textContent = show ? tt('Verberg') : tt('Toon'); eye.setAttribute('aria-pressed', String(show));
  };
  eye.addEventListener('pointerdown', e => { e.preventDefault(); flip(); });
  eye.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0) flip(); });   // met het toetsenbord (Enter of spatie)
  setTimeout(() => (pre.email ? form.email : form.name).focus({ preventScroll: true }), 250);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!plain.hidden) pw.value = plain.value;
    const name = form.name.value.trim(), email = form.email.value.trim(), password = pw.value;
    msg.hidden = false;
    if (password.length < 8) { msg.textContent = tt('Kies een wachtwoord van minstens 8 tekens.'); return; }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; msg.textContent = tt('Bezig…');
    try {
      const res = await Sync.signup(name, email, password, form.website.value);
      s.close();
      openVerifySheet({ email: res.email || email, name, password });
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  };
}
Sync.onRequestButton = () => openSignupSheet();

// Vak voor de code uit de mail (6 cijfers), met 'Stuur een nieuwe code'
const codeFormHtml = () => `
  <form class="code-form" autocomplete="off">
    <input class="code-input" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="······" aria-label="${tt('Code uit de mail')}" required>
    <p class="sync-msg" hidden></p>
    <button class="btn" type="submit">${tt('Bevestigen')}</button>
    <p class="code-links"><button type="button" class="link" data-resend>${tt('Stuur een nieuwe code')}</button></p>
  </form>`;
function bindCodeForm(root, { submit, resend }) {
  const form = root.querySelector('.code-form'), input = form.code, msg = form.querySelector('.sync-msg'), btn = form.querySelector('button[type=submit]');
  const rs = form.querySelector('[data-resend]');
  let busy = false;
  const go = async () => {
    const code = input.value.replace(/\D/g, '');
    if (busy) return;
    msg.hidden = false;
    if (code.length !== 6) { msg.textContent = tt('Vul de 6 cijfers uit de mail in.'); return; }
    busy = true; btn.disabled = true; msg.textContent = tt('Even controleren…');
    try { await submit(code); } catch (err) { msg.textContent = err.message; input.select(); }
    busy = false; btn.disabled = false;
  };
  form.onsubmit = e => { e.preventDefault(); go(); };
  input.oninput = () => { const v = input.value.replace(/\D/g, '').slice(0, 6); if (v !== input.value) input.value = v; if (v.length === 6) go(); };
  let wait = 0, tick = null;
  const count = () => { rs.disabled = wait > 0; rs.textContent = wait > 0 ? tt('Nieuwe code over {n} s', { n: wait }) : tt('Stuur een nieuwe code'); };
  rs.onclick = async () => {
    rs.disabled = true; msg.hidden = false; msg.textContent = tt('Versturen…');
    try { await resend(); msg.textContent = tt('We hebben een nieuwe code gestuurd. De vorige werkt niet meer.'); input.value = ''; input.focus(); wait = 60; }
    catch (err) { msg.textContent = err.message; wait = 10; }
    count(); clearInterval(tick);
    tick = setInterval(() => { wait--; count(); if (wait <= 0 || !form.isConnected) clearInterval(tick); }, 1000);
  };
  setTimeout(() => input.focus({ preventScroll: true }), 250);
}

// 'Check je mail': code invullen. Bevestigt iemand met de link (ook in een ander venster), dan gaat dit scherm vanzelf verder.
function openVerifySheet(p) {
  document.querySelectorAll('.sheet-backdrop').forEach(b => b.remove());
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Check je mail')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
    <div class="verify-box">
      <div class="verify-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6.5L20.5 7"/></svg></div>
      <p class="acc-sheet-text">${p.fromLogin ? tt('Je e-mailadres is nog niet bevestigd. ') : ''}${tt('We hebben een code gestuurd naar')}<br><b>${esc(p.email)}</b></p>
      <p class="acc-sheet-text">${tt('Vul de 6 cijfers hieronder in, of tik op de knop in de mail.')}</p>
      ${codeFormHtml()}
      <p class="small-note">${tt('Geen mail gekregen? Kijk ook in je map met ongewenste mail. Verkeerd adres?')} <button type="button" class="link" data-other>${tt('Ander e-mailadres')}</button></p>
    </div>`, tt('Check je mail'));
  let finished = false;
  const done = async user => {
    if (finished) return; finished = true;
    clearInterval(poll); s.close();
    if (typeof Sync.onSignIn === 'function') Sync.onSignIn(user);
  };
  bindCodeForm(s.el, {
    submit: async code => { const d = await Sync.verifyEmail({ email: p.email, code }); if (d.user) await done(d.user); },
    resend: () => Sync.publicCall('verify_resend', { email: p.email, appUrl: location.origin + location.pathname }),
  });
  s.$('[data-other]').onclick = () => { finished = true; clearInterval(poll); s.close(); setTimeout(() => openSignupSheet({ name: p.name, password: p.password }), 220); };
  // Bevestigd met de link? Dan zelf inloggen met het wachtwoord dat net is ingevuld.
  const check = async () => {
    if (finished || document.visibilityState !== 'visible') return;
    if (!s.el.isConnected) { clearInterval(poll); return; }
    try {
      const r = await Sync.publicCall('verify_poll', { email: p.email });
      if (!r.verified || finished) return;
      if (p.password) { const user = await Sync.signIn(p.email, p.password); await done(user); }
      else { finished = true; clearInterval(poll); s.close(); toast(tt('Je e-mailadres is bevestigd. Log nu in.')); }
    } catch { /* volgende keer opnieuw */ }
  };
  const poll = setInterval(check, 4000);
  document.addEventListener('visibilitychange', check);
}
Sync.onUnverified = p => openVerifySheet({ ...p, fromLogin: true });

// Link uit de mail: e-mailadres bevestigen (een nieuw account is daarna meteen ingelogd)
const verifyHandled = new Set();
async function renderVerifyLink(token) {
  document.body.dataset.page = 'welcome';
  bareHeader();
  if (verifyHandled.has(token)) { location.replace('#/'); return; }
  verifyHandled.add(token);
  view.innerHTML = `
    <section class="acc-welcome acc-reset">
      <h1 class="welcome-logo">Ricetta</h1>
      <div class="login-col" id="vfBox"><p class="acc-lead">${tt('Even je e-mailadres bevestigen…')}</p></div>
    </section>`;
  const box = $('#vfBox');
  try {
    const d = await Sync.verifyEmail({ token });
    if (d.purpose === 'email') {
      if (loggedIn()) await Sync.refreshMe().catch(() => {});
      toast(tt('Je nieuwe e-mailadres is bevestigd'));
      location.replace(loggedIn() ? '#/settings/account' : '#/');
      return;
    }
    const phoneBrowser = (isIOS || isAndroid) && !isStandalone();
    box.innerHTML = `
      <h2 class="login-title">${tt('Bevestigd!')}</h2>
      <p class="acc-lead">${tt('Welkom bij Ricetta, {n}. Je account is klaar.', { n: esc(d.user.name) })}</p>
      ${phoneBrowser ? tt('<p class="acc-lead">Maakte je je account aan in de app op je beginscherm? Ga daar dan terug: die gaat vanzelf verder.</p>') : ''}
      <button class="btn" id="vfGo">${phoneBrowser ? tt('Verder in de browser') : tt('Aan de slag')}</button>`;
    $('#vfGo').onclick = () => { history.replaceState(null, '', '#/'); Sync.onSignIn(d.user); };
  } catch (err) {
    box.innerHTML = `
      <h2 class="login-title">${tt('Link verlopen')}</h2>
      <p class="acc-lead">${esc(tt(err.message))} ${tt('Al bevestigd? Log dan in met je e-mailadres en wachtwoord. Nog niet? Log ook gewoon in: dan sturen we je een nieuwe code.')}</p>
      <button class="btn" id="vfGo">${tt('Naar inloggen')}</button>`;
    $('#vfGo').onclick = () => location.replace('#/');
  }
}

// Beheerder: melding bij nieuwe accountaanvragen (stipje op het tandwiel en een berichtje)
Sync.onChange(() => {
  const s = Sync.status(), n = (s.user && s.user.admin && s.me && s.me.requests) || 0;
  document.body.classList.toggle('has-requests', n > 0);
  let seen = 0;
  try { seen = +localStorage.getItem('ricetta-requests-seen') || 0; } catch { /* */ }
  if (n > seen) toast(n === 1 ? tt('Er is een nieuw account aangevraagd') : tt('Er zijn {n} accounts aangevraagd', { n }));
  if (n !== seen) try { localStorage.setItem('ricetta-requests-seen', String(n)); } catch { /* */ }
});

// Tijdelijk wachtwoord tonen (na aanmaken of opnieuw instellen)
function showTempPassword(s, name, pw, title) {
  s.el.querySelector('.sheet').innerHTML = `
    <div class="sheet-head"><h3>${esc(title)}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
    <p class="acc-sheet-text">${tt('Geef {n} deze naam en dit tijdelijke wachtwoord, bijvoorbeeld via een berichtje. Bij de eerste keer inloggen kiest {n} zelf een nieuw wachtwoord.', { n: esc(name) })}</p>
    <div class="pw-box"><div><small>${tt('Naam')}</small><b>${esc(name)}</b></div></div>
    <div class="pw-box"><div><small>${tt('Tijdelijk wachtwoord')}</small><b class="pw-mono">${esc(pw)}</b></div><button class="link" id="copyPw">${tt('Kopieer')}</button></div>
    <button class="btn" data-close>${tt('Klaar')}</button>`;
  s.$('#copyPw').onclick = async () => {
    try { await navigator.clipboard.writeText(`Naam: ${name}\nWachtwoord: ${pw}`); s.$('#copyPw').textContent = tt('✓ Gekopieerd'); } catch { toast(tt('Kopiëren lukte niet')); }
  };
}

// Namen van de kanalen uit via.js
const VIA_NAMES = { google: 'Google', zoekmachine: tt('Andere zoekmachine'), instagram: 'Instagram', facebook: 'Facebook', pinterest: 'Pinterest',
  groep: tt('Kookgroep'), blog: tt('Blog'), pers: tt('Pers'), deellink: tt('Gedeeld recept') };
async function drawUsage(box) {
  box.innerHTML = loaderHtml(tt('Cijfers ophalen…'));
  let st;
  try { st = await Sync.call('stats'); } catch (err) { box.innerHTML = `<p class="small-note">${esc(/Onbekende actie/.test(err.message) ? tt('Zet eerst de nieuwe api.php op de server.') : err.message)}</p>`; return; }
  const since = st.since ? new Date(String(st.since).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') + 'T12:00').toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const tile = (t, d) => `<div class="us-tile"><b>${d.devices}</b><span>${t}</span><small>${tt('{n} met account', { n: d.account })}<br>${tt('{n} zonder', { n: d.devices - d.account })}</small></div>`;
  // Toestellen zonder account: hoeveel eigen recepten (een oudere api.php stuurt dit nog niet mee)
  const o = st.own30;
  const ownTile = (n, t) => `<div class="us-tile"><b>${n}</b><span>${t}</span></div>`;
  const own = o ? `<p><b>${tt('Eigen recepten zonder account')}</b></p>
    <div class="us-grid" id="usOwn">${ownTile(o.none, tt('Geen'))}${ownTile(o.few, tt('1 tot 5'))}${ownTile(o.many, tt('Meer dan 5'))}${ownTile(o.unknown, tt('Onbekend'))}</div>
    <p class="small-note">${tt('Aantal toestellen in de laatste 30 dagen, zonder het startrecept en het startkookboek. Onbekend: daar is de nieuwe versie nog niet geopend.')}</p>` : '';
  // Herkomst van nieuwe toestellen (een oudere api.php stuurt dit nog niet mee)
  const via = !st.via90 ? '' : `<p><b>${tt('Waar nieuwe mensen vandaan komen')}</b></p>
    ${st.via90.length ? `<ul class="us-via" id="usVia">${st.via90.map(v => `<li><b>${esc(VIA_NAMES[v.via] || v.via)}</b><span>${tt('{n} nieuw', { n: v.devices })}</span><small>${tt('{n} ingelogd', { n: v.account })} · ${tt('{n} met eigen recepten zonder account', { n: v.own })}</small></li>`).join('')}</ul>` : `<p class="small-note">${tt('Nog niemand geteld.')}</p>`}
    <p class="small-note">${tt('Nieuwe toestellen in de laatste 90 dagen. Zet in je berichten een link met het kanaal erachter, bijvoorbeeld <b>ricetta-app.nl/?via=instagram</b>. Dat kan met: {list}.', { list: ['google', 'instagram', 'facebook', 'pinterest', 'groep', 'blog', 'pers'].join(', ') })}</p>`;
  box.innerHTML = `<div class="us-grid">${tile(tt('Vandaag'), st.today)}${tile(tt('7 dagen'), st.week)}${tile(tt('30 dagen'), st.month)}${tile(tt('12 maanden'), st.year)}</div>
    <p class="small-note">${tt('Geteld worden <b>toestellen</b>: wie Ricetta op telefoon én laptop gebruikt, telt twee keer.')} ${tn(st.month.installed, '{n} toestel heeft de app op het beginscherm.', '{n} toestellen hebben de app op het beginscherm.')} ${tn(st.activeAccounts30, '{n} account was de afgelopen 30 dagen actief.', '{n} accounts waren de afgelopen 30 dagen actief.')}${since ? ' ' + tt('Geteld sinds {d}.', { d: since }) : ''}</p>${own}${via}`;
}
function starterSub() {
  const n = state.recipes.filter(r => r.starter).length, en = state.recipes.filter(r => r.starter === 'en').length;
  if (!n) return tt('Nog leeg: kies recepten voor nieuwe gebruikers');
  return en ? tt('{nl} Nederlands · {en} Engels', { nl: n - en, en }) : tn(n, '{n} recept voor nieuwe gebruikers', '{n} recepten voor nieuwe gebruikers');
}
function lastSeenText(u) {
  if (!u.lastSeen) return tt('nog niet ingelogd');
  const d = new Date(u.lastSeen), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (days === 0) return tt('vandaag actief');
  if (days === 1) return tt('gisteren actief');
  if (days < 7) return `${days} dagen geleden actief`;
  return tt('actief op {d}', { d: d.toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long' }) });
}

const FAIL_REASONS = { blocked: 'geblokkeerd', norecipe: tt('geen recept gevonden'), http: tt('foutmelding van de site'), error: 'mislukt', iphone: tt('ook via iPhone niet') };
// Inklapbaar kopje in de stijl van de instellingen; blijft open zolang je in de app bent
const stOpen = new Set();
function stFold(id, icon, t, sub, body, right = '') {
  return `<li><details class="st-fold" data-f="${id}"${stOpen.has(id) ? ' open' : ''}><summary class="st-row"><span class="st-ic">${icon}</span><span class="st-tx"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="st-right">${right}<span class="st-chev st-fold-chev">${ST_ICONS.next}</span></span></summary><div class="st-fold-body">${body}</div></details></li>`;
}
function bindFolds(el) {
  el.querySelectorAll('details.st-fold').forEach(d => d.addEventListener('toggle', () => { d.open ? stOpen.add(d.dataset.f) : stOpen.delete(d.dataset.f); }));
}
// Beheer → Technische checks → Cronjob: wanneer cron.php liep en of de wekkermeldingen aankomen
function loadCronState(el) {
  if (!el) return;
  el.textContent = tt('Controleren…');
  Sync.call('cron_status').then(c => {
    if (!el.isConnected) return;
    if (!c.start) { el.textContent = tt('Nog nooit gelopen. Stel de cronjob in (zie LEESMIJ).'); return; }
    const ago = Math.round((c.now - c.last) / 60000), len = Math.round((c.last - c.start) / 1000);
    const t = new Date(c.start).toLocaleTimeString(I18N.locale, { hour: '2-digit', minute: '2-digit' });
    const hm = ms => new Date(ms).toLocaleTimeString(I18N.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let sync = null; try { sync = JSON.parse(localStorage.getItem('ricetta-timer-sync')); } catch { /* */ }
    const lines = [
      `${tt('Laatst gestart om {t}, liep', { t })} ${len >= 90 ? Math.round(len / 60) + ' min' : len + ' s'}${c.run ? ` (${tt('van de {n} min', { n: Math.round(c.run / 60) })})` : ''}. ${c.now - c.last < 10000 ? tt('Loopt nu.') : `${tt('Gestopt om {t}', { t: hm(c.last).slice(0, 5) })}${ago > 0 ? `, ${tt('{n} min geleden', { n: ago })}` : ''}.`}`,
      c.starts && c.starts.length ? `Laatste starts: ${c.starts.slice(-8).map(x => hm(x).slice(0, 5)).join(', ')}.` : '',
      c.hits ? (c.hits.length ? `${tt('Aanroepen van cron.php:')} ${c.hits.slice(-6).reverse().map(h => `${hm(h.at).slice(0, 5)} ${h.why === 'ok' ? tt('goed') : h.why}${h.run ? ` (run=${h.run})` : ' ' + tt('(zonder run)')}${h.ua ? `, ${h.ua.split(/[\s/]/)[0]}` : ''}`).join('; ')}.` : tt('cron.php is nog niet aangeroepen sinds deze versie.')) : '',
      c.timerDevices != null ? `${tt('Toestellen met wekkermelding aan: {a}. Wekkers in de wacht: {b}', { a: c.timerDevices, b: c.pending || 0 })}${c.next ? ` (${tt('eerstvolgende {t}', { t: hm(c.next) })})` : ''}.` : '',
      !('timerLast' in c) ? '' : c.timerLast ? `${tt('Laatste wekker: om {t}', { t: hm(c.timerLast.at) })} ${c.timerLast.status === -1 ? tt('niet verstuurd (wekkermelding staat uit op dat toestel)') : c.timerLast.status >= 200 && c.timerLast.status < 300 ? tt('verstuurd') : tt('mislukt (pushdienst gaf {s})', { s: c.timerLast.status })}.` : tt('Nog geen wekker verstuurd.'),
      `${tt('Dit toestel: wekkermelding {a}, kookwekker', { a: Push.on('timer') ? tt('aan') : tt('uit') })} ${Timers.getMode() === 'app' ? tt('‘In de app’') : tt('‘Klok-app’ (dan geen melding)')}${sync ? `; ${tn(sync.n, 'laatst {n} wekker doorgegeven om {t}', 'laatst {n} wekkers doorgegeven om {t}', { t: hm(sync.at) })}${sync.err ? ` — ${tt('mislukt')}: ${sync.err}` : ''}` : tt('; nog geen wekker doorgegeven')}.`,
    ];
    el.innerHTML = lines.filter(Boolean).map(esc).join('<br>');
  }).catch(e => { el.textContent = /Onbekende actie/.test(e.message) ? tt('Upload eerst de nieuwe api.php.') : e.message; });
}
// Gebruikersbeheer, in Instellingen → Beheer (host = het vak waarin het komt)
async function renderUsers(host) {
  const seq = routeSeq;
  const me = Sync.status().user;
  if (!host || !me || !me.admin) return;
  host.innerHTML = `<section class="settings">${loaderHtml(tt('Beheer ophalen…'))}</section>`;
  let requests = [], fails = null;
  try {
    requests = await Sync.call('requests').catch(err => { if (!/Onbekende actie/.test(err.message)) throw err; return []; });   // oudere server: geen aanvragen
    fails = await Sync.call('import_fails').catch(() => null);   // oudere server: geen lijst
  }
  catch (err) { if (!isStale(seq)) host.innerHTML = `<section class="settings"><div class="card-box"><p>${esc(err.message)}</p></div></section>`; return; }
  if (isStale(seq) || !host.isConnected) return;
  const nFails = fails ? fails.reduce((n, f) => n + f.count, 0) : 0;
  host.innerHTML = `
    <ul class="st-list st-folds">
      ${requests.length ? stFold('aanvragen', ST_ICONS.inbox, requests.length === 1 ? tt('Nieuwe aanvraag') : tt('{n} nieuwe aanvragen', { n: requests.length }), tt('Goedkeuren of afwijzen'), `<div class="req-box"><ul class="users">
          ${requests.map(q => `
            <li>
              <div class="acc-avatar req-avatar" aria-hidden="true">${esc(q.name.charAt(0).toUpperCase())}</div>
              <div class="users-text"><b>${esc(q.name)}</b><small>${esc(q.email)} · ${lastSeenText({ lastSeen: q.created }).replace(tt('actief'), tt('aangevraagd')).replace('vandaag aangevraagd', tt('vandaag aangevraagd'))}</small></div>
            </li>
            <li class="req-actions"><button class="btn" data-approve="${q.id}">Goedkeuren</button><button class="btn ghost" data-reject="${q.id}">Afwijzen</button></li>`).join('')}
        </ul></div>`, `<span class="st-dot">${requests.length}</span>`) : ''}
      ${stFold('meldingen', ICONS.bug, tt('Meldingen'), (Sync.status().me?.feedback ? `${Sync.status().me.feedback} open` : tt('Fouten en ideeën van gebruikers')), '<div id="fbAdmin"></div>', Sync.status().me?.feedback ? `<span class="st-dot">${Sync.status().me.feedback}</span>` : '')}
      ${stFold('gebruikers', ICONS.people, tt('Gebruikers'), tt('Accounts en testaccounts'), `<div id="userList">${loaderHtml(tt('Gebruikers ophalen…'))}</div>`)}
      ${stFold('gebruik', ICONS.people, tt('Gebruik'), tt('Hoeveel toestellen de app gebruiken'), '<div id="usageBox"></div>')}
      ${stFold('start', ICONS.book, tt('Startkookboek'), starterSub(), `<p>${tt('Nieuwe gebruikers zonder recepten zien dit kookboek en kunnen de recepten in één keer overnemen. Alleen de recepten die je hier kiest staan erin; de rest van je recepten blijft privé.')}</p>
        <button class="btn ghost" id="starterPick">${tt('Recepten kiezen')}</button>`)}
      ${fails ? stFold('imports', ICONS.search, tt('Mislukte imports'), fails.length ? `${tn(fails.length, '{n} website', '{n} websites')} · ${tt('{n}× mislukt', { n: nFails })}` : tt('Nog geen'), `<p>${tt('Websites waarvan het ophalen van een recept niet lukte, met de meeste mislukte pogingen bovenaan.')}</p>
        ${fails.length ? `<ul class="fails">${fails.map(f => `
          <li>
            <div class="fail-top"><b>${esc(f.site)}</b><span class="fail-n">${f.count}×</span></div>
            <div class="fail-why">${Object.entries(f.reasons).map(([k, n]) => `<span class="fail-tag fail-${k}">${FAIL_REASONS[k] || k}${Object.keys(f.reasons).length > 1 ? ` ${n}` : ''}</span>`).join('')}</div>
            <small>${tn(f.users, '{n} persoon', '{n} mensen')} · ${tt('laatst op {d}', { d: new Date(f.last).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short' }) })}${f.status ? ` · code ${f.status}` : ''}</small>
            ${f.url ? `<a class="fail-url" href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.url.replace(/^https?:\/\/(www\.)?/, ''))}</a>` : ''}
            <button class="link fail-clear" data-fail="${esc(f.site)}">Wissen</button>
          </li>`).join('')}</ul>
          <button class="btn ghost" id="failsClear">${tt('Alles wissen')}</button>` : tt('<p class="small-note">Nog geen mislukte imports. 🎉</p>')}`) : ''}
    </ul>
    <div class="st-sec st-sec-gap" role="heading" aria-level="3">${tt('Technische checks')}</div>
    <ul class="st-list st-folds">
      ${stFold('cron', ICONS.timer, tt('Cronjob voor de wekker'), tt('Loopt cron.php en komen de wekkermeldingen aan?'), `<p class="cron-state" id="cronState">${tt('Controleren…')}</p>
        <button class="btn ghost" id="cronCheck">${tt('Opnieuw controleren')}</button>`)}
      ${stFold('mail', ST_ICONS.mail, tt('Mail'), tt('Testmail versturen'), `<p>${tt('Controleer of de server mail kan versturen, bijvoorbeeld de inloggegevens bij een goedgekeurde aanvraag.')}</p>
        <button class="btn ghost" id="mailTest">${tt('Testmail versturen')}</button>
        <p class="mail-result" id="mailResult" hidden></p>`)}
    </ul>`;
  bindFolds(host);
  const cf = host.querySelector('[data-f=cron]');
  if (cf.open) loadCronState($('#cronState'));
  cf.addEventListener('toggle', () => { if (cf.open) loadCronState($('#cronState')); });
  $('#cronCheck').onclick = () => loadCronState($('#cronState'));
  drawFeedbackAdmin();
  const uf = host.querySelector('[data-f=gebruik]');
  const loadUsage = () => { if (uf.dataset.loaded) return; uf.dataset.loaded = '1'; drawUsage($('#usageBox')); };
  if (uf.open) loadUsage();
  uf.addEventListener('toggle', () => { if (uf.open) loadUsage(); });
  $('#starterPick')?.addEventListener('click', () => openStarterPicker(() => { const sub = host.querySelector('[data-f=start] .st-tx small, [data-f=start] small'); if (sub) sub.textContent = starterSub(); }));
  // Gebruikers pas ophalen als je het kopje openklapt
  const gf = host.querySelector('[data-f=gebruikers]');
  if (gf.open) drawUserList($('#userList'));
  gf.addEventListener('toggle', () => { if (gf.open && !gf.dataset.loaded) drawUserList($('#userList')); });

  host.querySelectorAll('[data-fail]').forEach(b => b.onclick = async () => { await Sync.call('import_fails_clear', { site: b.dataset.fail }).catch(e => toast(e.message)); renderUsers(host); });
  if ($('#failsClear')) $('#failsClear').onclick = async () => { if (!confirm(tt('Alle mislukte imports wissen?'))) return; await Sync.call('import_fails_clear', {}).catch(e => toast(e.message)); renderUsers(host); };

  host.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => {
    const q = requests.find(x => x.id === +b.dataset.approve);
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Aanvraag goedkeuren')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <form id="apForm" autocomplete="off">
        <label class="sheet-label">${tt('Naam')}<input name="name" maxlength="40" value="${esc(q.name)}" required></label>
        ${q.taken ? `<p class="acc-sheet-text warn">${tt('Er is al iemand met de naam {n}. Pas de naam aan, bijvoorbeeld met de achternaam erbij.', { n: esc(q.name) })}</p>` : ''}
        <p class="acc-sheet-text">Er wordt een account aangemaakt met een tijdelijk wachtwoord. De inloggegevens gaan per mail naar <strong>${esc(q.email)}</strong>.</p>
        <p class="sync-msg" id="apMsg" hidden></p>
        <button class="btn" type="submit">${tt('Goedkeuren en mailen')}</button>
      </form>`, tt('Aanvraag goedkeuren'));
    const form = s.$('#apForm'), msg = s.$('#apMsg');
    form.onsubmit = async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true; msg.hidden = false; msg.textContent = tt('Bezig…');
      try {
        const res = await Sync.call('request_approve', { id: q.id, name: form.name.value.trim(), appUrl: location.origin + location.pathname });
        showTempPassword(s, res.name, res.password, tt('Account voor {n}', { n: res.name }));
        s.$('.acc-sheet-text').innerHTML = res.mailed
          ? tt('✓ De inloggegevens zijn gemaild naar <strong>{e}</strong>. Hieronder staan ze ook, voor als de mail niet aankomt.', { e: esc(res.email) })
          : tt('⚠️ De mail naar <strong>{e}</strong> kon niet worden verstuurd. Geef deze gegevens zelf door, bijvoorbeeld via een berichtje.', { e: esc(res.email) });
        renderUsers(host); Sync.refreshMe().catch(() => {});
      } catch (err) { msg.textContent = err.message; btn.disabled = false; }
    };
  });
  host.querySelectorAll('[data-reject]').forEach(b => b.onclick = async () => {
    const q = requests.find(x => x.id === +b.dataset.reject);
    if (!confirm(tt('De aanvraag van {n} afwijzen? Er wordt geen mail verstuurd en de gegevens worden verwijderd.', { n: q.name }))) return;
    try { await Sync.call('request_reject', { id: q.id }); toast(tt('Aanvraag afgewezen')); renderUsers(host); Sync.refreshMe().catch(() => {}); }
    catch (err) { toast(err.message); }
  });

  $('#mailTest').onclick = async () => {
    const out = $('#mailResult'), btn = $('#mailTest');
    btn.disabled = true; out.hidden = false; out.className = 'mail-result'; out.textContent = tt('Versturen…');
    try {
      const t = await Sync.call('mail_test');
      if (t.reason === 'no_admin_email') out.innerHTML = tt('⚠️ In config.php staat geen <code>ADMIN_EMAIL</code> (of hij is leeg). Zet daar je eigen e-mailadres in.');
      else if (t.reason === 'bad_admin_email') out.innerHTML = tt('⚠️ <code>ADMIN_EMAIL</code> in config.php is geen geldig e-mailadres: <strong>{e}</strong>.', { e: esc(t.to) });
      else if (t.sent) { out.classList.add('good'); out.innerHTML = tt('✓ De server heeft een testmail verstuurd{via} naar <strong>{to}</strong>, met als afzender <strong>{from}</strong>. Komt hij binnen een paar minuten niet aan (ook niet bij ongewenste mail), dan weigert je mailprovider waarschijnlijk deze afzender. Zet dan in config.php bij <code>MAIL_FROM</code> een e-mailadres dat bij Webreus echt bestaat.', { via: t.method === 'smtp' ? ' via SMTP' : '', to: esc(t.to), from: esc(t.from) }); }
      else if (t.method === 'smtp') out.innerHTML = `${tt('✗ Versturen via SMTP lukte niet (afzender {f}).', { f: esc(t.from) })}<br><strong>${tt('Reden:')}</strong> ${esc(t.error || tt('onbekend'))}`;
      else out.innerHTML = tt('✗ De server kon geen mail versturen (afzender {f}). Bij Webreus werkt de gewone mailfunctie van PHP niet: stel in config.php versturen via <strong>SMTP</strong> in (<code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_SECURE</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>).', { f: esc(t.from) });
    } catch (err) {
      out.textContent = /Onbekende actie/.test(err.message) ? tt('Upload eerst de nieuwe api.php naar je server.') : err.message;
    }
    btn.disabled = false;
  };


}

// Instellingen → Beheer → Gebruikers: lijst met accounts en de testaccounts (pas bij openklappen opgehaald)
async function drawUserList(box) {
  if (!box) return;
  const me = Sync.status().user;
  box.closest('details').dataset.loaded = '1';
  let users;
  try { users = await Sync.call('users'); }
  catch (err) { box.innerHTML = `<p>${esc(err.message)}</p>`; delete box.closest('details').dataset.loaded; return; }
  if (!box.isConnected) return;
  const sub = box.closest('details').querySelector('summary small');
  if (sub) sub.textContent = `${tn(users.filter(u => !u.test).length, '{n} account', '{n} accounts')}${users.some(u => u.test) ? ` · ${tt('{n} testaccounts', { n: users.filter(u => u.test).length })}` : ''}`;
  box.innerHTML = `<p>${tt('Iedereen heeft een eigen receptenverzameling. Alleen jij als beheerder ziet deze lijst; wélke recepten iemand heeft, zie je niet.')}</p>
        <ul class="users">
          ${users.map(u => `
            <li>
              <div class="acc-avatar" aria-hidden="true">${esc(u.name.charAt(0).toUpperCase())}</div>
              <div class="users-text"><b>${esc(u.name)}${u.admin ? ' <span class="acc-role">beheerder</span>' : ''}${u.test ? ' <span class="acc-role test-role">test</span>' : ''}</b>
                <small>${tn(u.recipes, '{n} recept', '{n} recepten')} · ${lastSeenText(u)}${u.mustChange && u.lastSeen ? tt(' · moet nog een wachtwoord kiezen') : ''}${u.verified === false ? tt(' · e-mail nog niet bevestigd') : ''}</small>
                ${u.email ? `<a class="users-mail" href="mailto:${esc(u.email)}">${esc(u.email)}</a>` : u.test ? '' : tt('<small class="users-nomail">geen e-mailadres</small>')}</div>
              ${u.id === me.id ? '' : `<button class="icon-btn users-more" data-id="${u.id}" aria-label="${tt('Opties voor {n}', { n: esc(u.name) })}">⋯</button>`}
            </li>`).join('')}
        </ul>
        <button class="btn" id="newUser">${tt('+ Nieuwe gebruiker')}</button>
    <h4 class="st-subhead">${tt('Testaccounts')}</h4>
    <p>${tt('Vier testaccounts met Italiaanse namen (Giulia, Marco, Francesca en Lorenzo) met 20, 30, 40 en 50 verzonnen recepten. Alleen jij ziet ze: ze delen hun recepten alleen met jou en staan voor anderen niet in de lijst met mensen.')}</p>
        ${users.some(u => u.test)
          ? `<button class="btn ghost" id="testMake">${tt('Opnieuw aanmaken')}</button><button class="btn ghost danger" id="testRemove">${tt('Testaccounts verwijderen')}</button>`
          : `<button class="btn ghost" id="testMake">${tt('Testaccounts aanmaken')}</button>`}
        <p class="mail-result" id="testResult" hidden></p>`;
  const testRun = async remove => {
    if (remove && !confirm(tt('De testaccounts en al hun recepten verwijderen?'))) return;
    if (!remove && users.some(u => u.test) && !confirm(tt('De testaccounts opnieuw aanmaken? Hun recepten worden vervangen.'))) return;
    const res = $('#testResult'); res.hidden = false; res.textContent = tt('Bezig…');
    box.querySelectorAll('#testMake, #testRemove').forEach(b => { b.disabled = true; });
    try {
      const out = await Sync.call('test_accounts', remove ? { remove: true } : {});
      shareStore.clear();
      toast(remove ? tt('Testaccounts verwijderd') : `Klaar: ${out.accounts.map(a => `${a.name} (${a.recipes})`).join(', ')}`);
      drawUserList(box);
    } catch (err) {
      res.textContent = /Onbekende actie/.test(err.message) ? tt('Dit werkt pas als de server is bijgewerkt (nieuwe api.php).') : err.message;
      box.querySelectorAll('#testMake, #testRemove').forEach(b => { b.disabled = false; });
    }
  };
  if ($('#testMake')) $('#testMake').onclick = () => testRun(false);
  if ($('#testRemove')) $('#testRemove').onclick = () => testRun(true);
  $('#newUser').onclick = () => {
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Nieuwe gebruiker')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <form id="newForm" autocomplete="off">
        <label class="sheet-label">${tt('Naam')}<input name="name" maxlength="40" autocapitalize="words" autocorrect="off" spellcheck="false" required></label>
        <p class="acc-sheet-text">${tt('De app maakt een tijdelijk wachtwoord. Dat geef je door; bij de eerste keer inloggen kiest de nieuwe gebruiker zelf een wachtwoord.')}</p>
        <p class="sync-msg" id="newMsg" hidden></p>
        <button class="btn" type="submit">${tt('Account aanmaken')}</button>
      </form>`, tt('Nieuwe gebruiker'));
    setTimeout(() => s.$('input[name=name]')?.focus(), 250);
    const form = s.$('#newForm'), msg = s.$('#newMsg');
    form.onsubmit = async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = await Sync.call('user_create', { name: form.name.value });
        showTempPassword(s, r.name, r.password, tt('Account voor {n}', { n: r.name }));
        drawUserList(box);
      } catch (err) { msg.hidden = false; msg.textContent = err.message; btn.disabled = false; }
    };
  };

  box.querySelectorAll('.users-more').forEach(b => b.onclick = () => {
    const u = users.find(x => x.id === +b.dataset.id);
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${esc(u.name)}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <p class="acc-sheet-text">${tn(u.recipes, '{n} recept', '{n} recepten')} · ${lastSeenText(u)}</p>
      ${u.email ? `<button class="btn" id="mailPw">${tt('Inloggegevens opnieuw mailen')}</button>
      <p class="acc-sheet-text small-note">${tt('{n} krijgt een nieuw tijdelijk wachtwoord per mail op {e}.', { n: esc(u.name), e: esc(u.email) })}</p>` : ''}
      <button class="btn ghost" id="resetPw">${tt('Nieuw tijdelijk wachtwoord geven')}</button>
      <p class="acc-sheet-text small-note">${tt('Handig als {n} het wachtwoord kwijt is. {n} wordt dan overal uitgelogd.', { n: esc(u.name) })}</p>
      <button class="btn danger" id="delUser">${tt('Account verwijderen')}</button>
      <p class="sync-msg" id="optMsg" hidden></p>`, tt('Opties voor {n}', { n: u.name }));
    const msg = s.$('#optMsg');
    s.$('#mailPw')?.addEventListener('click', async () => {
      if (!confirm(tt('{n} een nieuw tijdelijk wachtwoord mailen? Het oude wachtwoord werkt dan niet meer.', { n: u.name }))) return;
      const btn = s.$('#mailPw'); btn.disabled = true; btn.textContent = tt('Bezig…');
      try {
        const r = await Sync.call('user_reset', { id: u.id, mail: true, appUrl: location.origin + location.pathname });
        showTempPassword(s, r.name, r.password, tt('Inloggegevens voor {n}', { n: r.name }));
        s.$('.acc-sheet-text').innerHTML = r.mailed
          ? tt('✓ De nieuwe inloggegevens zijn gemaild naar <strong>{e}</strong>. Hieronder staan ze ook, voor als de mail niet aankomt.', { e: esc(r.email) })
          : tt('⚠️ De mail naar <strong>{e}</strong> kon niet worden verstuurd. Geef deze gegevens zelf door, bijvoorbeeld via een berichtje.', { e: esc(r.email || u.email) });
        drawUserList(box);
      } catch (err) { msg.hidden = false; msg.textContent = err.message; btn.disabled = false; btn.textContent = tt('Inloggegevens opnieuw mailen'); }
    });
    s.$('#resetPw').onclick = async () => {
      try { const r = await Sync.call('user_reset', { id: u.id }); showTempPassword(s, r.name, r.password, tt('Nieuw wachtwoord')); drawUserList(box); }
      catch (err) { msg.hidden = false; msg.textContent = err.message; }
    };
    s.$('#delUser').onclick = async () => {
      if (!confirm(tn(u.recipes, '{u} en het recept van {u} verwijderen? Dit kan niet ongedaan worden gemaakt.', '{u} en alle {n} recepten van {u} verwijderen? Dit kan niet ongedaan worden gemaakt.', { u: u.name }))) return;
      try { await Sync.call('user_delete', { id: u.id }); s.close(); toast(tt('{n} is verwijderd', { n: u.name })); drawUserList(box); }
      catch (err) { msg.hidden = false; msg.textContent = err.message; }
    };
  });

}

// Na in- of uitloggen: alles opnieuw laden en naar het overzicht
async function reloadAll() {
  await loadRecipes();
  await Shopping.load();
  await AppSettings.load();
}
async function afterSignOut() {
  shareStore.clear();
  setTryMode(false);   // volgende gebruiker ziet weer het welkomstscherm
  await reloadAll();
  toast(tt('Je bent uitgelogd'));
  if ((location.hash || '#/') !== '#/') location.hash = '#/'; else route();
}
Sync.onSignIn = async user => {
  await reloadAll();
  Samen.soon(100); Omgeving.soon(150);   // gedeelde boodschappenlijsten en samen plannen ophalen
  if (!user.mustChange) toast(`Welkom, ${user.name}`);
  if ((location.hash || '#/') !== '#/' && !user.mustChange) location.hash = '#/'; else route();
};
Sync.onSignOut = afterSignOut;
Sync.onPasswordButton = openPasswordSheet;
Sync.onEmailButton = () => openEmailSheet(false);

/* ---------- E-mailadres: één keer vriendelijk vragen, aan te passen bij Account ---------- */
const EMAIL_ASKED = 'ricetta-email-asked';
function openEmailSheet(ask) {
  const cur = Sync.status().me?.email || '';
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${ask ? tt('Je e-mailadres') : 'E-mailadres'}</h3><button class="text-btn" data-close>${ask ? tt('Later') : tt('Annuleer')}</button></div>
    <form id="emForm" autocomplete="on">
      <p class="acc-sheet-text">${ask ? tt('Voeg je e-mailadres toe. Daarmee log je voortaan in, en je krijgt een nieuw wachtwoord als je het kwijt bent.') : tt('Hiermee log je in. We sturen een code naar het nieuwe adres; pas als je die invult, gaat het nieuwe adres in.')}</p>
      <label class="sheet-label">${tt('E-mailadres')}<input type="email" name="email" autocomplete="email" inputmode="email" value="${esc(cur)}" placeholder="${tt('naam@voorbeeld.nl')}" required></label>
      <p class="small-note">${tt('Alleen jij en de beheerder zien je e-mailadres. Het wordt niet gedeeld en niet voor reclame gebruikt.')}</p>
      <p class="sync-msg" id="emMsg" hidden></p>
      <button class="btn" type="submit">${tt('Stuur een code')}</button>
    </form>`, 'E-mailadres');
  const appUrl = location.origin + location.pathname;
  const form = s.$('#emForm');
  form.onsubmit = async e => {
    e.preventDefault();
    const msg = s.$('#emMsg'), btn = form.querySelector('button[type=submit]');
    msg.hidden = false; msg.textContent = tt('Versturen…'); btn.disabled = true;
    try {
      const d = await Sync.call('set_email', { email: form.email.value.trim(), appUrl });
      try { localStorage.setItem(EMAIL_ASKED, String(Date.now())); } catch { /* */ }
      if (!d.pending) { s.close(); toast(tt('Dit is al je e-mailadres')); return; }
      s.el.querySelector('.sheet').innerHTML = `
        <div class="sheet-head"><h3>${tt('Check je mail')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
        <p class="acc-sheet-text">${tt('We hebben een code gestuurd naar <b>{e}</b>. Vul de 6 cijfers in, of tik op de knop in de mail.', { e: esc(d.email) })}</p>
        ${codeFormHtml()}`;
      bindCodeForm(s.el, {
        submit: async code => {
          await Sync.call('verify_email', { code, appUrl });
          await Sync.refreshMe().catch(() => {});
          s.close(); toast(tt('Je e-mailadres is bevestigd'));
        },
        resend: () => Sync.call('verify_resend', { appUrl }),
      });
    } catch (err) { msg.textContent = /Onbekende actie/.test(err.message) ? tt('Dit werkt pas als de server is bijgewerkt (nieuwe api.php).') : err.message; btn.disabled = false; }
  };
  // 'Later' of wegtikken: over twee weken nog eens vragen
  if (ask) s.el.addEventListener('click', e => { if (e.target === s.el || e.target.closest('[data-close]')) { try { localStorage.setItem(EMAIL_ASKED, String(Date.now())); } catch { /* */ } } });
  if (!ask) setTimeout(() => form.email.focus(), 250);
}
let emailChecked = false;
async function maybeAskEmail() {
  if (emailChecked || !loggedIn() || Sync.status().user?.mustChange) return;
  emailChecked = true;
  let last = 0; try { last = +localStorage.getItem(EMAIL_ASKED) || 0; } catch { /* */ }
  if (Date.now() - last < 14 * 864e5) return;
  const me = await Sync.refreshMe().catch(() => null);
  if (!me || me.email || !('email' in me)) return;   // al ingevuld, of oude server zonder e-mail
  setTimeout(() => { if (!document.querySelector('.sheet-backdrop')) openEmailSheet(true); }, 1500);
}

/* ---------- Delen met andere gebruikers ---------- */
// Recepten sturen (komen in het postvak van de ander) en in elkaars Ricette kijken.
// Bij je Ricette horen alleen recepten met r.shared = true; wie mag kijken stel je in bij Instellingen.

const SHARE_KEY = 'ricetta-share';   // laatst bekende eigen instellingen (voor nieuwe recepten)
const shareCache = () => { try { return JSON.parse(localStorage.getItem(SHARE_KEY)) || {}; } catch { return {}; } };
const setShareCache = v => { try { localStorage.setItem(SHARE_KEY, JSON.stringify({ ...shareCache(), ...v })); } catch { /* */ } };
// Korte naam van de keuze wie je recepten ziet; 'brigade' kent alleen een nieuwere api.php
const visName = v => tt(({ none: 'privé', brigade: 'je brigade', some: 'gedeeld', all: 'iedereen' })[v || 'none']);
// Wat een ja op een uitnodiging betekent voor je recepten
const shareLine = () => shareCache().visibility === 'brigade' ? tt('Diegene ziet dan ook jouw recepten, behalve wat op privé staat.') : tt('Deel je je recepten met je brigade, dan ziet diegene ze ook, behalve wat op privé staat.');
// Een recept bijwerken vanaf de nieuwste stand op dit toestel: een open scherm kan ouder zijn dan wat intussen is opgeslagen of binnengekomen
async function patchRecipe(id, patch) {
  const now = await DB.get(id);
  if (!now || now.deleted) return null;
  const next = { ...now, ...patch };
  await DB.put(next);
  return next;
}
const loggedIn = () => Sync.status().state === 'on';

// Accountknop in de menubalk: rondje met je eerste letter, met een kaartje (gegevens, instellingen, uitloggen)
function accBtnHtml(onSettings) {
  const s = Sync.status(), u = s.state === 'on' && s.user;
  const face = u ? esc((u.name || '?').charAt(0).toUpperCase()) : ICONS.user;
  return onSettings
    ? `<button class="icon-btn settings-btn acc-btn on${u ? '' : ' anon'}" id="settingsClose" aria-label="${tt('Instellingen sluiten')}" title="${tt('Terug naar waar je was')}" aria-current="page">${face}</button>`
    : `<button class="icon-btn settings-btn acc-btn${u ? '' : ' anon'}" data-acc aria-label="${u ? tt('Account: ') + esc(u.name) : tt('Account')}" aria-haspopup="true" aria-expanded="false">${face}</button>`;
}
const ACC_OUT = '<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>';
// Ricetta aanbevelen: een aanprijzend berichtje via WhatsApp, Berichten, mail enz.
async function tellFriends() {
  const url = APP_URL();
  const text = tt('Ken jij Ricetta al? 🍝\n\nAl mijn recepten op één plek, en het is gewoon leuk om te gebruiken:\n📲 Een recept van een website of uit een kookboek bewaar je in een paar tikken\n🛒 Met één druk staan alle ingrediënten op je boodschappenlijst, netjes opgeteld\n🎄 Stel een menu samen voor kerst of een etentje, de boodschappen komen vanzelf\n👩‍🍳 Kookstand met timers, en je scherm blijft gewoon aan\n🤝 En we kunnen elkaars recepten bekijken en bewaren\n\nWerkt op je telefoon, tablet en laptop. Probeer het hier:\n') + url;
  if (navigator.share) {
    try { await navigator.share({ title: tt('Ricetta, de receptenapp'), text }); } catch { /* geannuleerd */ }
    return;
  }
  try { await navigator.clipboard.writeText(text); toast(tt('Bericht gekopieerd: plak het in WhatsApp, een mail of een sms')); }
  catch { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); }
}
// Gekozen aantal porties per recept, op dit toestel (0 = standaard van het recept)
const SERV_KEY = 'recepten-porties';
function servPref(id, n) {
  let m = {}; try { m = JSON.parse(localStorage.getItem(SERV_KEY) || '{}') || {}; } catch { /* */ }
  if (n === undefined) return +m[id] || 0;
  if (n) m[id] = n; else delete m[id];
  try { localStorage.setItem(SERV_KEY, JSON.stringify(m)); } catch { /* geen opslag */ }
}
// Afgevinkte ingrediënten per menu en per recept, op dit toestel: { menu-id: { recept-id: [regels] } }.
// We bewaren de tekst van de regel (met een volgnummer bij dubbele regels), zodat een vinkje na het aanpassen
// van het recept niet op een ander ingrediënt terechtkomt. DB.clear (uitloggen) wist dit ook.
const MenuTicks = {
  KEY: 'recepten-menu-vinkjes',
  read() { try { const v = JSON.parse(localStorage.getItem(this.KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } },
  write(v) { try { localStorage.setItem(this.KEY, JSON.stringify(v)); } catch { /* geen opslag */ } },
  // Het menu waar je dit recept vanuit hebt geopend (ook als het een onderdeel is van een gerecht in dat menu), anders null
  menuFor(r) {
    const hit = state.fromMenu && (state.fromMenuDishes || []).some(d => {
      if (String(d.id) === String(r.id)) return true;
      const dish = recipeById(d.id);
      return !!dish && relatedOf(dish).parts.some(p => p && p.id === r.id);
    });
    return hit ? state.fromMenuKey || state.fromMenu : null;   // fromMenuKey: bij een weekplanning per dag
  },
  lineKeys(ingr) { const seen = new Map(); return ingr.map(l => { const n = seen.get(l) || 0; seen.set(l, n + 1); return n ? `${l}\n${n}` : l; }); },
  get(menuId, id) { const l = this.read()[menuId]?.[id]; return new Set(Array.isArray(l) ? l : []); },
  set(menuId, id, keys) {
    const all = this.read(), m = { ...all[menuId] };
    if (keys.length) m[id] = keys; else delete m[id];
    if (Object.keys(m).length) all[menuId] = m; else delete all[menuId];
    this.write(all);
  },
  forget(menuId) { const all = this.read(); if (menuId in all) { delete all[menuId]; this.write(all); } },
  rename(from, to) { const all = this.read(); if (from in all) { all[to] = all[from]; delete all[from]; this.write(all); } },
};
// Doorlopen kookstappen, op dezelfde manier bewaard
const MenuSteps = { ...MenuTicks, KEY: 'recepten-menu-stappen' };
// Hoe ver je bent met een recept in een menu, op de foto in de strook en op de pagina van het menu: een rood bolletje met het aantal ingrediënten dat je
// nog moet afvinken, één groen vinkje als ze allemaal zijn afgevinkt, twee als je alle kookstappen hebt doorlopen.
// Benodigdheden (onder hun eigen kopje) tellen niet mee.
function menuBadgeHtml(r, menuId = state.fromMenuKey || state.fromMenu) {
  const open = (store, all, count) => {
    const got = store.get(menuId, r.id), keys = MenuTicks.lineKeys(all);
    const own = all.map((l, i) => i).filter(i => count(all[i]));
    return { total: own.length, left: own.filter(i => !got.has(keys[i])).length };
  };
  const ingr = open(MenuTicks, ingrForShow(r), l => !l.startsWith('#') && !isTool(l));
  const steps = open(MenuSteps, lines(r.steps), l => !l.startsWith('#'));
  const badge = (cls, label, body) => `<span class="mr-badge ${cls}" role="img" aria-label="${label}">${body}</span>`;
  if (steps.total && !steps.left) return badge('ok two', tt('Alle stappen doorlopen'), ICONS.check + ICONS.check);
  if (!ingr.total) return '';
  if (!ingr.left) return badge('ok', tt('Alle ingrediënten afgevinkt'), ICONS.check);
  return badge('left', tn(ingr.left, 'Nog {n} ingrediënt af te vinken', 'Nog {n} ingrediënten af te vinken'), ingr.left);
}
function updateMenuBadge(r) {
  document.querySelectorAll('.mr-card').forEach(c => {
    if (c.dataset.id !== String(r.id)) return;
    c.querySelector('.mr-badge')?.remove();
    c.querySelector('.mr-ph').insertAdjacentHTML('beforeend', menuBadgeHtml(r));
  });
}
// Recept vanuit een menu: bovenin de menunaam en een strook met de recepten, net als de klantkaarten; vegen naar een ander recept opent dat recept
const menuList = r => { const l = (state.fromMenu && state.fromMenuDishes || []).filter(d => recipeById(d.id)); return l.length > 1 && l.some(d => String(d.id) === String(r.id)) ? l : null; };
function menuRailHtml(r) {
  const list = menuList(r); if (!list) return '';
  return `<div class="mr-bar"><a class="mr-menu" href="${Weeks.isWeek(state.fromMenu) ? Weeks.hashOf(state.fromMenu) : `#/menu/${encodeURIComponent(state.fromMenu)}`}">${Menus.MENU_ICON}<b>${esc(state.fromMenuTitle || tt('Menu'))}</b></a><div class="mr-rail" id="mrRail" aria-label="${tt('Recepten van {t}', { t: esc(state.fromMenuTitle || tt('het menu')) })}">${list.map((d, i) => { const x = recipeById(d.id);
    return `<button type="button" class="mr-card${d.id === r.id ? ' on' : ''}" data-id="${esc(d.id)}" data-course="${esc(d.course)}"${d.id === r.id ? ' aria-current="true"' : ''}>
      <span class="mr-ph"><img src="${esc(x.photo || placeholder(x.id))}" alt="">${menuBadgeHtml(x)}</span><span class="mr-tx"><small>${esc(tt(d.course))} · ${i + 1}/${list.length}</small><b>${esc(x.title)}</b></span></button>`; }).join('')}</div></div>`;
}
// Smalle schermen (iPhone, iPad staand): de strook staat bóven de knoppen Ingrediënten/Bereiding van de kookstand,
// daarom verhuist hij naar vlak onder de kopbalk. Breder: blijft in de pagina (rechterkolom of boven beide kolommen).
const MR_WIDE = matchMedia('(min-width: 900px)');
function placeMenuBar() {
  const bar = document.querySelector('.mr-bar'); if (!bar) return;
  if (MR_WIDE.matches) { if (!bar.closest('#view')) $('#view').prepend(bar); }
  else if (bar.nextElementSibling !== $('#cookSwitch')) $('#cookSwitch').before(bar);
}
MR_WIDE.addEventListener('change', placeMenuBar);
function bindMenuRail(view, r) {
  document.querySelectorAll('.mr-bar').forEach(b => { if (!view.contains(b)) b.remove(); });   // oude strook (vorig recept of vorige tekening)
  const rail = view.querySelector('#mrRail'); if (!rail) return;
  placeMenuBar();
  const cards = [...rail.querySelectorAll('.mr-card')], on = rail.querySelector('.mr-card.on');
  // Links uitgelijnd: het open recept staat altijd vooraan, dus de foto's staan steeds op dezelfde plek.
  // Rechts genoeg ruimte zodat ook het laatste recept vooraan kan staan.
  const pad = parseFloat(getComputedStyle(rail).paddingLeft) || 0;
  const last = cards[cards.length - 1];
  const end = document.createElement('span'); end.className = 'mr-end'; end.setAttribute('aria-hidden', 'true');
  const fit = () => { end.style.flex = `0 0 ${Math.max(0, rail.clientWidth - 2 * pad - last.offsetWidth - 10)}px`; };
  fit(); rail.append(end);
  if (window.ResizeObserver) new ResizeObserver(() => { fit(); rail.scrollLeft = left(rail.querySelector('.mr-card.on')); }).observe(rail);   // bijv. kookstand aan/uit
  const left = el => el.getBoundingClientRect().left - rail.getBoundingClientRect().left + rail.scrollLeft - pad;   // los van welke ouder 'positioned' is
  rail.scrollLeft = left(on);
  const open = el => { if (!el || el.dataset.id === r.id) return; state.fromMenuCourse = el.dataset.course; state.backStack = []; location.hash = '#/r/' + encodeURIComponent(el.dataset.id); };
  const nearest = () => cards.reduce((a, b) => Math.abs(left(b) - rail.scrollLeft) < Math.abs(left(a) - rail.scrollLeft) ? b : a);
  // Alleen een veeg van de gebruiker opent een ander recept (niet het plaatsen van de strook zelf)
  let t, touching = false, user = false;
  rail.addEventListener('touchstart', () => { touching = true; user = true; }, { passive: true });
  rail.addEventListener('touchend', () => { touching = false; }, { passive: true });
  ['wheel', 'pointerdown', 'keydown'].forEach(ev => rail.addEventListener(ev, () => { user = true; }, { passive: true }));
  rail.addEventListener('scroll', () => {
    clearTimeout(t);
    const n = nearest(); cards.forEach(c => c.classList.toggle('near', c === n));
    if (!user) return;
    t = setTimeout(function settle() { if (!rail.isConnected) return; if (touching) { t = setTimeout(settle, 120); return; } open(nearest()); }, 180);
  }, { passive: true });
  cards.forEach(c => c.onclick = () => { clearTimeout(t); open(c); });   // tikken opent meteen (op de iPad passen vaak alle recepten al in beeld)
}
// Vlaggetje in het accountmenu: wisselt tussen Nederlands en Engels (Britse vlag = naar het Engels)
const FLAGS = {
  en: '<svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><clipPath id="fgUk"><path d="M0 0v30h60V0z"/></clipPath><clipPath id="fgUk2"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath><g clip-path="url(#fgUk)"><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" clip-path="url(#fgUk2)" stroke="#C8102E" stroke-width="4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></g></svg>',
  nl: '<svg viewBox="0 0 9 6" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><rect width="9" height="6" fill="#21468B"/><rect width="9" height="4" fill="#fff"/><rect width="9" height="2" fill="#AE1C28"/></svg>',
};
function langFlag() {
  const to = I18N.lang === 'en' ? 'nl' : 'en';
  return `<button type="button" class="lang-flag" id="accFlag" data-to="${to}" lang="${to}" aria-label="${to === 'en' ? 'Switch to English' : 'Naar het Nederlands'}" title="${to === 'en' ? 'English' : 'Nederlands'}">${FLAGS[to]}</button>`;
}
function closeAccPop() {
  const pop = $('#accPop'); if (!pop) return;
  pop.remove(); document.querySelectorAll('[data-acc]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function openAccPop(btn) {
  closeAccPop();
  const s = Sync.status(), u = s.state === 'on' && s.user, me = s.me;
  const row = (href, icon, label, cls = '', id = '') => href
    ? `<a class="acc-row ${cls}" href="${href}">${icon}<span>${label}</span><i>›</i></a>`
    : `<button class="acc-row ${cls}" id="${id}">${icon}<span>${label}</span></button>`;
  const pop = document.createElement('div');
  pop.id = 'accPop'; pop.className = 'acc-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', tt('Account'));
  pop.innerHTML = u ? `
    <div class="acc-pop-who"><div class="acc-avatar">${esc((u.name || '?').charAt(0).toUpperCase())}</div>
      <div><b>${esc(u.name)}${u.admin ? `<span class="acc-role">${tt('beheerder')}</span>` : ''}</b>
      <small>${me ? `${tn(me.recipes, '{n} recept', '{n} recepten')} · ` : ''}${s.busy ? tt('bezig met back-up…') : tt('back-up') + ' ' + Sync.when(s.last)}</small></div></div>
    ${s.error ? `<p class="acc-pop-err">⚠️ ${esc(s.error)}</p>` : ''}
    <div class="acc-pop-id"><dl><dt>${tt('Naam')}</dt><dd>${esc(u.name)}</dd><dt>${tt('E-mail')}</dt><dd>${me && me.email ? esc(me.email) : tt('<i>nog niet ingevuld</i>')}</dd></dl>${langFlag()}</div>
    ${document.body.classList.contains('has-requests') ? row('#/gebruikers', ICONS.user, tt('Accountaanvragen'), 'new') : ''}
    ${Connecties.count() ? row(Connecties.PAGE, ICONS.people, tt('Nieuwe uitnodigingen'), 'new') : ''}
    ${row('#/settings', ICONS.gear, tt('Instellingen'))}
    ${row('', ACC_OUT, tt('Uitloggen'), 'out', 'accOut')}
    <button class="acc-tell" id="accTell">${ICONS.heart} ${tt('Ricetta aanbevelen')}</button>
    <a class="acc-ver" href="#/settings/nieuw">${tt('Versie')} ${esc(APP_VERSION.split(' · ')[0])} · ${tt('Wat is er nieuw')}</a>` : `
    <div class="acc-pop-who"><div class="acc-avatar anon">${ICONS.user}</div>
      <div>${tt('<b>Niet ingelogd</b>')}<small>${tt('Bewaar je recepten online en deel ze')}</small></div>${langFlag()}</div>
    ${row('#/settings/account', ICONS.user, tt('Inloggen'))}
    ${row('#/settings', ICONS.gear, tt('Instellingen'))}
    <button class="acc-tell" id="accTell">${ICONS.heart} ${tt('Ricetta aanbevelen')}</button>
    <a class="acc-ver" href="#/settings/nieuw">${tt('Versie')} ${esc(APP_VERSION.split(' · ')[0])} · ${tt('Wat is er nieuw')}</a>`;
  document.body.append(pop);
  const place = () => {
    const r = btn.getBoundingClientRect(), wide = innerWidth >= 700;
    pop.style.top = Math.round(r.bottom + 12) + 'px';
    if (wide) { pop.style.right = Math.max(12, Math.round(innerWidth - r.right - 4)) + 'px'; pop.style.setProperty('--arrow', Math.round(r.width / 2 + 4 - 6) + 'px'); }
    else pop.style.setProperty('--arrow', Math.round(innerWidth - 12 - r.right + r.width / 2 - 6) + 'px');
  };
  place();
  btn.setAttribute('aria-expanded', 'true');
  pop.addEventListener('click', e => { if (e.target.closest('a')) closeAccPop(); });
  $('#accTell')?.addEventListener('click', () => { closeAccPop(); tellFriends(); });
  $('#accFlag')?.addEventListener('click', e => {
    I18N.set(e.currentTarget.dataset.to);
    const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); location.replace(u.toString()); } else location.reload();
  });
  $('#accOut')?.addEventListener('click', async () => {
    closeAccPop();
    if (!confirm(tt('Uitloggen? Je recepten worden van dit toestel gehaald. Online blijven ze bewaard.'))) return;
    let done = await Sync.signOut();
    if (!done && confirm(tt('De laatste back-up lukte niet, dus wijzigingen van dit toestel kunnen verloren gaan. Toch uitloggen?'))) done = await Sync.signOut({ force: true });
    if (done) afterSignOut();
  });
  pop.querySelector('a,button')?.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acc]');
  if (b) { e.preventDefault(); $('#accPop') ? closeAccPop() : openAccPop(b); return; }
  if ($('#accPop') && !e.target.closest('#accPop')) closeAccPop();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#accPop')) { const b = document.querySelector('[data-acc]'); closeAccPop(); b?.focus(); } });
addEventListener('hashchange', closeAccPop);
addEventListener('resize', closeAccPop);

// Laden: pannetje met een roerende pollepel (zelfde lijnstijl als de iconen)
function loaderHtml(text = tt('Laden…')) {
  // het pannetje van het tabblad Recepten: deksel gaat open, twee keer stoom, deksel weer dicht
  return `<div class="loader" role="status" aria-live="polite">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <g class="ld-steam"><path d="M8.5 9c-1-1.2 1-2 0-3.2"/><path d="M12 8.5c-1-1.2 1-2 0-3.2"/><path d="M15.5 9c-1-1.2 1-2 0-3.2"/></g>
      <path class="ld-pot" d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/>
      <path d="M3 11h18M3 13.5h2M19 13.5h2"/>
      <g class="ld-lid"><path d="M6 8.5h12"/><path d="M10.5 8.5V7a1.5 1.5 0 0 1 3 0v1.5"/></g>
    </svg>
    <p>${esc(text)}</p>
  </div>`;
}

// Oudere server zonder deze functies: begrijpelijke melding
const shareErr = err => /Onbekende actie/.test(err.message) ? tt('Delen werkt pas als de server is bijgewerkt (nieuwe api.php).') : err.message.replace(/Dit (kookboek|receptenboek|Ricettario) wordt|Deze Ricette worden/, tt('Deze recepten worden'));
const avatarHtml = name => `<div class="acc-avatar" aria-hidden="true">${esc(String(name || '?').charAt(0).toUpperCase())}</div>`;

// Kleine foto voor in andermans overzicht (de grote foto wordt pas bij openen opgehaald)
let thumbsBusy = false;
async function ensureThumbs() {
  if (thumbsBusy) return;
  thumbsBusy = true;
  try {
    for (const r of state.recipes.filter(x => (x.shared || x.starter) && x.photo && (!x.thumb || !x.thumbS || x.thumbV !== 3))) {
      try {
        const made = { thumb: await resizeImage(r.photo, 640), thumbS: await resizeImage(r.photo, 320), thumbV: 3 };
        if ((await DB.get(r.id))?.photo === r.photo) await patchRecipe(r.id, made);   // intussen een andere foto: volgende keer
      } catch { /* volgende keer */ }
    }
    await loadRecipes();
  } finally { thumbsBusy = false; }
}

// Een recept van iemand anders als eigen kopie bewaren
// Leeg receptenboek: het startkookboek van de beheerder (recepten die de beheerder in Beheer heeft uitgekozen)
async function loadStarter() {
  let d = shareStore.get('starter');
  try { d = await Sync.call('starter'); shareStore.set('starter', d); } catch { /* oudere server of offline */ }
  return d;
}
async function showStarterBook() {
  const d = await loadStarter();
  const box = $('#starterBook');
  if (!box || !d?.owner || !d.recipes?.length || state.recipes.length) return;
  if (d.owner.id === Sync.status().user?.id) return;   // de beheerder zelf niet
  const n = d.recipes.length;
  box.innerHTML = `<div class="starter">
    <div class="covers">${bookCovers({ id: 'start', thumbs: d.recipes.map(r => r.thumbS).filter(Boolean).slice(0, 4) })}</div>
    <div class="starter-tx"><span class="mm-tag">${tt('Startkookboek')}</span><b>${tn(n, '{n} recept', '{n} recepten')}</b>
      <small>${tt('om mee te beginnen')}</small></div>
    <div class="starter-acts">
      <button type="button" class="btn ghost" id="starterView">${tt('Bekijken')}</button>
      <button type="button" class="btn" id="starterAll">${tt('Alles toevoegen')}</button>
    </div>
  </div>`;
  $('#starterAll').onclick = () => copyStarter(d, d.recipes);
  $('#starterView').onclick = () => viewStarter(d);
}
// Bekijken: lijst met de recepten; los aanvinken of alles in één keer toevoegen
function viewStarter(d) {
  const chosen = new Set(d.recipes.map(r => r.id));
  const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Startkookboek')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
    <p class="acc-sheet-text">${tt('Recepten om mee te beginnen. Vink uit wat je niet wilt.')}</p>
    <ul class="pick mp-pick" id="stList"></ul>
    <button class="btn" id="stAdd"></button>`, tt('Startkookboek'));
  s.el.querySelector('.sheet').classList.add('tall');
  const draw = () => {
    s.$('#stList').innerHTML = d.recipes.map(r => { const on = chosen.has(r.id);
      return `<li><button type="button" class="mp-row${on ? ' on' : ''}" data-st="${esc(r.id)}" aria-pressed="${on}"><img src="${esc(r.thumbS || placeholder(r.id))}" alt="" loading="lazy"><b>${esc(r.title)}</b><span class="tick" aria-hidden="true">${on ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>'}</span></button></li>`; }).join('');
    s.$('#stAdd').textContent = chosen.size ? tn(chosen.size, '{n} recept toevoegen', '{n} recepten toevoegen') : tt('Niets gekozen');
    s.$('#stAdd').disabled = !chosen.size;
    s.el.querySelectorAll('[data-st]').forEach(bt => bt.onclick = () => { const id = bt.dataset.st; chosen.has(id) ? chosen.delete(id) : chosen.add(id); draw(); });
  };
  draw();
  s.$('#stAdd').onclick = async () => { const list = d.recipes.filter(r => chosen.has(r.id)); s.close(); await copyStarter(d, list, true); };
}
async function copyStarter(d, list, asked = false) {
  if (!asked && !confirm(tt('Alle {n} recepten uit het startkookboek aan je eigen recepten toevoegen?', { n: list.length }))) return;
  const btn = $('#starterAll');
  if (btn) btn.disabled = true;
  const have = new Set(state.recipes.map(x => x.title));
  const todo = list.filter(r => !have.has(r.title));
  let done = 0, failed = 0;
  for (const r of todo) {
    if (btn) btn.textContent = `Bezig… ${done + failed + 1} van ${todo.length}`;
    try {
      const full = await Sync.call('starter_recipe', { id: r.id });
      const copy = { ...full, id: uid(), shared: true, starter: false, links: [], favorite: false, fromUser: '', fromStarter: true, createdAt: Date.now() };
      delete copy.updatedAt; delete copy._inboxId; delete copy.thumb; delete copy.thumbS; delete copy.thumbV;
      await DB.put(copy); done++;
    } catch { failed++; }
  }
  await loadRecipes();
  toast(failed ? tt('{a} recepten toegevoegd, {b} lukten niet', { a: done, b: failed }) : tn(done, '{n} recept toegevoegd', '{n} recepten toegevoegd'));
  if (typeof Sync.syncNow === 'function') Sync.syncNow();
  route();
}

// Beheer: kiezen welke van je eigen recepten in het startkookboek staan
function openStarterPicker(onDone) {
  const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Startkookboek')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
    <p class="acc-sheet-text">${tt('Kies welke van je recepten nieuwe gebruikers in één keer kunnen overnemen. Er is een startkookboek per taal.')}</p>
    <span class="seg3 sp-lang" role="radiogroup" aria-label="${tt('Taal')}">${Object.entries(I18N.LANGS).map(([v, l]) => `<button type="button" role="radio" data-splang="${v}">${l}</button>`).join('')}</span>
    <div class="search mp-search">${ICONS.search}<input type="search" id="spQ" placeholder="${tt('Zoek een recept')}" autocomplete="off"></div>
    <ul class="pick mp-pick" id="spList"></ul>`, tt('Startkookboek'));
  s.el.querySelector('.sheet').classList.add('tall');
  // starter: true (of 'nl') = Nederlands startkookboek, 'en' = Engels startkookboek
  let lang = I18N.lang;
  const inBook = r => lang === 'en' ? r.starter === 'en' : !!r.starter && r.starter !== 'en';
  const draw = () => {
    s.el.querySelectorAll('[data-splang]').forEach(b => { b.classList.toggle('on', b.dataset.splang === lang); b.setAttribute('aria-checked', b.dataset.splang === lang); });
    const q = searchKey(s.$('#spQ').value.trim());
    const list = state.recipes.filter(r => !q || searchKey(r.title).includes(q)).sort((a, b) => (inBook(b) - inBook(a)) || a.title.localeCompare(b.title, I18N.locale));
    s.$('#spList').innerHTML = list.map(r => `<li><button type="button" class="mp-row${inBook(r) ? ' on' : ''}" data-sp="${esc(r.id)}" aria-pressed="${inBook(r)}"><img src="${esc(r.photo || placeholder(r.id))}" alt="" loading="lazy"><b>${esc(r.title)}</b><span class="tick" aria-hidden="true">${inBook(r) ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>'}</span></button></li>`).join('') || tt('<li class="pick-none">Geen recepten gevonden.</li>');
    s.el.querySelectorAll('[data-sp]').forEach(bt => bt.onclick = async () => {
      const r = state.recipes.find(x => x.id === bt.dataset.sp); if (!r) return;
      const on = !inBook(r);
      await DB.put({ ...r, starter: on ? (lang === 'en' ? 'en' : true) : false, updatedAt: Date.now() });
      await loadRecipes(); draw(); onDone?.();
      if (on) ensureThumbs();
    });
  };
  s.el.querySelectorAll('[data-splang]').forEach(b => b.onclick = () => { lang = b.dataset.splang; draw(); });
  s.$('#spQ').oninput = draw;
  draw();
}

// Een recept van iemand anders: velden met een verkeerd soort inhoud rechtzetten, anders loopt de app er later op vast
function safeRecipe(src) {
  const out = {}, plain = v => ['string', 'number', 'boolean'].includes(typeof v);
  for (const [k, v] of Object.entries(src || {})) {
    if (['deleted', 'type'].includes(k)) continue;
    if (['tags', 'categories', 'courses'].includes(k)) out[k] = Array.isArray(v) ? v.filter(plain).map(String) : [];
    else if (['title', 'description', 'ingredients', 'steps', 'notes', 'source', 'category', 'diet', 'photo'].includes(k)) out[k] = plain(v) ? String(v) : '';
    else if (k === 'nutri') { if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = Object.fromEntries(Object.entries(v).filter(x => plain(x[1]))); }
    else if (plain(v)) out[k] = v;
  }
  if (/^\s*(javascript|data|vbscript):/i.test(out.source || '')) out.source = '';
  return out;
}
function copyOf(src, fromName) {
  const copy = { ...safeRecipe(src), id: uid(), shared: true, starter: false, links: [], favorite: false, fromUser: fromName, createdAt: Date.now() };
  delete copy.updatedAt; delete copy._inboxId; delete copy.thumb; delete copy.thumbS; delete copy.thumbV;
  return copy;
}
async function saveCopy(src, fromName) {
  const copy = copyOf(src, fromName);
  await DB.put(copy);
  await loadRecipes();
  return copy;
}

/* Personenkiezer: zoeken, bovenaan de 3 met wie je het meest deelt, daaronder iedereen */
let peopleCache = null;
async function loadPeople() {
  peopleCache = await Sync.call('people');
  return peopleCache;
}
// people is steeds dezelfde lijst als bij de aanroeper: wie je via een uitnodiging toevoegt, komt er meteen bij.
// invites: de server kent uitnodigingen (een oudere api.php niet; dan blijven die knoppen weg).
function peoplePicker(box, { people, top, selected, single = false, disabled = () => '', onChange = () => {}, invites = false }) {
  box.innerHTML = `<input type="search" class="people-search" placeholder="${tt('Zoek een naam')}" autocomplete="off"><div class="people-lists"></div>${invites ? inviteButtonsHtml() : ''}`;
  const search = box.querySelector('.people-search'), lists = box.querySelector('.people-lists');
  if (invites) bindInviteButtons(box, p => {
    if (!people.some(x => x.id === p.id)) { people.push({ id: p.id, name: p.name, accept: true }); people.sort((a, b) => a.name.localeCompare(b.name)); }
    if (box.isConnected) draw();
  });
  const row = p => {
    const why = disabled(p);
    return `<li class="${selected.has(p.id) ? 'on' : ''}${why ? ' off' : ''}" data-pid="${p.id}" role="${single ? 'radio' : 'checkbox'}" aria-checked="${selected.has(p.id)}" tabindex="${why ? -1 : 0}">
      ${avatarHtml(p.name)}<b>${esc(p.name)}${why ? `<small>${esc(why)}</small>` : ''}</b><span class="tick" aria-hidden="true">${selected.has(p.id) ? '✓' : ''}</span></li>`;
  };
  const draw = () => {
    search.hidden = !people.length;
    const q = people.length ? search.value.trim().toLowerCase() : '';
    const topPeople = top.map(id => people.find(p => p.id === id)).filter(Boolean);
    if (q) {
      const hits = people.filter(p => p.name.toLowerCase().includes(q));
      lists.innerHTML = hits.length ? `<ul class="people">${hits.map(row).join('')}</ul>` : `<p class="people-none">${tt('Niemand gevonden.')}</p>`;
    } else {
      const rest = people.filter(p => !top.includes(p.id));
      lists.innerHTML = (topPeople.length ? `<p class="people-head">${tt('Vaak gedeeld')}</p><ul class="people">${topPeople.map(row).join('')}</ul>` : '')
        + (rest.length ? `<p class="people-head">${topPeople.length ? tt('Andere brigadeleden') : ''}</p><ul class="people">${rest.map(row).join('')}</ul>` : '')
        + (!people.length ? `<p class="people-none">${invites ? tt('Je brigade is nog leeg. Met wie kook jij?') : tt('Er zijn nog geen andere gebruikers.')}</p>` : '');
    }
    lists.querySelectorAll('li[data-pid]').forEach(li => li.onclick = () => {
      const p = people.find(x => x.id === +li.dataset.pid);
      if (disabled(p)) return;
      if (single) { selected.clear(); selected.add(p.id); }
      else selected.has(p.id) ? selected.delete(p.id) : selected.add(p.id);
      draw(); onChange();
    });
  };
  search.oninput = draw;
  draw();
  return { focus: () => { if (!search.hidden) search.focus({ preventScroll: true }); } };
}

// Rij met personen in het deelmenu: wie je vaak iets stuurt vooraan, uitnodigen achteraan. Zoeken kan vanaf vijf mensen.
function peopleRow(box, { people, top, selected, single = false, title = tt('Naar iemand in Ricetta'), disabled = () => '', onChange = () => {}, invites = false }) {
  box.innerHTML = `<div class="ppl-head"><p class="people-head">${title}</p>
      <button type="button" class="icon-btn" data-find aria-expanded="false" aria-label="${tt('Zoek een naam')}" title="${tt('Zoek een naam')}">${ICONS.filter}</button></div>
    <input type="search" class="people-search" placeholder="${tt('Zoek een naam')}" aria-label="${tt('Zoek een naam')}" autocomplete="off" hidden>
    <div class="ppl-row"></div>`;
  const search = box.querySelector('.people-search'), row = box.querySelector('.ppl-row'), find = box.querySelector('[data-find]');
  const item = p => {
    const why = disabled(p), on = selected.has(p.id);
    return `<button type="button" class="ppl${on ? ' on' : ''}" data-pid="${p.id}" aria-pressed="${on}"${why ? ' disabled' : ''} title="${esc(p.name)}">
      <span class="ppl-av">${avatarHtml(p.name)}<span class="ppl-tick" aria-hidden="true">${ICONS.check}</span></span><span class="ppl-name">${esc(p.name)}</span>${why ? `<small>${esc(why)}</small>` : ''}</button>`;
  };
  const draw = () => {
    find.hidden = people.length < 5;
    const q = search.value.trim().toLowerCase();
    const first = top.map(id => people.find(p => p.id === id)).filter(Boolean);
    const shown = [...first, ...people.filter(p => !first.includes(p))].filter(p => p.name.toLowerCase().includes(q));
    row.innerHTML = shown.map(item).join('')
      + (q && !shown.length ? `<p class="ppl-none">${tt('Niemand gevonden.')}</p>` : '')
      + (invites && !q ? `<button type="button" class="ppl ppl-add" data-invite><span class="ppl-av">${ICONS.plus}</span><span class="ppl-name">${tt('Uitnodigen')}</span></button>` : '')
      + (!people.length ? `<p class="ppl-none">${invites ? tt('Je brigade is nog leeg. Met wie kook jij?') : tt('Er zijn nog geen andere gebruikers.')}</p>` : '');
  };
  row.onclick = e => {
    if (e.target.closest('[data-invite]')) {
      openInviteSheet(null, p => {
        if (!people.some(x => x.id === p.id)) { people.push({ id: p.id, name: p.name, accept: true }); people.sort((a, b) => a.name.localeCompare(b.name)); }
        if (!box.isConnected) return;
        draw();
        row.querySelector(`[data-pid="${p.id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
      });
      return;
    }
    const b = e.target.closest('[data-pid]');
    if (!b || b.disabled) return;
    // Alleen deze knop bijwerken: opnieuw tekenen zou de rij terugzetten naar het begin
    const id = +b.dataset.pid, on = !selected.has(id);
    if (single) { selected.clear(); row.querySelectorAll('.ppl.on').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', false); }); }
    on ? selected.add(id) : selected.delete(id);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    onChange();
  };
  find.onclick = () => {
    search.hidden = !search.hidden; find.setAttribute('aria-expanded', !search.hidden);
    if (search.hidden) { search.value = ''; draw(); } else search.focus({ preventScroll: true });
  };
  search.oninput = () => { draw(); row.scrollLeft = 0; };
  draw();
}

/* ---------- Connecties: uitnodigen met een link of code, en verbinden (verzoeken en de pagina: connecties.js) ----------
   Je ziet alleen namen van mensen met wie je verbonden bent. Verbinden gaat met een uitnodiging: een link (via WhatsApp)
   met een code erin. De code is er omdat een link op de iPhone in Safari opent, waar je niet bent ingelogd als Ricetta
   op je beginscherm staat: dan vul je de code in de app in. */
const INVITE_KEY = 'ricetta-uitnodiging';   // code die wacht tot iemand is ingelogd (hooguit een dag)
const niceCode = c => `${c.slice(0, 5)}-${c.slice(5)}`;
const codeOf = v => { const s = String(v || ''); return (s.match(/#\/samen\/([A-Za-z0-9-]+)/)?.[1] || s.match(/\b[A-Za-z0-9]{5}-[A-Za-z0-9]{5}\b/)?.[0] || s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
const inviteButtonsHtml = () => `<div class="inv-btns"><button type="button" class="btn ghost" data-invite>${ICONS.people} ${tt('Nodig uit voor je brigade')}</button>
  <button type="button" class="link" data-invcode>${tt('Code invullen')}</button></div>`;
function bindInviteButtons(box, onDone) {
  box.querySelector('[data-invite]').onclick = () => openInviteSheet();
  box.querySelector('[data-invcode]').onclick = () => openInviteCodeSheet(onDone);
}

// Een connectie toevoegen: met een e-mailadres, of met een link of code. De code wordt pas gemaakt als je erom vraagt.
// list: { id, name } van een gedeelde boodschappenlijst; dan alleen een link, en de ander doet meteen mee met die lijst
// onCode: hier ook een ontvangen code kunnen invullen (deelmenu en tabblad Brigade; elders staat die knop er al naast)
// e: de tik op de ronde knop; een tweede snelle tik mag niets in het venster aanraken
async function openInviteSheet(list = null, onCode = null, e = null) {
  const title = list ? tt('Iemand uitnodigen') : tt('Nodig uit voor je keukenbrigade');
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${title}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
    <p class="acc-sheet-text">${list ? tt('Stuur deze uitnodiging naar je huisgenoot. Gebruikt die hem, dan delen jullie het lijstje {l}.', { l: `<b>${esc(list.name)}</b>` }) : tt('Je keukenbrigade is het team met wie jij kookt. Zegt de ander ja, dan kunnen jullie elkaar recepten sturen en samen plannen.')} ${shareLine()}</p>
    ${!list && Connecties.canAsk() ? `<div id="askBox"><form id="askForm" novalidate><label class="people-head" for="askMail">${tt('Heeft diegene Ricetta al?')}</label>
      <input type="email" id="askMail" class="msg-in" name="email" maxlength="190" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${tt('E-mailadres')}" enterkeyhint="send">
      <p class="sync-msg" id="askErr" role="alert" hidden></p><button class="btn">${tt('Uitnodiging sturen')}</button></form></div>` : ''}
    <div id="invBody">${list ? loaderHtml(tt('Uitnodiging maken…')) : `<p class="people-head">${tt('Met een link')}</p><button type="button" class="btn ghost" id="invMake">${ICONS.share} ${tt('Link of code maken')}</button>
      <p class="small-note">${tt('Voor WhatsApp of een bericht. Werkt ook als diegene nog geen Ricetta heeft.')}</p>`}</div>
    ${onCode ? `<p class="inv-code-ask">${tt('Heb je zelf een code gekregen?')} <button type="button" class="link" data-invcode>${tt('Code invullen')}</button></p>` : ''}`, title);
  if (e) Weeks.ignoreDouble(s, e);
  if (onCode) s.$('[data-invcode]').onclick = () => { s.close(); openInviteCodeSheet(onCode); };
  addEventListener('hashchange', s.close, { once: true });   // terug: het venster gaat mee dicht
  const form = s.$('#askForm');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    const err = s.$('#askErr'), btn = form.querySelector('button'), email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.hidden = false; err.textContent = tt('Vul een geldig e-mailadres in.'); return; }
    btn.disabled = true; err.hidden = true;
    try { await Connecties.ask(email); } catch (e2) { err.hidden = false; err.textContent = Connecties.oops(e2); btn.disabled = false; return; }
    document.activeElement?.blur();
    s.$('#askBox').innerHTML = `<div class="ask-done" role="status"><b>${tt('Je uitnodiging staat klaar')}</b><p>${tt('Heeft iemand met het adres {e} een account, dan ziet diegene je uitnodiging in Ricetta. Geen reactie? Stuur dan een link.', { e: `<strong>${esc(email)}</strong>` })}</p></div>`;
  };
  const make = async () => {
    const box = s.$('#invBody');
    box.innerHTML = loaderHtml(tt('Uitnodiging maken…'));
    let code, uses;
    try { ({ code, uses } = await Sync.call('invite_create', list ? { list: list.id } : { one: true })); }
    catch (err) { if (s.el.isConnected) box.innerHTML = `<p class="sync-msg" role="alert">${esc(Connecties.oops(err))}</p><button type="button" class="btn ghost" id="invRetry">${tt('Opnieuw proberen')}</button>`; if (s.el.isConnected) s.$('#invRetry').onclick = make; return; }
    if (!list) Connecties.changed();
    if (!s.el.isConnected) return;
    const vars = { name: Sync.status().user?.name || '', url: `${APP_URL()}#/samen/${code}`, code: niceCode(code), l: list?.name || '' };
    const text = list ? tt('{name} wil het boodschappenlijstje {l} samen met je gebruiken in Ricetta, de gratis receptenapp.\n\nOpen deze link:\n{url}\n\nHeb je Ricetta al op je beginscherm? Kies daar bij Instellingen → Toevoegen & delen voor Code invullen:\n{code}', vars)
      : tt('{name} nodigt je uit voor de keukenbrigade in Ricetta, de gratis receptenapp. Dan kunnen we elkaar recepten sturen en samen plannen.\n\nOpen deze link:\n{url}\n\nHeb je Ricetta al op je beginscherm? Kies daar bij Instellingen → Toevoegen & delen voor Code invullen:\n{code}', vars);
    box.innerHTML = `
      <div class="pw-box"><div><small>${tt('Code')}</small><b class="pw-mono" id="invCode">${esc(niceCode(code))}</b></div></div>
      <button type="button" class="btn" id="invShare">${ICONS.share} ${tt('Uitnodiging sturen')}</button>
      <p class="small-note">${list || uses === 1 ? tt('Een week geldig, voor één persoon.') : tt('Een week geldig, voor hooguit 10 mensen. Zet hem dus niet in een grote groep.')}</p>`;
    // Delen met een aparte tik: de iPhone staat delen alleen direct na een tik toe
    s.$('#invShare').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ text }); s.close(); } catch { /* geannuleerd */ } return; }
      try { await navigator.clipboard.writeText(text); toast(tt('Uitnodiging gekopieerd: plak hem in WhatsApp of een mail')); } catch { toast(tt('Kopiëren lukte niet')); }
    };
  };
  if (list) make(); else s.$('#invMake').onclick = make;
}

function openInviteCodeSheet(onDone = () => {}) {
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Code invullen')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    <div id="invBox"><p class="acc-sheet-text">${tt('Vul de code uit de uitnodiging in. De hele link plakken mag ook.')}</p>
    <form id="invForm"><input class="inv-input" name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="300" placeholder="ABCDE-FGHJK" aria-label="${tt('Code')}">
      <p class="sync-msg" id="invErr" hidden></p><button class="btn">${tt('Verder')}</button></form></div>`, tt('Code invullen'));
  addEventListener('hashchange', s.close, { once: true });
  const form = s.$('#invForm'), err = s.$('#invErr'), btn = form.querySelector('button');
  setTimeout(() => form.code.focus({ preventScroll: true }), 250);
  form.onsubmit = async e => {
    e.preventDefault();
    const code = codeOf(form.code.value);
    if (code.length !== 10) { err.hidden = false; err.textContent = tt('Een code heeft 10 letters en cijfers.'); return; }
    btn.disabled = true; err.hidden = true;
    try {
      const { name, list } = await Sync.publicCall('invite_info', { code });
      if (!s.el.isConnected) return;
      if (ownInvite(name)) throw new Error(tt('Dit is je eigen uitnodiging. Stuur hem naar iemand anders.'));
      askConnect(s.$('#invBox'), code, name, p => { s.close(); if (p.list) location.hash = '#/boodschappen'; else onDone(p); }, () => s.close(), list);
    } catch (e2) { err.hidden = false; err.textContent = shareErr(e2); btn.disabled = false; }
  };
}

// Namen zijn uniek, dus aan de naam is te zien of het je eigen uitnodiging is
const ownInvite = name => loggedIn() && name === Sync.status().user?.name;

// Altijd eerst vragen, met de naam erbij: niemand komt ongemerkt in je lijst
// list: de uitnodiging is voor een gedeelde boodschappenlijst
function askConnect(box, code, name, onDone, onNo, list) {
  box.innerHTML = `<div class="inv-ask">${avatarHtml(name)}<p class="inv-name">${tt('{name} nodigt je uit', { name: esc(name) })}</p>
    <p class="acc-sheet-text">${list ? tt('Doe je mee, dan gebruiken jullie samen het boodschappenlijstje {l}: wat de een toevoegt of afvinkt, ziet de ander. Jullie horen dan ook bij elkaars keukenbrigade en kunnen elkaar recepten sturen.', { l: `<b>${esc(list.name)}</b>` }) : tt('Accepteer je, dan kunnen jullie elkaar recepten sturen en samen plannen.')} ${shareLine()}</p>
    <p class="sync-msg" data-err hidden></p>
    <button class="btn" data-yes>${list ? tt('Meedoen') : tt('Accepteren')}</button><button class="btn ghost" data-no>${tt('Nee, liever niet')}</button></div>`;
  const yes = box.querySelector('[data-yes]');
  box.querySelector('[data-no]').onclick = onNo;
  yes.onclick = async () => {
    yes.disabled = true;
    try {
      const p = await Sync.call('invite_accept', { code });
      if (p.list) { const l = await Shopping.joined(p.list); toast(l ? tt('Je doet mee met {l}', { l: l.name }) : tt('Gelukt. De lijst staat zo bij je boodschappen.')); onDone(p); return; }
      Connecties.changed();
      toast(p.known ? tt('{name} hoorde al bij je brigade', { name: p.name }) : tt('{name} hoort nu bij je brigade', { name: p.name }));
      onDone(p);
    } catch (e) { const m = box.querySelector('[data-err]'); m.hidden = false; m.textContent = shareErr(e); yes.disabled = false; }
  };
}

// De link uit een uitnodiging: '#/samen/<code>', ook te openen zonder in te loggen
async function renderInvite(raw) {
  const seq = routeSeq, code = codeOf(raw);
  document.body.dataset.page = 'welcome';
  bareHeader();
  view.innerHTML = `<section class="acc-welcome acc-reset"><h1 class="welcome-logo">Ricetta</h1><div class="login-col" id="invPage">${loaderHtml(tt('Uitnodiging ophalen…'))}</div></section>`;
  const box = $('#invPage');
  let name, list;
  try { ({ name, list } = await Sync.publicCall('invite_info', { code })); }
  catch (err) {
    if (isStale(seq)) return;
    const off = navigator.onLine === false;
    box.innerHTML = `<p class="acc-lead">${off ? tt('Geen internet. Probeer het opnieuw als je weer verbinding hebt.') : esc(shareErr(err))}</p>
      ${err.status ? '' : `<button class="btn" id="invAgain">${tt('Opnieuw proberen')}</button>`}${tt('<a class="btn" href="#/">Naar Ricetta</a>').replace('class="btn"', err.status ? 'class="btn"' : 'class="btn ghost"')}`;
    const again = $('#invAgain');
    if (again) again.onclick = () => route();
    return;
  }
  if (isStale(seq)) return;
  if (ownInvite(name)) { box.innerHTML = `<p class="acc-lead">${tt('Dit is je eigen uitnodiging. Stuur hem naar iemand anders.')}</p>${tt('<a class="btn" href="#/">Naar Ricetta</a>')}`; return; }
  if (loggedIn() && !Sync.status().user?.mustChange) { askConnect(box, code, name, p => location.replace(p.list ? '#/boodschappen' : '#/'), () => location.replace('#/'), list); return; }   // replace: met Terug kom je niet weer op de gebruikte uitnodiging
  box.innerHTML = `<div class="inv-ask">${avatarHtml(name)}<p class="inv-name">${tt('{name} nodigt je uit', { name: esc(name) })}</p>
    <p class="acc-sheet-text">${list ? tt('Met een gratis account gebruiken jullie samen het boodschappenlijstje {l}. Wat de een toevoegt of afvinkt, ziet de ander.', { l: `<b>${esc(list.name)}</b>` }) : tt('Met een gratis account kunnen jullie elkaar recepten sturen en in elkaars kookboek kijken.')}</p>
    <button class="btn" id="invLogin">${tt('Inloggen of account maken')}</button>
    <div class="pw-box"><div><small>${tt('Staat Ricetta al op je beginscherm?')}</small><b class="pw-mono">${esc(niceCode(code))}</b></div><button class="link" id="invCopy">${tt('Kopieer')}</button></div>
    <p class="small-note">${tt('Open Ricetta dan vanaf je beginscherm, ga naar Instellingen → Toevoegen & delen en kies Code invullen.')}</p></div>`;
  $('#invCopy').onclick = async () => { try { await navigator.clipboard.writeText(niceCode(code)); $('#invCopy').textContent = tt('✓ Gekopieerd'); } catch { toast(tt('Kopiëren lukte niet')); } };
  $('#invLogin').onclick = () => {
    try { localStorage.setItem(INVITE_KEY, JSON.stringify({ code, until: Date.now() + 864e5 })); } catch { /* geen opslag: dan met de code */ }
    location.hash = tryMode() ? '#/settings/account' : '#/';
  };
}
// Na het inloggen: de uitnodiging die nog openstond alsnog laten zien (één keer; verbinden vraagt altijd om een tik)
function takeInvite() {
  try {
    const v = JSON.parse(localStorage.getItem(INVITE_KEY) || 'null');
    if (!v) return '';
    localStorage.removeItem(INVITE_KEY);
    return v.until > Date.now() ? codeOf(v.code) : '';
  } catch { return ''; }
}

/* Delen-knop bij een recept: naar iemand in Ricetta, of via WhatsApp/mail */
// Recept als pdf (met QR-code naar een deellink). Eerst maken, dan delen met een aparte tik:
// de iPhone staat delen alleen toe direct na een tik.
async function openPdfSheet(r) {
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Pdf maken')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
    <div id="pdfBody">${loaderHtml(tt('Pdf maken…'))}</div>`, tt('Pdf maken'));
  try {
    const { token } = await Sync.call('link_create', { recipe: r });
      const url = `${APP_URL()}#/deel/${token}`;
    const blob = await RecipePdf.make(r, { url, from: Sync.status().user?.name || '', placeholder: placeholder(r.id) });
    const name = `${(r.title || tt('recept')).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || tt('recept')}.pdf`;
    const file = new File([blob], name, { type: 'application/pdf' });
    const href = URL.createObjectURL(blob);
    if (!s.el.isConnected) return;
    s.$('#pdfBody').innerHTML = `
      <p class="acc-sheet-text">${tt('De pdf van <strong>{t}</strong> is klaar ({k} kB). Wie de QR-code scant, kan het recept met één tik bewaren in Ricetta.', { t: esc(r.title), k: Math.max(1, Math.round(blob.size / 1024)) })}</p>
      ${navigator.canShare && navigator.canShare({ files: [file] }) ? `<button class="btn" id="pdfSend">${ICONS.share} ${tt('Delen…')}</button>` : ''}
      <a class="btn ghost" id="pdfOpen" href="${href}" download="${esc(name)}" target="_blank" rel="noopener">${ICONS.pdf} ${tt('Pdf bekijken of bewaren')}</a>`;
    const send = s.$('#pdfSend');
    if (send) send.onclick = async () => { try { await navigator.share({ files: [file], title: r.title }); s.close(); } catch { /* geannuleerd */ } };
  } catch (err) {
    if (s.el.isConnected) s.$('#pdfBody').innerHTML = `<p class="sync-msg">${esc(/Onbekende actie/.test(err.message) ? tt('Dit werkt pas als de server is bijgewerkt (nieuwe api.php).') : err.message)}</p>`;
  }
}

// Een gedeeld recept (QR-code of link): ook te bekijken zonder account
const PENDING_LINK = 'ricetta-pending-link';
async function renderSharedLink(token) {
  const seq = routeSeq;
  document.body.dataset.page = 'detail';
  setHeader({ title: tt('Recept'), back: false, timer: false });
  view.innerHTML = loaderHtml(tt('Recept ophalen…'));
  let d;
  try { d = await Sync.publicCall('link_get', { token }); }
  catch (err) {
    if (isStale(seq)) return;
    view.innerHTML = `<section class="settings"><div class="card-box"><p>${esc(err.message)}</p>${tt('<a class="btn" href="#/">Naar Ricetta</a>')}</div></section>`;
    return;
  }
  if (isStale(seq)) return;
  const canSave = loggedIn() || tryMode();
  const already = state.recipes.find(x => x.fromUser === d.from && x.title === d.recipe.title);
  await renderDetail(null, {
    recipe: { ...d.recipe, id: `deel-${token}` }, from: d.from || 'iemand', back: false,
    message: canSave ? '' : tt('Bewaar dit recept in je eigen Ricetta: log in of vraag een account aan.'),
    saveLabel: canSave ? (already ? tt('Nog een keer bewaren') : tt('Bewaar in mijn recepten')) : tt('Bewaren in Ricetta'),
    onSave: async () => {
      if (!canSave) { try { sessionStorage.setItem(PENDING_LINK, token); } catch { /* */ } location.hash = '#/'; return; }
      const copy = await saveCopy(d.recipe, d.from || '');
      toast(tt('Bewaard in je recepten'));
      location.hash = '#/r/' + encodeURIComponent(copy.id);
    },
  });
}
// Na inloggen of 'eerst proberen': een recept dat iemand wilde bewaren alsnog bewaren
async function importPendingLink() {
  let token = null;
  try { token = sessionStorage.getItem(PENDING_LINK); sessionStorage.removeItem(PENDING_LINK); } catch { /* */ }
  if (!token) return;
  try {
    const d = await Sync.publicCall('link_get', { token });
    const copy = await saveCopy(d.recipe, d.from || '');
    toast(tt('"{t}" bewaard in je recepten', { t: d.recipe.title }));
    location.hash = '#/r/' + encodeURIComponent(copy.id);
  } catch (err) { toast(err.message); }
}

async function openShareSheet(r, servings, factor) {
  if (!loggedIn()) return shareRecipe(r, servings, factor);
  const opt = (id, icon, label, tag = 'button type="button"') => `<${tag} class="share-opt" id="${id}"><span class="share-ic">${icon}</span><span class="share-lb">${label}</span></${tag.split(' ')[0]}>`;
  const s = openAccSheet(`
    <div class="sheet-head"><h3>${tt('Recept delen')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
    ${sendBoxHtml()}
    <div class="share-opts">
      ${opt('waShare', ICONS.whatsapp, 'WhatsApp', 'a href="https://wa.me/" target="_blank" rel="noopener"')}
      ${opt('mailShare', ICONS.mail, tt('Mail'), 'a href="mailto:"')}
      ${opt('copyLink', ICONS.chain, tt('Kopieer link'))}
      ${opt('pdfShare', ICONS.pdf, tt('Pdf met QR-code'))}
      ${opt('sysShare', navigator.share ? ICONS.share : ICONS.copy, navigator.share ? tt('Meer') : tt('Kopieer recept'))}
    </div>
    <p class="small-note pdf-link" id="pdfLink" hidden></p>`, tt('Recept delen'));
  s.el.querySelector('.sheet').classList.add('share-menu');
  sheetDrag(s);
  addEventListener('hashchange', s.close, { once: true });   // terug: het venster gaat mee dicht
  // Alles gaat met de deellink erin. Bestaat die nog niet, dan eerst maken. Dat duurt even, en de iPhone opent een andere
  // app of het deelmenu alleen kort na een tik. Lukt het niet meteen, dan vraagt de knop om nog één tik.
  let shareLink = '', noLink = false, busy = false, fresh = false;
  // Met deel.php op de server: een link die in WhatsApp de foto en de naam van het gerecht laat zien. Anders rechtstreeks naar de app.
  const linkOf = d => (d.page ? Sync.linkPage(d.token) : `${APP_URL()}#/deel/${d.token}`);
  const makeLink = async () => { shareLink = linkOf(await Sync.call('link_create', { recipe: r })); fresh = true; return shareLink; };
  // Bestond de link al: het adres blijft gelijk, maar de server krijgt het recept zoals het nu is
  const refresh = () => { if (shareLink && !fresh) { fresh = true; Sync.call('link_create', { recipe: r }).catch(() => {}); } };
  const label = (b, text) => { const l = b.querySelector('.share-lb'); l.dataset.t ??= l.textContent; l.textContent = text || l.dataset.t; };
  const ready = (b, on) => { b.classList.toggle('ready', on); label(b, on ? tt('Tik nog eens') : ''); };
  // Adressen van WhatsApp en Mail. Een heel lang recept past niet in zo'n adres: dan alleen de naam en de link.
  const setHrefs = () => {
    const full = `${shareIntro(shareLink)}\n\n${recipeAsText(r, servings, factor)}`;
    const text = encodeURIComponent(shareLink && encodeURIComponent(full).length > 8000 ? `${r.title}\n\n${shareIntro(shareLink).split('\n\n─')[0]}` : full);
    s.$('#waShare').href = `https://wa.me/?text=${text}`;
    s.$('#mailShare').href = `mailto:?subject=${encodeURIComponent(r.title || '')}&body=${text}`;
  };
  // Eerst de link, dan go(true) als de tik nog telt; anders wacht de knop op een tweede tik
  const withLink = async (b, go) => {
    if (busy) return;
    busy = true; b.classList.add('busy'); label(b, tt('Link maken…'));
    try { await makeLink(); } catch { noLink = true; }   // geen link (geen internet of een oude server): gewoon de tekst
    busy = false; b.classList.remove('busy');
    if (!s.el.isConnected) return;
    setHrefs(); ready(b, true);
    if (navigator.userActivation?.isActive) go();
  };
  for (const id of ['#waShare', '#mailShare']) {
    const a = s.$(id);
    let auto = false;
    a.onclick = e => {
      if (auto) return;   // zelf geopend: het venster blijft staan tot de andere app in beeld komt
      if (shareLink || noLink) { if (busy) e.preventDefault(); else { refresh(); s.close(); } return; }
      e.preventDefault();
      withLink(a, () => {
        document.addEventListener('visibilitychange', s.close, { once: true });
        auto = true; a.click(); auto = false;
      });
    };
  }
  const sys = s.$('#sysShare');
  sys.onclick = () => {
    if (busy) return;
    if (shareLink || noLink) { refresh(); s.close(); shareRecipe(r, servings, factor, shareLink); return; }
    withLink(sys, async () => { if (await shareRecipe(r, servings, factor, shareLink)) s.close(); });
  };
  s.$('#copyLink').onclick = async e => {
    if (busy) return;
    const b = e.currentTarget;
    busy = true;
    const had = !!shareLink;
    refresh();
    if (!had) { b.classList.add('busy'); label(b, tt('Link maken…')); }
    const link = had ? Promise.resolve(shareLink) : makeLink();
    let ok = false, err = null;
    // De belofte meegeven aan het klembord: dan telt de tik nog als de link er even later is (iPhone)
    try {
      if (had || !window.ClipboardItem) await navigator.clipboard.writeText(await link);
      else await navigator.clipboard.write([new ClipboardItem({ 'text/plain': link.then(t => new Blob([t], { type: 'text/plain' })) })]);
      ok = true;
    } catch { /* hieronder: link gelukt of niet */ }
    try { await link; } catch (e2) { err = e2; }
    if (ok) {   // even wachten met sluiten: de tweede tik van dubbel tikken valt anders op de pagina eronder
      b.classList.remove('busy'); label(b); toast(tt('Link gekopieerd'));
      setTimeout(s.close, 400);
      return;
    }
    busy = false; b.classList.remove('busy'); label(b);
    if (!s.el.isConnected) return;
    setHrefs();
    if (err) toast(shareErr(err));
    else if (had) toast(tt('Kopiëren lukte niet'));
    else ready(b, true);
  };
  s.$('#pdfShare').onclick = () => { if (busy) return; s.close(); openPdfSheet(r); };
  Sync.call('link_status', { id: r.id }).then(st => {
    if (!st.token || !s.el.isConnected) return;
    shareLink = linkOf(st); setHrefs();
    const p = s.$('#pdfLink'); p.hidden = false;
    p.innerHTML = `${st.views ? `${tt('Deellink:')} ${tt('{n} keer geopend', { n: st.views })}` : tt('Er is een deellink voor dit recept')} <button class="link danger" id="pdfRevoke">${tt('Link intrekken')}</button>`;
    s.$('#pdfRevoke').onclick = async () => {
      if (!confirm(tt('De deellink intrekken? De QR-code op eerder gemaakte pdf\'s werkt dan niet meer.'))) return;
      try {
        await Sync.call('link_revoke', { id: r.id });
        shareLink = ''; fresh = false; s.el.querySelectorAll('.share-opt.ready').forEach(b => ready(b, false));
        p.textContent = tt('De deellink is ingetrokken.');
      } catch (err) { toast(err.message); }
    };
  }).catch(() => {});
  bindSendBox(s, (to, message) => {
    const recipe = { ...r };
    delete recipe.links; delete recipe.favorite; delete recipe.shared; delete recipe._inboxId; delete recipe.updatedAt;
    return Sync.call('send_recipe', { to, recipe, message });
  });
}
// Bovenaan het deelmenu van een recept en van een week: naar iemand in Ricetta sturen. send(personen, berichtje) doet het versturen.
const sendBoxHtml = () => `<div id="sendPicker"><p class="people-none">${tt('Laden…')}</p></div>
    <div id="sendBox" hidden>
      <input class="msg-in" id="sendMsg" maxlength="200" placeholder="${tt('Berichtje (mag leeg blijven)')}" aria-label="${tt('Berichtje (mag leeg blijven)')}">
      <p class="sync-msg" id="sendErr" hidden></p>
      <button class="btn" id="sendBtn"></button>
    </div>
    <p class="people-head share-other">${tt('Op een andere manier')}</p>`;
async function bindSendBox(s, send) {
  const selected = new Set();
  let people = [];
  const btn = s.$('#sendBtn'), vv = window.visualViewport, sheet = s.el.querySelector('.sheet'), msgIn = s.$('#sendMsg');
  // Toetsenbord open bij het berichtje: alleen personen, berichtje en knop, met de knop vrij boven de balk van iOS.
  // De hoogte zonder offsetTop: die blijft op de iPhone soms op een oude waarde staan, en dan schuift de knop achter het toetsenbord.
  const onKb = () => {
    if (!s.el.isConnected) { vv.removeEventListener('resize', onKb); return; }
    const h = Math.round(innerHeight - vv.height), on = h > 80 && document.activeElement === msgIn;
    sheet.classList.toggle('send-kb', on); sheet.style.setProperty('--kb-full', on ? h + 'px' : '0px');
    if (on) setTimeout(() => { if (sheet.classList.contains('send-kb')) btn.scrollIntoView({ block: 'nearest' }); }, 120);   // na het schuiven naar het invoerveld
  };
  if (vv) { vv.addEventListener('resize', onKb); msgIn.addEventListener('focus', onKb); }
  const update = () => {
    const names = people.filter(p => selected.has(p.id)).map(p => p.name);
    s.$('#sendBox').hidden = btn.disabled = !names.length;
    btn.textContent = tt('Stuur naar {w}', { w: names.length > 2 ? tt('{n} mensen', { n: names.length }) : names.join(tt(' en ')) });
  };
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = tt('Versturen…');
    try {
      if (navigator.onLine === false) throw new Error(tt('Geen internet. Probeer het straks opnieuw.'));   // versturen gebeurt niet vanzelf later
      const res = await send([...selected], s.$('#sendMsg').value.trim());
      s.close();
      toast(tt('Verstuurd naar {w}', { w: res.sent.join(tt(' en ')) }));
    } catch (err) { const m = s.$('#sendErr'); if (!m) { toast(shareErr(err)); return; } m.hidden = false; m.textContent = shareErr(err); update(); if (sheet.classList.contains('send-kb')) btn.scrollIntoView({ block: 'nearest' }); }   // de melding duwt de knop omlaag
  };
  const box = s.$('#sendPicker');
  try {
    const d = await loadPeople();
    people = d.people;
    if (!s.el.isConnected || !box.isConnected) return;
    peopleRow(box, { people, top: d.top, selected, disabled: p => p.accept ? '' : tt('ontvangt geen recepten'), onChange: update, invites: d.invites });
  } catch (err) { box.innerHTML = `<p class="people-none">${esc(shareErr(err))}</p>`; }
}

/* Ontvangen recept bekijken: '#/ontvangen/<postvak-id>' */
async function renderReceived(inboxId) {
  const seq = routeSeq;
  let item = Importer.inboxItem(inboxId);
  if (!item) { await Importer.checkInbox(); item = Importer.inboxItem(inboxId); }
  if (isStale(seq)) return;
  if (item && item.data.kind === 'week') return Weeks.renderReceived(document.querySelector('#view'), item);
  if (!item || item.data.kind !== 'recipe') { location.hash = '#/'; return; }
  const d = item.data;
  return renderDetail(null, {
    recipe: { ...d.recipe, id: 'ontvangen-' + inboxId }, back: false,
    from: d.from?.name || '', message: d.message,
    onSave: async () => {
      const copy = await saveCopy(d.recipe, d.from?.name || '');
      await Importer.dropInbox(inboxId);
      toast(tt('Bewaard in je recepten'));
      location.hash = '#/r/' + encodeURIComponent(copy.id);
    },
    onDiscard: async () => {
      if (!confirm(`"${d.recipe.title}" weggooien?`)) return;
      await Importer.dropInbox(inboxId);
      location.hash = '#/';
    },
  });
}

// Husselknop: pijltjes draaien, de vierkantjes wisselen van plek (halverwege ook van voor naar achter)
function bindShuffle(btn, onShuffle) {
  if (!btn) return;
  btn.onclick = () => {
    btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
    btn.classList.toggle('swapped');
    setTimeout(() => { const g = btn.querySelector('.shuf-sq'); if (g) g.appendChild(g.firstElementChild); }, 300);
    setTimeout(() => btn.classList.remove('spin'), 750);
    onShuffle();
  };
}
const shuffleBtnHtml = id => `<button class="shuf-btn" id="${id}" aria-label="${tt('Verras me')}" title="${tt('Verras me')}">${ICONS.shuffle}</button>`;

/* Ricette van anderen: wat je eerder zag meteen tonen en op de achtergrond verversen */
const shareStore = {
  key: k => `ricetta-cache-${Sync.status().user?.id || 0}-${k}`,
  get(k) { try { return JSON.parse(localStorage.getItem(this.key(k)) || 'null'); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch { /* vol of geen opslag */ } },
  del(k) { try { localStorage.removeItem(this.key(k)); } catch { /* */ } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith('ricetta-cache-')).forEach(k => localStorage.removeItem(k)); } catch { /* */ } },
};
// Eerst het bewaarde tonen (als dat er is), dan ophalen; alleen opnieuw tekenen als er iets veranderd is.
async function cachedLoad(seq, key, fetcher, show, fail) {
  const old = shareStore.get(key);
  if (old) show(old);
  let fresh;
  try { fresh = await fetcher(); }
  catch (err) {
    // Geen toegang meer (bijv. weggehaald): ook het bewaarde exemplaar niet meer laten zien
    if (err.status === 403) shareStore.del(key);
    if ((!old || err.status === 403) && !isStale(seq)) fail(err);
    return;
  }
  shareStore.set(key, fresh);
  if (isStale(seq)) return;
  if (!old || JSON.stringify(old) !== JSON.stringify(fresh)) show(fresh);
}

/* Brigade op iPad liggend en laptop: links een strook met Mijn brigade en alle kookboeken, rechts je brigade of het gekozen kookboek als magazine */
const BOOK_SPLIT = matchMedia('(min-width: 900px)');
BOOK_SPLIT.addEventListener('change', () => { if (/^#\/kookboek(en|\/\d+)$/.test(location.hash)) route(); });
let bookStripScroll = 0;
// Uitleg achter het i-knopje naast de titel Keukenbrigade; open blijft open als de strook opnieuw wordt getekend
let bookInfoOpen = false;
document.addEventListener('click', e => {
  const b = e.target.closest('.bk-info'); if (!b) return;
  bookInfoOpen = !bookInfoOpen;
  b.setAttribute('aria-expanded', bookInfoOpen); $('#bkIntro').hidden = !bookInfoOpen;
});
function bookCoverList(b, n = 4) {
  const t = (b.thumbs || []).slice(0, n);
  const free = Array.from({ length: PLACEHOLDERS }, (_, i) => `images/placeholders/p${i + 1}.svg`);
  let k = hashStr(String(b.id));
  while (t.length < n) t.push({ ph: free.splice(k++ % free.length, 1)[0] });
  return t.map(s => s.ph ? `<img src="${s.ph}" alt="">` : `<img src="${esc(s)}" alt="" loading="lazy" data-fallback="${free[0]}">`);
}
const bookCovers = b => bookCoverList(b).join('');
// Strook met vijf vierkante gerechten uit een kookboek (op de laatste: hoeveel er nog meer zijn)
function bookStripHtml(b) {
  const more = b.count > 5 ? b.count - 4 : 0;
  return `<a class="bk-strip" href="#/kookboek/${+b.id}" aria-label="${esc(tt('Recepten van {name}', { name: b.name }))}">${bookCoverList(b, 5).slice(0, Math.max(1, Math.min(5, b.count))).map((img, k) => `<span${k === 4 && more ? ` class="more" data-more="+${more}"` : ''}>${img}</span>`).join('')}</a>`;
}
const bookCountHtml = b => `${tn(b.count, '{n} recept', '{n} recepten')}${b.new ? ` · <span class="bk-new">${tt('{n} nieuw', { n: b.new })}</span>` : ''}`;
// De kookboeken ophalen en bewaren. De strook en Mijn brigade vragen er tegelijk om: dan maar één keer naar de server.
// fresh: er is net iets veranderd (iemand weggehaald of erbij), dus niet meeliften met een vraag van daarvoor
let booksBusy = null;
function loadBooks(fresh = false) {
  const key = shareStore.key('books');
  if (!fresh && booksBusy?.key === key && Date.now() - booksBusy.at < 10000) return booksBusy.p;
  const mine = { key, at: Date.now() };
  booksBusy = mine;
  return mine.p = Sync.call('books').then(b => {
    const list = Array.isArray(b) ? b : [];
    if (booksBusy === mine && shareStore.key('books') === key) shareStore.set('books', list);   // alleen het nieuwste antwoord, en niet na uitloggen
    return list;
  }).finally(() => { if (booksBusy === mine) booksBusy = null; });
}
async function renderBooksSplit(ownerId) {
  const seq = routeSeq;
  document.body.dataset.page = 'books';
  const filtersOpen = (() => { try { return localStorage.getItem('ricetta-filters-open2') === '1'; } catch { return false; } })();
  const head = title => setHeader({ docTitle: title || tt('Brigade'), timer: false, actions: `
    ${ownerId != null ? `${sortBtnHtml('book')}<button class="icon-btn filter-toggle${filtersOpen ? ' on' : ''}" id="filterToggle" aria-controls="bookHead" aria-expanded="${filtersOpen}" aria-label="${tt('Zoeken en filters')}" title="${tt('Zoeken en filters')}">${ICONS.filter}<span class="filter-dot" hidden></span></button>` : ''}
    ${accBtnHtml()}` });
  head(tt('Brigade'));
  bookInfoOpen = false;
  const title = () => `<div class="bk-title"><h2 class="page-title">${tt('Keukenbrigade')}</h2>
      <button type="button" class="bk-info" aria-expanded="${bookInfoOpen}" aria-controls="bkIntro" aria-label="${tt('Uitleg over je keukenbrigade')}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.8"/><path d="M12 10.75v6.5"/><circle class="dot" cx="12" cy="7" r="1.25"/></svg></button></div>
    <p class="bk-intro" id="bkIntro"${bookInfoOpen ? '' : ' hidden'}>${tt('Met wie jij kookt, en welke recepten er met je gedeeld zijn.')}</p>`;
  // iPhone en iPad staand: alles onder elkaar, een kookboek opent als eigen pagina
  if (!BOOK_SPLIT.matches) {
    view.innerHTML = `<div class="mm-one"><section class="mm-side bk-side con-page">${title()}${Connecties.pageHtml()}</section></div>`;
    Connecties.bindPage();
    return;
  }
  const item = (on, href, body) => `<a class="mm-item${on ? ' on' : ''}" href="${href}"${on ? ' aria-current="true"' : ''}>${body}</a>`;
  const strip = books => {
    const side = view.querySelector('.bk-side'); if (!side) return;
    side.innerHTML = title()
      + item(ownerId == null, Connecties.PAGE, `<span class="bk-all">${ICONS.people}</span><div><b>${tt('Mijn brigade')}<span class="st-dot" data-connects${Connecties.count() ? '' : ' hidden'}>${Connecties.count() || ''}</span></b><small>${tt('Bekijken en uitnodigen')}</small></div>`)
      + books.map(b => item(b.id === ownerId, `#/kookboek/${+b.id}`, `<div class="covers">${bookCovers(b)}</div>
        <div><span class="mm-tag">${tt('Le Ricette di')}</span><b>${esc(b.name)}</b><small>${bookCountHtml(b)}</small></div>`)).join('');
    side.scrollTop = bookStripScroll;
    side.querySelectorAll('.mm-item').forEach(a => a.addEventListener('click', e => { e.preventDefault(); location.replace(a.getAttribute('href')); }));
  };
  view.innerHTML = `<div class="mm bk-split"><aside class="mm-side bk-side" aria-label="${tt('Alle kookboeken')}"></aside>
    <div class="mm-main bk-main${ownerId == null ? ' con-page' : ''}" id="bkMain">${ownerId == null ? Connecties.pageHtml() : loaderHtml(tt('Recepten openen…'))}</div></div>`;
  strip(shareStore.get('books') || []);
  view.querySelector('.bk-side').addEventListener('scroll', e => { bookStripScroll = e.currentTarget.scrollTop; }, { passive: true });
  if (ownerId == null) { Connecties.bindPage(strip); return; }
  loadBooks().then(books => { if (!isStale(seq)) strip(books); }).catch(() => { /* de bewaarde strook blijft staan */ });
  await cachedLoad(seq, `book-${ownerId}`, () => Sync.call('book', { owner: ownerId }), d => { bookCache.set(ownerId, d); showBook(ownerId, d, head, filtersOpen); },
    err => { const m = view.querySelector('#bkMain'); if (m) m.innerHTML = `<div class="card-box"><p>${esc(shareErr(err))}</p></div>`; });
}

/* Je brigade en de recepten van anderen: '#/kookboeken' */
function renderBooks() {
  if (loggedIn()) return renderBooksSplit(null);   // zelfde stijl op alle schermen
  document.body.dataset.page = 'settings';
  setHeader({ docTitle: tt('Brigade'), timer: false, actions: `${accBtnHtml()}` });
  view.innerHTML = `<section class="settings"><div class="card-box"><p>${tt('Log in om de gedeelde recepten van anderen te bekijken.')}</p></div></section>`;
}

/* Iemands Ricette: '#/kookboek/<id>' en een recept daaruit: '#/kookboek/<id>/<recept-id>' */
const bookCache = new Map();
async function loadBook(ownerId) {
  const d = await Sync.call('book', { owner: ownerId });
  bookCache.set(ownerId, d);
  shareStore.set(`book-${ownerId}`, d);
  return d;
}
const bookFilters = new Map();   // per persoon: zoekterm, gang en filter (blijft bij terugkomen)
async function renderBook(ownerId) {
  if (BOOK_SPLIT.matches && loggedIn()) return renderBooksSplit(ownerId);
  const seq = routeSeq;
  document.body.dataset.page = 'book';
  const filtersOpen = (() => { try { return localStorage.getItem('ricetta-filters-open2') === '1'; } catch { return false; } })();
  const head = title => setHeader({ title: 'Ricetta', docTitle: title, back: true, timer: false, actions: `
    ${sortBtnHtml('book')}
    <button class="icon-btn filter-toggle${filtersOpen ? ' on' : ''}" id="filterToggle" aria-controls="bookHead" aria-expanded="${filtersOpen}" aria-label="${tt('Zoeken en filters')}" title="${tt('Zoeken en filters')}">${ICONS.filter}<span class="filter-dot" hidden></span></button>
    ${accBtnHtml()}` });
  head(tt('Brigade'));
  view.innerHTML = `<section class="book-page">${loaderHtml(tt('Recepten openen…'))}</section>`;
  await cachedLoad(seq, `book-${ownerId}`, () => Sync.call('book', { owner: ownerId }), d => { bookCache.set(ownerId, d); showBook(ownerId, d, head, filtersOpen); },
    err => { view.innerHTML = `<section class="settings"><div class="card-box"><p>${esc(shareErr(err))}</p></div></section>`; });
}
function showBook(ownerId, d, head, filtersOpen) {
  const root = view.querySelector('#bkMain') || view;
  const y = root === view ? scrollY : root.scrollTop;
  head(d.owner.name);
  const mine = r => state.recipes.some(x => x.fromUser === d.owner.name && x.title === r.title);
  const f = bookFilters.get(ownerId) || { q: '', course: null, filter: 'all' };
  bookFilters.set(ownerId, f);

  // Filters zoals die persoon ze heeft: gangen (in de volgorde van je eigen gangen), dieet en categorieën
  const all = d.recipes;
  const rCourses = r => Array.isArray(r.courses) ? r.courses : [];
  const rCats = r => Array.isArray(r.categories) ? r.categories : (r.category ? [r.category] : []);
  const courseNames = [...new Set(all.flatMap(rCourses))];
  const mineOrder = courseList();
  courseNames.sort((x, y) => (mineOrder.indexOf(x) + 1 || 99) - (mineOrder.indexOf(y) + 1 || 99) || x.localeCompare(y, 'nl'));
  const catCount = new Map();
  all.forEach(r => rCats(r).forEach(c => catCount.set(c, (catCount.get(c) || 0) + 1)));
  const cats = [...catCount.keys()].sort((x, y) => catCount.get(y) - catCount.get(x) || x.localeCompare(y, 'nl'));
  const diets = ['vegetarisch', 'vegan'].filter(k => all.some(r => k === 'vegan' ? dietOf(r) === 'vegan' : dietOf(r)));
  const chips = [['all', tt('Alles')], ...diets.map(k => ['diet:' + k, k]), ...cats.map(c => [c, tt(c)])];
  if (!chips.some(([k]) => k === f.filter)) f.filter = 'all';
  if (f.course && !courseNames.includes(f.course)) f.course = null;

  const split = true;   // overal dezelfde titel: Le Ricette di, naam groot in rood, aantal recepten
  const bk = (shareStore.get('books') || []).find(b => b.id === d.owner.id);
  const nNew = bk?.new || 0, nAll = d.recipes.length;
  root.innerHTML = `<section class="book-page">
    <div class="list-head book-head${filtersOpen ? '' : ' closed'}" id="bookHead"><div class="lh-inner">
      <div class="list-tools"><div class="search book-search">${ICONS.search}<input type="search" id="bookQ" placeholder="${tt('Zoek in deze recepten')}" value="${esc(f.q)}" autocomplete="off"></div>${getSort('book').mode === 'random' ? shuffleBtnHtml('bookShuffle') : ''}</div>
      ${courseNames.length ? `<div class="chips course-chips">${courseNames.map(c => `<button class="chip chip-course${f.course === c ? ' on' : ''}" data-bcourse="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      ${chips.length > 1 ? `<div class="chips">${chips.map(([k, l]) => k.startsWith('diet:')
        ? `<button class="chip chip-diet${f.filter === k ? ' on' : ''}" data-bfilter="${esc(k)}">${dietBadge(l, { tip: false })}</button>`
        : `<button class="chip${f.filter === k ? ' on' : ''}" data-bfilter="${esc(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
    </div></div>
    ${root === view ? `<div class="crumb-row crumb-top bk-crumb">${crumbHtml(tt('Brigade'))}</div>` : ''}
    ${split ? `<div class="mm-head bk-head"><div class="mm-ht"><div class="mm-kick">${tt('Le Ricette di')}</div><h1>${esc(d.owner.name)}</h1>
      <p>${tn(nAll, '{n} recept', '{n} recepten')}${nNew ? ` · <span class="bk-new">${tt('{n} nieuw deze week', { n: nNew })}</span>` : ''}</p></div></div>` : ''}
    ${split ? '' : `<div class="book-flag"><div class="acc-flag"><span><small>${tt('Le Ricette di')}</small>${esc(d.owner.name)}</span></div></div>`}
    <ul class="cards book-cards" id="bookCards"></ul>
  </section>`;
  const draw = () => {
    const q = searchKey(f.q.trim());
    const dot = $('#filterToggle .filter-dot');
    if (dot) dot.hidden = !(q || f.filter !== 'all' || f.course);
    const sort = getSort('book');
    const list = sortRecipes(all.filter(r => {
      if (f.course && !rCourses(r).includes(f.course)) return false;
      if (f.filter === 'diet:vegetarisch' && !dietOf(r)) return false;
      if (f.filter === 'diet:vegan' && dietOf(r) !== 'vegan') return false;
      if (f.filter !== 'all' && !f.filter.startsWith('diet:') && !rCats(r).includes(f.filter)) return false;
      return !q || searchKey([r.title, r.ingredients, ...rCourses(r), ...rCats(r)].join(' ')).includes(q);
    }), sort, r => `${d.owner.id}/${r.id}`);
    const el = $('#bookCards');
    el.classList.toggle('mag', isWide());
    // iPad en laptop: als magazine, net als je eigen overzicht
    if (isWide()) {
      if (!list.length) { el.innerHTML = `<li class="none">${tt('Geen recepten gevonden.')}</li>`; return; }
      const withPhoto = r => ({ ...r, photo: r.thumb || '' });
      setTimeout(bindKeep);
      return Mag.render(el, list.map(withPhoto), {
        all: all.map(withPhoto), hero: f.hero || (f.hero = {}), sorted: sort.mode !== 'random',
        browsing: !q && f.filter === 'all' && !f.course,
        href: r => `#/kookboek/${d.owner.id}/${encodeURIComponent(r.id)}`,
        keep: (r, where) => where === 'hero'
          ? (mine(r) ? `<span class="btn ghost mag-keep in-hero done">${tt('✓ Bewaard')}</span>` : `<button class="btn ghost mag-keep in-hero" data-keep="${esc(r.id)}">+ ${tt('Bewaar')}</button>`)
          : (mine(r) ? `<span class="keep-done mag-keep card">${tt('✓ Bewaard')}</span>` : `<button class="keep-btn mag-keep card" data-keep="${esc(r.id)}">+ ${tt('Bewaar')}</button>`),
        courses: rCourses, cats: rCats,
        fillers: [
          { id: 'bkBooks', icon: 'shared', title: tt('Brigade'), sub: tt('Recepten van anderen bekijken'), on: () => { location.hash = '#/kookboeken'; } },
          { id: 'bkMine', icon: 'plate', title: tt('Mijn recepten'), sub: tt('Terug naar je eigen recepten'), on: () => { location.hash = '#/'; } },
        ],
        // Uitgelicht recept: de volle foto ophalen (de kleine is te klein voor zo'n grote plaat)
        onHero: async (hero, img) => {
          try { const full = await Sync.call('book_recipe', { owner: d.owner.id, id: hero.id }); if (full.photo && img.isConnected) img.src = full.photo; } catch { /* kleine foto blijft */ }
        },
      });
    }
    el.innerHTML = list.length ? list.map(r => {
      const time = formatTime((+r.prepTime || 0) + (+r.cookTime || 0));
      return `<li><a class="card" href="#/kookboek/${d.owner.id}/${encodeURIComponent(r.id)}">
        <div class="thumb">${r.thumbS || r.thumb ? `<img class="fade fade-in" src="${esc(r.thumbS || r.thumb)}" alt="" loading="lazy" data-fallback="${placeholder(r.id)}">` : `<img src="${placeholder(r.id)}" alt="" loading="lazy">`}</div>
        <div class="card-body"><div class="card-title">${esc(r.title)}</div>
          <div class="card-meta">${dietBadge(dietOf(r), { text: false })}${[rCourses(r).map(c => tt(c)).join(', '), rCats(r).map(c => tt(c)).join(', '), time].filter(Boolean).map(t => t === time ? `<span class="nowrap">${esc(t)}</span>` : esc(t)).join(' · ')}</div></div>
        ${mine(r) ? `<span class="keep-done">${tt('✓ bewaard')}</span>` : `<button class="keep-btn" data-keep="${esc(r.id)}">+ bewaar</button>`}
      </a></li>`;
    }).join('') : `<li class="none">${tt('Geen recepten gevonden.')}</li>`;
    bindKeep();
  };
  const bindKeep = () => {
    view.querySelectorAll('[data-keep]').forEach(bt => bt.onclick = async e => {
      e.preventDefault(); e.stopPropagation();
      bt.disabled = true; bt.textContent = tt('Bezig…');
      try {
        const full = await Sync.call('book_recipe', { owner: d.owner.id, id: bt.dataset.keep });
        await saveCopy(full, d.owner.name);
        toast(tt('"{t}" bewaard in je recepten', { t: full.title }));
        draw();
      } catch (err) { toast(shareErr(err)); bt.disabled = false; bt.textContent = tt('+ bewaar'); }
    });
  };
  state.bookDraw = draw;
  $('#bookQ').oninput = e => { f.q = e.target.value; draw(); };
  view.querySelectorAll('[data-bcourse]').forEach(b => b.onclick = () => {
    f.course = f.course === b.dataset.bcourse ? null : b.dataset.bcourse;
    view.querySelectorAll('[data-bcourse]').forEach(x => x.classList.toggle('on', x.dataset.bcourse === f.course));
    draw();
  });
  view.querySelectorAll('[data-bfilter]').forEach(b => b.onclick = () => {
    const k = b.dataset.bfilter;
    f.filter = (k === f.filter && k !== 'all') ? 'all' : k;
    view.querySelectorAll('[data-bfilter]').forEach(x => x.classList.toggle('on', x.dataset.bfilter === f.filter));
    draw();
  });
  // In- en uitklappen met het icoon in de menubalk, net als in je eigen overzicht (zelfde keuze onthouden)
  if ($('#bookShuffle')) bindShuffle($('#bookShuffle'), () => { Mag.shuffle(); f.hero = {}; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  if ($('#sortToggle')) $('#sortToggle').onclick = e => openSortMenu(e.currentTarget, () => {
    showBook(ownerId, d, head, $('#filterToggle')?.getAttribute('aria-expanded') === 'true');
    if (root === view) window.scrollTo({ top: 0, behavior: 'smooth' }); else root.scrollTo({ top: 0, behavior: 'smooth' });
  }, 'book');
  $('#filterToggle').onclick = () => {
    const btn = $('#filterToggle'), open = btn.getAttribute('aria-expanded') !== 'true';
    btn.classList.toggle('on', open);
    btn.setAttribute('aria-expanded', open);
    try { localStorage.setItem('ricetta-filters-open2', open ? '1' : '0'); } catch {}
    foldFilters($('#bookHead'), open);   // net als in je eigen overzicht: onder de kopbalk door, vaandel en recepten schuiven mee

    if (open) $('#bookQ')?.focus({ preventScroll: true });
  };
  draw();
  if (y > 0) { if (root === view) scrollTo(0, y); else root.scrollTop = y; }   // ververst na het tonen van de bewaarde versie: op dezelfde plek blijven
}
const bookRecipeCache = new Map();   // volledige recepten die je net bekeek (met grote foto), alleen zolang de app open is
async function renderBookRecipe(ownerId, recipeId) {
  const seq = routeSeq;
  let r, owner = bookCache.get(ownerId)?.owner || shareStore.get(`book-${ownerId}`)?.owner;
  const name = bookCache.get(ownerId)?.recipes.find(x => x.id === recipeId)?.title;
  setHeader({ title: name || tt('Recept'), back: true, close: true, timer: false });
  view.innerHTML = loaderHtml(name ? `${name} ophalen…` : tt('Recept ophalen…'));
  try {
    const key = `${ownerId}/${recipeId}`;
    r = bookRecipeCache.get(key) || await Sync.call('book_recipe', { owner: ownerId, id: recipeId });
    bookRecipeCache.delete(key); bookRecipeCache.set(key, r);
    if (bookRecipeCache.size > 15) bookRecipeCache.delete(bookRecipeCache.keys().next().value);
    if (!owner) owner = (await loadBook(ownerId)).owner;
  } catch (err) { if (!isStale(seq)) { toast(shareErr(err)); location.hash = `#/kookboek/${ownerId}`; } return; }
  Views.hit(`${ownerId}/${recipeId}`).catch(() => {});   // voor sorteren op Meest bekeken bij Gedeeld
  if (isStale(seq)) return;
  const already = state.recipes.find(x => x.fromUser === owner.name && x.title === r.title);
  return renderDetail(null, {
    recipe: { ...r, id: `kookboek-${ownerId}-${recipeId}` }, from: owner.name, crumb: [`Le Ricette di ${owner.name}`, ''],
    saveLabel: already ? tt('Nog een keer bewaren') : tt('Bewaar in mijn recepten'),
    onSave: async () => {
      const copy = await saveCopy(r, owner.name);
      toast(tt('Bewaard in je recepten'));
      location.hash = '#/r/' + encodeURIComponent(copy.id);
    },
  });
}

/* Instellingen → Delen met anderen */
function shareSettingsHtml() {
  return `<div id="shareSettings"><p>${tt('Laden…')}</p></div>`;
}
async function bindShareSettings() {
  const box = $('#shareSettings');
  if (!box) return;
  let st;
  try { st = await Sync.call('share_get', { brigade: true }); } catch (err) { box.innerHTML = `<p>${esc(shareErr(err))}</p>`; return; }
  if (!box.isConnected) return;
  setShareCache({ visibility: st.visibility });
  let people = st.people.map(p => p.id);
  const sharedCount = () => state.recipes.filter(r => r.shared).length;
  const draw = () => {
    box.innerHTML = `
      <p class="opt-head">${tt('Wie mag mijn recepten bekijken?')}</p>
      <div class="choice-list">
        ${st.brigade ? `<label><input type="radio" name="vis" value="brigade" ${st.visibility === 'brigade' ? 'checked' : ''}><span>${tt('<strong>Mijn hele brigade</strong>')}<small>${tt('Ook wie er later bij komt. Een recept op privé ziet niemand.')}</small></span></label>` : ''}
        <label><input type="radio" name="vis" value="none" ${st.visibility === 'none' ? 'checked' : ''}><span>${tt('<strong>Niemand</strong>')}<small>${tt('Je recepten zijn alleen van jou.')}</small></span></label>
        <label><input type="radio" name="vis" value="some" ${st.visibility === 'some' ? 'checked' : ''}><span>${tt('<strong>Alleen deze brigadeleden</strong>')}</span></label>
        ${st.visibility === 'some' ? `<div class="mini-chips">${st.people.map(p => `<span class="chip on">${esc(p.name)}</span>`).join('')}<button class="chip link-add" id="pickViewers">${st.people.length ? tt('Wijzig') : tt('+ Kies brigadeleden')}</button></div>` : ''}
        <label><input type="radio" name="vis" value="all" ${st.visibility === 'all' ? 'checked' : ''}><span>${tt('<strong>Iedereen in Ricetta</strong>')}</span></label>
      </div>
      ${st.visibility !== 'none' ? `<button class="btn ghost" id="pickRecipes">${tt('Recepten kiezen')}</button><p class="small-note share-count">${tn(sharedCount(), '{n} van je {m} recepten wordt gedeeld.', '{n} van je {m} recepten worden gedeeld.', { m: state.recipes.length })}</p>` : ''}
      <p class="opt-head">${tt('Recepten ontvangen')}</p>
      <div class="choice-list"><label><input type="checkbox" id="acceptSend" ${st.accept ? 'checked' : ''}><span>${tt('<strong>Mijn brigade mag mij recepten sturen</strong>')}<small>${tt('Ze komen eerst in je postvak; jij kiest of je ze bewaart.')}</small></span></label></div>`;
    const badge = $('#badge-sharing');
    if (badge) badge.innerHTML = `<span class="badge-muted">${visName(st.visibility)}</span>`;
    box.querySelectorAll('[name=vis]').forEach(rb => rb.onchange = async () => {
      const first = st.visibility === 'none' && !state.recipes.some(r => r.shared);
      st.visibility = rb.value;
      await Sync.call('share_set', { visibility: st.visibility }).catch(err => toast(shareErr(err)));
      setShareCache({ visibility: st.visibility });
      draw();
      if (st.visibility === 'some' && !st.people.length) openViewerPicker();
      else if (st.visibility !== 'none' && first) openRecipePicker(true);
    });
    const pv = $('#pickViewers'); if (pv) pv.onclick = () => openViewerPicker();
    const pr = $('#pickRecipes'); if (pr) pr.onclick = () => openRecipePicker(false);
    $('#acceptSend').onchange = e => Sync.call('share_set', { accept: e.target.checked }).catch(err => toast(shareErr(err)));
  };
  // Met wie: zoeken + de 3 met wie je het meest deelt bovenaan
  const openViewerPicker = async () => {
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Wie mag kijken?')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
      <div id="viewPicker"><p class="people-none">${tt('Laden…')}</p></div>`, tt('Wie mag kijken'));
    const selected = new Set(people);
    let d;
    try { d = await loadPeople(); } catch (err) { s.$('#viewPicker').innerHTML = `<p class="people-none">${esc(shareErr(err))}</p>`; return; }
    const picker = peoplePicker(s.$('#viewPicker'), { people: d.people, top: d.top, selected, invites: d.invites, onChange: async () => {
      people = [...selected];
      st.people = d.people.filter(p => selected.has(p.id));
      await Sync.call('share_set', { people }).catch(err => toast(shareErr(err)));
    } });
    picker.focus();
    s.el.addEventListener('click', e => {
      if (e.target === s.el || e.target.closest('[data-close]')) setTimeout(() => {
        draw();
        if (!state.recipes.some(r => r.shared) && st.people.length) openRecipePicker(true);
      }, 220);
    });
  };
  // Welke recepten: per recept aan/uit, met 'Kies allemaal'
  const openRecipePicker = first => {
    const chosen = new Set(state.recipes.filter(r => r.shared).map(r => r.id));
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${first ? tt('Welke recepten wil je delen?') : tt('Gedeelde recepten')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      ${first ? tt('<p class="acc-sheet-text">Kies welke recepten anderen mogen zien. Je kunt dit later per recept aanpassen.</p>') : ''}
      <div class="pick-tools"><input type="search" id="recQ" placeholder="${tt('Zoek een recept')}" autocomplete="off"><button class="chip" id="allBtn"></button></div>
      <ul class="pick rec-pick" id="recList"></ul>
      <button class="btn" id="recSave">${tt('Opslaan')}</button>`, tt('Welke recepten'));
    const drawList = () => {
      const q = searchKey(s.$('#recQ').value.trim());
      const list = state.recipes.filter(r => !q || searchKey(r.title).includes(q));
      s.$('#recList').innerHTML = list.map(r => `<li data-rid="${esc(r.id)}" class="${chosen.has(r.id) ? 'on' : ''}">
        <img src="${esc(r.photo || placeholder(r.id))}" alt="" loading="lazy"><b>${esc(r.title)}</b><span class="tick">${chosen.has(r.id) ? '✓' : ''}</span></li>`).join('');
      const all = state.recipes.every(r => chosen.has(r.id));
      s.$('#allBtn').textContent = all ? tt('Niets kiezen') : tt('Kies allemaal');
      s.$('#recSave').textContent = `${tt('Opslaan')} (${tn(chosen.size, '{n} recept', '{n} recepten')})`;
      s.el.querySelectorAll('#recList li').forEach(li => li.onclick = () => { chosen.has(li.dataset.rid) ? chosen.delete(li.dataset.rid) : chosen.add(li.dataset.rid); drawList(); });
    };
    s.$('#recQ').oninput = drawList;
    s.$('#allBtn').onclick = () => {
      const all = state.recipes.every(r => chosen.has(r.id));
      state.recipes.forEach(r => all ? chosen.delete(r.id) : chosen.add(r.id));
      drawList();
    };
    s.$('#recSave').onclick = async () => {
      const changed = state.recipes.filter(r => !!r.shared !== chosen.has(r.id)).map(r => ({ ...r, shared: chosen.has(r.id) }));
      if (changed.length) await DB.putMany(changed);
      await loadRecipes();
      s.close();
      toast(tn(chosen.size, '{n} recept wordt gedeeld', '{n} recepten worden gedeeld'));
      draw();
      ensureThumbs();
    };
    drawList();
  };
  draw();
}

/* ---------- Router ---------- */

// Elk schermwissel krijgt een nummer; trage schermen tekenen niet meer als er al een nieuwer is.
let routeSeq = 0;
const isStale = seq => seq !== routeSeq;

async function route() {
  routeSeq++;
  const hash = location.hash || '#/';
  // Onthoud vanaf welk scherm je de instellingen opende (voor het tandwiel in de instellingen)
  const prevHash = state.curHash;
  { const prev = state.curHash, inSt = h => /^#\/(settings|gebruikers)(\/|$)/.test(h || '');
    if (inSt(hash) && prev && !inSt(prev)) state.settingsFrom = prev;
    state.curHash = hash; }
  const [, page, id, sub] = hash.split('/');
  if (page === 'r') Trace.add(`route start ${hash}`);
  // Scrollplek per scherm onthouden; terug uit een recept (terugknop, omlaag trekken, tabblad): weer op die plek
  state.scrollPos = state.scrollPos || {};
  if (prevHash) state.scrollPos[prevHash] = scrollY;
  const backY = prevHash && (prevHash.startsWith('#/r/') && page !== 'r' || /^#\/kookboek\/\d+$/.test(prevHash) && page === 'kookboeken') ? state.scrollPos[hash] || 0 : 0;
  // Bij een schermwissel via een link pas naar boven als het nieuwe scherm er staat (zie hashchange);
  // anders zie je het oude scherm (bijv. het overzicht) eerst even naar boven schieten.
  if (state.viaHash) { state.viaHash = false; state.pendingTop = { hash, y: scrollY, old: view.firstElementChild }; } else window.scrollTo(0, 0);
  state.pendingBack = backY > 0 ? { hash, y: backY } : null;   // wordt direct na het tekenen teruggezet (zie hashchange)

  if (page !== 'r' && state.cookMode) setCookMode(false);
  if (page !== 'r') state.startCook = false;
  if (page !== 'r') state.backStack = [];
  if (hash !== state.cookTabFor) state.cookTabFor = null;   // recept verlaten: kookstand begint weer bij de ingrediënten
  document.getElementById('cookServings')?.remove();   // hoort bij het vorige recept
  document.body.dataset.page = ({ menus: 'menus', menu: 'menus', r: 'detail', edit: 'edit', new: 'edit', settings: 'settings', gebruikers: 'settings', boodschappen: 'shop',
    ontvangen: 'detail', kookboeken: 'settings', kookboek: 'book' })[page] || 'list';

  updateTabs(page, sub);
  // Gedeeld recept via QR-code of link: ook zonder account te bekijken
  if (page === 'deel' && id) return renderSharedLink(id);
  // Uitnodiging van iemand die je kent: ook zonder in te loggen
  if (page === 'samen' && id) return renderInvite(id);

  // Link uit de mail 'wachtwoord vergeten': ook zonder in te loggen
  if (page === 'reset' && id) return renderResetPassword(id);
  // Link uit de mail 'bevestig je e-mailadres'
  if (page === 'verify' && id) return renderVerifyLink(id);
  // Nog niet ingelogd (en niet aan het uitproberen), of eerst een eigen wachtwoord kiezen?
  const gate = accountGate();
  if (gate) return gate();
  if (loggedIn()) { const code = takeInvite(); if (code) { location.hash = `#/samen/${code}`; return; } }
  if (!/^(deel)$/.test(page || '')) { try { if (sessionStorage.getItem(PENDING_LINK)) setTimeout(importPendingLink, 300); } catch { /* */ } }

  if (page === 'r') Trace.add(`route: ${gate ? 'poort' : 'ok'}, seq ${routeSeq}`);
  if (page === 'r' && id) { const d = state.swipeDir; state.swipeDir = 0; const out = renderDetail(decodeURIComponent(id)); if (d) { const v = $('#view'); v.classList.remove('swipe-in-l', 'swipe-in-r'); void v.offsetWidth; v.classList.add(d > 0 ? 'swipe-in-l' : 'swipe-in-r'); } return out; }
  if (page === 'edit' && id && Omgeving.isId(decodeURIComponent(id))) { location.replace(`#/r/${id}`); return; }   // recept van een ander: niet te wijzigen
  if (page === 'edit' && id) return renderEdit(decodeURIComponent(id));
  if (page === 'new') return renderEdit(null);
  if (page === 'settings') return renderSettings(id || '', sub || '');
  if (page === 'gebruikers') { location.replace('#/settings/beheer'); return; }
  if (page === 'ontvangen' && id) return renderReceived(+id);
  if (page === 'kookboeken') return renderBooks();
  if (page === 'kookboek' && id && sub) return renderBookRecipe(+id, decodeURIComponent(sub));
  if (page === 'kookboek' && id) return renderBook(+id);
  if (!page) maybeAskEmail();
  setTimeout(maybeOnboard, 600);
  if (!page || page === 'menus') state.fromMenu = null;   // terug in het overzicht: niet meer 'vanuit een menu'
  if (page === 'menus') return Menus.renderList(view);
  if (page === 'menu' && id && sub === 'bewerk') return Menus.renderEdit(view, decodeURIComponent(id));
  if (page === 'menu' && id) return Menus.renderMenu(view, decodeURIComponent(id));
  if (page === 'boodschappen') {
    setHeader({ docTitle: tt('Boodschappen'), timer: false, actions: `${accBtnHtml()}` });
    return Shopping.render(view);
  }
  return renderList();
}

const typingNow = () => !!document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"], [contenteditable="plaintext-only"]');
// iPhone: de tabbalk verdwijnt als je naar beneden scrolt en komt terug zodra je weer terug scrolt (of bovenaan bent)
{
  const small = matchMedia('(max-width: 699px)');
  let lastY = scrollY;
  const tb = $('#tabbar');
  // --tb-h: hoogte van de zwevende balk plus de ruimte eronder, zodat knoppen en invoerveld er netjes boven staan.
  // Alleen de hoogte wordt gemeten; de ruimte eronder (--tb-gap) rekent de opmaak zelf uit. De iPhone geeft de veilige
  // rand onderaan soms pas na het opstarten door, en een gemeten waarde zou dan te laag blijven staan.
  if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--tb-h', `calc(${tb.getBoundingClientRect().height}px + var(--tb-gap))`)).observe(tb);
  // Het invoerveld van de boodschappen luistert mee (event 'scrolldir'), zodat het precies tegelijk beweegt
  const dir = d => document.dispatchEvent(new CustomEvent('scrolldir', { detail: d }));
  addEventListener('scroll', () => {
    const y = scrollY, d = y - lastY;
    if (!small.matches || !document.body.classList.contains('has-tabbar') || Date.now() < (state.quietScrollUntil || 0) || typingNow()) { lastY = y; return; }
    if (y <= 40) { document.body.classList.remove('tabs-hidden'); lastY = y; dir('up'); return; }
    if (Math.abs(d) < 10) return;
    // Korte pagina (bijv. een klein boodschappenlijstje): niets te scrollen, dus de balken blijven gewoon staan
    if (document.documentElement.scrollHeight - innerHeight < 120) { document.body.classList.remove('tabs-hidden'); lastY = y; dir('up'); return; }
    const atEnd = y + innerHeight >= document.documentElement.scrollHeight - 4;   // terugveren onderaan telt niet als terugscrollen
    if (d > 0) { document.body.classList.add('tabs-hidden'); dir('down'); }
    else if (!atEnd) { document.body.classList.remove('tabs-hidden'); dir('up'); }
    lastY = y;
  }, { passive: true });
  // Ander scherm: balken weer tonen. lastY op de huidige plek, anders telt het naar boven zetten van het nieuwe
  // scherm (of het verspringen ervan) als naar beneden scrollen en schuiven de balken meteen weer weg.
  addEventListener('hashchange', () => { document.body.classList.remove('tabs-hidden'); lastY = scrollY; state.quietScrollUntil = Date.now() + 500; });
  // Typen (bijv. een boodschap toevoegen of zoeken): balken blijven staan, ook als de pagina meeschuift met het
  // toetsenbord. Pas na het verlaten van het veld reageren ze weer op scrollen.
  document.addEventListener('focusin', () => { if (typingNow()) document.body.classList.remove('tabs-hidden'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!typingNow()) lastY = scrollY; }, 0));
}

// Filters en klantkaarten schuiven mee met scrollen, net als de tabbalk: naar beneden verdwijnen ze,
// terugscrollen haalt ze weer tevoorschijn. Alleen als hun knop in de bovenbalk aan staat;
// de knop zelf blijft aan. Staat de knop uit, dan gebeurt er niets.
const ScrollFold = (() => {
  // Wegschuiven gebeurt alleen in beeld (achter de bovenbalk langs): de pagina verandert niet van lengte,
  // zodat er niets verspringt en tabbalk en invoerveld gewoon op het scrollen blijven reageren.
  const BTNS = ['filterToggle', 'cardToggle'];
  const folded = new Set();
  const panelOf = id => { const btn = document.getElementById(id); return id === 'cardToggle' ? document.getElementById('loyalWrap') : btn && document.getElementById(btn.getAttribute('aria-controls')); };
  const isOn = id => document.getElementById(id)?.getAttribute('aria-expanded') === 'true';
  // de plek van het menu in de pagina is al voorbij de bovenbalk gescrold (anders zou er een leeg gat achterblijven)
  const pastSlot = panel => { const n = panel.nextElementSibling, top = document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0;
    return n ? n.getBoundingClientRect().top < top + 4 : true; };
  const apply = id => { const p = panelOf(id); if (p) p.classList.toggle('scroll-away', folded.has(id)); };
  let lo = 0, hi = 0;
  const lastTop = new WeakMap();
  const set = hide => {
    for (const id of BTNS) {
      const panel = panelOf(id);
      if (!isOn(id) || !panel || panel.classList.contains('none') || panel.classList.contains('closed')) { folded.delete(id); panel?.classList.remove('scroll-away'); continue; }
      if (hide === folded.has(id)) continue;
      const a = document.activeElement;
      if (hide && (a && a.matches('input') && panel.contains(a) || !pastSlot(panel))) continue;   // aan het zoeken, of nog bovenaan
      hide ? folded.add(id) : folded.delete(id);
      apply(id);
    }
  };
  document.addEventListener('scroll', e => {
    const t = e.target === document ? document.scrollingElement : e.target;
    // alleen de echte schermscroll (of een kolom die zelf scrolt); zijwaartse stroken en pop-ups tellen niet
    if (!t || t.scrollHeight <= t.clientHeight + 2) return;
    if (t !== document.scrollingElement && (!/auto|scroll/.test(getComputedStyle(t).overflowY) || t.closest('.sheet, dialog, .sheet-backdrop'))) return;
    const y = t.scrollTop;
    if (lastTop.get(t) === y) return;   // alleen zijwaarts geschoven
    lastTop.set(t, y);
    if (Date.now() < (state.quietScrollUntil || 0)) { lo = hi = y; return; }   // scherm wordt teruggezet, geen echte scrollbeweging
    lo = Math.min(lo, y); hi = Math.max(hi, y);
    const atEnd = y + t.clientHeight >= t.scrollHeight - 4;   // terugveren onderaan telt niet als terugscrollen
    if (y <= 4) { set(false); lo = hi = y; }
    else if (y - lo > 12) { set(true); lo = hi = y; }
    else if (hi - y > 12 && !atEnd) { set(false); lo = hi = y; }
  }, { passive: true, capture: true });
  // knop aan- of uitgezet: niet meer als weggescrold onthouden
  document.addEventListener('click', e => { const b = e.target.closest?.('#filterToggle, #cardToggle'); if (b) { folded.delete(b.id); panelOf(b.id)?.classList.remove('scroll-away'); } }, true);
  addEventListener('hashchange', () => { folded.clear(); lo = hi = 0; });
  return { hidden: id => folded.has(id), busy: () => false };
})();

// Inzoomen met twee vingers blokkeren (iOS negeert user-scalable=no soms).
// Niet tijdens typen: dan hoort het gebaar bij het toetsenbord (cursor verplaatsen met de spatiebalk of met twee vingers).
const typing = () => { const a = document.activeElement; return !!a && (a.matches('input, textarea, select') || a.isContentEditable); };
['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => { if (!typing()) e.preventDefault(); }, { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !typing()) e.preventDefault(); }, { passive: false });

// Updates: zoek naar een nieuwe versie bij elke keer openen en laad die dan meteen.
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    setTimeout(() => Push.refresh(), 3000);   // aanmelding voor meldingen verversen (of opruimen na uitloggen)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Alleen herladen bij een update, niet bij de allereerste installatie,
    // en niet midden in het bewerken van een recept.
    if (!hadController || reloaded || location.hash.startsWith('#/edit') || location.hash === '#/new') return;
    reloaded = true;
    location.reload();
  });
}

document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) location.hash = go.dataset.go;
});

// Terug uit een recept: zodra het scherm getekend is (nog vóór het in beeld komt) meteen op de oude plek zetten.
// Het overzicht wordt in één keer opgebouwd, dus dan is er geen beeldje bovenaan en geen trillen.
function restoreBack() {
  const pt = state.pendingTop; state.pendingTop = null;
  const pb = state.pendingBack; state.pendingBack = null;
  // nieuw scherm (geen terug-plek): naar boven
  if (!pb && pt && pt.hash === location.hash) { state.quietScrollUntil = Date.now() + 250; window.scrollTo(0, 0); document.body.classList.remove('tabs-hidden'); }
  if (!pb || pb.hash !== location.hash) return;
  state.quietScrollUntil = Date.now() + 400;   // tabbalk en kopbalk reageren hier niet op
  window.scrollTo(0, pb.y);
  // groeit het scherm nog (foto's), dan heel kort bijsturen, maar niet als je zelf al scrolt
  let touched = false; const t0 = Date.now();
  addEventListener('touchstart', () => { touched = true; }, { once: true, passive: true });
  const fix = () => { if (touched || location.hash !== pb.hash || Date.now() - t0 > 500) return; if (Math.abs(scrollY - pb.y) > 2 && document.documentElement.scrollHeight - innerHeight >= pb.y) { state.quietScrollUntil = Date.now() + 250; window.scrollTo(0, pb.y); } requestAnimationFrame(fix); };
  requestAnimationFrame(fix);
}
window.addEventListener('hashchange', () => {
  // Recept openen: na 2 s nog niet in beeld? Dan de stappen laten zien (zodat we zien waar het blijft hangen)
  if (/^#\/r\//.test(location.hash)) {
    const h = location.hash; Trace.start('open ' + h);
    setTimeout(() => {
      if (location.hash !== h || view.querySelector('.detail-title')) return;
      const id = decodeURIComponent(h.split('/')[2] || '');
      const same = state.recipes.filter(x => String(x.id) === id).map(x => typeof x.id + ':' + JSON.stringify(x.id));
      const box = document.createElement('div'); box.className = 'open-error trace-box';
      box.innerHTML = `<h2>${tt('Recept opent niet')}</h2><p>${tt('Maak een screenshot hiervan. Er staat geen inhoud van je recept in, alleen technische stappen.')}</p>
        <pre>${esc([h, 'pagina: ' + document.body.dataset.page, 'in lijst: ' + (same.join(', ') || 'geen'), 'versie ' + APP_VERSION, '', ...Trace.log].join('\n'))}</pre>
        <button class="btn ghost" type="button">${tt('Sluiten')}</button>`;
      box.querySelector('button').onclick = () => box.remove();
      document.body.append(box);
    }, 2000);
  }
  state.navigated = true; state.viaHash = true;
  Promise.resolve(route()).then(restoreBack, err => {
    // Scherm kon niet worden getekend: blijf staan waar je was en laat zien wat er misging
    state.pendingTop = null; state.pendingBack = null;
    console.error(err);
    const msg = (err && err.message) || String(err);
    const where = ((err && err.stack) || '').split('\n').slice(0, 4).map(l => l.trim().replace(/https?:\/\/[^/]+\//g, '')).join('\n');
    view.innerHTML = `<div class="open-error">
      <h2>${tt('Dit kon niet worden geopend')}</h2>
      <p>${tt('Er ging iets mis bij het tekenen van dit scherm. Maak een screenshot van deze melding, dan kan het worden opgelost.')}</p>
      <pre>${esc(location.hash)}\n${esc(msg)}\n${esc(where)}\nversie ${esc(APP_VERSION)}</pre>
      ${tt('<a class="btn ghost" href="#/">Terug naar je recepten</a>')}</div>`;
    window.scrollTo(0, 0);
  });
});
// Zodra het nieuwe scherm in #view komt (nog vóór het getekend wordt): meteen naar boven, als dat de bedoeling is
new MutationObserver(() => {
  const pt = state.pendingTop;
  if (!pt || state.pendingBack || pt.hash !== location.hash) return;
  if (view.firstElementChild === pt.old || !view.firstElementChild) return;   // het oude scherm staat er nog (of is net leeggemaakt): niet verschuiven
  if ((pt.hash || '#/').split('/')[1] && view.querySelector('#cards')) return;   // de lijst werd tussendoor bijgewerkt (synchroniseren); het nieuwe scherm komt nog
  state.pendingTop = null; state.quietScrollUntil = Date.now() + 250; window.scrollTo(0, 0);
  document.body.classList.remove('tabs-hidden');
}).observe(view, { childList: true });
// Tabblad Recepten vanuit een menu-recept: verlaat het menu, zodat je echt in Recepten uitkomt
for (const el of [$('#tabbar'), $('#topTabs')]) el.addEventListener('click', e => {
  const a = e.target.closest('a[data-tab="recepten"]');
  if (!a || !state.fromMenu) return;
  state.fromMenu = null; state.fromMenuDishes = null; state.fromMenuPersons = 0;
  if (a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
});

// Als er recepten van een ander toestel binnenkomen: lijst bijwerken
Sync.onRemoteChange = async () => {
  await loadRecipes();
  const page = (location.hash || '#/').split('/')[1];
  await Shopping.load();
  await AppSettings.load();
  if (!page) renderList();
  if (page === 'settings') renderCourseSettings();
  Importer.checkInbox();
  if (page === 'boodschappen') Shopping.render(view);
  if (page === 'menu' || page === 'menus') await Weeks.remote();
  Samen.soon(200);   // misschien is er op een ander toestel een lijst gedeeld
};

// Pas starten als alle scripts (ook shopping.js en menus.js) geladen zijn. Bij een trage
// verbinding is de database soms eerder klaar dan het laatste script.
// Toetsenbord op de iPhone: het zichtbare deel van het scherm doorgeven, zodat vensters er bovenop blijven staan
(() => {
  const vv = window.visualViewport; if (!vv) return;
  const root = document.documentElement;
  let was = false;
  const set = e => {
    // alleen nodig als er een venster van onderen open staat; anders niets aanraken (zo blijft o.a. de cursor-bediening met de spatiebalk ongestoord)
    if (!document.querySelector('.sheet-backdrop')) { if (was) { root.style.setProperty('--kb', '0px'); root.style.setProperty('--vv-h', '100dvh'); was = false; } return; }
    was = true;
    const h = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    const kb = innerHeight - vv.height > 80;   // alleen als er echt een toetsenbord open is
    root.style.setProperty('--kb', kb ? h + 'px' : '0px');
    root.style.setProperty('--vv-h', kb ? vv.height + 'px' : '100dvh');
    const f = document.activeElement;
    if (e && e.type === 'resize' && kb && f && f.closest && f.closest('.sheet')) setTimeout(() => f.scrollIntoView({ block: 'nearest' }), 60);   // alleen als het toetsenbord opent, niet bij elke cursorbeweging
  };
  vv.addEventListener('resize', set); vv.addEventListener('scroll', set); set();
})();
// Ververst de app zichzelf (nieuwe versie) terwijl een recept uit een menu open staat: na het laden hoort het recept
// nog steeds bij dat menu, met de strook en de vinkjes. Alleen als dezelfde pagina weer opent.
const MenuBack = {
  KEY: 'recepten-menu-terug', FIELDS: ['fromMenu', 'fromMenuKey', 'fromMenuTitle', 'fromMenuCourse', 'fromMenuDishes', 'fromMenuPersons'],
  save() {
    try {
      if (!state.fromMenu || !location.hash.startsWith('#/r/')) { sessionStorage.removeItem(this.KEY); return; }
      sessionStorage.setItem(this.KEY, JSON.stringify({ hash: location.hash, ...Object.fromEntries(this.FIELDS.map(f => [f, state[f]])) }));
    } catch { /* geen opslag */ }
  },
  restore() {
    try {
      const v = JSON.parse(sessionStorage.getItem(this.KEY) || 'null'); sessionStorage.removeItem(this.KEY);
      if (v && v.hash === location.hash && v.fromMenu && Array.isArray(v.fromMenuDishes)) this.FIELDS.forEach(f => { state[f] = v[f]; });
    } catch { /* geen opslag */ }
    // pas na het terugzetten bewaren, anders wist een app die tijdens het laden naar de achtergrond gaat het menu
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.save(); });
  },
};
const startApp = async () => {
  await loadRecipes();
  await AppSettings.load();
  await migrateCoursesOnce();
  await Shopping.load();
  MenuBack.restore();
  await Omgeving.ready;   // samen plannen: weten met wie, voordat Menu's wordt getekend
  route();
  registerServiceWorker();
  Omgeving.watch();
  Importer.checkInbox();   // recepten die vanuit Safari of door anderen zijn gedeeld
  setTimeout(ensureThumbs, 3000);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  helloSoon(4000);
};
// Anoniem gebruik tellen: één keer per dag een willekeurige toestelcode naar de server (geen naam, geen IP-adres)
// Zonder account gaat ook mee hoeveel eigen recepten er zijn, alleen als groepje: 0 = geen, 1 = 1 tot 5, 2 = meer dan 5.
// Het startrecept (vóór v1.80.0 nog zonder merkje, dan op naam) en het startkookboek tellen niet mee.
function ownGroup(list) {
  const n = list.filter(r => !String(r.id).startsWith('__') && !r.fromStarter && !r.sample && r.title !== SAMPLE_TITLE).length;
  return n === 0 ? 0 : n <= 5 ? 1 : 2;
}
let helloTimer = 0;
function helloSoon(ms) { clearTimeout(helloTimer); helloTimer = setTimeout(sayHello, ms); }
async function sayHello() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    // Al geteld vandaag: alleen nog opnieuw als er zonder account een ander groepje eigen recepten is
    const today = localStorage.getItem('ricetta-hello') === day;
    // Een verlopen inlog (de recepten horen nog bij een account) telt niet als 'zonder account'
    const noAccount = !loggedIn() && !localStorage.getItem('recepten-sync-owner');
    // Vandaag voor het eerst ingelogd: ook dan nog één keer, zodat te zien is dat dit toestel een account heeft
    const acc = loggedIn(), accNew = acc && localStorage.getItem('ricetta-hello-acc') !== day;
    if (today && !noAccount && !accNew) return;
    let own = null;
    if (noAccount) { try { own = ownGroup(await DB.all()); } catch { /* recepten niet te lezen: niet meesturen */ } }
    if (today && !accNew && (own === null || localStorage.getItem('ricetta-hello-own') === String(own))) return;
    let dev = localStorage.getItem('ricetta-device');
    if (!/^[a-f0-9]{32}$/.test(dev || '')) {
      dev = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('ricetta-device', dev);
    }
    const hello = { device: dev, account: acc, installed: isStandalone() };
    if (own !== null) hello.own = own;
    // Via welk kanaal dit nieuwe toestel binnenkwam (zie via.js); gaat mee tot de server het heeft
    const via = localStorage.getItem('ricetta-via');
    if (via) hello.via = via;
    Sync.publicCall('hello', hello)
      .then(res => {
        try {
          localStorage.setItem('ricetta-hello', day);
          if (own !== null) localStorage.setItem('ricetta-hello-own', own);
          if (acc) localStorage.setItem('ricetta-hello-acc', day);
          if (via && res?.via) localStorage.removeItem('ricetta-via');
        } catch { /* geen opslag */ }
      }).catch(() => {});
  } catch { /* geen opslag of geen server: niet tellen */ }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startApp); else startApp();
