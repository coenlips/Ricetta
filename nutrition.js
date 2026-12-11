/* Voedingswaarde per portie, berekend met de Nederlandse voedingsmiddelentabel (NEVO, RIVM).
   De tabel staat als data/nevo.json in de app en wordt pas geladen als je het aanzet (Instellingen → Boodschappen & koken).
   Formaat: { v: 'bronvermelding', f: [[code, naam, engelse naam, kcal, eiwit, koolhydraten, suikers, vet, verz. vet, vezels, zout], …] }, alles per 100 g.
   Per recept onthoudt r.nutri je eigen koppelingen: { 'genormaliseerde naam': code } (0 = niet meetellen). */
const Nutri = (() => {
  const K = { kcal: 3, prot: 4, cho: 5, sugar: 6, fat: 7, sat: 8, fib: 9, salt: 10 };
  let loading = null, data = null, byCode = null;

  const on = () => AppSettings.data.nutrition === true;
  async function set(v) { AppSettings.data.nutrition = !!v; await AppSettings.save(); }

  function load() {
    if (!loading) loading = fetch('data/nevo.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
      if (!d || !Array.isArray(d.f)) { loading = null; return null; }
      data = d; byCode = new Map(d.f.map(f => [f[0], f]));
      for (const f of d.f) f.toks = toks(f[1]);
      return d;
    });
    return loading;
  }

  /* ---------- Tekst netjes maken ---------- */
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Woorden die iets zeggen over snijden of bereiden, niet over wat het is
  const NOISE = new Set(('fijngesneden fijngehakt gesnipperd gesneden gehakte geraspt geraspte grof grove fijn fijne in blokjes blokje reepjes ringen ringetjes plakjes stukjes partjes ' +
    'vers verse gedroogd gedroogde naar smaak eventueel evt ongeveer ca circa of en met zonder van de het een voor extra liefst bijv bijvoorbeeld klein kleine groot grote middelgroot middelgrote ' +
    'flinke flink half halve heel hele schoongemaakt geschild geschilde gewassen uitgelekt uitgelekte afgespoeld kamertemperatuur zacht zachte koud koude warm warme gesmolten ' +
    'chopped finely diced sliced minced fresh dried large small medium to taste optional about').split(' '));
  const PLURAL = { uien: 'ui', eieren: 'ei', tenen: 'teen', bladeren: 'blad', kippen: 'kip', erwten: 'erwt', bonen: 'boon', tomaten: 'tomaat', aardappelen: 'aardappel', aardappels: 'aardappel', noten: 'noot', druiven: 'druif', olijven: 'olijf', sjalotten: 'sjalot' };
  const stem = w => PLURAL[w] || w.replace(/'s$/, '').replace(/(en|s)$/, m => w.length > 4 ? '' : m);
  function toks(s) {
    return plain(s).replace(/\([^)]*\)/g, ' ').replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(w => w.length > 1 && !NOISE.has(w)).map(stem);
  }
  const keyOf = name => toks(name).join(' ');

  /* ---------- Hoeveelheid en gewicht ---------- */
  // Gewicht van één stuk, in gram (schatting)
  const PIECE = [
    [/knoflook|teen|tenen/, 5], [/sjalot/, 30], [/lente-?ui|bosui/, 15], [/\bui|uien|onion/, 100], [/winterpeen|wortel|peen|carrot/, 80], [/bleekselderij|selderij|celery/, 40],
    [/\beieren|\bei\b|\begg/, 55], [/kerstomaat|cherrytomaat/, 15], [/tomaat|tomaten|tomato/, 100], [/paprika|pepper/, 150], [/rode peper|chili|chilli/, 10],
    [/courgette|zucchini/, 250], [/aubergine/, 300], [/komkommer|cucumber/, 350], [/prei|leek/, 200], [/aardappel|potato/, 100], [/zoete aardappel/, 250],
    [/citroen|lemon/, 100], [/limoen|lime/, 60], [/sinaasappel|orange/, 180], [/appel|apple/, 150], [/peer|pear/, 170], [/banaan|banana/, 120], [/avocado/, 150],
    [/champignon|mushroom/, 15], [/bouillonblok|stock cube/, 10], [/laurier|bay leaf/, 0.2], [/kipfilet|chicken breast/, 150], [/broccoli/, 400], [/bloemkool|cauliflower/, 600],
    [/venkel|fennel/, 250], [/mozzarella/, 125], [/pita|wrap|tortilla/, 60], [/stokbrood|baguette/, 250], [/broodje|bolletje|roll/, 60], [/boterham|snee|sneetje/, 35],
  ];
  // Dichtheid (gram per ml) voor lepels, kopjes en liters
  const DENS = [[/olie|oil/, 0.92], [/bloem|meel|flour|bakpoeder|cacao/, 0.55], [/suiker|sugar/, 0.85], [/honing|honey|stroop|syrup/, 1.4], [/boter|butter/, 0.95], [/rijst|rice/, 0.8], [/zout|salt/, 1.2]];
  const UNIT = [
    [/^(kg|kilo|kilogram)$/, 1000, 'g'], [/^(g|gr|gram|grams|grammen)$/, 1, 'g'], [/^mg$/, 0.001, 'g'],
    [/^(l|liter|liters|litre)$/, 1000, 'ml'], [/^dl$/, 100, 'ml'], [/^cl$/, 10, 'ml'], [/^(ml|milliliter)$/, 1, 'ml'],
    [/^(el|eetlepels?|eetl|tbsp|tablespoons?)$/, 15, 'ml'], [/^(tl|theelepels?|theel|tsp|teaspoons?)$/, 5, 'ml'], [/^(kl|koffielepels?)$/, 3, 'ml'],
    [/^(kopje|kopjes|kop)$/, 150, 'ml'], [/^(cups?)$/, 240, 'ml'], [/^(scheut|scheutje)$/, 15, 'ml'],
    [/^(snuf|snufje|mespunt|mespuntje|pinch)$/, 0.5, 'g'], [/^(oz|ounce|ounces)$/, 28.35, 'g'], [/^(lb|lbs|pound|pounds)$/, 453.6, 'g'],
    [/^(handje|handjevol|handvol|handful)$/, 30, 'g'], [/^(takje|takjes|sprig)$/, 2, 'g'], [/^(blaadje|blaadjes|blad|bladeren)$/, 0.5, 'g'],
    [/^(plak|plakken|plakje|plakjes|slice|slices)$/, 20, 'g'], [/^(blik|blikken|can|cans|tin)$/, 400, 'g'], [/^(blikje|blikjes)$/, 150, 'g'],
    [/^(bos|bosje|bunch)$/, 30, 'g'], [/^(teen|tenen|teentje|teentjes|cloves?)$/, 5, 'g'], [/^(stuks?|st)$/, 0, 'piece'],
  ];
  const lookup = (list, name) => (list.find(([re]) => re.test(name)) || [])[1];

  // '2 tenen knoflook' → { name: 'knoflook', grams: 10, guess: true }
  function parse(line) {
    let s = String(line).trim(), grams = null, guess = false;
    const inner = s.match(/\((\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml|kg)\)/i);   // '1 blik (400 g) tomaten'
    const m = s.match(QTY_RE);
    let qty = m ? parseNum(m[1]) : NaN;
    const word = !m && s.match(/^(een|één|1\s*\/\s*2|halve|half|a|an|one|half a)\s+/i);   // 'een ui', 'halve citroen'
    if (word) { qty = /hal|half/i.test(word[1]) ? 0.5 : 1; s = s.slice(word[0].length).trim(); }
    if (m && m[2]) { const b = parseNum(m[2]); if (!isNaN(b)) qty = (qty + b) / 2; }
    if (m) s = s.slice(m[0].length).trim();
    let unit = null;
    const w = s.match(/^([a-zA-Z.]+)\b\.?\s*/);
    if (w) { const u = UNIT.find(([re]) => re.test(w[1].toLowerCase().replace(/\.$/, ''))); if (u) { unit = u; s = s.slice(w[0].length); if (isNaN(qty)) qty = 1; } }
    s = s.replace(/^(van|of)\s+/i, '');
    const name = s.replace(/\([^)]*\)/g, '').replace(/,.*$/, '').trim() || s;
    if (inner) {
      const n = parseFloat(inner[1].replace(',', '.')) * (/kg/i.test(inner[2]) ? 1000 : 1);
      grams = n * (isNaN(qty) ? 1 : qty);
    } else if (!isNaN(qty)) {
      if (!unit || unit[2] === 'piece') { const p = lookup(PIECE, plain(name)); if (p != null) { grams = qty * p; guess = true; } }
      else if (unit[2] === 'g') { grams = qty * unit[1]; guess = /snuf|handje|takje|blaadje|plak|blik|bos|teen/.test(unit[0].source); }
      else { const d = lookup(DENS, plain(name)); grams = qty * unit[1] * (d || 1); guess = !!d || /scheut|kopje/.test(unit[0].source); }
    }
    return { name, grams, guess };
  }

  /* ---------- Opzoeken in de tabel ---------- */
  // Eigen woorden die in de tabel anders heten (wordt aangevuld zodra de echte tabel er is)
  const SYN = { winterpeen: 'wortel', peen: 'wortel', pancetta: 'spek', spekblokje: 'spek', bleekselderij: 'selderij', gehakt: 'gehakt', parmezaan: 'parmezaanse', parmigiano: 'parmezaanse' };
  const RAW = /\b(rauw|onbereid|ongekookt|droog)\b/, COOKED = /\b(bereid|gekookt|gebakken|gestoofd|gegrild|gefrituurd|ingeblikt)\b/;
  function score(it, f) {
    let s = 0;
    for (const t of it) {
      if (f.toks.includes(t)) s += 3;
      else if (f.toks.some(x => x.length > 3 && (x.startsWith(t) || t.startsWith(x) || t.endsWith(x) || x.endsWith(t)))) s += 2;
      else if (f.toks.some(x => x.length > 4 && (t.includes(x) || x.includes(t)))) s += 1;
    }
    if (!s) return 0;
    if (f.toks[0] && it.some(t => t === f.toks[0] || t.endsWith(f.toks[0]) || f.toks[0].startsWith(t))) s += 1.5;  // hoofdwoord van het product
    const p = plain(f[1]);
    if (RAW.test(p)) s += 0.6; else if (COOKED.test(p)) s -= 0.6;
    return s - f.toks.length * 0.25;
  }
  function search(text, n = 1) {
    if (!data) return [];
    const it = toks(text).map(t => SYN[t] || t);
    if (!it.length) return [];
    return data.f.map(f => [score(it, f), f]).filter(x => x[0] > 1.5).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- Rekenen ---------- */
  const SKIP_HEAD = /benodigd|materiaal|keukengerei|equipment|tools|serveren met|garnering/i;
  const NEGLIGIBLE = /^(peper|zout|peper en zout|zout en peper|water|ijsblokjes|salt|pepper|salt and pepper)\b/i;
  function compute(r) {
    const items = [];
    let skipping = false;
    for (const l of lines(r.ingredients)) {
      if (l.startsWith('#')) { skipping = SKIP_HEAD.test(l); continue; }
      if (skipping) continue;
      const p = parse(l), key = keyOf(p.name);
      if (!key) continue;
      const own = r.nutri && Object.prototype.hasOwnProperty.call(r.nutri, key) ? r.nutri[key] : undefined;
      if (own === 0) { items.push({ line: l, key, skip: true }); continue; }
      if (p.grams == null && NEGLIGIBLE.test(p.name)) { items.push({ line: l, key, skip: true, auto: true }); continue; }
      const food = own != null ? byCode.get(own) : search(p.name)[0];
      items.push({ line: l, key, food: food || null, grams: p.grams, guess: p.guess, own: own != null });
    }
    const tot = Object.fromEntries(Object.keys(K).map(k => [k, 0]));
    for (const it of items) if (it.food && it.grams != null) for (const k in K) tot[k] += (+it.food[K[k]] || 0) * it.grams / 100;
    const counted = items.filter(i => !i.skip), ok = counted.filter(i => i.food && i.grams != null);
    const n = Math.max(1, +r.servings || 1);
    const per = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, v / n]));
    return { items, tot, per, n, ok: ok.length, of: counted.length };
  }

  /* ---------- Weergave ---------- */
  const g = v => v >= 10 ? Math.round(v) + ' g' : (Math.round(v * 10) / 10).toString().replace('.', I18N.lang === 'en' ? '.' : ',') + ' g';
  const nameOf = f => I18N.lang === 'en' && f[2] ? f[2] : f[1];
  const source = () => data?.v || 'NEVO-online, RIVM';

  function blockHtml(c) {
    if (!c.ok) return `<div class="nv nv-empty"><p>${tt('Geen voedingswaarde te berekenen: Ricetta herkent de ingrediënten of hoeveelheden niet.')}</p><div class="nv-foot"><span>${tt('NEVO, RIVM')}</span><button type="button" class="link" data-nv-more>${tt('Bekijk')} ›</button></div></div>`;
    const p = c.per, e = p.prot * 4 + p.cho * 4 + p.fat * 9 || 1;
    return `<div class="nv">
      <div class="nv-h"><h4>${tt('Voedingswaarde')}</h4><span>${tt('per portie · 1 van {n}', { n: c.n })}</span></div>
      <div class="nv-big"><div><b>${Math.round(p.kcal)}</b><small>kcal</small></div><div><b>${g(p.prot)}</b><small>${tt('eiwit')}</small></div><div><b>${g(p.cho)}</b><small>${tt('koolhydraten')}</small></div><div><b>${g(p.fat)}</b><small>${tt('vet')}</small></div></div>
      <div class="nv-bar" aria-hidden="true"><i style="width:${p.prot * 400 / e}%"></i><i style="width:${p.cho * 400 / e}%"></i><i style="width:${p.fat * 900 / e}%"></i></div>
      <div class="nv-small"><span>${tt('waarvan suikers')} <b>${g(p.sugar)}</b></span><span>${tt('zout')} <b>${g(p.salt)}</b></span></div>
      <div class="nv-foot"><span>${tt('{a} van {b} ingrediënten', { a: c.ok, b: c.of })} · NEVO, RIVM</span><button type="button" class="link" data-nv-more>${tt('Bekijk')} ›</button></div>
    </div>`;
  }

  function itemHtml(it) {
    let sub, kcal = '';
    if (it.skip) sub = it.auto ? tt('Telt niet mee (naar smaak)') : tt('Telt niet mee');
    else if (!it.food) sub = tt('Niet gevonden: tik om te kiezen');
    else if (it.grams == null) sub = `${esc(nameOf(it.food))} · ${tt('hoeveelheid onbekend')}`;
    else { sub = `${esc(nameOf(it.food))} · ${Math.round(it.grams)} g${it.guess ? ` · <span class="nv-guess">${tt('geschat')}</span>` : ''}`; kcal = Math.round(it.food[K.kcal] * it.grams / 100) + ' kcal'; }
    const miss = !it.skip && (!it.food || it.grams == null);
    return `<button type="button" class="nv-li${miss ? ' miss' : ''}${it.skip ? ' skip' : ''}" data-nv-key="${esc(it.key)}"><span>${esc(it.line)}</span><em>${sub}</em><b>${kcal || '–'}</b></button>`;
  }

  async function saveOwn(r, key, code) {
    const fresh = (await DB.get(r.id)) || r;
    fresh.nutri = { ...(fresh.nutri || {}) };
    if (code === undefined) delete fresh.nutri[key]; else fresh.nutri[key] = code;
    if (!Object.keys(fresh.nutri).length) delete fresh.nutri;
    fresh.updatedAt = Date.now();
    await DB.put(fresh); await loadRecipes();
    r.nutri = fresh.nutri;
  }

  function openDetail(r, onChange) {
    const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Voedingswaarde')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div><div id="nvBody"></div>`, tt('Voedingswaarde'));
    const list = () => {
      const c = compute(r);
      s.$('#nvBody').innerHTML = `<p class="acc-sheet-text">${tt('Ricetta zoekt elk ingrediënt op in de Nederlandse voedingsmiddelentabel. Klopt een koppeling niet, tik er dan op en kies een ander product; dat onthoudt Ricetta voor dit recept.')}</p>
        ${c.items.map(itemHtml).join('')}
        <p class="acc-sheet-text nv-note">${c.ok ? tt('Totaal {k} kcal, voor {n} porties.', { k: Math.round(c.tot.kcal).toLocaleString(I18N.lang === 'en' ? 'en' : 'nl'), n: c.n }) + ' ' : ''}${tt('Bron: {s}. Een schatting, geen medisch advies.', { s: esc(source()) })}</p>`;
      s.el.querySelectorAll('[data-nv-key]').forEach(b => b.onclick = () => pick(c.items.find(i => i.key === b.dataset.nvKey)));
    };
    const pick = it => {
      s.$('#nvBody').innerHTML = `<p class="nv-pick-line">${esc(it.line)}</p>
        <input type="search" class="nv-q" id="nvQ" value="${esc(it.food ? nameOf(it.food) : parse(it.line).name)}" placeholder="${tt('Zoek een product')}" autocomplete="off">
        <div id="nvRes"></div>
        <div class="nv-pick-acts"><button type="button" class="btn ghost" id="nvSkip">${tt('Niet meetellen')}</button>${it.own || (it.skip && !it.auto) ? `<button type="button" class="btn ghost" id="nvAuto">${tt('Automatisch kiezen')}</button>` : ''}<button type="button" class="link" id="nvBack">${tt('Terug')}</button></div>`;
      const q = s.$('#nvQ'), res = s.$('#nvRes');
      const show = () => {
        const found = search(q.value, 25);
        res.innerHTML = found.length ? found.map(f => `<button type="button" class="nv-res${it.food && it.food[0] === f[0] ? ' on' : ''}" data-code="${esc(f[0])}"><span>${esc(nameOf(f))}</span><small>${Math.round(f[K.kcal])} kcal / 100 g</small></button>`).join('')
          : `<p class="acc-sheet-text">${tt('Niets gevonden. Probeer een ander woord.')}</p>`;
        res.querySelectorAll('[data-code]').forEach(b => b.onclick = async () => { await saveOwn(r, it.key, byCode.get(b.dataset.code)?.[0] ?? b.dataset.code); list(); onChange?.(); });
      };
      q.oninput = show; show();
      s.$('#nvSkip').onclick = async () => { await saveOwn(r, it.key, 0); list(); onChange?.(); };
      if (s.$('#nvAuto')) s.$('#nvAuto').onclick = async () => { await saveOwn(r, it.key, undefined); list(); onChange?.(); };
      s.$('#nvBack').onclick = list;
    };
    list();
  }

  // Blok op de receptpagina vullen (alleen als het aanstaat en de tabel er is)
  async function mount(el, r) {
    if (!el || !on()) return;
    const d = await load();
    if (!d || !el.isConnected) { el.remove(); return; }
    const draw = () => {
      el.innerHTML = blockHtml(compute(r));
      el.querySelector('[data-nv-more]').onclick = () => openDetail(r, draw);
    };
    draw();
  }

  return { on, set, load, parse, search, compute, mount, keyOf };
})();
