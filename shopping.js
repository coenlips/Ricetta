'use strict';

// Boodschappenlijst. Wordt als één apart record ('__shopping') in de receptenopslag
// bewaard, zodat hij automatisch meegaat met de online back-up.
const Shopping = (() => {
  const ID = '__shopping';   // het standaardlijstje (alleen dit telt mee voor meldingen en het bolletje)
  let list = { id: ID, items: [] };
  let lists = [];   // alle lijstjes: het standaardlijstje eerst, daarna in volgorde van aanmaken
  const isList = r => r && (r.id === ID || String(r.id).startsWith(ID + '-')) && !r.deleted;
  const CUR = 'ricetta-shop-list';   // welk lijstje open staat, per toestel
  const curId = () => { try { return localStorage.getItem(CUR) || mainId(); } catch { return mainId(); } };
  const setCur = id => { try { if (id === mainId()) localStorage.removeItem(CUR); else localStorage.setItem(CUR, id); } catch { /* geen opslag */ } };
  const nameOf = l => (l && l.name) || tt('Boodschappen');
  // Het lijstje met de ster. Dat is het record '__shopping', of een gedeelde lijst (main verwijst daarnaar). De klantkaarten en
  // de koppeling met de Paklijst blijven altijd bij '__shopping'; is dat leeg en niet het standaardlijstje, dan zie je het niet.
  const main = () => lists.find(l => l.samen && l.id === lists[0].main) || lists[0] || list;
  const mainId = () => main().id;
  const hidden = l => l.id === ID && mainId() !== ID && !l.items.length;
  const shown = () => lists.filter(l => !hidden(l));
  const dup = x => JSON.parse(JSON.stringify(x));
  const putList = l => (l.samen ? Samen.save(l) : DB.put(l));
  // Kleur en emoji per lijstje, zodat je ze ook zonder titel uit elkaar houdt
  const COLORS = { rood: '#c62d1f', mosterd: '#b08415', teal: '#2f8a84', olijf: '#667a1f', aubergine: '#7a3b6a', blauw: '#2f5f8f' };
  const COLOR_NAMES = { rood: 'Tomaat', mosterd: 'Mosterd', teal: 'Teal', olijf: 'Olijf', aubergine: 'Aubergine', blauw: 'Oceaan' };
  const EMOJIS = ['🛒', '🍞', '🧀', '🥩', '🐟', '🥦', '🍎', '🍷', '🍺', '🧴', '💊', '🎄', '🎂', '🏕️', '🐶', '🕹️', '🪚', '🛋️', '🏠', '👫', '👨‍👩‍👧', '🧑‍🍳', '❤️', '🎉'];
  const colorKey = l => { if (l && COLORS[l.color]) return l.color; const keys = Object.keys(COLORS), i = Math.max(0, lists.indexOf(l)); return keys[i % keys.length]; };
  const listColor = l => COLORS[colorKey(l)];
  const emojiOf_ = l => (l && l.emoji) || (l && l.id === ID ? '🛒' : '');
  async function loadAll() {
    const every = await DB.all(), all = every.filter(isList);
    if (!all.some(r => r.id === ID)) all.unshift({ id: ID, items: [] });
    all.forEach(r => { if (!Array.isArray(r.items)) r.items = []; });
    lists = [...all, ...Samen.from(every)].sort((a, b) => a.id === ID ? -1 : b.id === ID ? 1 : (a.createdAt || 0) - (b.createdAt || 0));
    // Klantkaarten die (in een eerdere versie) bij een ander lijstje zijn gezet: naar het standaardlijstje
    const h = lists[0], stray = lists.slice(1).filter(l => Array.isArray(l.cards) && l.cards.length);
    if (stray.length) {
      h.cards = Array.isArray(h.cards) ? h.cards : [];
      for (const l of stray) { for (const c of l.cards) if (!h.cards.some(x => x.id === c.id || x.number === c.number)) h.cards.push(c); delete l.cards; await DB.put(l); }
      await DB.put(h);
    }
    return lists;
  }
  async function load() {
    await loadAll();
    list = lists.find(l => l.id === curId()) || main();
    if (hidden(list)) list = main();
    if (list.id !== curId()) setCur(list.id);
    updateBadge();
    if (lists[0].main) Samen.want(lists[0].main);
    // Delen dat halverwege bleef steken (het antwoord viel weg, of de app ging dicht): alsnog afmaken
    const half = lists.find(l => l.sid && lists.some(x => x.id === Samen.PRE + l.sid));
    if (half && !finishing) Sync.syncFresh().then(ok => ok && finishSamen(half.id).then(reload)).catch(() => {});   // eerst gelijk met je andere toestellen
    return list;
  }
  async function save() {
    // Gerechten waar geen boodschap meer bij hoort, vergeten
    if (Array.isArray(list.sources)) list.sources = list.sources.filter(s => list.items.some(i => i.from.includes(s.title)));
    await putList(list);   // DB.put zet de tijdstempel en start de back-up
    updateBadge();
  }
  // Iets doen met een ander lijstje dan het open lijstje (toevoegen vanuit een recept of menu)
  async function withList(id, fn) {
    await loadAll();
    const cur = lists.find(l => l.id === curId()) || main();
    list = lists.find(l => l.id === id) || main();
    try { await fn(); await save(); } finally { list = cur; updateBadge(); }
  }

  /* ---------- Meerdere lijstjes ---------- */
  const listsInfo = () => (lists.length ? shown() : [list]).map(l => ({ id: l.id, samen: l.samen ? others(l) : null, name: nameOf(l), def: l.id === mainId(), open: l.items.filter(i => !i.checked).length, emoji: emojiOf_(l), color: listColor(l), colorKey: colorKey(l) }));
  async function switchTo(id) { setCur(id); await load(); }
  async function createList(name, look = {}) {
    const l = { id: `${ID}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type: 'shoplist', name: name.trim().slice(0, 60), items: [], createdAt: Date.now(), ...look };
    await DB.put(l); await switchTo(l.id); return l;
  }
  async function renameList(id, name, look = {}) {
    await loadAll(); const l = lists.find(x => x.id === id); if (!l) return;
    Object.assign(l, look);
    l.name = name.trim().slice(0, 60); await putList(l); await load();
  }
  // Standaard maken: de inhoud wisselt van plek met het standaardlijstje (dat record blijft het standaardlijstje voor de server)
  async function makeDefault(id) {
    await loadAll();
    const a = lists.find(x => x.id === ID), b = lists.find(x => x.id === id), cur = curId();
    if (!a || !b || b === main()) return;
    // Een gedeelde lijst kan niet van plek wisselen: het standaardlijstje verwijst er dan naar
    if (b.samen || a === b) { if (b.samen) a.main = b.id; else delete a.main; await DB.put(a); setCur(cur); await load(); return; }
    const empty = hidden(a);
    delete a.main;
    a.name = nameOf(a); a.emoji = emojiOf_(a); a.color = colorKey(a); b.color = colorKey(b);
    for (const k of ['name', 'emoji', 'color', 'card', 'items', 'sources', 'sid']) { const t = a[k]; if (b[k] === undefined) delete a[k]; else a[k] = b[k]; if (t === undefined) delete b[k]; else b[k] = t; }
    await DB.put(a); if (empty) await DB.remove(b.id); else await DB.put(b);
    setCur(cur === id ? ID : cur === ID ? id : cur);
    await load();
  }
  async function deleteList(id) {
    if (id === ID) return;
    // Wat uit de Paklijst komt en nog open stond, is niet gekocht: onthouden, zodat het daar niet wordt afgevinkt
    await loadAll();
    const refs = (lists.find(l => l.id === id)?.items || []).filter(i => !i.checked).flatMap(i => i.refs || []);
    if (refs.length) { lists[0].dropped = [...new Set([...(lists[0].dropped || []), ...refs])].slice(-500); await DB.put(lists[0]); }
    const sid = lists.find(l => l.id === id)?.sid;
    if (sid) Samen.drop(sid);   // delen was half gelukt: de lege gedeelde lijst ook weg
    await DB.remove(id);
    if (curId() === id) setCur(mainId());
    await load();
  }
  // Kiezen op welk lijstje iets komt (in de vensters van recept en menu); niets als er maar één lijstje is
  // want: dit lijstje staat voorgekozen (samen plannen: de gezamenlijke lijst)
  function pickerHtml(want) {
    const ls = listsInfo(), on = ls.some(l => l.id === want) ? want : ls.find(l => l.def)?.id;
    if (ls.length < 2) return '';
    return `<div class="shop-target"><span>${tt('Op lijstje')}</span><div class="chips">${ls.map(l => `<button type="button" class="chip list-chip${l.id === on ? ' on' : ''}" style="--lc:${l.color}" data-target="${esc(l.id)}" aria-pressed="${l.id === on}">${l.emoji ? `<span class="lc-emo">${esc(l.emoji)}</span>` : ''}${esc(l.name)}</button>`).join('')}</div></div>`;
  }
  function bindPicker(root, want) {
    let target = listsInfo().some(l => l.id === want) ? want : null;   // niets gekozen: het standaardlijstje
    root.querySelectorAll('[data-target]').forEach(b => b.onclick = () => {
      target = b.dataset.target;
      root.querySelectorAll('[data-target]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    });
    return () => target;
  }
  const open = () => list.items.filter(i => !i.checked).length;

  /* ---------- Ingrediëntregel ontleden ---------- */

  const UNITS = [
    ['g', /^(g|gr|gram|grammen)\b\.?/i], ['kg', /^(kg|kilo|kilogram)\b\.?/i], ['mg', /^mg\b/i],
    ['ml', /^(ml|milliliter)\b\.?/i], ['cl', /^cl\b\.?/i], ['dl', /^(dl|deciliter)\b\.?/i], ['l', /^(l|ltr|liter)\b\.?/i],
    ['el', /^(el|eetl|eetlepels?)\b\.?/i], ['tl', /^(tl|theel|theelepels?)\b\.?/i],
    ['stuks', /^(stuks?|st)\b\.?/i], ['teentjes', /^(teentjes?|tenen|teen)\b/i], ['blik', /^(blikjes?|blik)\b/i],
    ['zakje', /^(zakjes?|zak)\b/i], ['bosje', /^(bosjes?|bos)\b/i], ['plakjes', /^plakjes?\b/i], ['snufje', /^(snufje|snuf)\b/i],
    ['pak', /^(pakken|pakjes?|pak)\b/i], ['pot', /^(potjes?|pot)\b/i], ['takjes', /^takjes?\b/i], ['handje', /^(handje|handvol)\b/i],
    ['kopje', /^(kopjes?|kop)\b/i], ['scheutje', /^scheutje\b/i], ['bakje', /^bakjes?\b/i],
    // Engels
    ['g', /^grams?\b/i], ['kg', /^(kilos?|kilograms?)\b/i], ['ml', /^(millilitres?|milliliters?)\b/i], ['l', /^(litres?|liters?)\b/i],
    ['fl oz', /^(fl\.? ?oz|fluid ounces?)\b\.?/i], ['cup', /^cups?\b/i], ['tbsp', /^(tbsps?|tbs|tablespoons?)\b\.?/i], ['tsp', /^(tsps?|teaspoons?)\b\.?/i],
    ['oz', /^(oz|ounces?)\b\.?/i], ['lb', /^(lbs?|pounds?)\b\.?/i], ['pint', /^pints?\b/i], ['cloves', /^cloves?\b/i], ['can', /^(cans?|tins?)\b/i],
    ['pinch', /^pinch(es)?\b/i], ['bunch', /^bunch(es)?\b/i], ['pack', /^(packs?|packets?|packages?)\b/i], ['jar', /^jars?\b/i],
    ['handful', /^handfuls?\b/i], ['slices', /^slices?\b/i], ['sprigs', /^sprigs?\b/i], ['stalks', /^(stalks?|sticks?)\b/i], ['dash', /^(dash|splash)\b/i],
  ];
  const NO_ROUND = ['g', 'ml', 'kg', 'l', 'el', 'tl', 'cup', 'tbsp', 'tsp', 'oz', 'lb', 'pint', 'fl oz'];

  function parse(line) {
    let text = String(line).replace(/\s+/g, ' ').trim();
    let qty = null, unit = '';
    const m = text.match(QTY_RE);
    if (m) {
      const n = parseNum(m[2] || m[1]);   // bij "2-3" de bovenste waarde, dan heb je genoeg
      if (!isNaN(n)) { qty = n; text = text.slice(m[0].length).trim(); }
    }
    // "1 x 400g tin chopped tomatoes" → 1 tin chopped tomatoes
    text = text.replace(/^x\s*\d+\s*(g|ml)\s+(?=(tins?|cans?|packs?|jars?)\b)/i, '');
    for (const [u, re] of UNITS) {
      const um = text.match(re);
      if (um) { unit = u; text = text.slice(um[0].length).trim(); break; }
    }
    // gewichten en inhoud in één eenheid, zodat 500 g en 1 kg bij elkaar opgeteld worden
    const toBase = { kg: ['g', 1000], mg: ['g', 0.001], l: ['ml', 1000], dl: ['ml', 100], cl: ['ml', 10] };
    if (toBase[unit]) { if (qty != null) qty *= toBase[unit][1]; unit = toBase[unit][0]; }
    // toelichting weglaten: "(fijngehakt)", ", in blokjes"
    const name = text.replace(/\s*\([^)]*\)?/g, '').replace(/\s*,.*$/, '').trim() || text;
    return { qty, unit, name };
  }


  // Enkelvoud en meervoud herkennen (1 ui + 2 uien, 1 tomaat + 2 tomaten, 1 wortel + 3 wortels),
  // zodat ze samen één boodschap worden. Kijkt alleen naar het laatste woord.
  const IRREG = { eieren: 'ei', eitjes: 'eitje', kinderen: 'kind', leaves: 'leaf', halves: 'half', loaves: 'loaf', knives: 'knife' };
  // Alle mogelijke enkelvouden van een woord (plus het woord zelf)
  function forms(w) {
    const out = new Set([w]);
    if (IRREG[w]) out.add(IRREG[w]);
    if (/'s$/.test(w)) out.add(w.slice(0, -2));                                     // avocado's
    // Engels: berries → berry, tomatoes → tomato, peaches → peach, eggs → egg
    if (/ies$/.test(w) && w.length > 4) out.add(w.slice(0, -3) + 'y');
    if (/(o|ch|sh|x|ss)es$/.test(w)) out.add(w.slice(0, -2));
    if (/[^s]s$/.test(w) && w.length > 3) out.add(w.slice(0, -1));
    if (/[^s]s$/.test(w) && w.length > 3 && /(el|er|en|em|je|ie|[aeiouy])s$/.test(w)) out.add(w.slice(0, -1));   // wortels
    if (/en$/.test(w) && w.length > 3) {
      let t = w.slice(0, -2);
      if (/([bcdfgklmnprst])\1$/.test(t)) out.add(t.slice(0, -1));                    // kippen → kip
      else {
        t = t.replace(/v$/, 'f').replace(/z$/, 's');                                 // druiven → druif
        out.add(t);                                                                  // uien → ui, aardappelen → aardappel
        if (/[^aeiou][aeou][bcdfgklmnprst]$/.test(t)) out.add(t.slice(0, -1) + t.slice(-2));   // tomaten → tomaat
      }
    }
    return out;
  }
  const normName = n => n.toLowerCase().replace(/[^a-z0-9à-ÿ' ]/gi, '').trim();
  const split = n => { const a = normName(n), h = a.replace(/\S+$/, ''); return [h, a.slice(h.length)]; };
  const sameName = (a, b) => {
    const [ha, wa] = split(a), [hb, wb] = split(b);
    if (ha !== hb) return false;
    const fa = forms(wa), fb = forms(wb);
    return [...fa].some(x => fb.has(x));
  };
  // Is a het meervoud van b?
  const pluralOf = (a, b) => { const [, wa] = split(a), [, wb] = split(b); return wa !== wb && forms(wa).has(wb); };
  const sameUnit = (a, b) => (a || 'stuks') === (b || 'stuks');

  function fmtQty(q, unit) {
    if (q == null) return '';
    if (['g', 'ml', 'mg'].includes(unit) && q >= 10) return String(Math.round(q));
    return formatNum(q);
  }
  // 1250 ml wordt 1,25 l en 1500 g wordt 1,5 kg
  function amount(i) {
    let q = i.qty, u = i.unit;
    if (q != null && u === 'g' && q >= 1000) { q /= 1000; u = 'kg'; }
    else if (q != null && u === 'ml' && q >= 1000) { q /= 1000; u = 'l'; }
    // per stuk (eieren, blikken, pakken…) naar boven afronden: 4½ ei wordt 5 eieren
    if (q != null && !NO_ROUND.includes(u)) q = Math.max(1, Math.ceil(q - 0.01));
    const qs = q == null ? '' : (['kg', 'l'].includes(u) ? String(Math.round(q * 100) / 100).replace('.', I18N.lang === 'en' ? '.' : ',') : fmtQty(q, u));
    const UP = { cup: 'cups', pint: 'pints', can: 'cans', pack: 'packs', jar: 'jars', pinch: 'pinches', bunch: 'bunches', handful: 'handfuls', dash: 'dashes' };
    if (q != null && q > 1 && UP[u]) u = UP[u];
    return [qs, u].filter(Boolean).join(' ');
  }
  const label = i => [amount(i), i.name].filter(Boolean).join(' ');

  // Aantal aanpassen met plus en min: per stuk 1; grammen en milliliters per 50 (tot 500) of 100; eetlepels enz. per 1
  function stepOf(i) {
    const q = i.qty == null ? 1 : i.qty;
    if (['g', 'ml'].includes(i.unit)) return q < 500 ? 50 : 100;
    if (['kg', 'l', 'lb'].includes(i.unit)) return 0.5;
    return 1;
  }
  function bump(i, dir) {
    const st = stepOf(i);
    let q = i.qty == null ? 1 : i.qty;
    if (!NO_ROUND.includes(i.unit)) q = Math.max(1, Math.ceil(q - 0.01));   // zoals het op de lijst staat
    if (dir < 0 && ['g', 'ml'].includes(i.unit) && q <= 500) q = Math.ceil(q / 50) * 50 - 50;
    else if (dir < 0 && ['g', 'ml'].includes(i.unit)) q = Math.ceil(q / 100) * 100 - 100;
    else if (dir > 0 && ['g', 'ml'].includes(i.unit)) q = Math.floor(q / st) * st + st;
    else q = Math.round((q + dir * st) * 100) / 100;
    if (q <= 0) return false;   // niets meer over (1½ el wordt eerst ½)
    i.qty = q;
    if (q > 1 && i.sing && !i.unit) { i.name = pluralName(i.name); i.sing = false; }
    return true;
  }
  const canDown = i => bump({ ...i }, -1);   // op een kopie proberen

  // Voegt toe of telt op bij een bestaande, nog niet afgevinkte boodschap
  // Een tussenkopje in de ingrediënten ("Voor de soep", "Saus:") is geen boodschap
  const isHeading = line => {
    const t = String(line).trim();
    if (!t || t.startsWith('#')) return true;
    const p = parse(t);
    return p.qty == null && !p.unit && (/:\s*$/.test(t) || /^(voor|van) (de|het|een)\b/i.test(t) || /^(for|to) (the|serve|garnish)\b/i.test(t));
  };

  // Meervoud maken van het naamwoord, als 1 stuk door omrekenen of optellen meer wordt (3 sjalot → 3 sjalotten)
  const PLURAL_EXCEPT = { champignon: 'champignons', ei: 'eieren', croissant: 'croissants' };
  const PLURAL_EN = { leaf: 'leaves', half: 'halves', loaf: 'loaves', potato: 'potatoes', tomato: 'tomatoes', mango: 'mangoes', egg: 'eggs' };
  function pluralWord(w) {
    const lw = w.toLowerCase();
    if (I18N.lang === 'en') {
      if (PLURAL_EN[lw]) return PLURAL_EN[lw];
      if (/s$/.test(lw)) return w;
      if (/[^aeiou]y$/.test(lw)) return w.slice(0, -1) + 'ies';
      if (/(ch|sh|x|z)$/.test(lw)) return w + 'es';
      return w + 's';
    }
    if (PLURAL_EXCEPT[lw]) return PLURAL_EXCEPT[lw];
    if (/blad$/.test(lw)) return w + 'eren';                                 // laurierblad → laurierbladeren
    if (/je$/.test(lw)) return w + 's';                                      // stukje → stukjes
    if (/(ui|ei|ie)$/.test(lw)) return w + 'en';                              // ui → uien, prei → preien
    if (/[aiouy]$/.test(lw)) return w + "'s";                                 // paprika → paprika's
    if (/e$/.test(lw)) return w + 's';                                       // courgette → courgettes
    let m;
    if ((m = /^(.*[^aeiou])([aeou])\2([bcdfgklmnprstvz])$/.exec(w))) return m[1] + m[2] + m[3].replace('f', 'v').replace('s', 'z') + 'en';   // tomaat → tomaten, peer → peren
    if (/(el|er|em|en|um)$/.test(lw) && !/(oen|ien|ein|een)$/.test(lw)) return w + 's';   // wortel, peper
    if (/(oe|ou|ui|ij|ie|eu|ei|au)[bcdfgklmnprstvz]$/.test(lw)) return w.replace(/f$/, 'v').replace(/s$/, 'z') + 'en';   // citroen, druif → druiven
    if ((m = /^(.*[^aeiou][aeiou])([bdfgklmnprst])$/.exec(w))) return m[1] + m[2] + m[2] + 'en';   // sjalot → sjalotten
    return w + 'en';
  }
  function pluralName(name) {
    if (/\s(of|en)\s|[,/]/.test(name)) return name;                          // "little gem of kropsla": laten staan
    const words = name.split(' ');
    // "stukje gember" → stukjes gember, "fles rode wijn" → flessen rode wijn
    const CONTAINER = /^(fles|krop|stuk|plak|tak|kop|pak|zak|pot|bos|blik|doos|bak|rol|tros|net|schaal|beker|knol|teen|tube|bol)$/i;
    const i = (/je$/i.test(words[0]) || CONTAINER.test(words[0])) && words.length > 1 ? 0 : words.length - 1;
    if (!/^[a-zà-ÿ-]{2,}$/i.test(words[i])) return name;
    words[i] = pluralWord(words[i]);
    return words.join(' ');
  }

  // raw: de tekst is een naam zoals hij is (bijv. een gerecht zonder recept uit een menu), geen ingrediëntregel; een getal is het aantal
  function addOne(line, factor = 1, from = '', raw = false) {
    if (!raw && isHeading(line)) return;
    const p = raw ? { qty: typeof raw === 'number' ? raw : null, unit: '', name: String(line || '').trim() } : parse(line);
    if (!p.name) return;
    // Staat het in het enkelvoud (1 sjalot, 1 stukje gember)? Dan meervoud zodra het er meer worden.
    const sing = p.qty != null && p.qty <= 1 && !p.unit;
    if (p.qty != null) p.qty *= factor;
    const same = list.items.find(i => !i.checked && !i.refs?.length && sameUnit(i.unit, p.unit) && sameName(i.name, p.name));
    if (same) {
      if (same.qty != null && p.qty != null) same.qty += p.qty;
      else if (same.qty == null && p.qty != null) same.qty = p.qty;
      // Bij meer dan één de meervoudsvorm laten zien (1 ui + 2 uien = 3 uien)
      if ((same.qty == null || same.qty > 1) && pluralOf(p.name, same.name)) { same.name = p.name; same.sing = false; }
      else if (same.qty > 1 && same.sing && !same.unit) { same.name = pluralName(same.name); same.sing = false; }
      if (from && !same.from.includes(from)) same.from.push(from);
      return same;
    } else {
      const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...p, checked: false, from: from ? [from] : [] };
      if (sing && p.qty > 1) item.name = pluralName(p.name); else if (sing) item.sing = true;
      list.items.push(item);
      return item;
    }
  }

  // meta: bij welk recept (en eventueel welk menu en welke gang) deze boodschappen horen.
  // Wordt per receptnaam bewaard in list.sources, voor de kolom Gerechten op laptop en iPad.
  async function addFromRecipe(lines, factor, title, meta, listId = null, raw = false) {
    await withList(listId, () => {
      lines.forEach(l => addOne(l, factor, title, raw));
      if (meta && title) {
        list.sources = (list.sources || []).filter(s => s.title !== title);
        list.sources.push({ title, ...meta });
      }
    });
  }

  /* ---------- Boodschappen uit de Paklijst ---------- */
  // ref = het id in de Paklijst, zodat die kan zien wat is afgevinkt en hier kan weghalen wat daar is verwijderd.
  // Ze komen op het lijstje Vakantie. Is dat er niet (meer), dan wordt het gemaakt.
  const LINK_LIST = 'Vakantie';
  const fromLinkOnly = i => (i.from || []).every(f => /^Paklijst/.test(f));
  const allDone = i => !i.mixed && fromLinkOnly(i) && i.refs.length > 0 && i.refs.every(x => (i.doneRefs || []).includes(x));
  const hasRef = (i, ref) => (i.refs || []).includes(ref);
  // Hier weer uitvinken wat in de Paklijst was afgevinkt: dat moet daar ook weer open. Daarvoor bewaren we op het lijstje een
  // merkje bij 'dropped' (de server geeft dat door): un_<vinkje>_<ref>. ticks = per ref bij welk vinkje van de Paklijst het hoort,
  // zodat een oud merkje nooit een later vinkje ongedaan maakt.
  const undoMark = (ref, tick) => `un_${tick}_${ref}`;
  const undoMarks = i => (i.refs || []).filter(r => i.ticks && r in i.ticks).map(r => undoMark(r, i.ticks[r]));
  function noteTick(l, i) {   // na een tik op het vinkje
    const marks = undoMarks(i);
    if (!marks.length) return;
    l.dropped = (l.dropped || []).filter(x => !marks.includes(x));
    if (i.checked) return;
    l.dropped = [...l.dropped, ...marks].slice(-500);
    if (i.doneRefs) i.doneRefs = i.doneRefs.filter(r => !(r in i.ticks));
  }
  function linkedText(e) {
    let p = isHeading(e.text) ? { qty: null, unit: '', name: e.text } : parse(e.text);
    p.name = p.name.replace(/^[x×]\s+/i, '');   // '2× stoel'
    if (!p.name) p = { qty: null, unit: '', name: e.text };
    return { ...p, sing: p.qty != null && p.qty <= 1 && !p.unit, linkText: e.text };   // linkText: zoals het in de Paklijst staat
  }
  // Een eigen regel, ook als hetzelfde er al staat: anders kan hij later niet los worden weggehaald
  const linkedItem = (e, from) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...linkedText(e), checked: false, from: from ? [from] : [], refs: [e.ref] });
  // msgs: berichten uit het postvak, op volgorde. Een bericht dat al is verwerkt (op welk toestel ook) wordt overgeslagen.
  // Geeft terug hoeveel boodschappen erbij kwamen en op welk lijstje.
  async function applyLinked(msgs) {
    await loadAll();
    const home = lists[0], changed = new Set();
    let n = 0, name = LINK_LIST;
    for (const m of msgs) {
      if ((home.inbox || []).includes(m.id)) continue;
      home.inbox = [...(home.inbox || []), m.id].slice(-400);
      changed.add(home);
      const ticks = new Map();   // tk_<vinkje>_<ref>: bij welk vinkje een af_ hoort
      for (const r of m.data.remove || []) { const t = /^tk_([a-z0-9]*)_(.+)$/.exec(r); if (t) ticks.set(t[2], t[1]); }
      for (const r of m.data.remove || []) {
        if (r.startsWith('tk_')) continue;
        // af_ voor het id: daar niet verwijderd maar afgevinkt, dus hier ook afvinken
        const tick = r.startsWith('af_'), ref = tick ? r.slice(3) : r;
        for (const l of lists) {
          if (!l.items.some(i => hasRef(i, ref))) continue;
          l.items = l.items.filter(i => {
            if (!hasRef(i, ref)) return true;
            if (tick) {   // samengevoegde regel: pas af als alles ervan is afgevinkt, en niet als er iets van een ander bij zit
              const t = ticks.get(ref);
              if (t === undefined) delete i.ticks?.[ref];   // van een Paklijst die nog geen tk_ meestuurt: die stuurt het na de update nog eens
              else {
                if (lists.some(x => (x.dropped || []).includes(undoMark(ref, t)))) return true;   // hier al weer uitgevinkt; dit bericht kwam later nog eens
                i.ticks = { ...i.ticks, [ref]: t };
                if (!i.checked && allDone(i)) {   // was af en is hier uitgevinkt vóór er merkjes waren
                  const now = i.refs.filter(x => ticks.has(x));
                  now.forEach(x => { i.ticks[x] = ticks.get(x); });
                  l.dropped = [...(l.dropped || []), ...now.map(x => undoMark(x, ticks.get(x)))].slice(-500);
                  i.doneRefs = i.doneRefs.filter(x => !now.includes(x));
                  return true;
                }
              }
              i.doneRefs = [...new Set([...(i.doneRefs || []), ref])];
              if (allDone(i)) i.checked = true;
              return true;
            }
            i.refs = i.refs.filter(r => r !== ref);
            if (allDone(i)) i.checked = true;
            // samengevoegd met iets anders (zelf, of vóór versie 1.79.8 vanzelf met een recept): die regel blijft staan
            return i.refs.length || i.mixed || !fromLinkOnly(i);
          });
          changed.add(l);
        }
      }
      const add = (m.data.items || []).map(e => typeof e === 'string' ? { text: e } : e).filter(e => e && e.text);
      if (!add.length) continue;
      let to = lists.find(l => !l.samen && nameOf(l).trim().toLowerCase() === LINK_LIST.toLowerCase());
      if (!to) {
        // Het id hangt aan het bericht: twee toestellen tegelijk maken zo hetzelfde lijstje, en een verwijderd lijstje komt nooit in de weg
        to = { id: `${ID}-v${m.id}`, type: 'shoplist', name: LINK_LIST, items: [], createdAt: Date.now(), emoji: '🏕️', color: 'blauw' };
        lists.push(to);
      }
      changed.add(to);
      name = nameOf(to);
      for (const e of add) {
        if (!e.ref) { const cur = list; list = to; try { addOne(e.text, 1, m.data.title); } finally { list = cur; } n++; continue; }
        const all = lists.flatMap(l => l.items.filter(i => hasRef(i, e.ref)).map(i => [l, i]));
        all.forEach(([l, i]) => { if (i.doneRefs) { i.doneRefs = i.doneRefs.filter(x => x !== e.ref); changed.add(l); } });
        const there = all.find(([, i]) => !i.checked) || all.find(([, i]) => !i.mixed && i.refs.length === 1);
        if (there && there[1].checked) { there[1].checked = false; changed.add(there[0]); n++; }   // was gekocht, maar is toch weer nodig
        if (there) {   // staat er al; in de Paklijst anders genoemd, dan hier ook (niet als je hem hier met iets anders hebt samengevoegd)
          const [l, i] = there;
          if (i.linkText && i.linkText !== e.text && !i.mixed && i.refs.length === 1) { Object.assign(i, linkedText(e)); delete i.aisle; changed.add(l); }
          continue;
        }
        if (home.dropped) home.dropped = home.dropped.filter(r => r !== e.ref);
        to.items.push(linkedItem(e, m.data.title));
        n++;
      }
    }
    if (changed.size) await DB.putMany([...changed]);
    await load();
    return { n, name };
  }

  /* ---------- Emoji bij een artikel (alleen als de naam precies bekend is) ---------- */

  const EMOJI_LIST = {
    // Fruit
    '🍇': 'druiven, witte druiven, blauwe druiven, rode druiven, pitloze druiven, tros druiven',
    '🍈': 'meloen, meloenen, galiameloen, honingmeloen, cantaloupe, cantaloupemeloen',
    '🍉': 'watermeloen, watermeloenen',
    '🍊': 'sinaasappel, sinaasappels, handsinaasappels, perssinaasappels, mandarijn, mandarijnen, clementine, clementines, bloedsinaasappel, bloedsinaasappels, grapefruit, grapefruits, roze grapefruit',
    '🍋': 'citroen, citroenen',
    '🍋‍🟩': 'limoen, limoenen',
    '🍌': 'banaan, bananen',
    '🍍': 'ananas',
    '🥭': 'mango, mango\'s',
    '🍎': 'appel, appels, rode appel, rode appels, elstar, jonagold, goudrenet, goudreinetten, pink lady, gele appel, gele appels',
    '🍏': 'groene appel, groene appels, granny smith',
    '🍐': 'peer, peren, stoofpeer, stoofperen, handpeer, handperen, conference',
    '🍑': 'perzik, perziken, nectarine, nectarines',
    '🍒': 'kers, kersen',
    '🍓': 'aardbei, aardbeien',
    '🫐': 'blauwe bessen, bosbessen, rode bessen, aalbessen, zwarte bessen, witte bessen',
    '🥝': 'kiwi, kiwi\'s, gele kiwi, gele kiwi\'s',
    '🥥': 'kokosnoot, kokosnoten, kokos',
    // Groente
    '🍅': 'tomaat, tomaten, trostomaat, trostomaten, cherrytomaat, cherrytomaten, kerstomaat, kerstomaten, kerstomaatjes, snoeptomaat, snoeptomaten, snoeptomaatjes, romatomaat, romatomaten, vleestomaat, vleestomaten, gele tomaten, groene tomaten, zwarte tomaten',
    '🫒': 'olijf, olijven, groene olijven, zwarte olijven, kalamata olijven',
    '🥑': 'avocado, avocado\'s',
    '🍆': 'aubergine, aubergines, witte aubergine',
    '🥔': 'aardappel, aardappels, aardappelen, kruimige aardappels, kruimige aardappelen, vastkokende aardappels, vastkokende aardappelen, krieltjes, nieuwe aardappels, rode aardappelen, paarse aardappelen, roseval',
    '🥕': 'wortel, wortels, wortelen, worteltjes, winterpeen, winterpenen, peen, bospeen, bospenen, paarse wortel, paarse wortels, gele wortel, gele wortels, regenboogwortels',
    '🌽': 'mais, maïs, maiskolf, maiskolven',
    '🌶️': 'rode peper, rode pepers, groene peper, groene pepers, chilipeper, chilipepers, spaanse peper, spaanse pepers, gele peper, gele pepers, jalapeño, jalapeños',
    '🫑': 'paprika, paprika\'s, rode paprika, rode paprika\'s, groene paprika, groene paprika\'s, gele paprika, gele paprika\'s, oranje paprika, puntpaprika, puntpaprika\'s',
    '🥒': 'komkommer, komkommers, augurk, augurken',
    '🥬': 'sla, krop sla, kropsla, ijsbergsla, romaine, romaine sla, little gem, eikenbladsla, veldsla, spinazie, bladspinazie, babyspinazie, andijvie, paksoi, boerenkool, snijbiet',
    '🥦': 'broccoli, broccolini, bimi, bloemkool, romanesco, paarse bloemkool',
    '🧄': 'knoflook, knoflookteen, knoflookteentjes, teentje knoflook, teentjes knoflook, bol knoflook',
    '🧅': 'ui, uien, uitje, uitjes, rode ui, rode uien, gele ui, gele uien, witte ui, witte uien, zilveruitjes, sjalot, sjalotten, sjalotje, sjalotjes',
    '🍄': 'champignon, champignons, witte champignons, kastanjechampignon, kastanjechampignons, paddenstoelen, paddestoelen',
    '🍄‍🟫': 'bruine champignons',
    '🥜': 'pinda, pinda\'s, ongezouten pinda\'s, gezouten pinda\'s',
    '🫘': 'bonen, kidneybonen, witte bonen, bruine bonen, zwarte bonen',
    '🌰': 'kastanje, kastanjes, tamme kastanjes',
    '🫚': 'gember, verse gember, gemberwortel',
    '🫛': 'doperwten, erwten, erwtjes, peultjes, sugarsnaps, edamame',
    '🫜': 'rode biet, rode bieten, biet, bieten, bietjes, radijs, radijsjes, raap, rapen, meiraapjes',
    '🍠': 'zoete aardappel, zoete aardappels, zoete aardappelen, bataat',
    '🌱': 'taugé, tauge, tuinkers, kiemgroente, alfalfa',
    '🌿': 'basilicum, verse basilicum, peterselie, verse peterselie, platte peterselie, koriander, verse koriander, bieslook, dille, munt, verse munt, tijm, verse tijm, rozemarijn, salie, oregano, dragon, kervel',
    // Brood en bereide gerechten
    '🍞': 'brood, volkorenbrood, witbrood, bruinbrood, casinobrood, tijgerbrood, desembrood',
    '🥐': 'croissant, croissants',
    '🥖': 'stokbrood, stokbroden, baguette, baguettes',
    '🫓': 'pita, pitabrood, pitabroodjes, naan, naanbrood, platbrood, flatbread',
    '🥨': 'pretzel, pretzels',
    '🥯': 'bagel, bagels',
    '🥞': 'pannenkoek, pannenkoeken, pancakes',
    '🧇': 'wafel, wafels, luikse wafels',
    '🧀': 'kaas, geraspte kaas, oude kaas, jonge kaas, belegen kaas, parmezaanse kaas, parmezaan, parmigiano reggiano, grana padano, pecorino, mozzarella, buffelmozzarella, burrata, gruyère, gruyere, emmentaler, gouda, cheddar, feta, geitenkaas, brie, camembert, gorgonzola, roquefort, ricotta, mascarpone, halloumi',
    '🍖': 'spareribs, kotelet, koteletten, karbonade, karbonades, lamsbout, lamskoteletten',
    '🍗': 'kip, kipfilet, kippendijen, kippendijfilet, kippenpoten, kippenbouten, drumsticks, kipdrumsticks, kippenvleugels, hele kip',
    '🥩': 'biefstuk, biefstukken, steak, entrecote, ossenhaas, rib-eye, ribeye, runderlappen, riblappen, sukadelappen, rundvlees, varkenshaas',
    '🥓': 'spek, spekjes, ontbijtspek, bacon, pancetta, guanciale',
    '🍔': 'hamburger, hamburgers, burger, burgers',
    '🍟': 'patat, patatjes, friet, frietjes, patates frites',
    '🍕': 'pizza, pizza\'s, diepvriespizza',
    '🌭': 'hotdog, hotdogs, knakworst, knakworsten, knakworstjes',
    '🥪': 'sandwich, sandwiches, tosti, tosti\'s',
    '🌮': 'taco, taco\'s, tacoschelpen',
    '🌯': 'wrap, wraps, burrito, burrito\'s, tortilla, tortilla\'s',
    '🫔': 'tamale, tamales',
    '🥙': 'shoarma, döner, kebab, gyros',
    '🧆': 'falafel, falafels',
    '🥚': 'ei, eieren, scharreleieren, vrije-uitloopeieren',
    '🥘': 'paella',
    '🍲': 'soep, stoofpot',
    '🫕': 'fondue, kaasfondue',
    '🥣': 'muesli, cruesli, granola, cornflakes, ontbijtgranen, havermout',
    '🥗': 'salade, salades, gemengde salade',
    '🍿': 'popcorn, popcornmais',
    '🧈': 'boter, roomboter, ongezouten boter, gezouten boter',
    '🧂': 'zout, zeezout, keukenzout',
    '🥫': 'conserven, blikvoer',
    // Aziatisch
    '🍱': 'bento',
    '🍘': 'rijstcrackers, rijstwafels',
    '🍙': 'onigiri',
    '🍚': 'rijst, witte rijst, basmatirijst, jasmijnrijst, pandanrijst, zilvervliesrijst, risottorijst, sushirijst',
    '🍛': 'curry',
    '🍜': 'noedels, mie, mihoen, ramen, udon, eiernoedels, rijstnoedels',
    '🍝': 'pasta, spaghetti, penne, tagliatelle, macaroni, fusilli, linguine, farfalle, rigatoni, orecchiette, pappardelle, lasagnebladen, lasagnevellen',
    '🍢': 'saté, sateh, satéstokjes',
    '🍣': 'sushi',
    '🍤': 'tempura, gefrituurde garnalen',
    '🍥': 'kamaboko, viskoek',
    '🥮': 'maancake, maancakes',
    '🍡': 'dango, mochi',
    '🥟': 'dumpling, dumplings, gyoza, gyoza\'s, wontons',
    '🥠': 'gelukskoekjes',
    '🥡': 'afhaalchinees',
    // Vis en schaaldieren
    '🐟': 'vis, zalm, zalmfilet, kabeljauw, kabeljauwfilet, tonijn, makreel, forel, haring, pangasius, tilapia, zeebaars, dorade, schol, tong',
    '🦀': 'krab, krabben, krabvlees',
    '🦞': 'kreeft, kreeften',
    '🦐': 'garnalen, gamba, gamba\'s, scampi, hollandse garnalen, grote garnalen',
    '🦑': 'inktvis, inktvisringen, calamares, pijlinktvis',
    '🐙': 'octopus',
    '🦪': 'oester, oesters',
    // Zoet
    '🍦': 'softijs',
    '🍧': 'schaafijs',
    '🍨': 'ijs, roomijs, vanille-ijs, ijsje, ijsjes',
    '🍩': 'donut, donuts',
    '🍪': 'koekje, koekjes, cookie, cookies',
    '🎂': 'verjaardagstaart',
    '🍰': 'taart, taartje, taartjes, gebak, gebakjes, cheesecake',
    '🧁': 'cupcake, cupcakes, muffin, muffins',
    '🥧': 'pie, appeltaart, quiche',
    '🍫': 'chocolade, pure chocolade, melkchocolade, witte chocolade, chocoladereep, chocoladerepen, reep chocolade',
    '🍬': 'snoep, snoepjes, toffee, toffees',
    '🍭': 'lolly, lolly\'s',
    '🍮': 'pudding, vla, flan, crème brûlée',
    '🍯': 'honing',
    // Drinken
    '🍼': 'babymelk, flesvoeding',
    '🥛': 'melk, volle melk, halfvolle melk, magere melk, karnemelk',
    '☕': 'koffie, koffiebonen, gemalen koffie, espresso, koffiecups, koffiepads',
    '🫖': 'theepot',
    '🍵': 'thee, groene thee, zwarte thee, theezakjes, matcha',
    '🍶': 'sake',
    '🍾': 'champagne, cava, prosecco, mousserende wijn',
    '🍷': 'wijn, rode wijn, witte wijn, rosé',
    '🍸': 'martini, cocktail, cocktails',
    '🍹': 'tropische cocktail',
    '🍺': 'bier, biertje, biertjes, pils, speciaalbier',
    '🥃': 'whisky, whiskey, cognac, rum, gin, wodka',
    '🥤': 'frisdrank, cola, sinas, limonade, ice tea',
    '🧋': 'bubble tea',
    '🧃': 'sap, sapje, sapjes, sinaasappelsap, appelsap, jus d\'orange, pakjes drinken',
    '🧉': 'mate',
    '🧊': 'ijsblokjes, ijsklontjes',
    // Huishouden
    '🧻': 'wc-papier, toiletpapier, keukenpapier, keukenrol, keukenrollen',
  };
  // Dezelfde emoji voor Engelse namen
  const EMOJI_EN = {
    '🍇': 'grapes, red grapes, green grapes, seedless grapes', '🍈': 'melon, melons, honeydew melon, cantaloupe', '🍉': 'watermelon, watermelons',
    '🍊': 'orange, oranges, mandarin, mandarins, clementine, clementines, satsuma, satsumas', '🍋': 'lemon, lemons', '🍋‍🟩': 'lime, limes', '🍌': 'banana, bananas',
    '🍍': 'pineapple, pineapples', '🥭': 'mango, mangoes, mangos', '🍎': 'apple, apples, red apple, red apples', '🍏': 'green apple, green apples',
    '🍐': 'pear, pears', '🍑': 'peach, peaches, nectarine, nectarines', '🍒': 'cherry, cherries', '🍓': 'strawberry, strawberries',
    '🫐': 'blueberries, blueberry, redcurrants, blackcurrants', '🥝': 'kiwi, kiwis, kiwi fruit', '🥥': 'coconut, coconuts',
    '🍅': 'tomato, tomatoes, cherry tomatoes, cherry tomato, vine tomatoes, plum tomatoes', '🫒': 'olive, olives, green olives, black olives, kalamata olives',
    '🥑': 'avocado, avocados', '🍆': 'aubergine, aubergines, eggplant, eggplants', '🥔': 'potato, potatoes, new potatoes, baby potatoes, floury potatoes, waxy potatoes',
    '🥕': 'carrot, carrots', '🌽': 'corn, sweetcorn, corn on the cob', '🌶️': 'chilli, chillies, chili, chilis, red chilli, green chilli, jalapeno, jalapenos',
    '🫑': 'pepper, peppers, bell pepper, bell peppers, red pepper, red peppers, green pepper, yellow pepper', '🥒': 'cucumber, cucumbers',
    '🥬': 'lettuce, spinach, kale, bok choy, pak choi, cabbage, rocket, arugula', '🥦': 'broccoli, tenderstem broccoli', '🧄': 'garlic, garlic cloves',
    '🧅': 'onion, onions, red onion, red onions, shallot, shallots, spring onion, spring onions', '🍄': 'mushroom, mushrooms, button mushrooms, chestnut mushrooms',
    '🥜': 'peanuts, peanut', '🫘': 'beans, kidney beans, black beans, chickpeas, butter beans', '🌰': 'chestnuts, chestnut', '🫚': 'ginger, fresh ginger',
    '🫛': 'peas, sugar snap peas, mangetout, edamame', '🍠': 'sweet potato, sweet potatoes', '🌿': 'basil, parsley, coriander, cilantro, mint, thyme, rosemary, dill, chives, sage',
    '🍞': 'bread, loaf, sourdough, white bread, brown bread', '🥐': 'croissant, croissants', '🥖': 'baguette, baguettes, french stick',
    '🫓': 'flatbread, pitta, pita, naan, wraps, tortillas', '🥯': 'bagel, bagels', '🧀': 'cheese, cheddar, parmesan, mozzarella, feta, goat cheese, brie, gruyere',
    '🍗': 'chicken, chicken thighs, chicken breast, chicken breasts, chicken drumsticks, chicken wings', '🥩': 'steak, beef, minced beef, ground beef, mince, lamb, pork',
    '🥓': 'bacon, pancetta, bacon lardons, lardons', '🌭': 'sausage, sausages', '🥚': 'egg, eggs, free-range eggs', '🧈': 'butter, unsalted butter, salted butter',
    '🧂': 'salt, sea salt', '🥫': 'tinned tomatoes, chopped tomatoes, canned tomatoes, passata', '🍚': 'rice, basmati rice, risotto rice, jasmine rice',
    '🍝': 'pasta, spaghetti, penne, tagliatelle, linguine, fusilli, lasagne sheets', '🍜': 'noodles, egg noodles, rice noodles, ramen',
    '🐟': 'fish, salmon, cod, tuna, haddock, sea bass', '🦐': 'prawns, prawn, shrimp, king prawns', '🦑': 'squid, calamari', '🦪': 'mussels, oysters, clams',
    '🍦': 'ice cream', '🍪': 'biscuits, cookies', '🍫': 'chocolate, dark chocolate, milk chocolate', '🍯': 'honey', '🥛': 'milk, whole milk, semi-skimmed milk, cream, double cream, single cream, yoghurt, yogurt',
    '☕': 'coffee, espresso', '🍵': 'tea, green tea', '🍷': 'wine, red wine, white wine', '🍺': 'beer', '🧃': 'juice, orange juice, apple juice', '🧻': 'toilet paper, kitchen roll, paper towels',
  };
  const EMOJI = new Map();
  Object.entries(EMOJI_EN).forEach(([emo, names]) => names.split(',').forEach(n => EMOJI.set(n.trim(), emo)));
  Object.entries(EMOJI_LIST).forEach(([emo, names]) => names.split(',').forEach(n => EMOJI.set(n.trim(), emo)));
  const emojiOf = name => EMOJI.get(String(name).toLowerCase().replace(/\s+/g, ' ').trim()) || '';

  /* ---------- Supermarktroute: artikelen per afdeling, in de volgorde waarin je door de winkel loopt ---------- */

  // Volgorde van een gemiddelde Nederlandse supermarkt. Per afdeling woorden (of woorddelen) die erbij horen;
  // de eerste afdeling met een treffer wint, dus specifieke dingen (kokosmelk, bouillon) staan bovenaan.
  const AISLES = [
    ['Sauzen, olie en conserven', 'kokosmelk, kokosroom, bouillon, fond, passata, tomatenpuree, tomatenblokjes, gepelde tomaten, tomaten uit blik, tomatensaus, pastasaus, pesto, ketjap, sojasaus, sambal, currypasta, vissaus, oestersaus, sriracha, tahin, mayonaise, mayo, ketchup, mosterd, azijn, olijfolie, zonnebloemolie, olie, kappertjes, augurk, zilveruitjes, olijven, ansjovis, appelmoes, citroensap, limoensap, croutons, ingeblikt, uit blik, blik, pot ', 'saus,sauzen,chilisaus,sweet chilisaus,hoisin,dressing,mayonaise,ketchup,sambal,azijn,olie,siroop'],
    ['Groente en fruit', '', 'fruit,groente,sla,spinazie,rucola,veldsla,andijvie,witlof,kool,broccoli,bloemkool,prei,ui,uien,sjalot,knoflook,gember,wortel,peen,pastinaak,knolselderij,bleekselderij,selderij,venkel,courgette,aubergine,paprika,rode peper,groene peper,spaanse peper,chilipeper,jalapeno,tomaat,tomaten,komkommer,avocado,champignon,paddenstoel,aardappel,krieltjes,bataat,zoete aardappel,biet,radijs,asperge,sperzieboon,boontjes,peultjes,sugarsnaps,mais,lente-ui,bosui,citroen,citroenen,limoen,limoenen,sinaasappel,sinaasappels,mandarijn,mandarijnen,appel,appels,peer,peren,banaan,bananen,druif,druiven,aardbei,framboos,frambozen,bessen,bosbes,kers,mango,ananas,meloen,kiwi,perzik,nectarine,pruim,granaatappel,vijg,dadel,basilicum,peterselie,koriander,bieslook,dille,munt,tijm,rozemarijn,salie,dragon,kervel,taugé,tauge,pompoen,kastanje,rabarber,raap,artisjok'],
    ['Brood en bakkerij', '', 'brood,stokbrood,baguette,croissant,bolletje,bolletjes,pistolet,ciabatta,focaccia,pita,naan,wrap,tortilla,bagel,krentenbol,cracker,knäckebröd,toast,tijgerbrood'],
    ['Vlees, vis en vega', '', 'vlees,gehakt,kip,kipfilet,kippen,kippendij,kalkoen,eend,biefstuk,steak,entrecote,ossenhaas,rib,riblappen,runderlappen,sukade,lappen,varkens,haas,karbonade,kotelet,schnitzel,worst,braadworst,saucijs,shoarma,spek,spekjes,bacon,pancetta,guanciale,lam,lamsvlees,hamburger,burger,vis,zalm,kabeljauw,tonijn,makreel,forel,haring,pangasius,tilapia,zeebaars,dorade,schol,garnaal,garnalen,gamba,scampi,mosselen,inktvis,kreeft,krab,tofu,tempeh,seitan,vegaburger,vegetarisch gehakt,falafel'],
    ['Kaas en vleeswaren', '', 'kaas,parmezaan,parmigiano,pecorino,grana padano,mozzarella,burrata,feta,geitenkaas,brie,camembert,gorgonzola,gruyère,gruyere,cheddar,gouda,emmentaler,ricotta,mascarpone,ham,rauwe ham,prosciutto,serrano,salami,chorizo,rookvlees,fricandeau,leverworst,filet americain,paté,pate'],
    ['Zuivel en eieren', '', 'melk,karnemelk,yoghurt,kwark,vla,room,slagroom,kookroom,crème fraîche,creme fraiche,zure room,boter,roomboter,margarine,ei,eieren,smeerkaas,roomkaas,cottage cheese,skyr,havermelk,sojamelk,amandelmelk'],
    ['Pasta, rijst en wereldkeuken', '', 'pasta,spaghetti,penne,tagliatelle,macaroni,fusilli,linguine,farfalle,rigatoni,orecchiette,pappardelle,lasagne,gnocchi,rijst,risotto,couscous,bulgur,quinoa,noedels,mie,mihoen,ramen,udon,taco,nachos,tortillachips,peulvruchten,linzen,kikkererwten,bonen,kidneybonen'],
    ['Kruiden, bakken en ontbijt', '', 'zout,peper,zwarte peper,poeder,garam masala,ras el hanout,kurkuma,kardemom,kruidnagel,piment,steranijs,saffraan,sumak,za\'atar,fenegriek,chilivlokken,chilipoeder,kerriepoeder,zaad,gemalen koriander,gemalen komijn,gemalen gember,gedroogde oregano,gedroogde tijm,gedroogde basilicum,gedroogde peterselie,cayennepeper,paprikapoeder,kerrie,komijn,kaneel,nootmuskaat,oregano,laurier,kruiden,specerijen,suiker,poedersuiker,basterdsuiker,bloem,meel,zelfrijzend,maizena,bakpoeder,baking soda,gist,vanille,cacao,chocolade,chocola,hagelslag,pindakaas,jam,honing,stroop,muesli,cruesli,granola,havermout,cornflakes,noten,amandelen,walnoten,cashewnoten,pijnboompitten,pistache,rozijnen,zaden,sesam,kokosrasp,gedroogd,wafel,wafels,rijstwafel,rijstwafels,maiswafel,maiswafels,ontbijtkoek,beschuit,cracker,crackers,knäckebröd'],
    ['Koek, snoep en chips', '', 'koek,koekjes,biscuit,taart,gebak,lange vingers,cake,snoep,drop,chips,borrelnoten,popcorn,toffee,repen,reep,lolly'],
    ['Dranken', '', 'water,spa,frisdrank,cola,sinas,limonade,ice tea,sap,jus,koffie,espresso,thee,siroop,tonic'],
    ['Bier en wijn', '', 'bier,pils,wijn,rosé,prosecco,cava,champagne,port,sherry,likeur,whisky,rum,gin,wodka,cognac,amaretto,marsala'],
    ['Diepvries', '', 'diepvries,bevroren,ijs,ijsblokjes,doperwten,erwten,spinazie diepvries,friet,patat,pizza,bladerdeeg,filodeeg'],
    ['Huishouden en verzorging', '', 'wc-papier,toiletpapier,keukenpapier,keukenrol,afwasmiddel,vaatwas,wasmiddel,wasverzachter,schoonmaak,allesreiniger,vuilniszak,vuilniszakken,aluminiumfolie,bakpapier,huishoudfolie,diepvrieszakjes,tandpasta,tandenborstel,shampoo,douchegel,zeep,deodorant,luiers,batterijen,kaarsen,servetten'],
  ];
  const OTHER = 'Overig';
  const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  // Losse woorden (of samenstellingen die ermee eindigen/beginnen) herkennen: 'rode ui', 'kippendijen', 'cherrytomaten'
  // Engelse woorden per afdeling (zelfde volgorde als AISLES)
  const AISLES_EN = [
    ['coconut milk, stock, stock cubes, passata, tomato puree, tomato paste, chopped tomatoes, tinned tomatoes, canned tomatoes, tomato sauce, pasta sauce, soy sauce, fish sauce, oyster sauce, curry paste, mayonnaise, olive oil, sunflower oil, vegetable oil, vinegar, balsamic', 'ketchup,mustard,pesto,sriracha,tahini,oil'],
    ['', 'fruit,vegetables,lettuce,spinach,rocket,arugula,kale,cabbage,broccoli,cauliflower,leek,leeks,onion,onions,shallot,shallots,garlic,ginger,carrot,carrots,parsnip,celery,celeriac,fennel,courgette,zucchini,aubergine,eggplant,pepper,peppers,chilli,chillies,tomato,tomatoes,cucumber,avocado,avocados,mushroom,mushrooms,potato,potatoes,lemon,lemons,lime,limes,apple,apples,banana,bananas,orange,oranges,pear,pears,berries,strawberries,blueberries,raspberries,grapes,herbs,basil,parsley,coriander,cilantro,mint,thyme,rosemary,dill,chives,sage,beetroot,asparagus,beans,peas,corn,sweetcorn,squash,pumpkin,radish'],
    ['', 'bread,loaf,baguette,croissant,croissants,rolls,ciabatta,focaccia,pitta,pita,naan,wraps,tortillas,bagel,bagels,crackers,sourdough,brioche,buns'],
    ['', 'meat,mince,beef,chicken,turkey,duck,steak,pork,lamb,sausage,sausages,bacon,pancetta,chorizo,fish,salmon,cod,tuna,haddock,prawns,shrimp,mussels,squid,tofu,tempeh'],
    ['', 'cheese,parmesan,pecorino,mozzarella,burrata,feta,brie,camembert,gorgonzola,gruyere,cheddar,ricotta,mascarpone,ham,prosciutto,salami'],
    ['crème fraîche, creme fraiche, sour cream, double cream, single cream, whipping cream, cream cheese', 'milk,buttermilk,yoghurt,yogurt,cream,butter,margarine,egg,eggs'],
    ['', 'pasta,spaghetti,penne,tagliatelle,macaroni,fusilli,linguine,lasagne,gnocchi,rice,couscous,bulgur,quinoa,noodles,lentils,chickpeas,beans'],
    ['', 'salt,pepper,flour,sugar,baking powder,yeast,cinnamon,cumin,paprika,turmeric,oregano,nutmeg,vanilla,honey,oats,cereal,muesli,jam,nuts,almonds,walnuts,seeds,chocolate,cocoa,cornflour,spices'],
    ['', 'biscuits,cookies,cake,sweets,crisps,chips,popcorn'],
    ['', 'water,juice,coffee,tea,soda,cola,lemonade,tonic'],
    ['', 'beer,wine,prosecco,champagne,port,sherry,whisky,rum,gin,vodka'],
    ['', 'frozen,ice,ice cream,frozen peas,puff pastry,filo'],
    ['', 'toilet paper,kitchen roll,washing-up liquid,dishwasher tablets,detergent,bin bags,foil,baking paper,cling film,toothpaste,shampoo,soap'],
  ];
  AISLES.forEach((a, i) => { const e = AISLES_EN[i]; if (e) { a[1] = [a[1], e[0]].filter(Boolean).join(', '); a[2] = [a[2], e[1]].filter(Boolean).join(','); } });
  const AISLE_RULES = AISLES.map(([name, phrases, words]) => ({
    name,
    phrases: phrases.split(',').map(x => norm(x)).filter(Boolean),
    words: words.split(',').map(x => norm(x)).filter(Boolean),
  }));
  const aisleCache = new Map();
  function aisleOf(name) {
    const n = norm(name);
    if (aisleCache.has(n)) return aisleCache.get(n);
    // Vaste woordgroepen (kokosmelk, bouillon) gaan voor. Daarna telt de beste treffer: een woordgroep of heel woord,
    // dan het laatste deel van een samenstelling (sinaasappelsap → sap), dan het eerste deel (kippendijen → kippen).
    let hit = OTHER, best = 0;
    const toks = n.split(/[^a-z0-9-]+/).filter(Boolean);
    for (const r of AISLE_RULES) for (const ph of r.phrases) if ((' ' + n + ' ').includes(ph.length < 5 ? ' ' + ph + ' ' : ph)) { aisleCache.set(n, r.name); return r.name; }
    for (const r of AISLE_RULES) for (const w of r.words) {
      let sc = 0;
      if (w.includes(' ')) { if (n.includes(w)) sc = 4000 + w.length; }
      else for (const t of toks) {
        if (t === w) sc = Math.max(sc, 3000 + w.length);
        else if (w.length >= 3 && t.endsWith(w)) sc = Math.max(sc, 2000 + w.length);
        else if (w.length >= 4 && t.startsWith(w)) sc = Math.max(sc, 1000 + w.length);
      }
      if (sc > best) { best = sc; hit = r.name; }
    }
    aisleCache.set(n, hit);
    return hit;
  }
  const ROUTE_KEY = 'recepten-shop-route';
  const routeOn = () => { try { return localStorage.getItem(ROUTE_KEY) === '1'; } catch { return false; } };
  const setRoute = on => { try { on ? localStorage.setItem(ROUTE_KEY, '1') : localStorage.removeItem(ROUTE_KEY); } catch { /* geen opslag */ } };
  const ROUTE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="19" r="2.2"/><path d="M8.2 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/><path d="M19.5 2.5c-1.7 0-3 1.3-3 3 0 2.2 3 5 3 5s3-2.8 3-5c0-1.7-1.3-3-3-3z"/><circle cx="19.5" cy="5.5" r=".9"/></svg>';

  /* ---------- Klantkaarten (streepjescode bij de kassa) ---------- */

  // De grootste supermarkten van Nederland, met hun huiskleur
  const STORES = [
    ['Albert Heijn', '#00A0E2'], ['Jumbo', '#FFC800'], ['Lidl', '#0050AA'], ['Plus', '#5EA51E'],
    ['Aldi', '#00205B'], ['Dirk', '#E30613'], ['Coop', '#F7941D'],
  ];
  const DEFAULT_COLOR = '#5FA3A0';   // turquoise van de app (kaderlijn)
  const PIPET = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5"/><path d="M17.8 2.7a2.1 2.1 0 0 1 3 3l-3.1 3.1-3-3z"/><path d="M14.7 5.8L5.6 14.9 5 18.9 9 18.3l9.1-9.1"/><path d="M3 21l2.5-2.5"/></svg>';
  const SCAN_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>';
  const storeColor = name => (STORES.find(([n]) => n.toLowerCase() === String(name).trim().toLowerCase()) || [])[1] || '';
  // Klantkaarten horen bij alle lijstjes samen: ze staan bij het standaardlijstje (dat record wisselt nooit van plek)
  const home = () => lists.find(l => l.id === ID) || list;
  const cards = () => { const h = home(); return Array.isArray(h.cards) ? h.cards : (h.cards = []); };
  const saveCards = async () => { if (home() === list) await save(); else await DB.put(home()); };
  const colorOf = c => c.color || storeColor(c.name) || DEFAULT_COLOR;
  // Donkere of lichte tekst, afhankelijk van hoe licht de kaartkleur is
  const inkOn = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff';
    const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#1d1d1b' : '#fff';
  };
  const groupNum = n => String(n).replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
  const LAST = 'ricetta-card-last';
  // Klantkaarten in- en uitklappen (per toestel onthouden)
  const HIDE = 'ricetta-cards-hidden';
  // Op de telefoon onthoudt de app of de kaarten in- of uitgeklapt zijn. Op laptop en iPad
  // (breed scherm) zijn ze bij openen altijd ingeklapt; daar heb je ze niet bij de kassa nodig.
  const wide = () => matchMedia('(min-width: 700px)').matches;
  let wideHidden = true;
  const cardsHidden = () => { if (wide()) return wideHidden; try { return localStorage.getItem(HIDE) === '1'; } catch { return false; } };
  const setCardsHidden = v => { if (wide()) { wideHidden = v; return; } try { localStorage.setItem(HIDE, v ? '1' : '0'); } catch { /* geen opslag */ } };
  // Kaartje met streepjescode (zonder pijltjes)
  const CARDS_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7.5l11-3.2a1.5 1.5 0 0 1 1.85 1.03l.6 2.17"/><rect x="2.5" y="7.5" width="19" height="12" rx="2.2"/><path d="M21.5 11.5h-4a2 2 0 0 0 0 4h4"/><circle cx="17.6" cy="13.5" r=".6" fill="currentColor"/></svg>';
  // Kaartje met plusje: nog geen klantkaarten, eerste toevoegen
  const SWAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5"/></svg>';
  let moving = false;   // wisselstand: op de plek van het vinkvakje kies je een ander lijstje
  // Boodschap naar een ander lijstje: daar samenvoegen als hij er al staat; het gerecht waar hij bij hoort gaat mee
  async function moveItem(item, toId) {
    const tgt = lists.find(l => l.id === toId);
    if (!tgt || tgt === list) return;
    list.items = list.items.filter(x => x !== item);
    const same = item.refs?.length ? null : tgt.items.find(x => !x.checked && !x.refs?.length && (item.code ? x.code === item.code : !x.code && sameUnit(x.unit, item.unit) && sameName(x.name, item.name)));
    if (same) {
      if (same.qty != null || item.qty != null) same.qty = (same.qty ?? 1) + (item.qty ?? 1);
      item.from.forEach(f => { if (!same.from.includes(f)) same.from.push(f); });
    } else {
      const moved = { ...item, checked: false };
      if (item.checked) noteTick(tgt, moved);
      tgt.items.push(moved);
    }
    const src = (list.sources || []).filter(x => item.from.includes(x.title));
    if (src.length) { tgt.sources = Array.isArray(tgt.sources) ? tgt.sources : []; src.forEach(x => { if (!tgt.sources.some(y => y.title === x.title)) tgt.sources.push(x); }); }
    await putList(tgt);
    await save();
    return tgt;
  }
  function openMoveMenu(btn, item, redraw) {
    document.querySelector('.sort-pop')?.remove(); document.querySelector('.sort-dim')?.remove();
    const dim = document.createElement('div'); dim.className = 'sort-dim';
    const pop = document.createElement('div'); pop.className = 'sort-pop lists-pop'; pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', tt('Naar ander lijstje'));
    const close = () => { pop.remove(); dim.remove(); removeEventListener('hashchange', close); };
    pop.innerHTML = `<h4>${tt('Verplaatsen naar')}</h4>${listsInfo().filter(l => l.id !== list.id && !(l.samen && item.refs?.length)).map(l => `<button type="button" role="menuitem" data-to="${esc(l.id)}" style="--lc:${l.color}"><span class="ic lc-ic">${l.emoji ? esc(l.emoji) : LISTS_ICON}</span>
      <span class="t"><b>${esc(l.name)}</b><small>${l.open ? tn(l.open, '{n} te halen', '{n} te halen') : tt('leeg')}</small></span></button>`).join('')}`;
    dim.onclick = close;
    pop.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => {
      close();
      const tgt = await moveItem(item, b.dataset.to);
      if (tgt) { redraw(); toast(tt('{t} staat nu op {l}', { t: item.name, l: nameOf(tgt) })); }
    });
    document.body.append(dim, pop);
    addEventListener('hashchange', close);
    const r = btn.getBoundingClientRect();
    const below = r.bottom + 8 + pop.offsetHeight < innerHeight - 90;
    pop.style.top = Math.round(below ? r.bottom + 8 : Math.max(12, r.top - 8 - pop.offsetHeight)) + 'px';
    pop.style.left = Math.round(Math.max(12, Math.min(r.left - 6, innerWidth - pop.offsetWidth - 12))) + 'px';
  }
  const SCAN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M16.5 8v8"/></svg>';

  // Product scannen: naam en plaatje opzoeken bij Open Food Facts (open database, alleen de streepjescode gaat erheen)
  const PRODUCT_FORMATS = ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'];
  // Afdeling (voor de supermarktroute) uit de categorieën van Open Food Facts; eerste treffer telt
  const OFF_AISLES = [
    ['Diepvries', /^en:frozen/],
    ['Bier en wijn', /^en:(alcoholic-beverages|beers|wines|spirits|ciders)$/],
    ['Dranken', /^en:(beverages|waters|juices|sodas|coffees|teas|plant-based-beverages)$/],
    ['Kruiden, bakken en ontbijt', /^en:(spreads|sweet-spreads|breakfasts|breakfast-cereals|chocolate-sprinkles|honeys|jams|peanut-butters|hazelnut-spreads|flours|sugars|spices|herbs|baking-aids|nuts|dried-fruits)$/],
    ['Kaas en vleeswaren', /^en:(cheeses|hams|prepared-meats|cold-cuts|salamis)$/],
    ['Zuivel en eieren', /^en:(dairies|eggs|milks|yogurts|butters|creams|desserts)$/],
    ['Vlees, vis en vega', /^en:(meats|fishes|seafood|meat-alternatives|poultries)$/],
    ['Brood en bakkerij', /^en:(breads|pastries|viennoiseries)$/],
    ['Pasta, rijst en wereldkeuken', /^en:(pastas|rices|noodles|legumes|cereal-grains)$/],
    ['Sauzen, olie en conserven', /^en:(sauces|condiments|canned-foods|vegetable-oils|fats|soups|broths)$/],
    ['Koek, snoep en chips', /^en:(snacks|sweet-snacks|salty-snacks|biscuits-and-cakes|biscuits|cakes|chips-and-fries|crisps|confectioneries|chocolates|candies)$/],
    ['Groente en fruit', /^en:(fruits|vegetables|fresh-fruits|fresh-vegetables|fruits-and-vegetables-based-foods)$/],
  ];
  const aisleFromTags = tags => { tags = tags || []; for (const [a, re] of OFF_AISLES) if (tags.some(t => re.test(t))) return a; return ''; };
  // '... Hagelslag Mix 600 g' → naam '... Hagelslag Mix' en inhoud '600 g'
  const SIZE_RE = /\s+(\d+(?:[.,]\d+)?\s?(?:x\s?\d+(?:[.,]\d+)?\s?)?(?:g|gr|gram|kg|mg|ml|cl|dl|l|liter|litre|st|stuks?|pcs|stk)\.?)$/i;
  function splitSize(name) { const m = String(name).match(SIZE_RE); return m ? { name: name.slice(0, m.index).trim(), size: m[1] } : { name, size: '' }; }
  async function lookupProduct(code) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_nl,product_name_en,brands,quantity,image_front_small_url,image_front_url,image_small_url,categories_tags`, { signal: ctl.signal });
      if (!r.ok) return null;
      const d = await r.json();
      const p = d && d.status === 1 && d.product;
      if (!p) return null;
      const base = (I18N.lang === 'en' ? p.product_name_en || p.product_name : p.product_name_nl || p.product_name) || p.product_name_nl || p.product_name_en || '';
      const brand = String(p.brands || '').split(',')[0].trim();
      let name = base.trim();
      if (brand && !name.toLowerCase().includes(brand.toLowerCase())) name = name ? `${brand} ${name}` : brand;
      if (!name) return null;
      // Inhoud (350 g, 1 l) apart, voor het onderschrift; staat die ook achter in de naam, dan daar weg
      const sp = splitSize(name);
      const size = String(p.quantity || '').trim().slice(0, 24) || sp.size;
      const img = p.image_front_small_url || p.image_small_url || p.image_front_url || '';
      return { name: sp.name || name, size, aisle: aisleFromTags(p.categories_tags), img: /^https:\/\//.test(img) ? await smallImg(img) : '' };
    } finally { clearTimeout(t); }
  }
  // Plaatje klein maken en op het toestel bewaren (als data-adres), zodat het niet bij elk opnieuw tekenen van de lijst
  // weer van Open Food Facts komt, en ook offline te zien is
  async function smallImg(url) {
    try {
      const r = await fetch(url);
      if (!r.ok) return url;
      const bmp = await createImageBitmap(await r.blob());
      const k = Math.min(1, 96 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', .82);
    } catch { return url; }
  }
  // Oudere gescande producten met een plaatje van internet: één keer omzetten
  let fixingImgs = false;
  const imgFailed = new Set();
  async function storeImgs(after) {
    if (fixingImgs) return;
    const todo = list.items.filter(i => /^https:/.test(i.img || '') && !imgFailed.has(i.img));
    // Oudere gescande producten: inhoud achter de naam naar het onderschrift
    let moved = false;
    list.items.forEach(i => { if (i.code && i.size === undefined) { const sp = splitSize(i.name); i.size = sp.size; if (sp.size && sp.name) i.name = sp.name.replace(SIZE_RE, '').trim() || sp.name; moved = true; } });
    if (moved) { await save(); after(); }
    const noAisle = list.items.filter(i => i.code && i.aisle === undefined && !imgFailed.has('c' + i.code));
    if (!todo.length && !noAisle.length) return;
    fixingImgs = true;
    try {
      let changed = false;
      for (const i of todo) { const d = await smallImg(i.img); if (d.startsWith('data:')) { i.img = d; changed = true; } else imgFailed.add(i.img); }
      for (const i of noAisle) {
        try {
          const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(i.code)}.json?fields=categories_tags`);
          const d = r.ok ? await r.json() : null;
          if (d && d.status === 1) { i.aisle = aisleFromTags(d.product.categories_tags); changed = true; } else imgFailed.add('c' + i.code);
        } catch { imgFailed.add('c' + i.code); }
      }
      if (changed) { await save(); after(); }
    } finally { fixingImgs = false; }
  }
  // Productinformatie (tik op het plaatje in de lijst): alles wat Open Food Facts over het product weet
  const infoCache = new Map();
  const ALLERGENS = { gluten: 'gluten', milk: 'melk', eggs: 'ei', nuts: 'noten', peanuts: 'pinda', soybeans: 'soja', celery: 'selderij', mustard: 'mosterd',
    'sesame-seeds': 'sesam', 'sulphur-dioxide-and-sulphites': 'sulfiet', lupin: 'lupine', molluscs: 'weekdieren', fish: 'vis', crustaceans: 'schaaldieren' };
  // Een emoji bij elk van de 14 allergenen die op het etiket moeten staan (waar geen eigen emoji voor bestaat: iets wat erop lijkt)
  const ALLERGEN_EMOJI = { gluten: '🌾', milk: '🥛', eggs: '🥚', nuts: '🌰', peanuts: '🥜', soybeans: '🫘', celery: '🥬', mustard: '🌭',
    'sesame-seeds': '🥯', 'sulphur-dioxide-and-sulphites': '🍷', lupin: '🌼', molluscs: '🦪', fish: '🐟', crustaceans: '🦐' };
  const NOVA = { 1: 'Onbewerkt of weinig bewerkt', 2: 'Bewerkte keukeningrediënten', 3: 'Bewerkt voedsel', 4: 'Sterk bewerkt voedsel' };
  async function productInfo(code) {
    if (infoCache.has(code)) return infoCache.get(code);
    const f = 'product_name,product_name_nl,product_name_en,brands,quantity,image_front_url,nutriscore_grade,nova_group,ecoscore_grade,environmental_score_grade,ingredients_text,ingredients_text_nl,ingredients_text_en,allergens_tags,traces_tags,labels,nutriments,serving_size,categories,stores,origins';
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${f}`);
    if (!r.ok) throw new Error('http');
    const d = await r.json();
    const p = d && d.status === 1 ? d.product : null;
    if (p) infoCache.set(code, p);
    return p;
  }
  function openProduct(item) {
    const sh = openAccSheet(`<div class="sheet-head"><h3>${tt('Product')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div><div class="pi" id="piBody">
      <div class="pi-top">${item.img ? `<img class="pi-img${baked.has(item.img) ? ' on-paper' : ''}" src="${esc(baked.get(item.img) || item.img)}" alt="">` : ''}<div><h2 class="pi-name">${esc(item.name)}</h2></div></div>
      <p class="pi-wait">${tt('Productinformatie ophalen…')}</p></div>`, tt('Product'));
    sheetDrag(sh);
    const body = sh.$('#piBody');
    const lang = I18N.lang === 'en' ? 'en' : 'nl';
    const num = (v, d = 1) => v == null || v === '' || isNaN(+v) ? '' : String(Math.round(+v * 10 ** d) / 10 ** d).replace('.', lang === 'en' ? '.' : ',');
    productInfo(item.code).then(p => {
      if (!body.isConnected) return;
      if (!p) { body.querySelector('.pi-wait').textContent = tt('Open Food Facts weet (nog) niets over dit product.'); return; }
      const name = (lang === 'en' ? p.product_name_en || p.product_name : p.product_name_nl || p.product_name) || p.product_name || item.name;
      const brand = String(p.brands || '').split(',').map(x => x.trim()).filter(Boolean).join(', ');
      const ingr = (lang === 'en' ? p.ingredients_text_en || p.ingredients_text : p.ingredients_text_nl || p.ingredients_text) || '';
      const tagNames = tags => [...new Set((tags || []).map(t => String(t).replace(/^[a-z]{2}:/, '')))].map(id => ({ id, name: lang === 'nl' ? ALLERGENS[id] || id.replace(/-/g, ' ') : id.replace(/-/g, ' ') }));
      const allergens = tagNames(p.allergens_tags), traces = tagNames(p.traces_tags).filter(t => !allergens.some(a => a.id === t.id));
      const chips = (list, cls) => list.map(a => `<span class="pi-al${cls}">${ALLERGEN_EMOJI[a.id] ? `<i aria-hidden="true">${ALLERGEN_EMOJI[a.id]}</i>` : ''}${esc(a.name)}</span>`).join('');
      const ns = String(p.nutriscore_grade || '').toLowerCase(), eco = String(p.environmental_score_grade || p.ecoscore_grade || '').toLowerCase();
      const n = p.nutriments || {};
      const rows = [[tt('Energie'), n['energy-kcal_100g'] != null ? `${num(n['energy-kcal_100g'], 0)} kcal` : ''],
        [tt('Vet'), num(n.fat_100g) && `${num(n.fat_100g)} g`], [tt('waarvan verzadigd'), num(n['saturated-fat_100g']) && `${num(n['saturated-fat_100g'])} g`, 1],
        [tt('Koolhydraten'), num(n.carbohydrates_100g) && `${num(n.carbohydrates_100g)} g`], [tt('waarvan suikers'), num(n.sugars_100g) && `${num(n.sugars_100g)} g`, 1],
        [tt('Vezels'), num(n.fiber_100g) && `${num(n.fiber_100g)} g`], [tt('Eiwit'), num(n.proteins_100g) && `${num(n.proteins_100g)} g`],
        [tt('Zout'), num(n.salt_100g, 2) && `${num(n.salt_100g, 2)} g`]].filter(r => r[1]);
      const grade = /^[a-e]$/;
      // Meteen het kleine plaatje van de lijst laten staan (of de al bewerkte grote); de grote wordt
      // op de achtergrond opgehaald en pas gewisseld als hij klaar is, zodat er nooit een leeg vak staat.
      const big = p.image_front_url || '', current = body.querySelector('.pi-img');
      const shown = baked.has(big) ? big : current ? null : big || item.img || '';
      const keep = !shown && current;
      body.innerHTML = `
        <div class="pi-top">${shown ? `<img class="pi-img${baked.has(shown) ? ' on-paper' : ''}" src="${esc(baked.get(shown) || shown)}" alt="" referrerpolicy="no-referrer">` : keep ? '<i id="piKeep"></i>' : ''}
          <div><h2 class="pi-name">${esc(name)}</h2>${brand || p.quantity ? `<p class="pi-sub">${esc([brand, p.quantity].filter(Boolean).join(' · '))}</p>` : ''}</div></div>
        ${grade.test(ns) || p.nova_group || grade.test(eco) ? `<div class="pi-scores">
          ${grade.test(ns) ? `<div class="pi-score"><span class="pi-ns">${'abcde'.split('').map(g => `<i class="ns-${g}${g === ns ? ' on' : ''}">${g.toUpperCase()}</i>`).join('')}</span><small>Nutri-Score</small></div>` : ''}
          ${p.nova_group ? `<div class="pi-score"><span class="pi-nova nova-${+p.nova_group}">${+p.nova_group}</span><small>NOVA · ${tt(NOVA[+p.nova_group] || '')}</small></div>` : ''}
          ${grade.test(eco) ? `<div class="pi-score"><span class="pi-eco eco-${eco}">${eco.toUpperCase()}</span><small>${tt('Milieuscore')}</small></div>` : ''}
        </div>` : ''}
        ${allergens.length || traces.length ? `<h4>${tt('Allergenen')}</h4>${allergens.length ? `<div class="pi-als">${chips(allergens, '')}</div>` : ''}${traces.length ? `<p class="pi-muted pi-tr">${tt('Kan sporen bevatten van')}</p><div class="pi-als">${chips(traces, ' tr')}</div>` : ''}` : ''}
        ${ingr ? `<h4>${tt('Ingrediënten')}</h4><p class="pi-ingr">${esc(ingr.replace(/_/g, ''))}</p>` : ''}
        ${rows.length ? `<h4>${tt('Voedingswaarde per 100 g')}</h4><table class="pi-nut">${rows.map(r => `<tr${r[2] ? ' class="sub"' : ''}><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>` : ''}
        ${p.labels ? `<h4>${tt('Keurmerken')}</h4><p>${esc(String(p.labels).split(',').map(x => x.trim().replace(/^[a-z]{2}:/, '')).filter(Boolean).join(', '))}</p>` : ''}
        ${p.origins ? `<h4>${tt('Herkomst')}</h4><p>${esc(p.origins)}</p>` : ''}
        ${(() => { let b = ''; try { b = Barcode.svg(item.code, { height: 60 }); } catch { /* geen geldige code */ } return `<div class="pi-code" aria-label="${tt('Streepjescode')} ${esc(item.code)}">${b}<span>${esc(item.code)}</span></div>`; })()}
        <p class="pi-foot">${tt('Gegevens van')} <a href="https://world.openfoodfacts.org/product/${encodeURIComponent(item.code)}" target="_blank" rel="noopener">Open Food Facts</a></p>`;
      if (keep) body.querySelector('#piKeep').replaceWith(current);
      if (big) paperImg(body.querySelector('.pi-img'), big);
    }).catch(() => { if (body.isConnected) body.querySelector('.pi-wait').textContent = tt('Productinformatie ophalen lukt nu niet. Ben je online?'); });
    if (item.img) paperImg(body.querySelector('.pi-img'), item.img);
  }
  // Witte achtergrond van een productfoto laten opgaan in het papier. In een scrollend venster werkt mix-blend-mode
  // op de iPhone niet, dus de foto zelf omrekenen: vermenigvuldigen met de achtergrondkleur (wit wordt papier).
  const baked = new Map();
  function swapWhenLoaded(img, src) {
    const pre = new Image();
    pre.referrerPolicy = 'no-referrer';
    pre.onload = () => { if (img.isConnected && img.dataset.want === src) img.src = src; };
    pre.src = src;
  }
  async function paperImg(img, src) {
    if (!img || !src) return;
    img.dataset.want = src;
    if (matchMedia('(prefers-color-scheme: dark)').matches) { if (img.src !== src && /^https:/.test(src)) swapWhenLoaded(img, src); return; }
    if (baked.has(src)) { img.src = baked.get(src); img.classList.add('on-paper'); return; }
    try {
      const r = await fetch(src, { referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(r.status);
      const bmp = await createImageBitmap(await r.blob());
      const k = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d');
      g.fillStyle = getComputedStyle(img.closest('.sheet') || document.body).backgroundColor || '#f7f2e8';
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'multiply';
      g.drawImage(bmp, 0, 0, c.width, c.height);
      baked.set(src, c.toDataURL('image/jpeg', .9));
      if (!img.isConnected || img.dataset.want !== src) return;
      img.src = baked.get(src);
      img.classList.add('on-paper');
    } catch { if (/^https:/.test(src)) swapWhenLoaded(img, src); /* anders blijft de gewone foto staan */ }
  }
  // Alles afgevinkt: de producten springen in een mand, die rolt met een paar hupjes weg, en dan een stempel 'Bravo!'.
  // Met 'Verminder beweging' alleen de stempel.
  const BASKET_BACK = '<svg viewBox="0 0 132 120" aria-hidden="true"><path d="M30 52 Q66 -6 102 52" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>';
  const BASKET_FRONT = '<svg class="front" viewBox="0 0 132 120" aria-hidden="true"><path d="M8 54h116l-14 58a8 8 0 0 1-8 6H30a8 8 0 0 1-8-6Z" fill="currentColor"/><path d="M8 54h116" stroke="rgb(0 0 0 / .25)" stroke-width="8" stroke-linecap="round"/><g stroke="var(--bg)" stroke-width="5" stroke-linecap="round" opacity=".9"><path d="M46 70v32M66 70v32M86 70v32"/></g></svg>';
  function allInBasket(view) {
    document.querySelector('.bravo-fx')?.remove();
    const fx = document.createElement('div');
    fx.className = 'bravo-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = `<div class="bravo-mand">${BASKET_BACK}<div class="load"></div>${BASKET_FRONT}</div>
      <div class="bravo-stamp"><div class="ring"><b>${tt('Bravo!')}</b><span lang="it">Cuciniamo!</span></div></div>`;
    document.body.appendChild(fx);
    const mand = fx.querySelector('.bravo-mand'), load = fx.querySelector('.load'), stamp = fx.querySelector('.bravo-stamp');
    const timers = [], later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const end = () => { timers.forEach(clearTimeout); fx.remove(); };
    const doStamp = () => { stamp.classList.add('go'); later(end, 2700); };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (navigator.vibrate) navigator.vibrate(15);
    fx.addEventListener('click', end);
    if (reduce || !mand.animate) { doStamp(); return; }
    // Welke producten springen: wat nu in beeld staat (hooguit 10), met hun plek van dit moment
    const H = innerHeight;
    const src = [...view.querySelectorAll('.shop-item .shop-img, .shop-item .shop-emo')]
      .map(el => ({ el, r: el.getBoundingClientRect() })).filter(x => x.r.width && x.r.bottom > 0 && x.r.top < H).slice(0, 10);
    mand.animate([{ opacity: 0, transform: 'translateY(60px) scale(.6)' }, { opacity: 1, transform: 'translateY(-8px) scale(1.06)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
    const n = src.length, slot = i => ({ x: n > 1 ? i * (76 / (n - 1)) : 38, y: i % 2 ? 6 : 0, r: (i * 37 % 30) - 15 });
    later(() => {
      const M = mand.getBoundingClientRect();
      src.forEach(({ el, r }, i) => later(() => {
        const f = el.cloneNode(true), t = slot(i);
        f.className = 'bravo-fly' + (el.tagName === 'IMG' ? ' img' : '');
        fx.appendChild(f);
        const x1 = M.left + 12 + t.x, y1 = M.top + 24 + t.y, hy = Math.min(r.top, y1) - 90;
        f.animate([{ transform: `translate(${r.left}px,${r.top}px)` },
          { transform: `translate(${(r.left + x1) / 2}px,${hy}px) rotate(${t.r * 2}deg) scale(1.25)`, offset: .45 },
          { transform: `translate(${x1}px,${y1}px) rotate(${t.r}deg)` }], { duration: 520, easing: 'cubic-bezier(.35,0,.55,1)', fill: 'forwards' }).onfinish = () => {
          f.remove();
          const k = el.cloneNode(true);
          k.className = el.tagName === 'IMG' ? 'img' : '';
          k.style.cssText = `left:${t.x}px;top:${t.y}px;transform:rotate(${t.r}deg)`;
          load.appendChild(k);
          mand.animate([{ transform: 'none' }, { transform: 'scale(1.06,.92)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
        };
      }, i * 110));
      later(() => {
        const W = innerWidth - M.left + 20;
        mand.animate([{ transform: 'none' }, { transform: `translate(${W * .12}px,-34px) rotate(10deg)`, offset: .2 }, { transform: `translate(${W * .28}px,0) rotate(16deg)`, offset: .42 },
          { transform: `translate(${W * .46}px,-20px) rotate(24deg)`, offset: .62 }, { transform: `translate(${W * .64}px,0) rotate(30deg)`, offset: .8 }, { transform: `translate(${W}px,-6px) rotate(40deg)` }],
          { duration: 760, easing: 'cubic-bezier(.45,0,.7,1)', fill: 'forwards' });
        later(doStamp, 620);
      }, Math.max(0, n - 1) * 110 + 520 + 260);
    }, 260);
  }
  function addProduct(code, prod) {
    const same = list.items.find(i => !i.checked && i.code === code);
    if (same) { same.qty = (same.qty || 1) + 1; return same; }
    const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), qty: null, unit: '', name: prod.name, code, checked: false, from: [] };
    if (prod.size) item.size = prod.size;
    if (/^(https:\/\/|data:image\/)/.test(prod.img)) item.img = prod.img;
    if (prod.aisle) item.aisle = prod.aisle;
    list.items.push(item);
    return item;
  }

  const MIC = '<svg class="go-mic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>';

  // Inspreken met de spraakherkenning van het toestel (Safari/Chrome). Wat je zegt komt in het veld;
  // met de plus voeg je het toe, zodat je eerst kunt zien of het goed verstaan is.
  let rec = null, listening = false;
  const NUMS = { een: 1, 'één': 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12 };
  // De elementen worden na elk toevoegen opnieuw getekend; daarom zoeken we het veld en de knop steeds op.
  const micEls = () => ({ input: document.querySelector('#shopAdd [name=item]'), clear: document.querySelector('#shopClear') });
  function micUi(on) {
    const { input, clear } = micEls();
    document.querySelectorAll('.shop-mic').forEach(mic => { mic.classList.toggle('listening', on); mic.setAttribute('aria-label', on ? tt('Stop met luisteren') : tt('Inspreken')); mic.title = on ? tt('Stop met luisteren') : tt('Inspreken'); });
    if (input) input.placeholder = on ? tt('Zeg wat je nodig hebt…') : tt('Wat heb je nodig?');
    if (input && clear) clear.hidden = !input.value;
    input?.closest('.shop-field')?.classList.toggle('has-text', !!input.value);
  }
  // Weg van de boodschappen of de app op de achtergrond: microfoon uit
  addEventListener('hashchange', () => { if (recog && location.hash !== '#/boodschappen') stopListening(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && recog) stopListening(true); });
  // Eén spraakherkenning die steeds opnieuw wordt aangezet. Een nieuwe aanmaken terwijl de vorige nog afsluit,
  // weigert de iPhone stilletjes; daarom wachten tot de vorige echt gestopt is (onend) en dan pas weer starten.
  let recog = null, ending = false, wantStart = false;
  // Oude opname helemaal loskoppelen en hard afbreken (de iPhone meldt het einde niet altijd)
  function dropRec() {
    const old = recog; recog = null; ending = false; wantStart = false;
    if (!old) return;
    old.onresult = old.onend = old.onerror = null;
    try { old.abort(); } catch { /* al gestopt */ }
  }
  // Microfoon uit: wat je zegt telt niet meer, maar de opname blijft nog even lopen. Weer aanzetten luistert dan
  // direct mee zonder opnieuw te starten (opnieuw starten lukt op de iPhone vaak niet). Na een minuut echt stoppen.
  let alive = false, idleTimer = null;
  function stopListening(hard = false) {
    listening = false; micUi(false);
    clearTimeout(idleTimer);
    if (hard) { alive = false; dropRec(); return; }
    idleTimer = setTimeout(() => { if (!listening) { alive = false; dropRec(); } }, 60000);
  }
  // Doorluisteren na toevoegen: de herkenning blijft lopen; heardFrom = vanaf welk stukje het volgende item begint
  let heardFrom = 0, heardLen = 0;
  let saidTimer = 0;
  function startRec() {
    heardFrom = 0; heardLen = 0;
    try { recog.start(); } catch { /* liep al: gewoon verder */ }
  }
  function getRec(SR) {
    if (recog) return recog;
    const me = recog = new SR();
    me.lang = I18N.locale; me.interimResults = true; me.continuous = true; me.maxAlternatives = 1;
    me.onresult = e => {
      heardLen = e.results.length;
      if (!listening) return;
      // alleen wat je na het laatst toegevoegde item hebt gezegd (de microfoon luistert door, zie onsubmit)
      const t = [...e.results].slice(heardFrom).map(r => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      // 'twee pakken melk' wordt '2 pakken melk', zodat hoeveelheden net zo werken als bij typen
      const n = t.replace(/^(een|één|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf)\s+(?=\S)/i, (m, w) => NUMS[w.toLowerCase()] + ' ');
      const { input } = micEls();
      if (input) input.value = n ? n[0].toUpperCase() + n.slice(1) : '';
      micUi(true);
      // Even stil (1,4 s) na wat je zei: het item zelf toevoegen; er is dan geen toetsenbord met Enter
      clearTimeout(saidTimer);
      if (n) saidTimer = setTimeout(() => { const f = document.querySelector('#shopAdd'); if (listening && f && micEls().input?.value.trim()) f.requestSubmit(); }, 1400);
    };
    me.onend = () => {
      ending = false; alive = false;
      if (wantStart) { wantStart = false; startRec(); return; }   // je zette hem weer aan terwijl hij nog afsloot
      listening = false; micUi(false);
    };
    me.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast(tt('Geen toegang tot de microfoon. Sta het toe in de instellingen, of gebruik de microfoon op je toetsenbord.'));
      else if (e.error === 'no-speech' && listening) toast(tt('Ik hoorde niets. Tik op de microfoon om het nog eens te proberen.'));
      if (e.error !== 'aborted' && e.error !== 'no-speech') { listening = false; alive = false; wantStart = false; micUi(false); }
    };
    return me;
  }
  // Blijft luisteren tot je op de microfoon tikt; na elk toevoegen luistert hij door voor het volgende item.
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {   // geen spraakherkenning in de browser: de microfoon van het toetsenbord kan het ook
      micEls().input?.focus();
      toast(tt('Tik op de microfoon op je toetsenbord om in te spreken'));
      return;
    }
    clearTimeout(idleTimer);
    // Loopt de opname nog: gewoon weer meeluisteren, vanaf nu (wat je zei terwijl hij 'uit' stond telt niet)
    if (recog && alive) { heardFrom = heardLen; listening = true; micUi(true); return; }
    // Anders een verse opname, meteen binnen de tik gestart (anders weigert de iPhone de microfoon stilletjes)
    dropRec();
    getRec(SR);
    listening = true; micUi(true);
    alive = true;
    startRec();
  }

  const CARDS_PLUS = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l8.5-2.5a1.3 1.3 0 0 1 1.6.9l.4 1.6"/><rect x="1.5" y="10" width="16" height="10" rx="2"/><path d="M17.5 13.2h-3.2a1.7 1.7 0 0 0 0 3.4h3.2"/><path d="M19.5 1.5v6M16.5 4.5h6"/></svg>';
  // Welke kaart vooraan staat, onthoudt elk lijstje zelf (bijv. Jumbo bij het weekendlijstje, Kruidvat bij de drogist)
  // (de oude keuze per toestel geldt alleen nog voor het standaardlijstje, tot daar een kaart is gekozen)
  const lastCard = () => { if (list.card) return list.card; if (list.id !== mainId()) return null; try { return localStorage.getItem(LAST); } catch { return null; } };
  const rememberCard = id => { if (list.card !== id) { list.card = id; putList(list); } };

  function railHtml() {
    const cs = cards();
    if (!cs.length) return '';   // nog geen kaarten: toevoegen via het kaartje met plusje in de menubalk
    return `<div class="loyal-rail" id="cardRail">
        ${cs.map(c => `<div class="loyal" data-card="${esc(c.id)}" style="--c:${esc(colorOf(c))};--ink:${inkOn(colorOf(c))}">
          <div class="loyal-head"><b>${esc(c.name)}</b><button type="button" class="loyal-edit" data-edit="${esc(c.id)}" aria-label="${tt('{n} wijzigen', { n: esc(c.name) })}">${ICONS.edit}</button></div>
          <div class="loyal-code">${Barcode.svg(c.number)}<span>${esc(groupNum(c.number))}</span></div>
        </div>`).join('')}
        <button type="button" class="loyal loyal-add" id="cardAdd" aria-label="${tt('Klantkaart toevoegen')}"><span>+</span>${tt('Kaart toevoegen')}</button>
      </div>
      ${cs.length > 1 ? `<div class="loyal-dots" aria-hidden="true">${cs.map(c => `<i data-dot="${esc(c.id)}"></i>`).join('')}</div>` : ''}`;
  }

  // Swipen tussen de kaarten; de laatst bekeken kaart wordt onthouden
  function bindRail(view, redraw) {
    const rail = view.querySelector('#cardRail');
    view.querySelector('#cardAdd')?.addEventListener('click', () => editCard(null, redraw));
    view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editCard(cards().find(c => c.id === b.dataset.edit), redraw));
    if (!rail) return;
    const slides = [...rail.querySelectorAll('[data-card]')];
    const dots = [...view.querySelectorAll('[data-dot]')];
    const mark = id => dots.forEach(d => d.classList.toggle('on', d.dataset.dot === id));
    const current = () => {
      const mid = rail.scrollLeft + rail.clientWidth / 2;
      let best = slides[0], dist = Infinity;
      slides.forEach(sl => { const d = Math.abs(sl.offsetLeft + sl.offsetWidth / 2 - mid); if (d < dist) { dist = d; best = sl; } });
      return best;
    };
    const want = slides.find(sl => sl.dataset.card === lastCard()) || slides[0];
    rail.scrollLeft = want.offsetLeft - (rail.clientWidth - want.offsetWidth) / 2;
    mark(want.dataset.card);
    let t;
    rail.addEventListener('scroll', () => {
      clearTimeout(t);
      t = setTimeout(() => { const sl = current(); if (sl) { rememberCard(sl.dataset.card); mark(sl.dataset.card); } }, 120);
    }, { passive: true });
  }

  function editCard(card, redraw) {
    const isNew = !card;
    card = card || { id: Date.now().toString(36), name: '', number: '', color: '' };
    let color = colorOf(card);
    const custom = () => !STORES.some(([, c]) => c.toLowerCase() === color.toLowerCase());
    const sh = openAccSheet(`
      <div class="sheet-head"><h3>${isNew ? tt('Klantkaart toevoegen') : tt('Klantkaart wijzigen')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <button type="button" class="btn scan-btn${isNew ? '' : ' ghost'}" id="cardScan">${SCAN_ICON} ${isNew ? tt('Scan je kaart') : tt('Opnieuw scannen')}</button>
      ${isNew ? tt('<p class="scan-or">of kies de winkel en typ het nummer</p>') : ''}
      <p class="tm-q">${tt('Winkel')}</p>
      <div class="chips card-stores">${STORES.map(([n, c]) => `<button type="button" class="chip${card.name === n ? ' on' : ''}" data-store="${esc(n)}"><i class="swatch" style="background:${c}"></i>${esc(n)}</button>`).join('')}</div>
      <label class="sheet-label">${tt('Naam')}<input id="cardName" value="${esc(card.name)}" placeholder="${tt('Bijv. Albert Heijn')}" autocomplete="off"></label>
      <p class="tm-q">${tt('Kleur')}</p>
      <div class="card-colors">${STORES.map(([n, c]) => `<button type="button" class="swatch-btn" data-color="${c}" style="background:${c}" aria-label="${tt('Kleur van {n}', { n: esc(n) })}" title="${esc(n)}"></button>`).join('')}
        <label class="swatch-btn swatch-other" title="${tt('Andere kleur')}"><input type="color" id="cardColor" value="${esc(color)}" aria-label="${tt('Andere kleur kiezen')}">${PIPET}</label></div>
      <label class="sheet-label">Nummer<input id="cardNum" value="${esc(card.number)}" placeholder="${tt('Het nummer onder de streepjescode')}" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="small-note" id="cardHint"></p>
      <div class="loyal loyal-preview" id="cardPrev"><div class="loyal-head"><b></b></div><div class="loyal-code"></div></div>
      <button class="btn" id="cardSave" style="width:100%;margin-top:12px">${tt('Bewaar')}</button>
      ${isNew ? '' : tt('<button class="link danger" id="cardDel" style="margin:14px auto 0;display:block">Kaart verwijderen</button>')}`, tt('Klantkaart'));
    sh.el.classList.add('card-edit');
    const nameIn = sh.$('#cardName'), numIn = sh.$('#cardNum'), colIn = sh.$('#cardColor'), prev = sh.$('#cardPrev');
    const preview = () => {
      const v = numIn.value.replace(/\s+/g, '');
      let svgHtml = '';
      try { svgHtml = v ? Barcode.svg(v) : ''; } catch { svgHtml = ''; }
      prev.style.setProperty('--c', color); prev.style.setProperty('--ink', inkOn(color));
      prev.querySelector('b').textContent = nameIn.value.trim() || tt('Klantkaart');
      prev.querySelector('.loyal-code').innerHTML = svgHtml ? `${svgHtml}<span>${esc(groupNum(v))}</span>` : tt('<span class="loyal-empty">Je streepjescode verschijnt hier</span>');
      sh.el.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x.dataset.color.toLowerCase() === color.toLowerCase()));
      sh.$('.swatch-other').classList.toggle('on', custom());
      sh.$('.swatch-other').style.background = custom() ? color : '';
      sh.$('.swatch-other').style.color = custom() ? inkOn(color) : '';
      const bad13 = /^\d{13}$/.test(v) && !Barcode.isEan13(v);
      sh.$('#cardHint').classList.toggle('found-note', !!v && v === scanned);
      sh.$('#cardHint').textContent = v && v === scanned ? `${tt('✓ Gescand. Kijk het nummer nog even na')}${nameIn.value.trim() ? '' : tt(' en kies hierboven de winkel')}.` : !v ? tt('Typ het nummer over dat onder de streepjescode op je kaart staat. Bij de Bonuskaart van AH zijn dat 13 cijfers.')
        : bad13 ? tt('Controleer het nummer: bij 13 cijfers klopt het laatste cijfer meestal niet bij de rest.')
        : !svgHtml ? tt('Gebruik alleen cijfers en letters.') : '';
    };
    let scanned = '';
    sh.$('#cardScan').onclick = async () => {
      const v = await Scanner.open();
      if (!v) return;
      numIn.value = v; scanned = v; preview();
      if (!nameIn.value.trim()) sh.$('.card-stores').scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    sh.el.querySelectorAll('[data-store]').forEach(b => b.onclick = () => {
      sh.el.querySelectorAll('[data-store]').forEach(x => x.classList.toggle('on', x === b));
      nameIn.value = b.dataset.store; color = storeColor(b.dataset.store); colIn.value = color; preview();
      if (!numIn.value) numIn.focus();
    });
    sh.el.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { color = b.dataset.color; colIn.value = color; preview(); });
    colIn.addEventListener('input', () => { color = colIn.value; preview(); });
    nameIn.addEventListener('input', preview);
    numIn.addEventListener('input', preview); preview();
    sh.$('#cardSave').onclick = async () => {
      const number = numIn.value.replace(/\s+/g, ''), name = nameIn.value.trim() || tt('Klantkaart');
      if (!number) { numIn.focus(); return; }
      try { Barcode.svg(number); } catch { numIn.focus(); return; }
      Object.assign(card, { name, number, color });
      if (isNew) cards().push(card);
      await saveCards(); rememberCard(card.id); sh.close(); redraw(); window.scrollTo(0, 0);
    };
    sh.$('#cardDel')?.addEventListener('click', async () => {
      if (!confirm(`${card.name} verwijderen?`)) return;
      home().cards = cards().filter(c => c.id !== card.id);
      await saveCards(); sh.close(); redraw();
    });
  }

  /* ---------- Gerechten (rechterkolom op laptop en iPad) ---------- */

  const forDish = title => list.items.filter(i => i.from.includes(title));
  let selDish = null;   // het aangetikte gerecht
  const shortDate = d => d ? new Date(d + 'T12:00').toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short' }).replace('.', '') : '';

  function dishesHtml() {
    const titles = [...new Set(list.items.flatMap(i => i.from))];
    if (!titles.length) return '';
    const src = t => (list.sources || []).find(s => s.title === t) || { title: t };
    const all = titles.map(src);
    const dish = s => {
      const r = s.recipeId && typeof recipeById === 'function' ? recipeById(s.recipeId) : null;
      const its = forDish(s.title), left = its.filter(i => !i.checked).length;
      const img = r ? (r.photo || placeholder(r.id)) : placeholder(s.title);
      const info = [s.servings ? `${tn(s.servings, '{n} portie', '{n} porties')}` : '', s.sub || '',
        left ? `${tn(left, '{n} boodschap', '{n} boodschappen')}` : tt('✓ alles in je mandje')].filter(Boolean).join(' · ');
      return `<div class="dish${selDish === s.title ? ' on' : ''}" data-dish="${esc(s.title)}" role="button" tabindex="0" aria-pressed="${selDish === s.title}">
          <img src="${esc(img)}" alt="" loading="lazy"><span class="dt"><b>${esc(s.title)}</b><small>${esc(info)}</small>${r ? `<a class="dish-open" href="#/r/${encodeURIComponent(r.id)}">${tt('Recept bekijken')} ›</a>` : ''}</span>
          <button type="button" class="dx" data-dx="${esc(s.title)}" aria-label="${tt('Boodschappen voor {t} weghalen', { t: esc(s.title) })}">×</button></div>`;
    };
    // Per menu een blok, daarin per gang; de rest onder Losse recepten
    const menus = [];
    all.filter(s => s.menuId).forEach(s => { let m = menus.find(x => x.id === s.menuId); if (!m) menus.push(m = { id: s.menuId, s, dishes: [] }); m.dishes.push(s); });
    const loose = all.filter(s => !s.menuId);
    const menuBlk = ({ s, dishes }) => {
      const order = [...new Set([...(s.courses || []), ...dishes.map(d => d.course || '')])];
      const meta = [shortDate(s.menuDate), s.persons ? `${tn(s.persons, '{n} persoon', '{n} personen')}` : ''].filter(Boolean).join(' · ');
      return `<section class="dish-blk">
        <header><b>${s.menuEmoji ? `${esc(s.menuEmoji)} ` : ''}${esc(s.menuTitle || tt('Menu'))}</b>${meta ? `<span>${esc(meta)}</span>` : ''}</header>
        ${order.map(c => { const ds = dishes.filter(d => (d.course || '') === c); return ds.length ? `${c ? `<p class="gang">${esc(tt(c))}</p>` : ''}${ds.map(dish).join('')}` : ''; }).join('')}
      </section>`;
    };
    const extra = list.items.filter(i => !i.from.length && !i.checked).length;
    return `<aside class="dishes" aria-label="${tt('Gerechten')}">
        <h2 class="page-title">${tt('Gerechten')}</h2>
        <p class="dishes-sub">${tt('Waar je boodschappen voor zijn. Tik op een gerecht om de boodschappen ervan te zien.')}</p>
        ${menus.map(menuBlk).join('')}
        ${loose.length ? `<section class="dish-blk"><header><b>${menus.length ? tt('Losse recepten') : tt('Recepten')}</b></header>${loose.map(dish).join('')}</section>` : ''}
        ${extra ? `<div class="dish-extra"><span>${tt('Overige boodschappen')}</span><b>${extra}</b></div>` : ''}
      </aside>`;
  }

  // Tik op een gerecht: het blijft opgelicht, met zijn boodschappen links (nog een tik zet het uit).
  // Met de muis lichten ze ook al op bij aanwijzen. Het recept open je met 'Recept bekijken'.
  function bindDishes(view, redraw) {
    const items = [...view.querySelectorAll('.shop-item')];
    const mark = title => items.forEach(li => { const it = list.items.find(i => i.id === li.dataset.id); li.classList.toggle('hl', !!title && !!it && it.from.includes(title)); });
    const dishes = [...view.querySelectorAll('[data-dish]')];
    const select = (d, scroll) => {
      selDish = selDish === d.dataset.dish ? null : d.dataset.dish;
      dishes.forEach(x => { x.classList.toggle('on', x.dataset.dish === selDish); x.setAttribute('aria-pressed', x.dataset.dish === selDish); });
      mark(selDish);
      // Staat de eerste boodschap buiten beeld? Dan erheen scrollen.
      const first = items.find(li => li.classList.contains('hl'));
      if (scroll && first) {
        const box = view.querySelector('.shop-left'), own = box && getComputedStyle(box).overflowY === 'auto';
        const r = first.getBoundingClientRect(), top = own ? box.getBoundingClientRect().top : (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 72) + 90;
        const bottom = own ? box.getBoundingClientRect().bottom : innerHeight;
        if (r.top < top || r.bottom > bottom) (own ? box : window).scrollBy({ top: r.top - top - 10, behavior: 'smooth' });
      }
    };
    if (selDish && !dishes.some(d => d.dataset.dish === selDish)) selDish = null;
    mark(selDish);
    const hover = matchMedia('(hover: hover)').matches;
    dishes.forEach(d => {
      if (hover) {
        d.addEventListener('mouseenter', () => mark(d.dataset.dish));
        d.addEventListener('mouseleave', () => mark(selDish));
      }
      d.addEventListener('click', e => { if (e.target.closest('.dx, .dish-open')) return; select(d, true); });
      d.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === d) { e.preventDefault(); select(d, true); } });
    });
    view.querySelectorAll('[data-dx]').forEach(b => b.onclick = async e => {
      e.stopPropagation();
      const t = b.dataset.dx;
      if (!confirm(tt('Boodschappen voor {t} van de lijst halen?\nWat je ook voor een ander gerecht nodig hebt, blijft staan.', { t }))) return;
      list.items = list.items.filter(i => !(i.from.includes(t) && i.from.length === 1));
      list.items.forEach(i => { if (i.from.includes(t)) i.from = i.from.filter(f => f !== t); });
      clearTimeout(moveTimer);
      await save(); redraw();
    });
  }

  /* ---------- Badge op het mandje ---------- */

  // Het bolletje telt het standaardlijstje (net als de server voor het app-icoon)
  function updateBadge() {
    const d = lists.length ? main() : list;
    const n = d ? d.items.filter(i => !i.checked).length : 0;
    document.querySelectorAll('.cart-badge').forEach(b => { b.textContent = n; b.hidden = !n; });
    AppBadge.set(n);
  }

  /* ---------- Scherm ---------- */

  // Standaardvolgorde in de winkel. De sauzen en conserven staan in AISLES vooraan (die woorden gaan voor), maar liggen na pasta en rijst.
  const ROUTE_DEFAULT = (() => { const names = AISLES.map(a => a[0]), sauce = names[0], rest = names.slice(1), k = rest.indexOf('Pasta, rijst en wereldkeuken') + 1;
    return [...rest.slice(0, k), sauce, ...rest.slice(k), OTHER]; })();
  // Eigen volgorde uit de instellingen (gaat mee met de back-up); nieuwe of onbekende afdelingen vallen terug op hun standaardplek
  function aisleOrder() {
    const own = (typeof AppSettings !== 'undefined' && Array.isArray(AppSettings.data.aisles) ? AppSettings.data.aisles : []).filter(a => ROUTE_DEFAULT.includes(a));
    if (!own.length) return ROUTE_DEFAULT.slice();
    const out = own.slice();
    ROUTE_DEFAULT.forEach((a, i) => { if (!out.includes(a)) out.splice(Math.min(i, out.length), 0, a); });
    return out;
  }
  // Te halen artikelen per afdeling, in looproute-volgorde (binnen een afdeling blijft je eigen volgorde)
  function routeHtml(todo, row) {
    const order = aisleOrder();
    const groups = new Map(order.map(a => [a, []]));
    todo.forEach(i => (groups.get(i.aisle) || groups.get(aisleOf(i.name))).push(i));
    return order.filter(a => groups.get(a).length).map(a => `<h4 class="shop-aisle">${esc(tt(a))}</h4><ul class="shop-list">${groups.get(a).map(row).join('')}</ul>`).join('');
  }

  let moveTimer = null;
  let dragOn = false;   // tijdens het slepen van een boodschap: niet vegen naar een ander lijstje en niet omlaag trekken
  // Tijdens het boodschappen doen: na het afstrepen verdwijnt het invoerveld (meer ruimte voor de lijst);
  // omlaag trekken of terug naar boven scrollen haalt het weer tevoorschijn.
  let addHidden = false, hiddenAt = 0;
  let showAdded = () => {};   // na toevoegen: de nieuwe boodschap in beeld
  let foldBehind = false;   // volgende keer dichtklappen: kaarten blijven staan, de lijst schuift eroverheen
  const small = () => innerWidth < 700;
  // tick: verborgen door afstrepen; dan telt een verschuiving van de lijst direct daarna niet als terugscrollen
  function showAdd(on, tick) {
    if (!on && !small()) on = true;
    addHidden = !on; hiddenAt = !on && tick ? Date.now() : 0;
    document.querySelector('.shop-fix')?.classList.toggle('add-hidden', !on);
  }
  {
    const scroller = () => { const l = document.querySelector('.shop-split:has(.dishes) > .shop-left'); return l && getComputedStyle(l).overflowY === 'auto' ? l : null; };
    let lastY = 0, startY = null, startTop = 0;
    const y = () => { const l = scroller(); return l ? l.scrollTop : scrollY; };
    const here = () => location.hash === '#/boodschappen';
    // iPhone: het invoerveld volgt de tabbalk (die geeft de scrollrichting door), zodat ze precies tegelijk bewegen
    document.addEventListener('scrolldir', e => {
      if (!here()) return;
      const typing = document.activeElement?.matches?.('#shopAdd input');
      addHidden = !!document.querySelector('.shop-fix')?.classList.contains('add-hidden');   // wat er echt in beeld staat (de lijst kan net opnieuw zijn opgebouwd)
      if (e.detail === 'up' && addHidden && Date.now() - hiddenAt > 500) showAdd(true);   // terug naar boven (niet door het wegschuiven zelf)
      // naar beneden: het veld blijft staan; verdwijnt de tabbalk, dan zakt het veld mee naar onderen (zie styles.css)
    });
    // iPad met een eigen scrollende kolom: daar verdwijnt het veld niet, alleen terughalen na afstrepen
    document.addEventListener('scroll', e => {
      if (!here() || small() || e.target === document) return;
      const now = y(), d = now - lastY;
      if (Math.abs(d) < 10) return;
      if (d < 0 && addHidden && Date.now() - hiddenAt > 500) showAdd(true);
      lastY = now;
    }, { passive: true, capture: true });
    // Niet als je in een venster of menu trekt (bijvoorbeeld de productinformatie naar beneden wegtrekken)
    document.addEventListener('touchstart', e => { if (here() && !e.target.closest('.sheet-backdrop, .sort-pop, .sort-dim') && !document.querySelector('.sheet-backdrop')) { startY = e.touches[0].clientY; startTop = y(); } else startY = null; }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (startY === null || startTop > 0 || dragOn || e.touches[0].clientY - startY < 40) return;
      startY = null;   // bovenaan omlaag trekken: klantkaarten open, en nog een keer trekken: weer dicht
      if (addHidden) showAdd(true);
      if (!cards().length) return;
      if (cardsHidden()) { document.querySelector('#cardToggle')?.click(); return; }   // openen mag meteen
      pullClose = true;   // dichtklappen pas na loslaten, als de pagina is teruggeveerd (anders schuiven ze zichtbaar weg)
    }, { passive: true });
    let pullClose = false;
    // Dichtklappen na omlaag trekken: meteen bij loslaten, maar de kaarten blijven op hun plek en de lijst schuift
    // eroverheen (als een rolgordijn). Zo schuiven ze niet zichtbaar langs de bovenkant tijdens het terugveren.
    document.addEventListener('touchend', () => {
      if (!pullClose) return;
      pullClose = false;
      if (cardsHidden()) return;
      foldBehind = true;
      document.querySelector('#cardToggle')?.click();
    }, { passive: true });
    // Scrollen met het toetsenbord open: toetsenbord dicht (anders staan veld en tabbalk midden in beeld)
    let kbY = null;
    document.addEventListener('touchstart', e => { kbY = here() && document.activeElement?.matches?.('#shopAdd input') && !e.target.closest('.shop-add') ? e.touches[0].clientY : null; }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (kbY === null || Math.abs(e.touches[0].clientY - kbY) < 12) return;
      kbY = null;
      if (!listening) document.activeElement.blur();
    }, { passive: true });
    // iPhone: het invoerveld staat onderaan; met het toetsenbord open schuift het mee naar boven
    const vv = window.visualViewport;
    const kb = () => {
      const f = document.querySelector('.shop-fix .shop-add'); if (!f) return;
      const focused = document.activeElement?.matches?.('#shopAdd input');
      const h = vv && focused ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0;
      // Het toetsenbord ligt óver de pagina (h = hoogte toetsenbord), of de pagina zelf houdt op boven het toetsenbord
      // en de balk met pijltjes (h ≈ 0, zoals in de app op het beginscherm). Het veld staat steeds onderaan wat zichtbaar is;
      // eronder (achter die balk en langs de ronde hoeken van het toetsenbord) een egale achtergrond.
      document.documentElement.style.setProperty('--kb-add', h > 20 ? h + 'px' : '0px');   // op de pagina, niet op het veld: blijft gelden als de lijst opnieuw wordt opgebouwd
      document.body.classList.toggle('shop-typing', !!focused);
      // iOS schuift bij het openen van het toetsenbord het zichtbare deel naar beneden (offsetTop): de bovenbalk zou
      // dan buiten beeld vallen. Zolang je typt schuift hij mee, zodat hij bovenin blijft staan.
      document.documentElement.style.setProperty('--vv-top', focused && vv ? Math.max(0, Math.round(vv.offsetTop)) + 'px' : '0px');
    };
    if (vv) { vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
    // Het toetsenbord schuift in een korte animatie open, en iOS meldt dat niet altijd (bijv. vlak na het openen van
    // de app). Daarom na het tikken in het veld een seconde lang elk beeldje opnieuw meten.
    let kbUntil = 0;
    const kbLoop = () => { kb(); if (Date.now() < kbUntil) requestAnimationFrame(kbLoop); };
    const watchKb = () => { const run = Date.now() > kbUntil; kbUntil = Date.now() + 1200; if (run) requestAnimationFrame(kbLoop); };
    document.addEventListener('focusin', e => { if (e.target.matches?.('#shopAdd input')) watchKb(); else setTimeout(kb, 50); });
    document.addEventListener('input', e => { if (e.target.matches?.('#shopAdd input')) kb(); });   // staat het veld toch verkeerd, dan herstelt het bij de volgende letter
    document.addEventListener('focusout', () => setTimeout(kb, 50));
    addEventListener('resize', () => setTimeout(kb, 50));
    // Typen (iPhone): de lijst zo scrollen dat de onderkant (het laatste nog te kopen item) net boven het invoerveld
    // staat. Zo zie je wat je net hebt toegevoegd. iOS scrolt de pagina bij het openen van het toetsenbord zelf ook;
    // daarom een korte tijd steeds terugzetten op deze plek. Na het toevoegen van een boodschap niet: zie showAdded.
    const listEndY = () => {
      const items = [...document.querySelectorAll('.shop-item:not(.done)')];
      const last = items[items.length - 1] || [...document.querySelectorAll('.shop-item')].pop();
      const field = document.querySelector('.shop-fix .shop-add input');
      if (!last || !field) return null;
      const max = document.documentElement.scrollHeight - innerHeight;
      return Math.max(0, Math.min(max, Math.round(scrollY + last.getBoundingClientRect().bottom - field.getBoundingClientRect().top + 14)));
    };
    let holdUntil = 0, holdY = null;
    const hold = () => {
      if (Date.now() > holdUntil || !document.activeElement?.matches?.('#shopAdd input')) return;
      const y = holdY ?? listEndY();
      if (y !== null && Math.abs(scrollY - y) > 2) { state.quietScrollUntil = Date.now() + 300; window.scrollTo(0, y); }
      requestAnimationFrame(hold);
    };
    document.addEventListener('focusin', e => {
      if (!small() || !here() || !e.target.matches?.('#shopAdd input')) return;
      holdY = routeOn() ? scrollY : null;   // supermarktroute: een nieuwe boodschap komt niet onderaan, dus gewoon blijven waar je bent
      const run = Date.now() > holdUntil;
      holdUntil = Date.now() + 900;
      if (run) requestAnimationFrame(hold);
    });
    // Net iets toegevoegd terwijl je typt (iPhone): alleen zo ver schuiven dat die boodschap tussen de bovenbalk en het
    // invoerveld staat. Is hij al te zien, dan blijft alles staan.
    showAdded = id => {
      const li = document.querySelector(`.shop-item[data-id="${CSS.escape(id)}"]`), field = document.querySelector('.shop-fix .shop-add input');
      if (!small() || !li || !field) return;
      holdUntil = 0;
      const r = li.getBoundingClientRect(), end = field.getBoundingClientRect().top - 14;
      // Open klantkaarten staan vast onder de bovenbalk: daar mag de boodschap ook niet achter zitten
      const wrap = document.querySelector('#loyalWrap'), cs = wrap && getComputedStyle(wrap), cardsH = cs && cs.position === 'sticky' && cs.visibility !== 'hidden' ? wrap.getBoundingClientRect().height : 0;
      const edge = (document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0) + cardsH;
      const top = edge + Math.max(0, Math.min(40, end - edge - r.height));   // 40: ruimte voor het kopje van de afdeling, als die er is
      const dy = r.height > end - edge ? r.top - edge : r.bottom > end ? r.bottom - end : Math.min(0, r.top - top);   // past hij niet (lange naam): in elk geval het begin laten zien
      if (Math.abs(dy) < 2) return;
      state.quietScrollUntil = Date.now() + 900;
      watchKb();
      window.scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
  }
  // Het scherm opnieuw opbouwen rond het invoerveld, terwijl je daarin typt. Zou het veld zelf ook vervangen worden, dan
  // raakt het de focus kwijt; de iPhone verschuift dan het hele scherm om het nieuwe veld te zoeken, en soms belandt het
  // onder het toetsenbord. Van buiten naar binnen: alles naast het veld vervangen, het veld zelf blijft staan.
  function redrawAround(view, form, html) {
    const next = document.createElement('div'); next.innerHTML = html;
    let neu = next.querySelector('#shopAdd'), old = form;
    while (old !== view) {
      const op = old.parentElement, np = neu.parentElement, i = [...np.childNodes].indexOf(neu), kids = [...np.childNodes];
      [...op.childNodes].forEach(n => { if (n !== old) n.remove(); });
      old.before(...kids.slice(0, i)); old.after(...kids.slice(i + 1));
      if (op !== view) for (const a of np.attributes) op.setAttribute(a.name, a.value);
      old = op; neu = np;
    }
  }
  /* ---------- Slepen: even blijven drukken op een boodschap ---------- */
  // Tussen twee andere loslaten: hij komt op die plek te staan. Op een andere boodschap loslaten: samen één boodschap,
  // met de naam van die andere; de hoeveelheden worden opgeteld en de recepten samengevoegd.
  const HOLD_MS = 450;
  const aisleIn = i => (i.aisle && aisleOrder().includes(i.aisle) ? i.aisle : aisleOf(i.name));
  // Telt src op bij t. Geeft false als de eenheden niet samen gaan (200 g en 2 stuks): dan blijft de hoeveelheid van t staan.
  function mergeInto(t, src) {
    let added = false;
    if (sameUnit(t.unit, src.unit)) {
      // Zonder getal staat er 1 op de lijst (en zo telt plus en min ook)
      t.qty = Math.round(((t.qty == null ? 1 : t.qty) + (src.qty == null ? 1 : src.qty)) * 1000) / 1000;
      added = true;
    }
    if (t.qty > 1 && t.sing && !t.unit) { t.name = pluralName(t.name); t.sing = false; }
    t.from = [...new Set([...(t.from || []), ...(src.from || [])])];
    if (t.mixed || src.mixed || !!t.refs?.length !== !!src.refs?.length) t.mixed = true;   // deels iets anders: niet in zijn geheel weghalen
    if (src.refs) t.refs = [...new Set([...(t.refs || []), ...src.refs])];   // koppeling met de Paklijst blijft werken
    if (src.doneRefs) t.doneRefs = [...new Set([...(t.doneRefs || []), ...src.doneRefs])];
    if (src.ticks) t.ticks = { ...t.ticks, ...src.ticks };
    return added;
  }
  // Samenvoegen terugdraaien op een gedeelde lijst: old = zoals de regel ervoor was, merged = direct erna. Wat er daarna nog
  // veranderde (afgevinkt, eentje erbij) blijft staan.
  function unmerge(i, old, merged) {
    const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    for (const k of new Set([...Object.keys(old), ...Object.keys(merged)])) {
      if (same(old[k], merged[k])) continue;
      if (k === 'qty' && !same(i.qty, merged.qty)) { const q = Math.round(((i.qty ?? 1) + (old.qty ?? 1) - (merged.qty ?? 1)) * 1000) / 1000; if (q > 0) i.qty = q; continue; }
      if (k === 'from') { i.from = i.from.filter(f => old.from.includes(f) || !merged.from.includes(f)); continue; }
      if (!same(i[k], merged[k])) continue;
      if (old[k] === undefined) delete i[k]; else i[k] = old[k];
    }
  }
  /* ---------- Aantal: plus en min alleen na een tik ---------- */
  let qtyOpen = null, qtyTimer = null, qtyNewUntil = 0, goneUntil = 0;
  function showQty(id, view) {
    qtyOpen = id;
    view.querySelectorAll('.shop-item').forEach(x => {
      const open = x.dataset.id === id && !x.classList.contains('done');
      // De plus verschijnt waar net het aantal stond: heel even niet aan te tikken, anders telt per ongeluk dubbel tikken mee
      if (open && !x.classList.contains('qty-open')) { qtyNewUntil = Date.now() + 400; x.classList.add('qty-new'); setTimeout(() => x.classList.remove('qty-new'), 400); }
      x.classList.toggle('qty-open', open);
    });
    clearTimeout(qtyTimer);
    qtyTimer = setTimeout(() => { qtyOpen = null; view.querySelectorAll('.shop-item.qty-open').forEach(x => x.classList.remove('qty-open')); }, 3000);
  }

  // Voelbaar tikje bij ophogen. De iPhone kent navigator.vibrate niet, maar geeft zelf een tikje als je een
  // schakelaar (input switch, vanaf iOS 17.4) met je vinger omzet. Daarom ligt over de plus een onzichtbaar label van zo'n
  // schakelaar. Een klik vanuit code geeft sinds iOS 26.5 geen tikje meer; het moet de echte tik zijn.
  const TIK = /iPhone/.test(navigator.userAgent);
  function addTik() {
    if (!TIK || document.querySelector('#qtyTik')) return;
    document.body.insertAdjacentHTML('beforeend', '<input type="checkbox" switch id="qtyTik" class="qty-tik" tabindex="-1" aria-hidden="true">');
    const sw = document.querySelector('#qtyTik');
    sw.addEventListener('click', e => e.stopPropagation());   // hoort nergens anders bij
    sw.addEventListener('focus', () => sw.blur());   // telt niet als typen
  }

  /* ---------- Verwijderen: naar links vegen ---------- */
  // Weghalen, met Ongedaan maken in de melding
  async function removeItem(item, redraw) {
    const listId = list.id, at = list.items.indexOf(item), copy = JSON.parse(JSON.stringify(item));
    const srcs = JSON.parse(JSON.stringify((list.sources || []).filter(x => (item.from || []).includes(x.title))));   // gerechten (kolom op de iPad)
    list.items = list.items.filter(i => i !== item);
    clearTimeout(moveTimer);
    await save(); redraw();
    toast(tt('{t} verwijderd', { t: item.name }), { label: tt('Ongedaan maken'), fn: async () => {
      await withList(listId, () => {
        if (!list.items.some(i => i.id === copy.id)) list.items.splice(Math.min(at, list.items.length), 0, copy);
        if (srcs.length) { list.sources = Array.isArray(list.sources) ? list.sources : []; srcs.forEach(x => { if (!list.sources.some(y => y.title === x.title)) list.sources.push(x); }); }
      });
      if (location.hash === '#/boodschappen') { await load(); redraw(); }
    } });
  }
  // Veeg je een boodschap naar links, dan komt rechts een rood vlak met Verwijderen. Ver genoeg vegen en loslaten:
  // weg. Een stukje: het rode vlak blijft staan om op te tikken; tik ergens anders en hij schuift terug.
  const SWIPE_OPEN = 104;
  function bindItemSwipe(view, redraw) {
    const closeAll = except => view.querySelectorAll('.shop-item.swiped').forEach(x => { if (x !== except) shut(x); });
    const shut = li => {
      li.classList.remove('swiped'); li.style.transition = 'transform .2s ease-out'; li.style.transform = '';
      const bg = li.querySelector('.shop-swipe-del');
      if (bg) { bg.style.transition = 'width .2s ease-out'; bg.style.width = '0px'; }
      setTimeout(() => {
        if (li.style.transform) return;   // intussen weer opengeveegd
        li.querySelector('.shop-swipe-del')?.remove();   // niets meer naast de lijst (anders kan de pagina opzij schuiven)
        li.parentElement?.classList.remove('swiping');
        if (li._behind) { li._behind = false; if (li.isConnected) li._redraw?.(); }   // uitgestelde nieuwe volgorde na afvinken
      }, 220);
    };
    view.querySelectorAll('.shop-item').forEach(li => {
      let x0 = 0, y0 = 0, base = 0, dx = 0, mode = null, bg = null, behind = false;   // mode: null (nog niet bekend), 'swipe' of 'scroll'
      const item = () => list.items.find(i => i.id === li.dataset.id);
      li.addEventListener('touchstart', e => {
        if (e.touches.length > 1) { mode = 'scroll'; return; }
        closeAll(li);
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; mode = null;
        base = li.classList.contains('swiped') ? -SWIPE_OPEN : 0;
      }, { passive: true });
      li.addEventListener('touchmove', e => {
        if (mode === 'scroll' || dragOn && mode !== 'swipe') return;
        const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
        if (!mode) {
          if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
          // Alleen naar links (of terug als hij al openstaat), en duidelijk meer opzij dan omhoog
          mode = Math.abs(mx) > Math.abs(my) * 1.3 && (mx < 0 || base) ? 'swipe' : 'scroll';
          if (mode !== 'swipe') return;
          dragOn = true;   // niet naar een ander lijstje vegen en niet slepen
          behind = !!moveTimer; clearTimeout(moveTimer); moveTimer = null;   // niet opnieuw opbouwen tijdens het vegen
          li.parentElement?.classList.add('swiping');
          if (!bg || !bg.isConnected) { bg = document.createElement('button'); bg.type = 'button'; bg.className = 'shop-swipe-del'; bg.innerHTML = `${ICONS.trash}<span>${tt('Verwijderen')}</span>`; li.append(bg); }
          li.style.transition = 'none';
        }
        e.preventDefault();
        dx = Math.min(0, base + mx);
        li.style.transform = `translateX(${dx}px)`;
        bg.style.width = -dx + 'px';
        bg.classList.toggle('far', -dx > li.offsetWidth * 0.45);
      }, { passive: false });
      const end = async e => {
        if (mode !== 'swipe') {
          // Tik op een boodschap waarvan het rode vlak openstaat (niet op het vlak zelf): alleen dichtschuiven
          if (!mode && li.classList.contains('swiped') && !e?.target.closest?.('.shop-swipe-del')) { if (e?.cancelable) e.preventDefault(); shut(li); }
          mode = null; return;
        }
        mode = null;
        if (e?.cancelable) e.preventDefault();   // geen tik (afvinken) na het vegen
        setTimeout(() => { dragOn = false; }, 0);
        const w = li.offsetWidth;
        if (!w || !li.isConnected) return;   // intussen opnieuw opgebouwd: deze regel is er niet meer
        li.style.transition = 'transform .2s ease-out';
        if (-dx > w * 0.45 && e) {
          li.style.transform = `translateX(${-w}px)`; bg.style.transition = 'width .2s ease-out'; bg.style.width = w + 'px';
          setTimeout(() => { const it = item(); if (it) removeItem(it, redraw); }, 180);
        } else if (-dx > 50) {
          li.classList.add('swiped'); li.style.transform = `translateX(${-SWIPE_OPEN}px)`; bg.style.transition = 'width .2s ease-out'; bg.style.width = SWIPE_OPEN + 'px';
        } else { shut(li); if (behind) redraw(); behind = false; }
        if (behind) { li._behind = true; li._redraw = redraw; behind = false; }   // vlak blijft open: opnieuw opbouwen bij dichtschuiven
      };
      li.addEventListener('touchend', end, { passive: false });
      li.addEventListener('touchcancel', () => end(null));
    });
    // Ergens anders tikken of scrollen: open rood vlak dicht
    if (!bindItemSwipe.bound) {
      bindItemSwipe.bound = true;
      document.addEventListener('touchstart', e => { if (!e.target.closest('.shop-item.swiped')) document.querySelectorAll('.shop-item.swiped').forEach(shut); }, { passive: true });
    }
  }

  function bindDrag(view, redraw) {
    if (moving) return;
    const scroller = () => { const l = view.querySelector('.shop-split:has(.dishes) > .shop-left'); return l && getComputedStyle(l).overflowY === 'auto' ? l : null; };
    view.querySelectorAll('.shop-item:not(.done)').forEach(li => {
      let timer = null, active = false, moved = false, behind = false, x0 = 0, y0 = 0, lastY = 0, ghost = null, line = null, drop = null, raf = 0;
      const others = () => [...view.querySelectorAll('.shop-item:not(.done)')].filter(x => x !== li);
      const clear = () => { view.querySelectorAll('.drop-merge').forEach(x => x.classList.remove('drop-merge')); if (line) line.hidden = true; };
      // Waar komt hij terecht? Midden op een boodschap: samenvoegen; anders ertussen.
      const target = y => {
        const els = others(), own = li.getBoundingClientRect();
        if (!els.length || (y >= own.top && y <= own.bottom)) return null;   // boven zijn eigen plek: er verandert niets
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (y >= r.top && y <= r.bottom) {
            const rel = (y - r.top) / r.height;
            if (rel > 0.25 && rel < 0.75) return { merge: el };
            return rel <= 0.25 ? { before: el } : { after: el };
          }
        }
        const below = els.find(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 > y; });
        return below ? { before: below } : { after: els[els.length - 1] };
      };
      const show = () => {
        clear();
        drop = target(lastY);
        if (!drop) return;
        if (drop.merge) { drop.merge.classList.add('drop-merge'); return; }
        const el = drop.before || drop.after, r = el.getBoundingClientRect();
        // Naast zichzelf neerzetten (in dezelfde afdeling) verandert niets: geen streep
        const all = [...view.querySelectorAll('.shop-item:not(.done)')], k = all.indexOf(li);
        const sameGroup = el.closest('.shop-list') === li.closest('.shop-list');
        if (sameGroup && all[drop.before ? k + 1 : k - 1] === el) { drop = null; return; }
        line.hidden = false;
        line.style.top = Math.round(drop.before ? r.top - 1 : r.bottom - 1) + 'px';
        line.style.left = Math.round(r.left) + 'px'; line.style.width = Math.round(r.width) + 'px';
      };
      const move = () => { if (ghost) ghost.style.transform = `translateY(${lastY - y0}px)`; show(); };
      // Bij de boven- of onderkant van het scherm schuift de lijst vanzelf mee
      const autoScroll = () => {
        if (!active) return;
        if (!moved && Math.abs(lastY - y0) > 12) moved = true;   // pas meeschuiven als je echt beweegt, niet al bij vasthouden
        if (!moved) { raf = requestAnimationFrame(autoScroll); return; }
        // Onderaan: net boven het invoerveld of de tabbalk (wat het hoogst staat)
        const s = scroller(), r = s ? s.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        const cover = ['.tabbar', '.shop-fix .shop-add'].map(q => document.querySelector(q)?.getBoundingClientRect().top).filter(t => t > innerHeight / 2);
        const upEdge = r.top + (s ? 50 : 120), downEdge = Math.min(r.bottom, ...cover) - 50;
        const v = lastY < upEdge ? -Math.min(14, (upEdge - lastY) / 4 + 2) : lastY > downEdge ? Math.min(14, (lastY - downEdge) / 4 + 2) : 0;
        if (v) { if (s) s.scrollTop += v; else scrollBy(0, v); show(); }
        raf = requestAnimationFrame(autoScroll);
      };
      const begin = () => {
        timer = null;
        if (!li.isConnected || li.classList.contains('done')) return;   // net afgevinkt: niet slepen
        behind = !!moveTimer; clearTimeout(moveTimer); moveTimer = null;   // niet opnieuw opbouwen tijdens het slepen; na het loslaten wel
        moved = false;
        active = true; dragOn = true;
        const r = li.getBoundingClientRect();
        ghost = li.cloneNode(true);
        ghost.classList.add('shop-ghost'); ghost.removeAttribute('data-id'); ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px' });
        line = document.createElement('div'); line.className = 'shop-drop-line'; line.hidden = true;
        document.body.append(ghost, line);
        li.classList.add('drag-src');
        document.body.classList.add('shop-dragging');
        navigator.vibrate?.(10);
        lastY = y0; move();
        raf = requestAnimationFrame(autoScroll);
      };
      const end = async (ok) => {
        clearTimeout(timer); timer = null;
        if (!active) return;
        active = false; cancelAnimationFrame(raf);
        setTimeout(() => { dragOn = false; }, 0);   // pas na het vegen-luisteren van deze aanraking
        ghost?.remove(); line?.remove(); ghost = line = null;
        clear(); li.classList.remove('drag-src'); document.body.classList.remove('shop-dragging');
        const d = drop; drop = null;
        if (!ok || !d) { if (behind) redraw(); return; }
        const src = list.items.find(i => i.id === li.dataset.id);
        const ref = list.items.find(i => i.id === (d.merge || d.before || d.after).dataset.id);
        if (!src || !ref || src === ref) return;
        if (d.merge) {
          const before = amount(ref) || '1', srcAmt = amount(src) || '1';
          // Voor Ongedaan maken: beide boodschappen zoals ze waren, en waar de gesleepte stond
          const listId = list.id, oldRef = JSON.parse(JSON.stringify(ref)), oldSrc = JSON.parse(JSON.stringify(src)), at = list.items.indexOf(src);
          const added = mergeInto(ref, src), merged = JSON.parse(JSON.stringify(ref));
          list.items = list.items.filter(i => i !== src);
          await save(); redraw();
          const undo = async () => {
            await withList(listId, () => {
              const k = list.items.findIndex(i => i.id === oldRef.id);
              if (list.samen) { if (k >= 0) unmerge(list.items[k], oldRef, merged); }   // de ander kan intussen iets hebben gedaan: alleen het samenvoegen terugdraaien
              else if (k >= 0) list.items[k] = oldRef; else list.items.push(oldRef);
              if (!list.items.some(i => i.id === oldSrc.id)) list.items.splice(Math.min(at, list.items.length), 0, oldSrc);
            });
            if (location.hash === '#/boodschappen' && view.isConnected) { await load(); redraw(); }
          };
          toast(added ? tt('Samengevoegd: {t}', { t: label(ref) || ref.name })
            : tt('Samengevoegd met {t}. {a} en {b} zijn niet op te tellen, dus {b} blijft staan.', { t: ref.name, a: srcAmt, b: before }),
            { label: tt('Ongedaan maken'), fn: undo });
          return;
        }
        // Supermarktroute aan: tussen boodschappen van een andere afdeling neergezet? Dan hoort hij voortaan bij die afdeling.
        if (routeOn() && aisleIn(ref) !== aisleIn(src)) src.aisle = aisleIn(ref);
        list.items = list.items.filter(i => i !== src);
        const at = list.items.indexOf(ref) + (d.after ? 1 : 0);
        list.items.splice(at, 0, src);
        await save(); redraw();
      };
      li.addEventListener('touchstart', e => {
        if (e.touches.length > 1 || e.target.closest('button, .shop-qty, [data-move]')) { clearTimeout(timer); timer = null; return; }
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
        clearTimeout(timer); timer = setTimeout(begin, HOLD_MS);
      }, { passive: true });
      li.addEventListener('touchmove', e => {
        const t = e.touches[0];
        if (!active) {
          // Bewegen voordat het slepen begint: dan is het gewoon scrollen
          if (timer && Math.hypot(t.clientX - x0, t.clientY - y0) > 10) { clearTimeout(timer); timer = null; }
          return;
        }
        e.preventDefault();   // niet scrollen tijdens het slepen
        lastY = t.clientY; move();
      }, { passive: false });
      li.addEventListener('touchend', e => { if (active) e.preventDefault(); end(true); }, { passive: false });   // geen tik (afvinken) na het slepen
      li.addEventListener('touchcancel', () => end(false));
      li.addEventListener('contextmenu', e => { if (active || timer) e.preventDefault(); });
    });
  }

  async function render(view) {
    clearTimeout(moveTimer);
    await load();
    if (location.hash !== '#/boodschappen') return;   // intussen naar een ander scherm gegaan
    addTik();
    const draw = () => {
      const todo = list.items.filter(i => !i.checked);
      const done = list.items.filter(i => i.checked);
      const row = i => `
        <li class="shop-item${i.checked ? ' done' : ''}${i.id === qtyOpen && !i.checked ? ' qty-open' : ''}" data-id="${esc(i.id)}">
          ${moving && shown().length > 1 && !i.checked ? `<button type="button" class="shop-move" data-move aria-label="${tt('Naar ander lijstje')}" title="${tt('Naar ander lijstje')}">${SWAP}</button>` : '<span class="check"></span>'}
          ${i.img ? `<img class="shop-img" src="${esc(i.img)}" alt="" referrerpolicy="no-referrer">` : `<span class="shop-emo" aria-hidden="true">${emojiOf(i.name)}</span>`}
          <span class="shop-text">${amount(i) && i.checked ? `<b>${esc(amount(i))}</b> ` : ''}<span class="shop-name">${esc(i.name)}</span>${i.size || i.from.length ? `<small>${[i.size ? esc(i.size) : '', i.from.length ? tt('voor {t}', { t: esc(i.from.join(', ')) }) : ''].filter(Boolean).join(' · ')}</small>` : ''}</span>
          ${i.checked ? '' : `<span class="shop-qty" title="${tt('Aantal aanpassen')}"><button type="button" data-q="-1" aria-label="${canDown(i) ? tt('Minder') : tt('Verwijderen')}">−</button><b role="button" tabindex="0" aria-label="${esc(tt('{a}, aantal aanpassen', { a: amount(i) || '1' }))}">${esc(amount(i) || '1')}</b><button type="button" data-q="1" aria-label="${tt('Meer')}">+${TIK ? '<label for="qtyTik" aria-hidden="true"></label>' : ''}</button></span>`}
          <button class="shop-del" aria-label="${tt('Verwijderen')}" title="${tt('Verwijderen')}">${ICONS.trash}</button>
        </li>`;
      const html = `
        <section class="shop" style="--lc:${listColor(list)}">
          <div class="loyal-wrap${cards().length && cardsHidden() ? ' closed' : ''}${ScrollFold.hidden('cardToggle') ? ' scroll-away' : ''}${cards().length ? '' : ' none'}" id="loyalWrap"><div class="loyal-in">${railHtml()}</div></div>
          <div class="shop-split"><div class="shop-left">
          <div class="shop-fix${addHidden ? ' add-hidden' : ''}">
          <div class="shop-title-row"><h2 class="page-title shop-list-title">${emojiOf_(list) ? `<span class="lt-emo" aria-hidden="true">${esc(emojiOf_(list))}</span>` : ''}<span id="shopName">${esc(nameOf(list))}</span></h2><button type="button" class="icon-btn shop-share shop-route${routeOn() ? ' on' : ''}" id="shopRoute" aria-pressed="${routeOn()}" aria-label="${tt('Sorteren op supermarktroute')}" title="${tt('Sorteren op supermarktroute')}">${ROUTE_ICON}</button><button type="button" class="icon-btn shop-share" id="shareTop" aria-label="${tt('Lijst delen')}" title="${tt('Lijst delen')}">${ICONS.share}</button>${shown().length > 1 ? `<button type="button" class="icon-btn shop-share shop-swap${moving ? ' on' : ''}" id="shopMove" aria-pressed="${moving}" aria-label="${tt('Verplaatsen naar ander lijstje')}" title="${tt('Verplaatsen naar ander lijstje')}">${SWAP}</button>` : ''}<button type="button" class="icon-btn shop-share shop-mic title-mic${listening ? ' listening' : ''}" id="shopMic" aria-label="${listening ? tt('Stop met luisteren') : tt('Inspreken')}" title="${listening ? tt('Stop met luisteren') : tt('Inspreken')}">${MIC}</button></div>
          ${list.samen ? `<button type="button" class="samen-line" id="samenInfo">${ICONS.together}<span>${esc(samenText())}</span></button>` : ''}
          ${shown().length > 1 ? `<div class="shop-dots" aria-hidden="true">${shown().map(l => `<i style="--c:${listColor(l)}"${l.id === list.id ? ' class="on"' : ''}></i>`).join('')}</div>` : ''}
          <form class="shop-add" id="shopAdd" autocomplete="off">
            <span class="shop-field"><input name="item" placeholder="${listening ? tt('Zeg wat je nodig hebt…') : tt('Wat heb je nodig?')}" enterkeyhint="done" autocapitalize="sentences"><button type="button" class="search-clear" id="shopClear" aria-label="${tt('Veld leegmaken')}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button type="button" class="field-scan" id="shopScan" aria-label="${tt('Product scannen')}" title="${tt('Product scannen')}">${SCAN}</button><button type="button" class="shop-mic field-mic${listening ? ' listening' : ''}" aria-label="${listening ? tt('Stop met luisteren') : tt('Inspreken')}" title="${listening ? tt('Stop met luisteren') : tt('Inspreken')}">${MIC}</button><button class="btn small shop-go" aria-label="${tt('Toevoegen')}"><svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(0 -1.6)"><path d="M7.5 10V8.5a4.5 4.5 0 0 1 9 0V10"/><path d="M3 10h18l-1.6 9.2a1.5 1.5 0 0 1-1.5 1.3H6.1a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 13.5v3.5M12 13.5v3.5M15 13.5v3.5"/></g></svg></button></span>
          </form>
          </div>
          ${list.items.length ? '' : `<div class="empty"><h2>${tt('Nog niets nodig')}</h2><p>${tt('Voeg boodschappen toe, of tik in een recept op <strong>Op boodschappenlijst</strong>.')}</p></div>`}
          ${todo.length ? (routeOn() ? routeHtml(todo, row) : `<ul class="shop-list">${todo.map(row).join('')}</ul>`) : ''}
          ${done.length ? `
            <div class="shop-done-head"><h3>${tt('In je mandje')} (${done.length})</h3><button class="link" id="clearDone">${tt('Wissen')}</button></div>
            <ul class="shop-list">${done.map(row).join('')}</ul>` : ''}
          ${list.items.length ? `
            <div class="shop-actions">
              <button class="link danger" id="clearAll">${tt('Hele lijst leegmaken')}</button>
            </div>` : ''}
          </div>${dishesHtml()}</div>
        </section>`;
      const typingIn = document.activeElement?.closest?.('#shopAdd');
      if (typingIn && view.contains(typingIn) && !listening && !typingIn.querySelector('.listening')) redrawAround(view, typingIn, html);
      else view.innerHTML = html;

      storeImgs(() => { if (location.hash === '#/boodschappen' && !dragOn) draw(); });
      // Staan de klantkaarten vast bovenin, dan komt de kop met het invoerveld eronder te staan in plaats van eroverheen
      const lw = view.querySelector('#loyalWrap');
      if (lw && window.ResizeObserver) new ResizeObserver(() => view.style.setProperty('--lw-h', lw.getBoundingClientRect().height + 'px')).observe(lw);
      const input = view.querySelector('[name=item]'), clearBtn = view.querySelector('#shopClear');
      const field = input.closest('.shop-field');
      const hasText = () => { clearBtn.hidden = !input.value; field.classList.toggle('has-text', !!input.value); };
      input.oninput = hasText; hasText();   // oninput en onpaste: het veld kan blijven staan bij opnieuw opbouwen, dan niet dubbel
      clearBtn.onclick = () => { input.value = ''; hasText(); if (listening) listen(); else input.focus({ preventScroll: true }); };   // tijdens luisteren: opnieuw beginnen
      // Inspreken: de microfoon staat rechts naast het deel-icoon; de plus blijft altijd 'toevoegen'
      view.querySelectorAll('.shop-mic').forEach(mic => mic.onclick = () => { showAdd(true); listening ? stopListening() : listen(); });
      // Een lijstje plakken (uit Notities, WhatsApp, een mail): elke regel wordt een eigen boodschap.
      // Opsommingstekens, vinkjes en nummering vooraan vallen weg.
      input.onpaste = async e => {
        const text = e.clipboardData?.getData('text/plain') || '';
        let lines = text.split(/\r?\n|;/);
        if (lines.filter(l => l.trim()).length < 2) {
          lines = text.split(/,\s+/);   // ook 'melk, eieren, brood' op één regel
          if (lines.length < 3) return;   // gewoon plakken in het veld
        }
        e.preventDefault();
        const clean = l => l.replace(/^\s*(?:[-–—•◦▪●○*·✓✔✗☐☑□■]|\[\s?[xX✓]?\s?\]|\d+[.)](?=\s))\s*/u, '').trim();
        const before = list.items.length;
        let n = 0;
        lines.map(clean).filter(l => l && !/^(boodschappen(lijst|lijstje)?|lijstje|te koop|kopen)\s*:?$/i.test(l)).forEach(l => { if (addOne(l)) n++; });
        if (!n) return;
        input.value = '';
        await save(); draw();
        const added = list.items.length - before;
        toast(added === n ? tn(n, '{n} boodschap toegevoegd', '{n} boodschappen toegevoegd') : tt('{n} boodschappen verwerkt ({m} samengevoegd met wat er al stond)', { n, m: n - added }));
      };
      // Streepjescode van een product scannen: naam en plaatje komen op de lijst
      view.querySelector('#shopScan').onclick = async () => {
        if (listening) stopListening();
        const code = await Scanner.open({ title: tt('Scan een product'), formats: PRODUCT_FORMATS });
        if (!code) return;
        let prod = null;
        toast(tt('Product opzoeken…'));
        try { prod = await lookupProduct(code); } catch { prod = undefined; }
        if (!prod) {
          toast(prod === undefined ? tt('Product opzoeken lukt nu niet. Ben je online? Typ de naam zelf in.') : tt('Dit product kennen we niet. Typ de naam zelf in.'));
          showAdd(true); view.querySelector('[name=item]')?.focus();
          return;
        }
        const it = addProduct(code, prod);
        await save(); draw();
        toast(it.qty > 1 ? tt('{t}: nu {n} stuks', { t: it.name, n: it.qty }) : tt('{t} staat op je lijst', { t: it.name }));
      };
      view.querySelector('#shopAdd').onsubmit = async e => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) return;
        // Alleen het veld weer aanzetten als je aan het typen was. Na inspreken niet: dan komt er geen toetsenbord,
        // maar zou de app wel in 'typen' blijven staan (tabbladen weg en niet meer terug te halen).
        const typed = document.activeElement === input && !listening;
        // Inspreken: de microfoon luistert gewoon door (opnieuw starten mislukt op de iPhone vaak stilletjes);
        // wat je tot nu toe zei, telt niet meer mee voor het volgende item
        if (listening) heardFrom = heardLen;
        input.value = '';   // meteen leeg: wat je tijdens het bewaren al typt, blijft staan
        const added = v.split(/\n|;/).map(l => addOne(l)).filter(Boolean).pop();
        await save(); draw();
        if (typed) {
          const f = view.querySelector('[name=item]');
          if (document.activeElement !== f) f.focus({ preventScroll: true });
          if (added) showAdded(added.id);
        }
        else document.activeElement?.blur?.();
      };
      view.querySelectorAll('.shop-item').forEach(li => {
        const item = list.items.find(i => i.id === li.dataset.id);
        li.onclick = async e => {
          if (Date.now() < goneUntil) return;   // net weggehaald met min: snel doortikken raakt niet de boodschap die eronder opschuift
          if (e.target.closest('[data-move]')) { openMoveMenu(e.target.closest('[data-move]'), item, draw); return; }
          if (e.target.closest('.shop-del, .shop-swipe-del')) { await removeItem(item, draw); return; }
          if (moving && !item.checked) return;   // in de wisselstand vink je niets af
          // Aantal: plus en min zijn verborgen. Een tik op het aantal laat ze alleen zien en verandert niets;
          // na 3 seconden niets doen gaan ze weer weg.
          const qb = e.target.closest('[data-q]');
          if (qb || e.target.closest('.shop-qty')) {
            showQty(item.id, view);
            if (!qb || Date.now() < qtyNewUntil) return;   // ook als de lijst net opnieuw is opgebouwd
            const dir = +qb.dataset.q;
            if (dir > 0 && !TIK) navigator.vibrate?.(10);
            if (bump(item, dir)) { await save(); draw(); }
            else if (dir < 0) { qtyOpen = null; goneUntil = Date.now() + 500; await removeItem(item, draw); }   // niets meer over: van de lijst
            return;
          }
          if (e.target.closest('.shop-img') && item.code) { openProduct(item); return; }
          if (li.classList.contains('swiped')) return;   // tik naast de rode knop: alleen dichtschuiven (zie bindItemSwipe)
          // Eerst op zijn plek (door)strepen, zodat je ziet wat je hebt afgestreept;
          // pas na een korte pauze schuift alles naar de juiste plek. Elke tik geeft weer even uitstel.
          item.checked = !item.checked;
          noteTick(list, item);
          li.classList.toggle('done', item.checked);
          li.classList.add('just');
          if (item.checked && list.items.every(i => i.checked) && Anim.on()) allInBasket(view);
          await save();
          clearTimeout(moveTimer);
          moveUntil = Date.now() + 1100;
          const settle = () => { if (touching()) moveTimer = setTimeout(settle, 150); else if (view.isConnected && location.hash === '#/boodschappen') draw(); };
          moveTimer = setTimeout(settle, 1000);
        };
      });
      const on = (sel, fn) => { const el = view.querySelector(sel); if (el) el.onclick = fn; };
      on('#shopMove', () => { moving = !moving; draw(); if (moving) toast(tt('Tik links naast een boodschap om hem naar een ander lijstje te verplaatsen')); });
      bindDrag(view, draw);
      bindItemSwipe(view, draw);
      bindRail(view, draw);
      bindDishes(view, draw);
      // Knopje om de klantkaarten in en uit te klappen, in de menubalk (voor het tandwiel)
      const acts = document.querySelector('#topActions');
      acts.querySelector('#cardToggle')?.remove();
      // Supermarktroute: naast het deel-icoon in de kop
      on('#shopRoute', () => { const r = !routeOn(); setRoute(r); draw(); toast(r ? tt('Gesorteerd op supermarktroute') : tt('Weer in je eigen volgorde')); });
      // Wisselen tussen lijstjes: knop in de menubalk met een menutje eronder
      acts.querySelector('#shopRoute')?.remove();
      acts.querySelector('#shopLists')?.remove();
      acts.insertAdjacentHTML('afterbegin', `<button type="button" class="icon-btn shop-lists-btn" id="shopLists" aria-haspopup="menu" aria-expanded="false" aria-label="${tt('Boodschappenlijstjes')}" title="${tt('Boodschappenlijstjes')}">${LISTS_ICON}${shown().length > 1 ? `<span class="lists-badge">${shown().length}</span>` : ''}</button>`);
      acts.querySelector('#shopLists').onclick = e => openListsMenu(e.currentTarget, draw);
      if (!cards().length) {
        acts.insertAdjacentHTML('afterbegin', `<button type="button" class="icon-btn card-toggle" id="cardToggle" aria-label="${tt('Klantkaart toevoegen')}" title="${tt('Klantkaart toevoegen')}">${CARDS_PLUS}</button>`);
        acts.querySelector('#cardToggle').onclick = () => editCard(null, draw);
      } else {
        acts.insertAdjacentHTML('afterbegin', `<button type="button" class="icon-btn card-toggle${cardsHidden() ? '' : ' on'}" id="cardToggle" aria-expanded="${!cardsHidden()}" aria-label="${cardsHidden() ? tt('Klantkaarten tonen') : tt('Klantkaarten verbergen')}">${CARDS_ICON}</button>`);
        // In- en uitklappen met dezelfde animatie als het filtermenu
        acts.querySelector('#cardToggle').onclick = e => {
          const open = cardsHidden(), btn = e.currentTarget;
          setCardsHidden(!open);
          btn.classList.toggle('on', open);
          btn.setAttribute('aria-expanded', open);
          btn.setAttribute('aria-label', open ? tt('Klantkaarten verbergen') : tt('Klantkaarten tonen'));
          foldFilters(view.querySelector('#loyalWrap'), open, { clip: foldBehind && !open });
          foldBehind = false;
        };
      }
      on('#clearDone', async () => {
        if (Date.now() < goneUntil) return;   // schuift omhoog na weghalen met min: doortikken telt niet
        list.items = list.items.filter(i => !i.checked); await save(); draw();
      });
      on('#clearAll', async () => {
        if (!confirm(tt('Hele boodschappenlijst leegmaken?'))) return;
        list.items = []; await save(); draw();
      });
      const shareList = async () => {
        if (!list.items.some(i => !i.checked)) { toast(tt('Er staat nog niets op dit lijstje')); return; }
        const text = nameOf(list) + '\n' + list.items.filter(i => !i.checked).map(i => '• ' + label(i)).join('\n');
        if (navigator.share) { try { await navigator.share({ title: nameOf(list), text }); } catch { /* geannuleerd */ } }
        else { await navigator.clipboard.writeText(text); toast(tt('Lijst gekopieerd')); }
      };
      on('#shareTop', shareList);
      on('#samenInfo', () => openSamenSheet());
      bindSwipe(view, draw);
    };
    draw();
  }

  /* ---------- Lijstjes: menutje en vegen ---------- */
  const LISTS_ICON = '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.8" width="13" height="15" rx="1.8"/><path d="M4.5 6.5v11.7a2 2 0 0 0 2 2h9.5"/><path d="M9.8 7.5h6.4M9.8 10.5h6.4M9.8 13.5h4"/></svg>';
  function openListsMenu(btn, redraw) {
    document.querySelector('.sort-pop')?.remove(); document.querySelector('.sort-dim')?.remove();
    const dim = document.createElement('div'); dim.className = 'sort-dim';
    const pop = document.createElement('div'); pop.className = 'sort-pop lists-pop'; pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', tt('Boodschappenlijstjes'));
    const tick = '<svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';
    const mark = on => { const b = document.getElementById('shopLists'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-expanded', String(on)); } };
    const close = () => { pop.remove(); dim.remove(); mark(false); removeEventListener('keydown', key); removeEventListener('hashchange', close); };
    const key = e => { if (e.key === 'Escape') close(); };
    const after = async () => { redraw(); };
    // Naam, emoji en kleur kiezen
    const form = (title, l, okText, done) => {
      const used = listsInfo().map(x => x.colorKey);
      let emoji = l ? emojiOf_(l) : '🛒', color = l ? colorKey(l) : (Object.keys(COLORS).find(k => !used.includes(k)) || 'teal');
      pop.innerHTML = `<h4>${title}</h4><form class="lists-form"><input type="text" maxlength="60" value="${esc(l ? nameOf(l) : '')}" placeholder="${tt('Bijv. Weekend, Feestje, Drogist')}" enterkeyhint="done">
        <p class="lf-lab">${tt('Emoji')}</p><div class="lf-emos">${EMOJIS.map(e => `<button type="button" data-emo="${e}" class="${e === emoji ? 'on' : ''}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div>
        <p class="lf-lab">${tt('Kleur')}</p><div class="lf-cols">${Object.entries(COLORS).map(([k, c]) => `<button type="button" data-col="${k}" style="--c:${c}" class="${k === color ? 'on' : ''}" aria-pressed="${k === color}" aria-label="${tt(COLOR_NAMES[k])}" title="${tt(COLOR_NAMES[k])}"></button>`).join('')}</div>
        <div class="lists-form-acts"><button type="button" class="link" data-lfback>${tt('Annuleer')}</button><button class="btn small">${okText}</button></div></form>`;
      const inp = pop.querySelector('input'); if (!l) inp.focus();
      const pickIn = (sel, attr, set) => pop.querySelectorAll(sel).forEach(b => b.onclick = () => { set(b.dataset[attr]); pop.querySelectorAll(sel).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
      pickIn('[data-emo]', 'emo', v => { emoji = v; });
      pickIn('[data-col]', 'col', v => { color = v; });
      pop.querySelector('[data-lfback]').onclick = draw;   // niet data-back: dat is de terugknop van de hele app
      pop.scrollTop = 0;   // had je naar Aanpassen gescrold, dan begint het formulier toch bovenaan
      pop.querySelector('form').onsubmit = async e => { e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; } await done(v, { emoji, color }); close(); after(); };
    };
    function draw() {
      const ls = listsInfo(), cur = list.id;
      pop.innerHTML = `<h4>${tt('Boodschappenlijstjes')}</h4>${ls.map(l => `<button type="button" role="menuitemradio" aria-checked="${l.id === cur}" data-list="${esc(l.id)}" class="${l.id === cur ? 'on' : ''}" style="--lc:${l.color}"><span class="ic lc-ic">${l.emoji ? esc(l.emoji) : LISTS_ICON}</span>
          <span class="t"><b>${esc(l.name)}${l.def ? `<i class="lc-star" aria-label="${tt('standaard')}">${STAR}</i>` : ''}</b><small>${[l.def ? tt('standaard') : '', l.samen ? (l.samen.length ? tt('samen met {n}', { n: esc(l.samen.join(', ')) }) : tt('gedeeld')) : '', l.open ? tn(l.open, '{n} te halen', '{n} te halen') : tt('leeg')].filter(Boolean).join(' · ')}</small></span>${l.id === cur ? tick : ''}</button>`).join('')}
        <div class="lists-acts">
          <button type="button" class="lists-act" data-act="new">+ ${tt('Nieuw lijstje')}</button>
          <button type="button" class="lists-act" data-act="rename">${tt('Aanpassen')}</button>
          ${list.samen || Samen.can() ? `<button type="button" class="lists-act" data-act="samen">${tt('Samen gebruiken')}</button>` : ''}
          ${cur !== mainId() ? `<button type="button" class="lists-act" data-act="default">${tt('Maak standaard')}</button>` : ''}
          ${cur !== ID && !list.samen ? `<button type="button" class="lists-act danger" data-act="delete">${tt('Verwijderen')}</button>` : ''}
        </div>${ls.length > 1 ? `<p class="sort-hint">${tt('Veeg over de lijst om te wisselen. Recepten en menu’s zetten boodschappen standaard op het lijstje met de ster.')}</p>` : ''}`;
      pop.querySelectorAll('[data-list]').forEach(b => b.onclick = async () => { await switchTo(b.dataset.list); close(); after(); });
      pop.querySelector('[data-act=new]').onclick = () => form(tt('Nieuw lijstje'), null, tt('Maak'), (v, look) => createList(v, look));
      pop.querySelector('[data-act=rename]').onclick = () => form(tt('Lijstje aanpassen'), list, tt('Bewaar'), (v, look) => renameList(list.id, v, look));
      const sam = pop.querySelector('[data-act=samen]');
      if (sam) sam.onclick = () => { close(); openSamenSheet(); };
      const def = pop.querySelector('[data-act=default]');
      if (def) def.onclick = async () => { const n = nameOf(list); await makeDefault(list.id); close(); after(); toast(tt('{t} is nu het standaardlijstje', { t: n })); };
      const del = pop.querySelector('[data-act=delete]');
      if (del) del.onclick = async () => {
        if (list.items.length && !confirm(tt('Lijstje {t} met alle boodschappen verwijderen?', { t: nameOf(list) }))) return;
        const n = nameOf(list); await deleteList(list.id); close(); after(); toast(tt('{t} verwijderd', { t: n }));
      };
    }
    draw();
    document.body.append(dim, pop);
    const r = btn.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 8) + 'px';
    pop.style.maxHeight = `calc(100dvh - ${Math.round(r.bottom + 20)}px)`;   // past het niet (liggende iPhone), dan scrolt het menutje
    pop.style.left = Math.round(Math.max(12, Math.min(r.left + r.width / 2 - pop.offsetWidth / 2, innerWidth - pop.offsetWidth - 12))) + 'px';
    mark(true);
    addEventListener('keydown', key); addEventListener('hashchange', close);
    dim.onclick = close;
  }
  // Vegen over het hele scherm (ook over het lege deel onder de lijst): naar het volgende of vorige lijstje
  let swipeView = null, swipeDraw = null;
  function bindSwipe(view, redraw) { swipeView = view; swipeDraw = redraw; }
  {
    let x0 = null, y0 = 0, t0 = 0;
    const skip = '.topbar, .tabbar, input, textarea, .shop-add, .loyal-wrap, .dishes, .sort-pop, .sort-dim, .sheet-backdrop, .acc-sheet, .page-fab';
    document.addEventListener('touchstart', e => {
      x0 = null;
      if (location.hash !== '#/boodschappen' || shown().length < 2 || e.touches.length > 1 || !swipeView?.isConnected) return;
      if (e.target.closest(skip) || document.querySelector('.sort-pop, .sheet-backdrop')) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    document.addEventListener('touchend', async e => {
      if (x0 === null) return;
      if (dragOn) { x0 = null; return; }   // dat was slepen, geen vegen
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - t0 > 800) return;
      if (location.hash === '#/boodschappen' && swipeView?.isConnected) await step(dx < 0 ? 1 : -1, swipeView, swipeDraw);
    }, { passive: true });
  }
  async function step(dir, view, redraw) {
    const all = shown(), i = all.findIndex(l => l.id === list.id), next = all[i + dir];
    // Alles in de lijst schuift mee, behalve het invoerveld: dat staat op de iPhone vast onderaan en zou met een
    // verschuiving van een omliggend blok even op een andere plek komen te staan
    const movers = () => { const area = view.querySelector('.shop-left'); if (!area) return [];
      return [...area.children].flatMap(el => el.classList.contains('shop-fix') ? [...el.children].filter(c => !c.classList.contains('shop-add')) : [el]); };
    const anim = (frames, opts) => Promise.all(movers().map(el => el.animate ? el.animate(frames, opts).finished.catch(() => {}) : null));
    if (!next) { anim([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 18}px)` }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' }); return; }
    await anim([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-dir * 40}px)`, opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    await switchTo(next.id);
    redraw();
    anim([{ transform: `translateX(${dir * 40}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }


  /* ---------- Samen gebruiken (het heen en weer met de server zit in samen.js) ---------- */

  const meId = () => Sync.status().user?.id;
  const others = l => (l.members || []).filter(m => m.id !== meId()).map(m => m.name);
  function samenText() {
    const n = Samen.waiting(list.id);
    if (n && (Samen.error() || navigator.onLine === false)) return tn(n, '{n} wijziging nog niet verstuurd', '{n} wijzigingen nog niet verstuurd');
    return others(list).length ? tt('Samen met {n}', { n: others(list).join(', ') }) : tt('Nog niemand doet mee');
  }
  Samen.listen(() => { const el = document.querySelector('#samenInfo span'); if (el && list.samen && el.textContent !== samenText()) el.textContent = samenText(); });

  // Ligt er een vinger op het scherm (of net los)? Dan de lijst niet opnieuw opbouwen: de tik zou anders verloren gaan
  let finger = false, releasedAt = 0;
  const touching = () => finger || Date.now() - releasedAt < 350;
  for (const [ev, on] of [['touchstart', true], ['touchend', false], ['touchcancel', false], ['mousedown', true], ['mouseup', false]])
    document.addEventListener(ev, e => { finger = on || !!e.touches?.length; if (!finger) releasedAt = Date.now(); }, { passive: true, capture: true });

  // Er kwam iets binnen van een ander. Niet opnieuw opbouwen terwijl iemand sleept of veegt, of net iets afvinkte: dan even later.
  let moveUntil = 0, laterDraw = null;
  const inView = () => location.hash === '#/boodschappen' && !!swipeView?.isConnected && !!swipeDraw;
  function redrawNow() {
    clearTimeout(laterDraw); updateBadge();
    if (!inView()) return;
    const box = swipeView.querySelector('.shop-left'), y = box ? box.scrollTop : 0, field = swipeView.querySelector('#shopAdd [name=item]'), typed = field?.value;
    swipeDraw();
    const now = swipeView.querySelector('#shopAdd [name=item]');
    if (typed && now && now !== field) { now.value = typed; now.dispatchEvent(new Event('input')); }   // half getypt en even weggetikt: laten staan
    if (y) { const n = swipeView.querySelector('.shop-left'); if (n) n.scrollTop = y; }
  }
  function refresh() {
    updateBadge();
    clearTimeout(laterDraw);
    if (!inView()) return;
    if (listening || touching() || dragOn || Date.now() < moveUntil || document.querySelector('.shop-item.swiped, .shop-ghost')) laterDraw = setTimeout(refresh, 300);
    else redrawNow();
  }
  // Hoort het scherm na load() bij een ander (of opnieuw geladen) lijstje, dan meteen opnieuw tekenen: tikken op de oude regels raakt anders weg
  async function reload() { const was = list; await load(); if (list !== was) redrawNow(); else refresh(); }
  Samen.onChange = async other => { if (other) await reload(); else refresh(); };
  // Weggehaald of gestopt. De back-up gaat steeds om hele lijstjes en de laatste wint. Daarom eerst kijken of een ander toestel van jou
  // er al een eigen lijstje van maakte (kept), en dat nooit overschrijven: wat hier nog niet was verstuurd, krijgt dan een eigen lijstje.
  Samen.onGone = async (l, { all, dev, unsent, still }) => {   // l is de lijst zelf, geen kopie: tijdens het wachten kan er nog iets bij komen
    const n = nameOf(l);
    if (all) {
      if (!await Sync.syncFresh() || !still()) return false;
      await loadAll();
      if (!still()) return false;
      if (!lists[0].kept?.includes(keptKey(l))) { await keepOwn(l); toast(tt('Je doet niet meer mee met {l}. De boodschappen staan nu op een eigen lijstje.', { l: n })); return true; }
    }
    const mine = new Set(unsent()), items = dup(l.items), id = `${ID}-s${l.id.slice(Samen.PRE.length)}-${dev}`;
    const own = { id, type: 'shoplist', createdAt: Date.now(), name: tt('{l} (van dit toestel)', { l: n }).slice(0, 60), emoji: l.emoji, color: l.color, sources: [], items: [] };
    Samen.late.set(l.id, { own, items });
    if (mine.size) {
      await DB.put({ ...own, items: items.filter(i => mine.has(i.id)) });
      if (curId() === l.id) setCur(id);
      toast(tt('Je doet niet meer mee met {l}. Wat hier nog niet was verstuurd, staat op een eigen lijstje.', { l: n }));
    }
    return true;
  };
  // Wat je nog deed terwijl de lijst een eigen lijstje werd: ook daarop zetten. own: het eigen lijstje, items: wat er toen op stond.
  let lateBusy = Promise.resolve();
  Samen.onLate = l => (lateBusy = lateBusy.catch(() => {}).then(async () => {
    const t = Samen.late.get(l.id); if (!t) return;
    const was = new Map(t.items.map(i => [i.id, JSON.stringify(i)])), items = dup(l.items), has = new Set(items.map(i => i.id));
    const changed = items.filter(i => was.get(i.id) !== JSON.stringify(i)), gone = new Set(t.items.map(i => i.id).filter(id => !has.has(id)));
    if (!changed.length && !gone.size) return;
    t.items = items;
    const there = await DB.get(t.own.id), rec = there || { ...t.own, items: [] };
    if (Samen.late.get(l.id) !== t) return;   // intussen uitgelogd
    for (const i of changed) { const k = rec.items.findIndex(x => x.id === i.id); if (k >= 0) rec.items[k] = i; else if (!was.has(i.id)) rec.items.push(i); }
    rec.items = rec.items.filter(i => !gone.has(i.id));
    if (there || rec.items.length) { await DB.put(rec); if (curId() === l.id) setCur(rec.id); }
    await reload();
  }));

  // Dit lijstje gaan delen: de boodschappen verhuizen naar de gedeelde lijst
  async function startSamen() {
    if (list.samen) return list;   // op de achtergrond al afgemaakt terwijl het venster nog open stond
    const id = list.id;   // het lijstje van de tik, ook als je tijdens het wachten een ander lijstje opent
    if (!await Sync.syncFresh()) throw new Error(tt('Geen verbinding met de server.'));   // eerst gelijk met je andere toestellen
    await reload();
    const l = lists.find(x => x.id === id);
    if (l && hidden(l)) return main();   // op een ander toestel al gedeeld
    if (!l) throw new Error(tt('Dit lijstje is er niet meer.'));
    if (l.items.some(i => i.refs?.length)) throw new Error(tt('Op dit lijstje staan boodschappen uit je Paklijst. Die kunnen niet op een gedeelde lijst.'));
    if (l.items.length > 500) throw new Error(tt('Er passen hooguit 500 boodschappen op een gedeelde lijst'));
    const look = { name: nameOf(l), emoji: emojiOf_(l), color: colorKey(l) };
    if (!l.sid) { l.sid = Samen.newId(); await DB.put(l); }
    const sid = l.sid;
    await Samen.open(sid, look);
    await finishSamen(id);
    await reload();
    await Samen.sync();
    return lists.find(x => x.id === Samen.PRE + sid);
  }
  // De boodschappen naar de gedeelde lijst, en dan pas het gewone lijstje weg
  let finishing = null;
  function finishSamen(id) {
    const p = finishing = (finishing || Promise.resolve()).catch(() => {}).then(() => moveToSamen(id));
    p.catch(() => {}).then(() => { if (finishing === p) finishing = null; });
    return p;
  }
  async function moveToSamen(id) {
    await loadAll();   // opnieuw: intussen kan er iets bij zijn gekomen
    const l = lists.find(x => x.id === id);
    if (!l?.sid) return;   // al gebeurd
    const look = { name: nameOf(l), emoji: emojiOf_(l), color: colorKey(l) }, live = await Samen.adopt(l, look);
    const now = await DB.get(id);   // intussen nog iets bij gekomen? Dat gaat ook mee
    if (now?.items?.some(i => !l.items.some(x => x.id === i.id))) await Samen.adopt({ ...now, sid: l.sid }, look);
    if (id === ID) { ['name', 'emoji', 'color', 'card', 'sources', 'sid'].forEach(k => { delete l[k]; }); l.items = []; l.main = live.id; await DB.put(l); }
    else await DB.remove(id);
    lists = lists.filter(x => x.id !== id || id === ID); if (!lists.includes(live)) lists.push(live);
    if (curId() === id) setCur(live.id);
  }
  // Per keer dat je meedoet een andere sleutel (createdAt is hier het moment van meedoen): na opnieuw meedoen en stoppen is het een nieuw lijstje
  const keptKey = l => `${l.id.slice(Samen.PRE.length)}-${Number(l.createdAt || 0).toString(36)}`;
  // Stoppen: wat erop staat blijft van jou, als eigen lijstje
  async function keepOwn(l) {
    await loadAll();
    const h = lists[0], was = h.main === l.id, cur = curId();
    const own = { name: l.name, emoji: l.emoji, color: l.color, card: l.card, items: dup(l.items), sources: dup(l.sources || []) };
    let id = ID;
    const key = keptKey(l);
    const later = to => Samen.late.set(l.id, { own: { id: to, type: 'shoplist', createdAt: Date.now(), name: own.name, emoji: own.emoji, color: own.color, sources: [] }, items: dup(own.items) });
    if (h.kept?.includes(key)) { later(`${ID}-s${key}`); return; }   // al gedaan (de app ging dicht net voor het opruimen)
    h.kept = [...(h.kept || []), key].slice(-30);   // je andere toestellen zien hieraan dat dit al gebeurd is
    if (was) delete h.main;
    if (was && !h.items.length) Object.assign(h, own);
    else { id = `${ID}-s${key}`; await DB.put({ id, type: 'shoplist', createdAt: l.createdAt || Date.now(), ...own }); }
    later(id);
    await DB.put(h);
    if (cur === l.id) { try { if (id === ID) localStorage.removeItem(CUR); else localStorage.setItem(CUR, id); } catch { /* geen opslag */ } }
  }
  // Net meegedaan met een lijst via een uitnodiging: die openen. Was je eigen lijstje leeg, dan wordt dit het standaardlijstje.
  async function joined(listId) {
    const id = Samen.PRE + listId;
    await Samen.sync(); await load();
    if (!lists.some(l => l.id === id)) { await Samen.sync(); await load(); }
    const l = lists.find(x => x.id === id);
    if (!l) return null;
    if (mainId() === ID && !lists[0].items.length) { lists[0].main = id; await DB.put(lists[0]); }
    await switchTo(id);
    return l;
  }

  function openSamenSheet() {
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Samen gebruiken')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div><div id="samenBox"></div>`, tt('Samen gebruiken'));
    const box = s.$('#samenBox');
    addEventListener('hashchange', s.close, { once: true });
    const fail = e => { const m = box.querySelector('[data-err]'); if (m) { m.hidden = false; m.textContent = shareErr(e); } box.querySelectorAll('button').forEach(b => { b.disabled = false; }); };
    const invite = l => { if (!l || !box.isConnected) return; s.close(); openInviteSheet({ id: l.id.slice(Samen.PRE.length), name: nameOf(l) }); };
    const draw = () => {
      if (!list.samen) {
        box.innerHTML = `<p class="acc-sheet-text">${tt('Gebruik {l} samen met een huisgenoot. Wat de een toevoegt of afvinkt, ziet de ander meestal binnen een kwart minuut.', { l: `<b>${esc(nameOf(list))}</b>` })}</p>
          <p class="acc-sheet-text">${tt('De ander heeft ook een gratis account nodig. Je klantkaarten en je andere lijstjes blijven van jou alleen.')}</p>
          <p class="sync-msg" data-err hidden></p><button class="btn" id="samenStart">${ICONS.people} ${tt('Uitnodiging maken')}</button>
          <p class="small-note">${tt('Dit is een proef. Gaat er iets mis, laat het dan weten.')}</p>`;
        box.querySelector('#samenStart').onclick = async e => { e.currentTarget.disabled = true; try { invite(await startSamen()); } catch (err) { fail(err); } };
        return;
      }
      const owner = list.owner === meId(), me = meId();
      box.innerHTML = `<ul class="people my-people">${(list.members || []).map(m => `<li>${avatarHtml(m.name)}<b>${esc(m.name)}<small>${[m.id === me ? tt('jij') : '', m.id === list.owner && list.id !== Plannen.list() ? tt('maker van de lijst') : ''].filter(Boolean).join(' · ')}</small></b>${owner && m.id !== me && list.id !== Plannen.list() ? `<button type="button" class="link danger" data-kick="${m.id}">${tt('Weghalen')}</button>` : ''}</li>`).join('')}</ul>
        <p class="sync-msg" data-err hidden></p>
        ${list.id === Plannen.list() ? `<p class="small-note">${tt('Deze lijst hoort bij {t}. Wie er meedoen en stoppen regel je bij Samen plannen.', { t: esc(Plannen.nameOf(Omgeving.env)) })}</p><button class="btn" id="samenPlan">${ICONS.people} ${tt('Samen plannen')}</button>` : `${owner ? `<button class="btn" id="samenInvite">${ICONS.people} ${tt('Iemand uitnodigen')}</button>` : `<p class="small-note">${tt('Alleen de maker van de lijst kan mensen uitnodigen.')}</p>`}
        <button class="btn ghost" id="samenStop">${tt('Stoppen met samen gebruiken')}</button>`}`;
      const plan = box.querySelector('#samenPlan');
      if (plan) { plan.onclick = () => { s.close(); Plannen.openEnv(); }; return; }
      const inv = box.querySelector('#samenInvite');
      if (inv) inv.onclick = () => invite(list);
      box.querySelectorAll('[data-kick]').forEach(b => b.onclick = async () => {
        const m = list.members.find(x => x.id === +b.dataset.kick);
        if (!m || !confirm(tt('{n} weghalen? {n} houdt een eigen kopie van de lijst, maar ziet niet meer wat er verandert.', { n: m.name }))) return;
        b.disabled = true;
        try { await Samen.kick(list, m.id); draw(); } catch (err) { fail(err); }
      });
      box.querySelector('#samenStop').onclick = async e => {
        const l = list, n = nameOf(l);
        if (!confirm(others(l).length ? tt('Stoppen met {l}? Wat er nog op staat, wordt een eigen lijstje. De anderen gebruiken de lijst gewoon verder.', { l: n }) : tt('Stoppen met {l}? Wat er op staat, wordt weer een gewoon lijstje.', { l: n }))) return;
        e.currentTarget.disabled = true;
        try { await Samen.leave(l, keepOwn); await reload(); s.close(); toast(tt('{l} is weer een eigen lijstje', { l: n })); } catch (err) { fail(err); }
      };
    };
    draw();
  }

  // Bij het verwijderen van een connectie: wat gebruiken jullie nog samen? De lijst van samen plannen hoort bij het plannen.
  const planWith = userId => !!Omgeving.env?.members.some(m => m.id === userId && !m.asked);
  const listsWith = userId => lists.filter(l => l.samen && l.id !== Plannen.list() && l.members.some(m => m.id === userId));
  async function together(userId) {
    await Promise.all([Samen.sync(), Omgeving.sync()]).catch(() => {});   // lukt dat niet, dan telt wat dit toestel weet
    await loadAll();
    const env = planWith(userId) ? Omgeving.env : null;
    return { plan: env && { mine: Plannen.mayKick(env, userId), off: Omgeving.off, name: Plannen.nameOf(env) }, lists: listsWith(userId).map(l => ({ name: nameOf(l), mine: l.owner === meId() })) };
  }
  // Ook stoppen: ben jij de maker, dan gaat de ander eruit, anders jij. Ieder houdt een eigen kopie. Eerst moet alles verstuurd zijn.
  // Gaat er iets mis, dan stopt het hier; opnieuw proberen gaat verder met wat er nog over is.
  async function stopWith(userId) {
    await loadAll();
    for (const l of listsWith(userId)) {
      if (l.owner !== meId()) { await Samen.leave(l, keepOwn); await reload(); continue; }
      await Samen.sync(); if (Samen.waiting(l.id)) await Samen.sync();
      if (Samen.waiting(l.id)) throw new Error(tt('Nog niet alles is verstuurd. Probeer het zo opnieuw.'));
      await Samen.kick(l, userId);
    }
    if (planWith(userId)) {
      if (Omgeving.off) throw new Error(tt('Samen plannen staat even uit. Probeer het later opnieuw.'));
      if (!Plannen.mayKick(Omgeving.env, userId)) await Omgeving.leave();
      else { if (!await Omgeving.flush()) throw new Error(tt('Nog niet alles is verstuurd. Probeer het zo opnieuw.')); await Omgeving.kick(userId); }
      await Samen.sync();
    }
    await reload();
  }

  return { joined, together, stopWith, load, render, addFromRecipe, applyLinked, updateBadge, parse, isHeading, forms, ID, aisleOrder, ROUTE_DEFAULT, listsInfo, pickerHtml, bindPicker, switchTo, createList, renameList, makeDefault, deleteList };
})();
