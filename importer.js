'use strict';

// Recepten toevoegen via de plusknop: van een website (via de eigen server, die de
// pagina ophaalt) of door tekst te plakken, of handmatig. Een geïmporteerd recept
// opent eerst in het bewerkscherm, zodat je het kunt nakijken voordat je bewaart.
const Importer = (() => {

  /* ---------- Tekst opschonen ---------- */

  const decoder = document.createElement('textarea');
  function clean(v) {
    if (v == null) return '';
    let s = String(v);
    // HTML-tags weg (sommige sites zetten <p> in de tekst), entiteiten omzetten
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|div)>/gi, '\n').replace(/<[^>]+>/g, ' ');
    decoder.innerHTML = s;
    return decoder.value.replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }
  const oneLine = v => clean(v).replace(/\n+/g, ' ');
  const capital = s => s ? s[0].toLocaleUpperCase('nl') + s.slice(1) : s;
  const list = v => v == null ? [] : Array.isArray(v) ? v : [v];

  // ISO 8601-duur (PT1H30M) naar minuten
  function minutes(v) {
    const m = String(v || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i);
    if (!m) return 0;
    return Math.round((+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0));
  }

  /* ---------- Recept uit de pagina halen (schema.org Recipe) ---------- */

  function findRecipe(blocks) {
    const out = [];
    const walk = o => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== 'object') return;
      if (list(o['@type']).some(t => String(t).toLowerCase() === 'recipe')) out.push(o);
      Object.values(o).forEach(v => { if (v && typeof v === 'object') walk(v); });
    };
    for (const b of blocks) {
      try { walk(JSON.parse(b)); } catch {
        // sommige sites zetten ongeldige tekens in de JSON; nog één poging na opschonen
        try { walk(JSON.parse(b.replace(/[\u0000-\u001f]+/g, ' '))); } catch { /* overslaan */ }
      }
    }
    return out[0] || null;
  }

  function firstImage(v) {
    for (const x of list(v)) {
      if (typeof x === 'string' && x) return x;
      if (x && typeof x === 'object' && (x.url || x.contentUrl)) return x.url || x.contentUrl;
    }
    return '';
  }

  function steps(v) {
    const lines = [];
    const add = x => {
      if (x == null) return;
      if (typeof x === 'string') { clean(x).split('\n').filter(Boolean).forEach(l => lines.push(l)); return; }
      if (Array.isArray(x)) return x.forEach(add);
      const type = list(x['@type']).map(String).join(' ');
      if (/HowToSection/i.test(type)) {
        if (x.name) lines.push('# ' + oneLine(x.name));
        return add(x.itemListElement);
      }
      if (/ItemList/i.test(type) && x.itemListElement) return add(x.itemListElement);
      const t = x.text || x.name || x.description;
      if (t) add(String(t));
    };
    add(v);
    // stapnummers die sommige sites zelf al in de tekst zetten weghalen
    return lines.map(l => l.startsWith('#') ? l : l.replace(/^(stap\s*)?\d+[.):]\s+/i, '')).filter(Boolean);
  }

  function fromRecipe(r, page) {
    const yieldText = list(r.recipeYield).map(String).join(' ');
    const servings = parseInt((yieldText.match(/\d+/) || [])[0], 10) || 0;
    let prep = minutes(r.prepTime), cook = minutes(r.cookTime);
    const total = minutes(r.totalTime);
    if (!prep && !cook && total) prep = total;
    let cats = list(r.recipeCategory).flatMap(c => String(c).split(',')).map(c => capital(oneLine(c))).filter(Boolean);
    // Gang herkennen (hoofdgerecht, dessert…) uit categorie en trefwoorden, en uit de categorieën halen
    const COURSE_WORDS = { voorgerechten: 'Voorgerecht', starter: 'Voorgerecht', tussengerechten: 'Tussengerecht',
      hoofdgerechten: 'Hoofdgerecht', 'main course': 'Hoofdgerecht', nagerechten: 'Nagerecht', dessert: 'Nagerecht',
      desserts: 'Nagerecht', breakfast: 'Ontbijt', lunchgerecht: 'Lunch', brunch: 'Ontbijt' };
    // eigen gangen uit de instellingen, plus een paar synoniemen
    const courseOf = w => {
      const t = String(w).trim().toLowerCase();
      const name = courseList().find(c => c.toLowerCase() === t) || COURSE_WORDS[t];
      return name && courseList().includes(name) ? name : null;
    };
    const kw = list(r.keywords).flatMap(k => String(k).split(','));
    const courses = [...new Set([...cats, ...kw].map(courseOf).filter(Boolean))];
    cats = cats.filter(c => !courseOf(c));
    const tags = list(r.keywords).flatMap(k => String(k).split(',')).map(k => oneLine(k).toLowerCase()).filter(Boolean).slice(0, 8);
    // Vegetarisch/vegan: van de site zelf (suitableForDiet), of uit categorieën/trefwoorden
    const dietList = list(r.suitableForDiet).map(String).join(' ');
    const fromWords = dietFromWords({ categories: cats, tags });
    const diet = /VeganDiet/i.test(dietList) ? 'vegan' : /VegetarianDiet/i.test(dietList) ? 'vegetarisch' : (fromWords ? fromWords.diet : '');
    if (fromWords) cats = fromWords.categories;
    return {
      title: capital(oneLine(r.name) || oneLine(page.og['og:title']) || page.title),
      description: oneLine(r.description || page.og['og:description'] || ''),
      categories: [...new Set(cats)],
      courses,
      tags,
      diet,
      servings: servings || 4,
      prepTime: prep || '',
      cookTime: cook || '',
      ingredients: list(r.recipeIngredient || r.ingredients).map(oneLine).filter(Boolean).join('\n'),
      steps: steps(r.recipeInstructions).join('\n'),
      imageUrl: firstImage(r.image) || page.og['og:image'] || '',
    };
  }

  /* ---------- Geplakte tekst ---------- */

  const ING = /^(ingredi[eë]nt(en|s)?|benodigdheden|wat heb je nodig|you will need|what you need)\b[:\s]*(\S{1,4})?\s*$/i;
  // Kopjes mogen een kort 'staartje' hebben: op een screenshot staat er vaak een icoontje naast (bijv. ··· of ⌄),
  // dat als een paar losse tekens wordt gelezen
  const STEP = /^(bereiding(swijze)?|werkwijze|instructies|zo maak je het|aan de slag|stappen|method|instructions|directions|preparation|steps|how to make it)\b[:\s]*(\S{1,4})?\s*$/i;
  // Losse regels van een webpagina die niets met het recept te maken hebben (menu, knoppen, reclame, beoordelingen)
  const NOISE = /^(aantal personen\b.*|inloggen|registreren|account|menu|zoeken|waar ben je naar op zoek\??|overzicht|home|delen|print(en)?|bewaren|opslaan|favoriet|advertentie|bekijk het recept|receptvariaties|\d+ andere? recept(en)?|wat is nutri-?score\??|nutri-?score|aantal personen|personen|[−\-–+×x•·…]+|\d+(\s*\/\s*\d+)?|[a-e]|\d+([.,]\d)?\/5( \(\d+\))?|\(\d+\)|\d+ kcal|meer tonen|minder tonen|verstoring:.*|naar de ah app|elke dag persoonlijke receptinspiratie\.?)$/i;
  // Hier houden de ingrediënten op (knoppen en blokken direct eronder)
  const END_ING = /^(\+?\s*kies producten|dit heb je nodig|voedingswaarden|bestel( de)? (producten|ingredi[eë]nten)|zet (alles )?op (je )?(boodschappen)?lijst|op je lijst|benodigdheden)(\s+\S{1,3})?$/i;
  // Hier houdt de bereiding op (blokken onder het recept)
  const END_STEP = /^(algemeen|meer weten over|wat vond je van|gerelateerde recepten|ontdek meer|ook te zien in|beoordeel( dit recept)?|reacties|deel dit recept|bekijk ook|lees ook|nieuwsbrief|meer recepten|vergelijkbare recepten|boodschappen|services|albert heijn|allerhande)\b/i;
  // Alleen een hoeveelheid (de rest van het ingrediënt staat op de volgende regel), bijv. "1 kg" of "2 el"
  const QTY = /^(\d+([.,]\d+)?|\d+\s*\/\s*\d+|[½¼¾⅓⅔]|\d+\s*[½¼¾])(\s*-\s*\d+)?\s*(kg|g|gr|gram|grams|mg|l|liter|litres?|dl|cl|ml|el|eetlepels?|tl|theelepels?|tbsp|tsp|tablespoons?|teaspoons?|cups?|oz|lbs?|cloves?|pinch|st|stuks?|snufje|snuf|teen|tenen|teentjes?|blik(ken)?|pak(ken)?|zakjes?|bos(je|sen)?|takjes?|plak(ken)?|plakjes?|kopjes?|scheutje|mespunt|blaadjes?|stengels?)?\.?$/i;
  // Kopje van een tip onder de bereiding (op een screenshot soms met een icoontje ervoor)
  // ook met een afzender erachter, zoals in tijdschriften: 'Tip van dokter Tamara', 'Tip van de chef'
  const TIP = /^[^A-Za-zÀ-ÿ]{0,3}\s*((?:vega|veggie|vegan|bewaar|serveer|combinatie|wijn|variatie|kook|bereidings|extra)?tips?(?:\s+van\s+[^:.]{2,40})?|variatie|weetje|let op)\s*:?$/i;
  const toMin = t => { const h = t.match(/(\d+)\s*(u|uur|h|hrs?|hours?)\b/i), m = t.match(/(\d+)\s*min/i); return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); };

  function fromText(text) {
    const all = String(text).split(/\r?\n/).map(l => l.replace(/[​­]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!all.length) return null;
    let ii = all.findIndex(l => ING.test(l));
    // Tijdschrift: eerst 'Benodigdheden' (springvorm, mixer), daarna pas 'Ingrediënten'. Die spullen worden '@'-regels.
    let tools = [];
    if (ii >= 0 && /^benodigdheden/i.test(all[ii])) {
      const real = all.findIndex((l, i) => i > ii && i <= ii + 8 && ING.test(l) && !/^benodigdheden/i.test(l));
      if (real > ii) { tools = all.slice(ii + 1, real).filter(l => !NOISE.test(l)).map(l => '@ ' + l.replace(/^[•·\-–*]\s*/, '')); ii = real; }
    }
    let si = all.findIndex((l, i) => STEP.test(l) && i > ii);
    if (si < 0 && ii >= 0) {
      const n = l => +((l.match(/^(?:stap\s*)?(\d{1,2})[.):]?\s+[A-Za-zÀ-ÿ]/i) || [])[1] || 0);
      const one = all.findIndex((l, i) => i > ii && n(l) === 1 && all.slice(i + 1).some(x => n(x) === 2));
      if (one > ii) si = one - 1;   // de regel ervoor geldt als kopje
    }
    const bullet = l => l.replace(/^([•\-*–·▢☐□✓✔☑]|\d+[.)])\s+/, '').replace(/^[✓✔☑▢☐□]\s*/, '');
    // regels met alleen een hoeveelheid of alleen een stapnummer samenvoegen met de regel erna
    const joinQty = lines => { const out = []; for (let i = 0; i < lines.length; i++) { const l = lines[i]; if (QTY.test(l) && lines[i + 1] && !QTY.test(lines[i + 1])) { out.push(l + ' ' + lines[++i]); } else out.push(l); } return out; };
    const joinNum = lines => { const out = []; for (let i = 0; i < lines.length; i++) { const l = lines[i]; if (/^(stap\s*)?\d+[.):]?$/i.test(l) && lines[i + 1]) { out.push(lines[++i]); } else out.push(l); } return out; };

    // Kop: alles vóór de ingrediënten. Titel = de regel vlak voor de eerste lange omschrijving, anders de eerste nuttige regel.
    const head = all.slice(0, ii >= 0 ? ii : (si >= 0 ? si : Math.min(all.length, 1)));
    const useful = head.filter(l => !NOISE.test(l) && !/^\d+\s*(min|u|uur)\b/i.test(l));
    const di = useful.findIndex(l => l.length > 60);
    let title = ((di > 0 ? useful[di - 1] : useful.find(l => l.length <= 90)) || all[0]).replace(/^[^A-Za-zÀ-ÿ]{1,3}\s+(?=[A-ZÀ-Ý])/, '');
    const description = di >= 0 ? useful[di] : '';
    const headText = head.join('\n');

    // Personen: "4 personen", of "Aantal personen" met het getal op een van de regels erna
    const sv = all.join(' '); let servings = parseInt((sv.match(/\bpersonen\s*:\s*(\d+)/i) || sv.match(/(\d+)\s*(personen|persoon|porties|pers\.|servings|people|portions)/i) || sv.match(/\b(?:serves|servings:?|makes)\s*(\d+)/i) || [])[1], 10) || 0;
    const ap = all.findIndex(l => /^aantal personen$/i.test(l));
    if (!servings && ap >= 0) servings = +(all.slice(ap + 1, ap + 4).join(' ').match(/\d+/) || [])[0] || 0;
    // Tijden: "30 min. bereiden" is voorbereiden; oventijd, wachten, koken telt als kooktijd
    let prepTime = '', cookTime = '';
    for (const l of head) {
      if (!/\d+\s*(min|u\b|uur)/i.test(l)) continue;
      if (/oven|wacht|kook|bak|garen|marineren|rijzen/i.test(l)) cookTime = cookTime || toMin(l);
      else prepTime = prepTime || toMin(l);
    }

    let ingredients = [], stepLines = [], notes = '';
    if (ii >= 0) {
      const end = all.findIndex((l, i) => i > ii && (END_ING.test(l) || i === si));
      // eerst de personenkiezer (Aantal personen − 4 +) eruit, dan hoeveelheden samenvoegen, dan pas de ruis weg
      const part = all.slice(ii + 1, end > ii ? end : all.length);
      const noStepper = part.filter((l, i) => !(/^aantal personen$/i.test(l) || (/^([−\-–+]|\d+)$/.test(l) && part.slice(Math.max(0, i - 3), i).some(x => /^aantal personen$/i.test(x)))));
      ingredients = joinQty(noStepper.filter(l => !/^[−\-–+×•·…]+$/.test(l))).filter(l => !NOISE.test(l)).map(bullet).filter(Boolean);
    } else if (si >= 0) {
      ingredients = joinQty(all.slice(1, si)).filter(l => !NOISE.test(l)).map(bullet);
    }
    if (si >= 0) {
      const end = all.findIndex((l, i) => i > si && END_STEP.test(l));
      let part = all.slice(si + 1, end > si ? end : all.length).filter(l => !/^[·•.…]+$/.test(l));
      // Tips onder de bereiding (Vegatip, Tip, Variatie…) gaan naar de notities, niet in de laatste stap
      const ti = part.findIndex(l => TIP.test(l));
      if (ti >= 0) {
        const tips = []; let cur = null;
        for (const l of part.slice(ti)) {
          const m = l.match(TIP);
          if (m) tips.push(cur = capital(m[1] === m[1].toUpperCase() ? m[1].toLowerCase() : m[1]) + ':');
          else if (cur && !NOISE.test(l)) tips[tips.length - 1] += ' ' + l;
        }
        notes = tips.filter(t => !/:$/.test(t)).join('\n');
        part = part.slice(0, ti);
      }
      // Genummerde stappen met het nummer vooraan op dezelfde regel (zoals op een screenshot): een regel die niet met
      // het volgende stapnummer begint, hoort nog bij de vorige stap (de tekst was op het scherm alleen afgebroken)
      const num = l => +((l.match(/^(?:stap\s*)?(\d{1,2})[.):]?\s+\S/i) || [])[1] || 0);
      if (part.length && num(part[0]) === 1 && part.filter(l => num(l)).length >= 2) {
        const grouped = []; let next = 1;
        for (const l of part) {
          // ook als het stapnummer verkeerd is gelezen (3 als 8): een nummer met een hoofdletter erachter, na een afgesloten zin
          if (num(l) === next || (num(l) && grouped.length && /[.!]$/.test(grouped[grouped.length - 1]) && /^\d{1,2}[.)]?\s+[A-ZÀ-Ý]/.test(l))) { grouped.push(l.replace(/^\d{1,2}/, next)); next++; }
          else if (grouped.length && !NOISE.test(l)) grouped[grouped.length - 1] += ' ' + l;
        }
        part = grouped;
      }
      else {
        const merged = [];
        for (const l of part) {
          const prev = merged[merged.length - 1];
          if (prev && !/^(stap\s*)?\d+[.):]?$/i.test(prev) && !/[.!?:]$/.test(prev) && /^[a-zà-ÿ]/.test(l)) merged[merged.length - 1] += ' ' + l;
          else merged.push(l);
        }
        part = merged;
      }
      stepLines = joinNum(part).map(l => l.replace(/^(stap\s*)?\d+[.):]?\s+/i, '')).filter(l => !NOISE.test(l));
    } else if (ii < 0) {
      stepLines = all.slice(1);
    }
    return {
      title: capital(title), description, categories: [], tags: [], servings: servings || 4, prepTime, cookTime,
      ingredients: [...ingredients, ...tools].join('\n'), steps: stepLines.join('\n'), notes, imageUrl: '',
      foundSections: ii >= 0 || si >= 0,
    };
  }

  /* ---------- Tekst onder een video, of een tekst zonder nette kopjes (caption.js) ---------- */

  const isVideo = u => { try { return /(^|\.)(instagram|tiktok)\.com$/i.test(new URL(u).hostname); } catch { return false; } };
  const real = a => a.filter(l => l[0] !== '#').length;
  function fromCaption(text) {
    // iPhones en iPads van voor iOS 16.4 kunnen caption.js niet lezen: daar zoals een gewone recepttekst
    if (typeof Caption === 'undefined') { const d = fromText(text) || { title: '', description: '', categories: [], tags: [], servings: 4, prepTime: '', cookTime: '', ingredients: '', steps: '', notes: '', imageUrl: '' }; return { ...d, recipe: !!(d.ingredients && d.steps), sites: [] }; }
    const c = Caption.read(text), recipe = real(c.ingredients) >= 2 || real(c.steps) >= 2;
    // Geen recept gevonden, en een lange tekst: dan de hele tekst bij de notities, zodat er niets kwijt is
    if (!recipe && c.description.length >= 900) { c.description = ''; c.notes = [Caption.plain(text)]; }
    return {
      title: c.title, description: c.description, categories: [], tags: [], servings: c.servings || 4, prepTime: '', cookTime: '',
      ingredients: c.ingredients.join('\n'), steps: c.steps.join('\n'), notes: c.notes.join('\n'), imageUrl: '',
      foundSections: real(c.ingredients) > 0 && real(c.steps) > 0, recipe, sites: c.sites,
    };
  }
  // Geplakte tekst of een screenshot: eerst zoals een gewone recepttekst. Bleven de ingrediënten of de bereiding leeg, dan zoals
  // een videotekst. Stonden de ingrediënten er al goed op, dan alleen als er ook een bereiding bij komt.
  function fromPaste(text) {
    const tag = '#[\\p{L}\\p{N}_]+';
    const d = fromText(String(text).replace(new RegExp(`^[ \\t]*${tag}(?:[ \\t,]+${tag})*[ \\t]*$`, 'gmu'), '').replace(/([ \t(])#(?=\p{L})/gu, '$1'));
    if (!d || (d.ingredients && d.steps)) return d;
    const { recipe, sites, ...c } = fromCaption(text);
    // Alles wat nu de bereiding heet, moet bij de ingrediënten hebben gestaan: reacties onderaan een webpagina horen er niet bij
    const plain = t => t.toLowerCase().replace(/[^\p{L}\d]+/gu, '');
    const had = plain(d.ingredients), moved = () => c.foundSections && c.steps.split('\n').every(x => had.includes(plain(x)));
    if (!recipe || (d.ingredients ? !moved() : !c.ingredients)) return d;
    const site = NOISE.test(c.title);   // een hele webpagina ('Home', 'Menu'): dan waren naam en omschrijving al goed
    return { ...d, title: (site ? '' : c.title) || d.title, description: site ? d.description : c.description, servings: c.servings, ingredients: c.ingredients, steps: c.steps, notes: c.notes || d.notes, foundSections: c.foundSections };
  }

  /* ---------- Ophalen via de eigen server ---------- */

  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  // Mislukte import doorgeven aan de server (de beheerder ziet per site wat er misgaat); stil als dat niet lukt
  const reportFail = (url, reason, status = 0) => {
    const at = /^https?:\/\//i.test(url) ? url : 'https://' + url, site = hostOf(at);
    // Bij een video alleen de site: we bewaren niet welke video iemand ophaalde (zie de privacyverklaring)
    if (site) Sync.call('import_fail', { site, url: isVideo(at) ? '' : url, reason, status }).catch(() => {});
  };

  async function importUrl(url, status) {
    url = url.trim();
    if (!url) throw new Error(tt('Plak eerst een adres.'));
    url = (/https?:\/\/\S+/i.exec(url) || /(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*/i.exec(url) || [url])[0];   // uit een app gedeeld komt er soms tekst voor de link
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const existing = state.recipes.find(r => r.source && r.source.replace(/\/$/, '') === url.replace(/\/$/, ''));
    if (existing) return { duplicate: existing };

    if (isVideo(url)) return importVideo(url, status);

    status(tt('Pagina ophalen…'));
    const page = await Sync.call('fetch', { url });
    const site = hostOf(page.url || url);
    if (page.blocked || [401, 403, 405, 429].includes(page.status)) { reportFail(page.url || url, 'blocked', page.status); return { blocked: site }; }
    if (page.status >= 400) { reportFail(page.url || url, 'http', page.status); throw new Error(tt('De pagina gaf een foutmelding ({s}). Klopt het adres?', { s: page.status })); }

    const recipe = findRecipe(page.jsonld || []);
    if (!recipe) { reportFail(page.url || url, 'norecipe', page.status); return { noRecipe: site }; }
    const draft = fromRecipe(recipe, page);
    draft.source = page.url || url;

    if (draft.imageUrl) {
      status(tt('Foto ophalen…'));
      try {
        const img = await Sync.call('image', { url: new URL(draft.imageUrl, draft.source).href });
        draft.photo = await resizeImage(img.data);
      } catch { /* zonder foto verder */ }
    }
    return { draft };
  }

  // Instagram en TikTok: de server haalt de openbare tekst onder de video op. Geeft { draft }, { duplicate }, { blocked } of
  // { empty } (er staat geen recept onder; draft is dan de naam, de foto en de link, om toch te kunnen bewaren).
  async function importVideo(url, status, again = false) {
    status(tt('Tekst onder de video ophalen…'));
    let v;
    try { v = await Sync.call('video_info', { url }); }
    catch (e) { if (!/Onbekende actie/.test(e.message)) throw e; v = { blocked: true, site: /tiktok/i.test(url) ? 'TikTok' : 'Instagram' }; }   // server nog niet bijgewerkt
    if (v.blocked) { reportFail(v.url || url, 'blocked'); return { blocked: v.site, video: true, url: v.url || url }; }
    const same = state.recipes.find(r => r.source && r.source.replace(/\/$/, '') === v.url.replace(/\/$/, ''));
    if (same && !again) return { duplicate: same };
    const { recipe, sites, ...draft } = fromCaption(v.text);
    draft.source = v.url;
    if (!draft.title) draft.title = v.author ? tt('Video van {n}', { n: v.author }) : tt('Video van {n}', { n: v.site });
    if (v.author) draft.notes = [draft.notes, tt('Van @{n} op {s}', { n: v.author, s: v.site })].filter(Boolean).join('\n');
    if (v.image) {
      status(tt('Foto ophalen…'));
      try { draft.photo = await resizeImage((await Sync.call('image', { url: v.image })).data); } catch { /* zonder foto verder */ }
    }
    return recipe ? { draft, partial: !draft.foundSections } : { empty: draft, site: v.site, sites };
  }

  /* ---------- Screenshot omzetten naar tekst (tekstherkenning in de app zelf, geen AI-dienst) ---------- */
  // Tesseract (open source) draait in de browser. De bestanden staan bij de app (vendor/tesseract) en worden
  // pas geladen als je dit voor het eerst gebruikt; daarna bewaart de browser ze.
  let ocrWorker = null, ocrLog = () => {};
  const loadScript = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error(tt('Het leesprogramma kon niet worden geladen. Heb je internet?'))); document.head.append(s); });
  async function ocrWorkerReady(status) {
    if (ocrWorker) return ocrWorker;
    const base = new URL('vendor/tesseract/', location.href).href;
    if (!window.Tesseract) { status(tt('Leesprogramma laden (de eerste keer ongeveer 7 MB)…')); await loadScript(base + 'tesseract.min.js'); }
    status(tt('Leesprogramma klaarzetten…'));
    ocrWorker = await Tesseract.createWorker('nld', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: true,
      logger: m => ocrLog(m),
    });
    return ocrWorker;
  }
  // Afbeelding klaarmaken: niet te klein (kleine letters lezen slecht) en niet onnodig groot (traag)
  async function ocrCanvas(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(tt('Dit is geen afbeelding die de app kan lezen.'))); i.src = url; });
      const scale = img.width < 900 ? 2 : img.width > 1600 ? 1600 / img.width : 1;
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  // De foto van het gerecht uit een screenshot knippen: het hoogste vlak dat (bijna) over de hele breedte loopt en
  // nauwelijks achtergrondkleur heeft. Kleine plaatjes (advertenties) en tekst vallen daardoor af.
  function findPhoto(canvas, words = []) {
    const W = 120, H = Math.max(1, Math.round(canvas.height * W / canvas.width));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data;
    // achtergrond = meest voorkomende kleur (wit, beige of donker)
    const count = new Map();
    for (let i = 0; i < px.length; i += 4 * 7) { const k = (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4); count.set(k, (count.get(k) || 0) + 1); }
    const bgRgb = [...count].sort((a, b) => b[1] - a[1])[0][0].split(',').map(v => +v * 16 + 8);
    const near = i => Math.abs(px[i] - bgRgb[0]) + Math.abs(px[i + 1] - bgRgb[1]) + Math.abs(px[i + 2] - bgRgb[2]) < 60;
    // rijen waar tekst staat (volgens de tekstherkenning) horen nooit bij de foto
    const textRow = new Array(H).fill(false), k = H / canvas.height;
    for (const w of words) for (let y = Math.floor(w.y0 * k); y <= Math.min(H - 1, Math.ceil(w.y1 * k)); y++) textRow[y] = true;
    // per rij: hoeveel van de breedte is géén achtergrond, en hoe 'bont' is de rij (een foto met een wit bord telt ook)
    const rowOk = [];
    for (let y = 0; y < H; y++) {
      let fg = 0, sum = 0, sum2 = 0, edge = 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (!near(i)) fg++;
        const v = px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; sum += v; sum2 += v * v;
        if (x && Math.abs(v - (px[i - 4] * .3 + px[i - 3] * .59 + px[i - 2] * .11)) > 18) edge++;
      }
      const sd = Math.sqrt(Math.max(0, sum2 / W - (sum / W) ** 2));
      rowOk.push(!textRow[y] && (fg / W > 0.85 || (fg / W > 0.35 && sd > 20 && edge > W * 0.06)));
    }
    // hoogste aaneengesloten band (kleine onderbrekingen mogen)
    let best = null;
    for (let y = 0; y < H;) {
      if (!rowOk[y]) { y++; continue; }
      let e = y, miss = 0;
      while (e + 1 < H && (rowOk[e + 1] || (miss < 2 && rowOk[Math.min(H - 1, e + 2)]))) { if (!rowOk[e + 1]) miss++; e++; }
      const h = e - y + 1;
      if (!best || h > best.h) best = { y, h };
      y = e + 1;
    }
    // minstens zo hoog als een derde van de breedte, en niet de hele screenshot (dan is het geen losse foto)
    if (!best || best.h < W * 0.33 || best.h > H * 0.9) return '';
    const sy = canvas.height / H, top = Math.round((best.y + 0.5) * sy), height = Math.round((best.h - 1) * sy);
    const out = document.createElement('canvas'); out.width = canvas.width; out.height = height;
    out.getContext('2d').drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
    return out.toDataURL('image/jpeg', 0.9);
  }
  // Tekst uit een of meer screenshots (in volgorde), met voortgang
  async function ocrImages(blobs, status) {
    const worker = await ocrWorkerReady(status);
    const shots = [];
    for (let i = 0; i < blobs.length; i++) {
      const label = blobs.length > 1 ? tt('Screenshot {i} van {n}: tekst lezen', { i: i + 1, n: blobs.length }) : tt('Tekst lezen');
      status(label + '…');
      ocrLog = m => { if (m.status === 'recognizing text') status(`${label}… ${Math.round(m.progress * 100)}%`); };
      const canvas = await ocrCanvas(blobs[i]);
      const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
      let photo = '';
      const words = (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => (p.lines || []).flatMap(l => (l.words || []).filter(w => w.confidence > 50 && /[\p{L}\d]{2}/u.test(w.text)).map(w => w.bbox))));
      try { photo = findPhoto(canvas, words); } catch { /* zonder foto verder */ }
      const parts = ocrPieces(data);
      for (const l of parts.retry.slice(0, 40)) {
        const again = await rereadLine(worker, canvas, l);
        if (again) parts.pieces.push({ ...l, t: again.t, conf: again.conf });
        else if (l.conf >= 60) parts.pieces.push(l);   // de eerste lezing was al goed genoeg
      }
      const text = ocrAssemble(parts) || data.text || '';
      shots.push({ i, photo, text, rank: shotRank(text, photo) });
    }
    ocrLog = () => {};
    // Screenshots op volgorde van het recept zetten (je kunt ze in een andere volgorde kiezen of maken):
    // eerst die met de foto en de titel, dan de ingrediënten, dan de bereiding en wat daarna nog komt
    shots.sort((a, b) => a.rank - b.rank || a.i - b.i);
    const photo = (shots.find(s => s.photo) || {}).photo || '';
    // Screenshots die elkaar overlappen: wat al op de vorige stond, weglaten. Vergelijken op de tekst zelf
    // (zonder spaties en leestekens), want op de ene screenshot kan een zin anders zijn afgebroken dan op de andere.
    const norm = l => l.toLowerCase().replace(/^[^a-z0-9à-ÿ]*(stap\s*)?\d{1,2}[.):]?\s+(?=\D)/, '').replace(/[^a-z0-9à-ÿ]/g, '');
    const stepNo = l => +((l.match(/^(?:stap\s*)?(\d{1,2})[.):]?\s+\D/i) || [])[1] || 0);
    let lines = [];
    for (const shot of shots) {
      const next = shot.text.split('\n').filter(l => l.trim());
      if (lines.length) {
        const seen = lines.slice(-60).map(norm).join('');
        // het eerste stuk dat al eerder voorkwam (en alles wat daarvóór nog half onder de kopbalk stond) overslaan
        let skip = 0;
        for (let i = 0; i < Math.min(next.length, 40); i++) {
          const n = norm(next[i]);
          if (n.length >= 12 && seen.includes(n)) skip = i + 1;
          else if (n.length >= 12 && skip) break;
        }
        // Een regel die op de vorige screenshot half onder een knop verdween (bijv. 'Zet ca. 5 mi de oven…'): begint
        // deze screenshot met dezelfde regel, dan vervangt de nieuwe versie de oude, en alles wat erna nog dubbel stond
        let rest = next.slice(skip);
        const start = rest.length ? norm(rest[0]).slice(0, 25) : '';
        const k = start.length >= 15 ? lines.findIndex((l, j) => j >= lines.length - 60 && norm(l).slice(0, 25) === start) : -1;
        if (k >= 0) lines.splice(k);
        lines = lines.concat(rest);
      } else lines = next;
    }
    ocrImages.photo = photo;   // de uitgeknipte foto (of leeg)
    return cleanOcr(lines.join('\n'));
  }
  // Wat staat er op een screenshot? 0 = foto en titel, 1 = ingrediënten, 2 = bereiding, 3 = de rest (vervolg van de bereiding)
  function shotRank(text, photo) {
    const ls = text.split('\n').map(l => l.trim()).filter(Boolean);
    const ing = ls.findIndex(l => ING.test(l)), step = ls.findIndex(l => STEP.test(l));
    if (photo && (ing < 0 || ls.slice(0, ing).some(l => l.length > 50))) return 0;
    if (ing >= 0) return 1;
    if (step >= 0) return 2;
    // geen foto gevonden, maar ook geen stappen of het einde van het recept: dan is het het begin (titel en omschrijving)
    const numbered = ls.filter(l => /^(stap\s*)?\d{1,2}[.):]?\s+[A-ZÀ-Ý]/.test(l) && l.length > 30).length;
    if (!numbered && !ls.some(l => END_STEP.test(l)) && ls.some(l => l.length > 50)) return 0;
    const qty = ls.filter(l => /^(\d+([.,]\d+)?|[½¼¾])\s*\S*\s+\S/.test(l) && l.length < 45).length;
    if (qty >= 3 && qty >= ls.length * 0.5) return 1.5;   // vervolg van de ingrediënten
    return 3;
  }
  // Regels weer aan elkaar plakken waar de tekst op het scherm alleen was afgebroken (een volle regel, met de
  // volgende regel in dezelfde alinea). Korte regels, zoals ingrediënten, blijven los. Tussen alinea's een witregel.
  const JUNK_LINE = /^(\d{1,2}:\d{2}(\s+\S{1,4}){0,4}|.{0,15}\b(www\.)?[a-z0-9-]+\.(nl|com|be|de|org|net|eu)\b.{0,15}|annuleren|gereed|klaar)$/i;
  // Eén onzeker gelezen regel opnieuw lezen: alleen het stuk vanaf het eerste echte woord (zonder opsommingsteken),
  // drie keer zo groot en als losse regel. Geeft de tekst terug als die nu wel zeker is, anders niets.
  async function rereadLine(worker, canvas, l) {
    try {
      const x0 = Math.max(0, Math.min(...l.words.map(w => w.bbox.x0)) - 6), x1 = Math.min(canvas.width, l.x1 + 8);
      const y0 = Math.max(0, l.y0 - 6), y1 = Math.min(canvas.height, l.y1 + 6), k = 3;
      if (x1 - x0 < 10 || y1 - y0 < 6) return null;
      const c = document.createElement('canvas'); c.width = (x1 - x0) * k + 40; c.height = (y1 - y0) * k + 40;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high'; g.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 20, 20, (x1 - x0) * k, (y1 - y0) * k);
      await worker.setParameters({ tessedit_pageseg_mode: '7' });
      const { data } = await worker.recognize(c);
      const t = String(data.text || '').replace(/\s+/g, ' ').trim();
      return data.confidence >= Math.max(70, l.conf) && /\p{L}{2}/u.test(t) ? { t, conf: data.confidence } : null;
    } catch { return null; }
    finally { try { await worker.setParameters({ tessedit_pageseg_mode: '3' }); } catch { /* laat maar */ } }
  }
  // Twee (of meer) kolommen naast elkaar, zoals in een tijdschrift: Tesseract leest dan soms dwars over de kolommen heen
  // ('…helemaal niet Bereidingswijze'). Zoek een lege verticale strook in het midden waar (bijna) geen woord overheen
  // loopt, met aan beide kanten echte tekst. Geeft de x van die strook terug, of null bij één kolom.
  function findGutter(all) {
    // alleen goed gelezen tekst (de foto levert 'woorden' vol ruis op die overal overheen lopen)
    const rows = all.filter(r => r.l.confidence >= 60).map(r => ({ ...r, words: r.words.filter(w => w.confidence > 50) })).filter(r => r.words.length);
    const ws = rows.flatMap(r => r.words);
    if (ws.length < 20) return null;
    const minX = Math.min(...ws.map(w => w.bbox.x0)), maxX = Math.max(...ws.map(w => w.bbox.x1)), w = maxX - minX;
    if (w < 200) return null;
    const step = w / 200, free = [];
    for (let i = 0; i <= 200; i++) {
      const x = minX + i * step;
      if (x < minX + 0.25 * w || x > minX + 0.75 * w) { free.push(false); continue; }
      const cross = rows.filter(r => r.words.some(v => v.bbox.x0 < x && v.bbox.x1 > x)).length;
      free.push(cross <= Math.max(1, rows.length * 0.03));
    }
    // breedste vrije strook
    let best = null;
    for (let i = 0; i < free.length; i++) {
      if (!free[i]) continue;
      let j = i; while (j + 1 < free.length && free[j + 1]) j++;
      if (!best || j - i > best[1] - best[0]) best = [i, j];
      i = j;
    }
    if (!best || (best[1] - best[0] + 1) * step < 0.015 * w) return null;
    const x0 = minX + best[0] * step, x1 = minX + best[1] * step, mid = (x0 + x1) / 2;
    // aan beide kanten genoeg tekst, en lopende tekst (geen tabel met hoeveelheden rechts)
    const side = (r, left) => r.words.filter(v => left ? v.bbox.x1 <= x1 : v.bbox.x0 >= x0).map(v => v.text).join(' ');
    const L = rows.map(r => side(r, true)).filter(t => t.length > 2), R = rows.map(r => side(r, false)).filter(t => t.length > 2);
    const median = a => { const b = a.map(t => t.length).sort((p, q) => p - q); return b[Math.floor(b.length / 2)] || 0; };
    if (L.length < 6 || R.length < 6 || median(L) < 14 || median(R) < 14) return null;
    return mid;
  }
  function ocrLines(data) { return ocrAssemble(ocrPieces(data)); }
  function ocrPieces(data) {
    const rows = [];
    (data.blocks || []).forEach((b, bi) => (b.paragraphs || []).forEach((p, pi) => (p.lines || []).forEach(l => {
      rows.push({ l, para: bi + '.' + pi, words: (l.words || []).filter(w => String(w.text || '').trim() && w.bbox) });
    })));
    const gutter = findGutter(rows);
    // Een stuk regel: de hele regel, of bij kolommen het deel links of rechts van de strook
    const piece = (words, r, side) => {
      const whole = words.length === r.words.length;
      const t = String(whole ? r.l.text || words.map(w => w.text).join(' ') : words.map(w => w.text).join(' ')).replace(/\s+/g, ' ').trim();
      const ws = words.map(w => w.bbox).sort((a, b) => a.x0 - b.x0);
      const box = whole && r.l.bbox ? r.l.bbox : { x0: Math.min(...ws.map(b => b.x0)), x1: Math.max(...ws.map(b => b.x1)), y0: Math.min(...ws.map(b => b.y0)), y1: Math.max(...ws.map(b => b.y1)) };
      // zekerheid over de echte woorden: een opsommingsteken (•) wordt vaak onzeker als + of » gelezen en trekt de regel anders omlaag
      const real = words.filter(w => /[\p{L}\d]/u.test(w.text) && !/^[^\p{L}\d]+$/u.test(w.text));
      const conf = gutter == null && whole ? r.l.confidence : (real.length ? real : words).reduce((a, w) => a + (w.confidence || 0), 0) / Math.max(1, (real.length ? real : words).length);
      const gap = ws.reduce((g, w, i) => i ? Math.max(g, w.x0 - ws[i - 1].x1) : 0, 0);   // grootste gat tussen woorden
      return { t, x0: box.x0, x1: box.x1, y0: box.y0, y1: box.y1, conf, gap, para: r.para, side, words: real };
    };
    let pieces = [];
    for (const r of rows) {
      if (!r.words.length) { if (r.l.text && r.l.bbox) pieces.push({ ...piece([], r, 0), t: String(r.l.text).replace(/\s+/g, ' ').trim(), conf: r.l.confidence, x0: r.l.bbox.x0, x1: r.l.bbox.x1, y0: r.l.bbox.y0, y1: r.l.bbox.y1 }); continue; }
      if (gutter == null) { pieces.push(piece(r.words, r, 0)); continue; }
      const c = w => (w.bbox.x0 + w.bbox.x1) / 2;
      const L = r.words.filter(w => c(w) < gutter), R = r.words.filter(w => c(w) >= gutter);
      if (r.words.some(w => w.bbox.x0 < gutter && w.bbox.x1 > gutter)) pieces.push(piece(r.words, r, 0));   // over de volle breedte
      else { if (L.length) pieces.push(piece(L, r, 1)); if (R.length) pieces.push(piece(R, r, 2)); }
    }
    // Onzeker gelezen (stukjes van de foto, icoontjes) en de statusbalk/adresbalk van de telefoon overslaan.
    // Bij kolommen: onzekere regels met echte woorden erin nog een keer los laten lezen (zie ocrImages)
    const retry = gutter == null ? [] : pieces.filter(l => l.t && l.conf < 85 && /\p{L}{3}/u.test(l.t) && l.words && l.words.length);
    pieces = pieces.filter(l => l.t && (l.conf >= 85 || (l.conf >= 60 && gutter == null)) && !JUNK_LINE.test(l.t));
    return { pieces, gutter, retry };
  }
  function ocrAssemble({ pieces, gutter }) {
    pieces = pieces.filter(l => l.t && !JUNK_LINE.test(l.t));
    if (!pieces.length) return '';
    if (gutter != null) {
      // Leesvolgorde: per stuk tussen twee brede regels eerst de linkerkolom, dan de rechter. Alinea's binnen een kolom
      // opnieuw bepalen aan de witruimte tussen de regels (Tesseract nam ze dwars over de kolommen).
      pieces.sort((a, b) => a.y0 - b.y0);
      const hs = pieces.map(l => l.y1 - l.y0).sort((a, b) => a - b), lh = hs[Math.floor(hs.length / 2)] || 20;
      const out = []; let band = [], bandNo = 0;
      const flush = () => {
        for (const sd of [1, 2]) {
          let prev = null, n = 0;
          for (const l of band.filter(x => x.side === sd)) { if (prev && l.y0 - prev.y1 > 0.75 * lh) n++; l.para = `b${bandNo}s${sd}p${n}`; out.push(l); prev = l; }
        }
        band = []; bandNo++;
      };
      for (const l of pieces) { if (l.side === 0) { flush(); l.para = 'w' + bandNo; out.push(l); } else band.push(l); }
      flush();
      pieces = out;
    }
    // per kolom de linker- en rechterkant van de tekst
    const edges = {};
    for (const sd of [0, 1, 2]) {
      const ps = pieces.filter(l => l.side === sd); if (!ps.length) continue;
      const rights = ps.map(l => l.x1).sort((a, b) => a - b), lefts = ps.map(l => l.x0).sort((a, b) => a - b);
      edges[sd] = { right: rights[Math.floor(rights.length * 0.95)], left: lefts[Math.floor(lefts.length * 0.05)] };
    }
    // vol = loopt tot (bijna) de rechterkant én is doorlopende tekst (geen label met een pijltje of knop helemaal rechts)
    const full = l => { const e = edges[l.side], w = Math.max(1, e.right - e.left); return l.x1 >= e.right - 0.2 * w && l.gap < 0.08 * w && /[\p{L}\d,;:\-–]$/u.test(l.t); };
    const out = [];
    pieces.forEach((l, i) => {
      const prev = pieces[i - 1];
      if (prev && prev.para === l.para && full(prev) && !/^(\d+[.)]?|stap \d+)\s/i.test(l.t) && !ING.test(l.t) && !STEP.test(l.t)) out[out.length - 1] += ' ' + l.t;
      else { if (prev && prev.para !== l.para) out.push(''); out.push(l.t); }
    });
    return out.join('\n');
  }
  // Typische leesfouten opruimen: vinkjes en icoontjes vooraan een regel, losse tekens
  function cleanOcr(text) {
    return String(text).split('\n').map(l => l
      .replace(/^\s*([|\[\]{}()©®@&#%*»«“”"'`~^_=<>¥$€£§¢ª°º✓✔☑☐▢□■●•·:;,]+\s*)+(?=\S)/, '')   // icoon of vinkje vooraan
      .replace(/^\s*(?!\d)\S{1,2}\s+(?=(\d|½|¼|¾))/, '')                                       // vinkje als 1-2 tekens gelezen, vlak voor een hoeveelheid
      .replace(/^\s*[a-z|]\s+(?=[A-Z])/, '')                                                 // stapnummer of icoon als losse letter gelezen
      .replace(/^(\d+([.,]\d+)?)(kg|g|gr|ml|l|el|tl|cl|dl)\b/i, '$1 $3')
      .replace(/^(\d+([.,]\d+)?)\s*[|I]\s+(?=[a-zà-ÿ])/, '$1 l ')                               // 1.25 | water → 1.25 l (de l als | gelezen)                       // 1kg → 1 kg
      .replace(/\s{2,}/g, ' ').trim())
      .filter(l => l && /[0-9A-Za-zÀ-ÿ]/.test(l)).join('\n');
  }

  /* ---------- Venster bij de plusknop ---------- */

  function openSheet(opts = {}) {
    // Zelfde opzet als het deelmenu: bovenaan de meest gebruikte manier, daaronder een rij knoppen
    const opt = (id, icon, label, tag = 'button type="button"') => `<${tag} class="share-opt" id="${id}"><span class="share-ic">${icon}</span><span class="share-lb">${label}</span></${tag.split(' ')[0]}>`;
    const wrap = document.createElement('div');
    wrap.className = 'sheet-backdrop';
    wrap.innerHTML = `
      <div class="sheet add-sheet" role="dialog" aria-label="${tt('Recept toevoegen')}">
        <div class="sheet-head">
          <h3>${tt('Recept toevoegen')}</h3>
          <button class="text-btn" data-close>${tt('Annuleer')}</button>
        </div>

        <section class="add-part" id="partUrl">
          <p class="people-head">${tt('Van een website of video')}</p>
          <form class="add-row" id="urlForm" autocomplete="off" novalidate>
            <input type="url" name="url" inputmode="url" placeholder="https://" aria-label="${tt('Plak hier de link')}" autocapitalize="off" autocorrect="off">
            <button class="btn small" id="fetchBtn">${tt('Toevoegen')}</button>
          </form>
          <p class="add-help">${tt('Een link van een video op Instagram of TikTok mag ook.')}</p>
          <p class="add-msg" id="addMsg" hidden></p>
        </section>

        <p class="people-head share-other">${tt('Op een andere manier')}</p>
        <div class="share-opts" id="addOpts">
          ${opt('showShot', ICONS.image, tt('Afbeelding'), 'button type="button" aria-expanded="false" aria-controls="partShot"')}
          ${opt('showText', ICONS.pdf, tt('Tekst'), 'button type="button" aria-expanded="false" aria-controls="partText"')}
          ${opt('manualBtn', ICONS.edit, tt('Leeg recept'))}
        </div>

        <section class="add-part" id="partShot" hidden>
          <label class="btn ghost" id="shotPick"><input type="file" accept="image/*" multiple id="shotInput" hidden>${tt('Kies foto')}</label>
          <button type="button" class="btn ghost" id="shotPaste" aria-label="${tt('Plak screenshot')}">${tt('Plak')}</button>
        </section>

        <section class="add-part" id="partText" hidden>
          <p class="add-help">${tt('Open het recept in Safari, selecteer de tekst en kies <strong>Kopieer</strong>. De hele pagina mag ook: menu\'s, reclame en knoppen haalt Ricetta er zelf uit. Een foto kun je daarna in het bewerkscherm plakken met <strong>Plak</strong>.')}</p>
          <textarea id="pasteText" rows="7" placeholder="${tt('Plak hier de recepttekst')}" aria-label="${tt('Plak hier de recepttekst')}"></textarea>
          <button class="btn" id="textBtn">${tt('Recept maken van tekst')}</button>
        </section>
      </div>`;
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));

    const $$ = s => wrap.querySelector(s);
    let gone = false, link = opts.inboxId && isVideo(opts.url) ? opts.url : '';   // link: de video waarvan je de tekst hier zelf plakt
    const close = () => { gone = true; wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 200); };
    const msg = (text, kind = '') => { const m = $$('#addMsg'); m.hidden = !text; m.className = 'add-msg ' + kind; m.innerHTML = text; };
    const busy = on => { $$('#fetchBtn').disabled = on; $$('#fetchBtn').textContent = on ? tt('Bezig…') : tt('Toevoegen'); };
    // Onder de knoppen staat hooguit één deel open: '#partShot', '#partText' of niets
    const showPart = id => {
      for (const [btn, part] of [['#showShot', '#partShot'], ['#showText', '#partText']]) {
        $$(part).hidden = part !== id; $$(btn).setAttribute('aria-expanded', part === id);
      }
    };
    const showText = (focus = true) => { showPart('#partText'); if (focus) $$('#pasteText').focus(); };
    const openDraft = draft => {
      delete draft.imageUrl; delete draft.foundSections; delete draft.fromScreenshot;
      if (link && !draft.source) draft.source = link;
      if (opts.inboxId) draft._inboxId = opts.inboxId;   // wordt na 'Bewaar' uit het postvak gehaald
      state.draft = draft;
      close();
      location.hash = '#/new';
    };

    // De tweede tik van dubbel tikken op de plusknop valt in dit venster: dan niet meteen sluiten of een leeg recept openen
    const t0 = Date.now();
    wrap.addEventListener('click', e => {
      if (e.detail && Date.now() - t0 < 500 && (e.target === wrap || e.target.closest('[data-close], #manualBtn'))) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    sheetDrag({ el: wrap, close });
    if (opts.url) $$('[name=url]').value = opts.url;
    if (opts.message) { msg(opts.message, 'warn'); showText(); $$('#addMsg').scrollIntoView({ block: 'nearest' }); }   // op een kleine telefoon schuift het plakveld de melding anders uit beeld
    $$('#manualBtn').onclick = () => { close(); location.hash = '#/new'; };
    $$('#showText').onclick = () => { if ($$('#partText').hidden) showText(); else showPart(); };
    $$('#showShot').onclick = () => {
      const on = $$('#partShot').hidden;
      showPart(on ? '#partShot' : null);
      if (on) $$('#partShot').scrollIntoView({ block: 'nearest' });
    };

    const go = async () => {
      if ($$('#fetchBtn').disabled) return;   // al bezig
      if (!$$('[name=url]').value.trim()) { $$('[name=url]').focus(); return; }
      if (navigator.onLine === false) { msg(tt('Geen internet. Probeer het opnieuw als je weer verbinding hebt.'), 'bad'); return; }
      busy(true); msg(''); link = '';
      try {
        const res = await importUrl($$('[name=url]').value, t => msg(t));
        if (gone) return;   // venster intussen gesloten
        if (res.duplicate) {
          msg(`${tt('Dit recept staat er al:')} <a href="#/r/${esc(res.duplicate.id)}">${esc(res.duplicate.title)}</a>.`, 'warn');
          wrap.querySelector('.add-msg a').onclick = close;
        } else if (res.empty) {
          link = res.empty.source;
          // Geen recept in de tekst onder de video
          const maker = res.sites[0] ? ` ${tt('De maker noemt wel {s}; misschien staat het daar.', { s: `<a href="https://${esc(res.sites[0])}" target="_blank" rel="noopener noreferrer">${esc(res.sites[0])}</a>` })}` : '';
          msg(`${tt('Onder deze video staat geen recept. Vaak vertelt de maker het in de video zelf.')}${maker}<button type="button" class="btn ghost" id="keepVideo">${tt('Toch bewaren, met foto en link')}</button>`, 'warn');
          $$('#keepVideo').onclick = () => openDraft(res.empty);
          showText(false);
        } else if (res.blocked && res.video) {
          link = res.url;
          msg(tt('De tekst onder deze video is nu niet op te halen bij <strong>{s}</strong>. Kopieer de tekst en plak hem hieronder, of kies een screenshot.', { s: esc(res.blocked) }), 'warn');
          showText();
        } else if (res.blocked) {
          msg(tt('<strong>{s}</strong> laat automatisch ophalen niet toe. Plak de recepttekst hieronder.', { s: esc(res.blocked) }), 'warn');
          showText();
        } else if (res.noRecipe) {
          msg(tt('Op deze pagina van <strong>{s}</strong> staat geen recept dat de app kan lezen. Plak de recepttekst hieronder.', { s: esc(res.noRecipe) }), 'warn');
          showText();
        } else {
          if (res.partial) toast(res.draft.ingredients ? tt('Alleen de ingrediënten stonden onder de video') : tt('Alleen de bereiding stond onder de video'));
          openDraft(res.draft);
        }
      } catch (e) {
        const u = $$('[name=url]').value.trim();
        if (e.status !== 429 && !/foutmelding \(\d+\)|returned an error \(\d+\)|Plak eerst|Paste an address|Log eerst|Log in first/.test(e.message) && /\S+\.\S+/.test(u)) reportFail(u, 'error');
        msg(esc(e.message), 'bad');
      } finally {
        busy(false);
      }
    };
    $$('#urlForm').addEventListener('submit', e => { e.preventDefault(); go(); });

    // Screenshots omzetten: kiezen, plakken met de knop, of plakken met het toetsenbord terwijl dit venster open is
    let shotBusy = false;
    const fromShots = async blobs => {
      if (shotBusy || !blobs.length) return;
      shotBusy = true; msg('');
      $$('#partShot').classList.add('busy');
      try {
        const text = await ocrImages(blobs, t => msg(esc(t)));
        const draft = fromPaste(text);
        if (!draft || (!draft.ingredients && !draft.steps)) {
          msg(tt('In deze screenshot vond Ricetta geen recept. De gelezen tekst staat hieronder; pas hem aan of plak zelf de tekst.'), 'warn');
          showText(); $$('#pasteText').value = text;
          return;
        }
        draft.fromScreenshot = true;
        if (ocrImages.photo) { try { draft.photo = await resizeImage(ocrImages.photo); } catch { /* zonder foto */ } }
        if (!draft.foundSections) toast(tt('Geen kopjes gevonden: controleer ingrediënten en bereiding'));
        openDraft(draft);
        toast(tt('Recept gelezen: kijk het even na'));
      } catch (e) {
        msg(esc(e.message || tt('Het lezen van de screenshot lukte niet.')), 'bad');
      } finally {
        shotBusy = false; $$('#partShot')?.classList.remove('busy');
      }
    };
    $$('#shotInput').addEventListener('change', e => fromShots([...e.target.files]));
    $$('#shotPaste').onclick = async () => {
      try {
        if (!navigator.clipboard?.read) throw new Error();
        const blobs = [];
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find(t => t.startsWith('image/'));
          if (type) blobs.push(await item.getType(type));
        }
        if (!blobs.length) return msg(tt('Er staat geen screenshot op het klembord. Maak een screenshot, tik erop en kies Kopieer.'), 'warn');
        fromShots(blobs);
      } catch { msg(tt('Plakken lukt hier niet; kies de screenshot met Kies foto.'), 'warn'); }
    };
    const onPaste = e => {
      if (!document.body.contains(wrap)) return document.removeEventListener('paste', onPaste);
      const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault();
      fromShots(files);
    };
    document.addEventListener('paste', onPaste);

    $$('#textBtn').onclick = () => {
      const draft = fromPaste($$('#pasteText').value);
      if (!draft) { $$('#pasteText').focus(); return; }
      if (!draft.foundSections) toast(tt('Geen kopjes gevonden: controleer ingrediënten en bereiding'));
      openDraft(draft);
    };
  }

  /* ---------- Postvak: recepten die vanuit Safari zijn gedeeld ---------- */

  // Code voor de opdracht 'Ricetta importeren' (taak 'Voer JavaScript uit op webpagina').
  // Leest het recept uit de pagina die al in Safari geladen is.
  const SHARE_JS = `var d={url:location.href,title:document.title,jsonld:[],og:{},text:''};` +
    `document.querySelectorAll('script[type="application/ld+json"]').forEach(function(s){d.jsonld.push(s.textContent)});` +
    `['og:title','og:image','og:description'].forEach(function(k){var m=document.querySelector('meta[property="'+k+'"],meta[name="'+k+'"]');if(m)d.og[k]=m.content});` +
    `d.text=(document.body.innerText||'').slice(0,30000);completion(JSON.stringify(d));`;

  let inbox = [];

  let lastCheck = 0;
  // Eén toestel tegelijk, en eerst gelijk met de server: anders overschrijft dit toestel een nieuwere lijst van een ander toestel.
  // Dan verwerken, weer naar de server, en pas dan uit het postvak: zo ziet de Paklijst een boodschap nooit even als verdwenen (= gekocht).
  let shopBusy = false, shopRetry = null;
  const shopBy = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const later = ms => { clearTimeout(shopRetry); shopRetry = setTimeout(() => checkInbox(), ms); };
  async function takeShopping() {
    if (shopBusy) return;
    shopBusy = true;
    let claimed = false;
    const start = Date.now();
    try {
      claimed = (await Sync.call('inbox_claim', { by: shopBy }).catch(e => { if (/Onbekende actie/.test(e.message)) return { ok: true }; throw e; })).ok;
      if (!claimed) return later(65000);   // een ander toestel is bezig; komt dat niet af, dan doen wij het straks
      if (!await Sync.syncFresh()) return;
      // Opnieuw kijken wat er ligt: een ander toestel kan het intussen hebben verwerkt
      const msgs = (await Sync.call('inbox_list', { v: 2 })).filter(x => x.data && x.data.kind === 'shopping');
      if (!msgs.length) return;
      if (Date.now() - start > 45000) return later(1000);   // te traag (of de app stond stil): de beurt is bijna voorbij
      const { n, name } = await Shopping.applyLinked(msgs);
      if (n) toast(tn(n, '{n} boodschap uit de Paklijst op je lijstje {l} gezet', '{n} boodschappen uit de Paklijst op je lijstje {l} gezet', { l: name }));
      if ((location.hash || '').startsWith('#/boodschappen')) Shopping.render(document.getElementById('view'));
      if (!await Sync.syncFresh()) return;   // blijft in het postvak; de lijst weet welke berichten al zijn verwerkt
      for (const m of msgs) await Sync.call('inbox_delete', { id: m.id });
    } catch { /* volgende keer opnieuw */ } finally {
      shopBusy = false;
      if (claimed) Sync.call('inbox_claim', { by: shopBy, release: true }).catch(() => {});
    }
  }
  async function checkInbox({ maxAge = 0 } = {}) {
    if (Sync.status().state !== 'on') { inbox = []; renderBanner(); return inbox; }
    if (maxAge && Date.now() - lastCheck < maxAge) { renderBanner(); return inbox; }
    lastCheck = Date.now();
    try { inbox = await Sync.call('inbox_list', { v: 3 }); } catch { /* volgende keer opnieuw */ }
    // Boodschappen uit de Paklijst: meteen op het lijstje Vakantie zetten (of er weer af halen)
    const shop = inbox.filter(x => x.data && x.data.kind === 'shopping');
    if (shop.length) {
      inbox = inbox.filter(x => !shop.includes(x));
      await takeShopping();
    }
    renderBanner();
    return inbox;
  }

  // Melding bovenaan het overzicht
  function renderBanner() {
    const el = document.getElementById('inboxBanner');
    if (!el) return;
    const ask = inbox.length ? '' : Plannen.bannerHtml() || Connecties.bannerHtml();   // iemand vraagt je om samen te plannen, of om een connectie
    el.hidden = !inbox.length && !ask;
    if (ask) { el.innerHTML = ask; Plannen.bind(el); Connecties.bindBanner(el); return; }
    if (!inbox.length) return;
    const first = inbox[0].data || {};
    if (first.kind === 'recipe' || first.kind === 'week') {   // recept of weekplanning van een andere gebruiker
      const week = first.kind === 'week';
      el.innerHTML = `
        <div class="acc-avatar inbox-av" aria-hidden="true">${esc((first.from?.name || '?').charAt(0).toUpperCase())}</div>
        <div class="inbox-text"><strong>${tt(week ? '{n} stuurde je een weekplanning' : '{n} stuurde je een recept', { n: esc(first.from?.name || tt('Iemand')) })}${inbox.length > 1 ? ` <span class="req-count">+${inbox.length - 1}</span>` : ''}</strong>
          <small>${esc(week ? Weeks.receivedTitle(first) : oneLine(first.title || ''))}${first.message ? ` · “${esc(first.message)}”` : ''}</small></div>
        <a class="btn small" href="#/ontvangen/${inbox[0].id}">${tt('Bekijken')}</a>`;
      return;
    }
    el.innerHTML = `
      <div class="inbox-text"><strong>${tn(inbox.length, '{n} recept gedeeld', '{n} recepten gedeeld')}</strong>
        <small>${esc(oneLine(first.title || '').slice(0, 60))}</small></div>
      <button class="btn small" id="inboxOpen">${tt('Bekijken')}</button>
      <button class="inbox-del" id="inboxDel" aria-label="${tt('Weggooien')}">×</button>`;
    el.querySelector('#inboxOpen').onclick = () => openInboxItem(inbox[0]);
    el.querySelector('#inboxDel').onclick = async () => {
      if (!confirm(tt('"{t}" uit het postvak weggooien?', { t: oneLine(first.title || tt('Dit recept')) }))) return;
      await Sync.call('inbox_delete', { id: inbox[0].id }).catch(() => {});
      inbox.shift(); renderBanner();
    };
  }

  async function openInboxItem(item) {
    const page = item.data || {};
    const btn = document.getElementById('inboxOpen');
    if (btn) { btn.disabled = true; btn.textContent = tt('Bezig…'); }
    try {
      const same = state.recipes.find(r => r.source && r.source.replace(/\/$/, '') === String(page.url).replace(/\/$/, ''));
      if (same && !confirm(tt('"{t}" staat er al. Toch nog een keer toevoegen?', { t: same.title }))) {
        await Sync.call('inbox_delete', { id: item.id }).catch(() => {});
        inbox = inbox.filter(x => x !== item); renderBanner();
        return;
      }
      const site = hostOf(page.url);
      // Een video van Instagram of TikTok die je vanuit die app deelde: de tekst eronder ophalen
      if (isVideo(page.url)) {
        let res = null;
        try { res = await importVideo(page.url, () => {}, !!same); } catch (e) { toast(e.message); return; }
        const draft = res && (res.draft || res.empty);
        if (res?.duplicate) {
          await Sync.call('inbox_delete', { id: item.id }).catch(() => {});
          inbox = inbox.filter(x => x !== item); renderBanner();
          toast(tt('Dit recept staat er al:') + ' ' + res.duplicate.title); return;
        }
        if (!draft) {   // blijft in het postvak tot je hem bewaart of weggooit
          openSheet({ url: page.url, inboxId: item.id, message: tt('De tekst onder deze video is nu niet op te halen bij <strong>{s}</strong>. Kopieer de tekst en plak hem hieronder, of kies een screenshot.', { s: esc(res?.blocked || site) }) });
          return;
        }
        if (res.empty) toast(tt('Geen recept gevonden, wel de naam, foto en link'));
        delete draft.imageUrl; delete draft.foundSections;
        draft._inboxId = item.id;
        state.draft = draft;
        location.hash = '#/new';
        return;
      }
      // Alleen een adres, of een pagina die de iPhone niet mocht ophalen: via de server proberen
      if (page.blocked || (!page.jsonld && !page.text)) {
        let fetched = null;
        try { fetched = await Sync.call('fetch', { url: page.url }); }
        catch (e) { if (e.status === 429) { openSheet({ url: page.url, inboxId: item.id, message: esc(e.message) }); return; } /* daggrens: blijft in het postvak voor morgen; anders geen verbinding */ }
        if (fetched && !fetched.blocked && fetched.status < 400 && findRecipe(fetched.jsonld || [])) {
          Object.assign(page, { jsonld: fetched.jsonld, og: fetched.og, title: fetched.title, text: '' });
        } else {
          reportFail(page.url, 'iphone');
          await Sync.call('inbox_delete', { id: item.id }).catch(() => {});
          inbox = inbox.filter(x => x !== item); renderBanner();
          openSheet({ url: page.url, message: tt('<strong>{s}</strong> laat automatisch ophalen niet toe. Open het recept, kopieer de tekst en plak hem hieronder.', { s: esc(site) }) });
          return;
        }
      }
      const recipe = findRecipe(page.jsonld || []);
      let draft;
      if (recipe) {
        draft = fromRecipe(recipe, { og: page.og || {}, title: page.title || '' });
      } else {
        // Geen receptgegevens op de pagina: de tekst van de pagina proberen
        draft = fromText(page.text || page.title || '') || { title: page.title || '' };
        toast(tt('Geen receptgegevens gevonden: controleer naam, ingrediënten en bereiding'));
        draft.imageUrl = (page.og || {})['og:image'] || '';
      }
      draft.source = page.url;
      if (draft.imageUrl) {
        try {
          const img = await Sync.call('image', { url: new URL(draft.imageUrl, page.url).href });
          draft.photo = await resizeImage(img.data);
        } catch { /* zonder foto verder */ }
      }
      delete draft.imageUrl; delete draft.foundSections; delete draft.fromScreenshot;
      draft._inboxId = item.id;   // wordt na 'Bewaar' uit het postvak gehaald
      state.draft = draft;
      location.hash = '#/new';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = tt('Bekijken'); }
    }
  }

  async function doneInbox(id) {
    await Sync.call('inbox_delete', { id }).catch(() => {});
    inbox = inbox.filter(x => x.id !== id);
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkInbox(); });

  const inboxItem = id => inbox.find(x => x.id === id);
  async function dropInbox(id) {
    await Sync.call('inbox_delete', { id }).catch(() => {});
    inbox = inbox.filter(x => x.id !== id);
    renderBanner();
  }

  return { openSheet, fromText, fromPaste, fromCaption, importUrl, ocrImages, cleanOcr, findRecipe, fromRecipe, minutes, checkInbox, renderBanner, doneInbox, inboxItem, dropInbox, SHARE_JS };
})();
