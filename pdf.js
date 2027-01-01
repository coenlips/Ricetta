// Recept als pdf (A4) in de stijl van een kookmagazine, met QR-code naar een deellink.
// De bladzijde wordt op een canvas getekend en als afbeelding in een eenvoudige pdf gezet
// (werkt zonder internet en zonder externe bibliotheken, behalve de meegeleverde QR-maker).
const RecipePdf = (() => {
  const MM = 7.5;                       // pixels per millimeter (≈ 190 dpi)
  const W = 210 * MM, H = 297 * MM;
  const C = { red: '#c62d1f', redDark: '#8e1a12', cream: '#f7f2e8', paper: '#fffdf8', teal: '#5fa3a0', mustard: '#a8821f', ink: '#2b1d14', muted: '#7a6a5c', line: '#e3d8c4', light: '#f0624f' };
  const SANS = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
  const mm = v => v * MM;
  const pt = v => v * 0.3528 * MM;      // punten naar pixels

  let qrLoading = null;
  const loadQr = () => qrLoading || (qrLoading = new Promise((ok, fail) => {
    if (window.qrcode) return ok();
    const s = document.createElement('script');
    s.src = 'vendor/qrcode.js'; s.onload = ok; s.onerror = () => { qrLoading = null; fail(new Error(tt('De QR-maker kon niet worden geladen.'))); };
    document.head.appendChild(s);
  }));
  const loadImg = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  // Tekst met letterafstand (canvas kan dat niet overal zelf)
  function spaced(ctx, text, x, y, spacing, align = 'left') {
    const chars = [...text];
    const w = chars.reduce((s, c) => s + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
    let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const prev = ctx.textAlign; ctx.textAlign = 'left';
    for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + spacing; }
    ctx.textAlign = prev;
    return w;
  }
  const spacedWidth = (ctx, text, spacing) => [...text].reduce((s, c) => s + ctx.measureText(c).width, 0) + spacing * ([...text].length - 1);
  function wrap(ctx, text, width) {
    const words = text.split(/\s+/), out = [];
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width <= width || !line) line = t; else { out.push(line); line = w; }
    }
    if (line) out.push(line);
    return out;
  }
  const dashed = (ctx, x1, y, x2, color = C.line, w = mm(.25)) => { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash([mm(1), mm(.8)]); ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore(); };
  const hline = (ctx, x1, y, x2, color, w) => { ctx.fillStyle = color; ctx.fillRect(x1, y, x2 - x1, w); };
  const fmtTime = m => { m = +m || 0; return m >= 60 ? `${Math.floor(m / 60)} u${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
  const lines = s => String(s || '').split('\n').map(l => l.trim()).filter(Boolean);

  // Plaatjes zonder vaste maat (getekende borden, svg) eerst op 800×600 tekenen, zodat het uitsnijden klopt
  const rasterImg = img => { if (!img || !/^data:image\/svg|\.svg(\?|$)/i.test(img.src)) return img; const c = document.createElement('canvas'); c.width = 800; c.height = 600; c.getContext('2d').drawImage(img, 0, 0, 800, 600); return c; };
  function drawCover(ctx, img, x, y, w, h) {
    const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  }
  // Zilveren vork van het logo (plaatje met 10px ruimte rondom voor de schaduw; de vork zelf is 469px hoog)
  let forkImg = null;
  const loadFork = () => forkImg ? Promise.resolve(forkImg) : new Promise(res => {
    const i = new Image(); i.onload = () => { forkImg = i; res(i); }; i.onerror = () => res(null); i.src = 'images/fork.png';
  });
  // Logo: vork + RICETTA, net als in de app (vork even hoog als de letters, ruimte tot de R gelijk aan die tussen R en I)
  function wordmark(ctx, x, y, size, align = 'left') {
    ctx.font = `400 ${size}px "Bebas Neue"`;
    const tw = spacedWidth(ctx, 'RICETTA', size * .05);
    const k = forkImg ? size * .7 / 469 : 0;                   // schaal van het vorkplaatje
    const fw = forkImg ? 79 * k : 0, gap = forkImg ? size * .077 - 10 * k : 0;
    const w = fw + gap + tw, x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if (forkImg) ctx.drawImage(forkImg, x0, y - size * .7 - 10 * k, fw, 489 * k);
    const tx = x0 + fw + gap;
    const g = ctx.createLinearGradient(tx, y - size, tx + tw, y);
    [[0, C.redDark], [.32, C.red], [.46, C.light], [.6, C.red], [1, C.redDark]].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; spaced(ctx, 'RICETTA', tx, y, size * .05);
  }
  function stat(ctx, label, value, cx, y) {
    ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(6.5)}px Oswald`; spaced(ctx, label.toUpperCase(), cx, y, pt(6.5) * .18, 'center');
    ctx.fillStyle = C.ink; ctx.font = `400 ${pt(15)}px "Bebas Neue"`; spaced(ctx, value.toUpperCase(), cx, y + pt(15) * .95, pt(15) * .04, 'center');
  }

  // Lijsten (ingrediënten en stappen) opmaken als blokken met hoogte; daarna over kolommen verdelen
  function blocks(ctx, kind, list, width, s) {
    const out = []; let n = 0;
    const fs = pt(8.2 * s), lh = fs * 1.36;
    for (const l of list) {
      if (l.startsWith('#')) { out.push({ type: 'sub', text: l.replace(/^#+\s*/, '').toUpperCase(), h: pt(8 * s) + mm(3.6) }); continue; }
      ctx.font = `400 ${fs}px ${SANS}`;
      if (kind === 'ing') { const t = wrap(ctx, l, width - mm(4)); out.push({ type: 'ing', lines: t, h: t.length * lh + mm(1.5) }); }
      else { const t = wrap(ctx, l, width - mm(8.2)); out.push({ type: 'step', n: ++n, lines: t, h: Math.max(t.length * lh, mm(5.4)) + mm(1.8) }); }
    }
    return { items: out, fs, lh };
  }
  function drawBlock(ctx, b, x, y, width, fs, lh, s) {
    if (b.type === 'sub') { ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(8 * s)}px Oswald`; spaced(ctx, b.text, x, y + mm(2.2) + pt(8 * s) * .8, pt(8 * s) * .16); return; }
    ctx.font = `400 ${fs}px ${SANS}`; ctx.fillStyle = C.ink; ctx.textBaseline = 'alphabetic';
    if (b.type === 'ing') {
      ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(x + mm(.8), y + mm(.75) + lh * .45, mm(.8), 0, 7); ctx.fill();
      ctx.fillStyle = C.ink; b.lines.forEach((t, i) => ctx.fillText(t, x + mm(4), y + mm(.75) + fs + i * lh - fs * .12));
      dashed(ctx, x, y + b.h - mm(.2), x + width);
    } else {
      const r = mm(2.7), cx = x + r, cy = y + mm(.9) + r;
      ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff8ee'; ctx.font = `400 ${pt(9.5 * s)}px "Bebas Neue"`; ctx.textAlign = 'center'; ctx.fillText(String(b.n), cx, cy + pt(9.5 * s) * .36); ctx.textAlign = 'left';
      ctx.font = `400 ${fs}px ${SANS}`; ctx.fillStyle = C.ink;
      b.lines.forEach((t, i) => ctx.fillText(t, x + mm(8.2), y + mm(.9) + fs + i * lh - fs * .1));
    }
  }
  function heading(ctx, text, x, y, width) {
    ctx.fillStyle = C.ink; ctx.font = `400 ${pt(17)}px "Bebas Neue"`;
    const w = spaced(ctx, text.toUpperCase(), x, y + pt(17) * .8, pt(17) * .06);
    dashed(ctx, x + w + mm(3), y + pt(17) * .45, x + width, C.line, mm(.3));
  }
  // Blokken over kolommen verdelen; geeft terug wat niet meer paste
  function flow(items, cols, top, bottom) {
    const placed = []; let c = 0, y = top;
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      // kopje niet onderaan een kolom laten hangen
      const need = b.type === 'sub' && items[i + 1] ? b.h + items[i + 1].h : b.h;
      if (y + need > bottom && y > top) { c++; y = top; }
      if (c >= cols.length) return { placed, rest: items.slice(i) };
      placed.push({ b, x: cols[c].x, y, w: cols[c].w }); y += b.h;
    }
    return { placed, rest: [] };
  }

  function promo(ctx, url, from, txt = {}) {
    const x = mm(14), w = mm(182), h = mm(28), y = H - mm(14) - h;   // ruimte eronder voor de bronregel
    ctx.fillStyle = C.paper; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.teal; ctx.lineWidth = mm(.3);
    ctx.strokeRect(x + mm(.15), y + mm(.15), w - mm(.3), h - mm(.3)); ctx.strokeRect(x + mm(.9), y + mm(.9), w - mm(1.8), h - mm(1.8));
    // QR-code
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), size = mm(20), qx = x + mm(4), qy = y + (h - size) / 2, cell = size / n;
    ctx.fillStyle = '#fff'; ctx.fillRect(qx - mm(1), qy - mm(1), size + mm(2), size + mm(2));
    ctx.fillStyle = C.ink;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(qx + c * cell, qy + r * cell, cell + .6, cell + .6);
    const tx = qx + size + mm(5), tw = mm(102);
    ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(8)}px Oswald`; spaced(ctx, tt('SCAN EN KOOK MEE'), tx, y + mm(7), pt(8) * .2);
    ctx.fillStyle = C.ink; ctx.font = `400 ${pt(13.5)}px "Bebas Neue"`; spaced(ctx, txt.head || tt('ZET DIT RECEPT MET ÉÉN TIK IN JE EIGEN RICETTA'), tx, y + mm(12.6), pt(13.5) * .04);
    ctx.fillStyle = C.muted; ctx.font = `400 ${pt(7.6)}px ${SANS}`;
    wrap(ctx, txt.body || tt('Scan de code met je telefoon. Heb je Ricetta nog niet? Dan maak je meteen kennis met de app: al je recepten bij elkaar, een kookstand met timers, een slimme boodschappenlijst en recepten delen met je keukenbrigade.'), tw)
      .slice(0, 3).forEach((t, i) => ctx.fillText(t, tx, y + mm(17) + i * pt(7.6) * 1.35));
    ctx.save(); ctx.strokeStyle = C.line; ctx.lineWidth = mm(.3); ctx.setLineDash([mm(1), mm(.8)]); ctx.beginPath(); ctx.moveTo(x + w - mm(44), y + mm(5)); ctx.lineTo(x + w - mm(44), y + h - mm(5)); ctx.stroke(); ctx.restore();
    wordmark(ctx, x + w - mm(5), y + mm(14.5), pt(26), 'right');
    ctx.fillStyle = C.muted; ctx.font = `500 ${pt(6.5)}px Oswald`;
    const by = from ? `LE RICETTE DI ${from.toUpperCase()}` : tt('GEDEELD VIA RICETTA');
    let fsz = pt(6.5); while (spacedWidth(ctx, by, fsz * .16) > mm(36) && fsz > pt(4.5)) { fsz *= .92; ctx.font = `500 ${fsz}px Oswald`; }
    spaced(ctx, by, x + w - mm(5), y + mm(20.5), fsz * .16, 'right');
    return { qr: [qx, qy, size] };
  }

  // Bron van het recept, vlak onder het vak met de QR-code
  function sourceLine(ctx, src, from) {
    let site = String(src); try { site = new URL(src).hostname.replace(/^www\./, ''); } catch { /* geen geldig adres: tekst zo laten */ }
    const y = H - mm(14) + mm(4.6), x = mm(14);
    ctx.save(); ctx.font = `500 ${pt(6.5)}px Oswald`; ctx.fillStyle = C.mustard;
    spaced(ctx, 'BRON', x, y, pt(6.5) * .18);
    const bw = spacedWidth(ctx, 'BRON', pt(6.5) * .18) + mm(2.5);
    ctx.font = `400 ${pt(8)}px ${SANS}`; ctx.fillStyle = C.muted;
    const pre = tt('Dit recept komt van '), post = from ? tt(' en is door {f} opgeslagen in Ricetta.', { f: from }) : tt(' en is opgeslagen in Ricetta.');
    ctx.fillText(pre, x + bw, y);
    const sx = x + bw + ctx.measureText(pre).width;
    ctx.fillStyle = C.ink; ctx.fillText(site, sx, y);
    ctx.fillStyle = C.muted; ctx.fillText(post, sx + ctx.measureText(site).width, y);
    ctx.restore();
  }

  function newPage() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.red; for (let x = 0; x < W; x += mm(14)) ctx.fillRect(x, 0, mm(7), mm(7));
    return { cv, ctx };
  }

  async function render(r, { url, from, placeholder }) {
    await Promise.all([...['400 40px "Bebas Neue"', '500 20px Oswald'].map(f => document.fonts.load(f).catch(() => {})), loadFork()]);
    await loadQr();
    const img = rasterImg(await loadImg(r.photo || placeholder));
    const pages = [];
    let { cv, ctx } = newPage(); pages.push(cv);
    // Foto
    const photoH = mm(78);
    if (img) drawCover(ctx, img, 0, mm(7), W, photoH); else { ctx.fillStyle = C.line; ctx.fillRect(0, mm(7), W, photoH); }
    // Vaandel met de titel
    let ts = pt(30), title = (r.title || tt('Recept')).toUpperCase(), tl;
    ctx.font = `400 ${ts}px "Bebas Neue"`;
    while (spacedWidth(ctx, title, ts * .05) > mm(150) && ts > pt(20)) { ts *= .94; ctx.font = `400 ${ts}px "Bebas Neue"`; }
    tl = spacedWidth(ctx, title, ts * .05) > mm(150) ? wrap(ctx, title, mm(150)) : [title];
    const bw = Math.max(...tl.map(t => spacedWidth(ctx, t, ts * .05))) + mm(18), bh = tl.length * ts * 1.02 + mm(6), bx = (W - bw) / 2, by = mm(7) + photoH - mm(12);
    ctx.fillStyle = C.redDark;
    const tail = (x0, dir) => { ctx.beginPath(); const ty = by + mm(3), th = bh, tw = mm(10); if (dir < 0) { ctx.moveTo(x0, ty); ctx.lineTo(x0 + tw, ty); ctx.lineTo(x0 + tw, ty + th); ctx.lineTo(x0, ty + th); ctx.lineTo(x0 + tw * .32, ty + th / 2); } else { ctx.moveTo(x0, ty); ctx.lineTo(x0 + tw, ty); ctx.lineTo(x0 + tw * .68, ty + th / 2); ctx.lineTo(x0 + tw, ty + th); ctx.lineTo(x0, ty + th); } ctx.closePath(); ctx.fill(); };
    tail(bx - mm(7), -1); tail(bx + bw - mm(3), 1);
    ctx.fillStyle = C.red; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(255,248,238,.85)'; ctx.lineWidth = mm(.4); ctx.strokeRect(bx + mm(1.6), by + mm(1.6), bw - mm(3.2), bh - mm(3.2));
    ctx.fillStyle = '#fff8ee'; ctx.font = `400 ${ts}px "Bebas Neue"`;
    tl.forEach((t, i) => spaced(ctx, t, W / 2, by + mm(3.4) + ts * .82 + i * ts * 1.02, ts * .05, 'center'));
    let y = by + bh + mm(6);
    // Soort gerecht en omschrijving
    const kick = [...(r.courses || []), ...(r.categories || [])].slice(0, 3).join(' · ').toUpperCase();
    if (kick) { ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(8)}px Oswald`; spaced(ctx, kick, W / 2, y, pt(8) * .2, 'center'); y += mm(5.5); }
    if (r.description) { ctx.fillStyle = C.muted; ctx.font = `italic 400 ${pt(10.5)}px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText(r.description, W / 2, y, mm(170)); ctx.textAlign = 'left'; y += mm(4); }
    // Porties en tijd tussen dubbele lijnen
    y += mm(2);
    const dbl = yy => { hline(ctx, mm(14), yy, W - mm(14), C.teal, mm(.35)); hline(ctx, mm(14), yy + mm(.9), W - mm(14), C.teal, mm(.35)); };
    dbl(y);
    const stats = [[tt('Porties'), String(r.servings || '')], [tt('Voorbereiden'), r.prepTime ? fmtTime(r.prepTime) : ''], [tt('Kooktijd'), r.cookTime ? fmtTime(r.cookTime) : '']].filter(s => s[1]);
    stats.forEach((s, i) => stat(ctx, s[0], s[1], W / 2 + (i - (stats.length - 1) / 2) * mm(38), y + mm(5.5)));
    y += mm(14); dbl(y);
    const top = y + mm(6);
    // Ingrediënten links, bereiding in twee kolommen rechts; zo nodig kleiner, en anders verder op een tweede bladzijde
    const promoTop = H - mm(42) - mm(5);
    const ingX = mm(14), ingW = mm(56), stX = mm(77), stW = mm(56.5), stX2 = stX + stW + mm(6);
    let s = 1, ing, st, fIng, fSt;
    for (; s >= .7; s -= .03) {
      ing = blocks(ctx, 'ing', ingrForShow(r).map(l => l.replace(/^@\s*/, '')), ingW, s); st = blocks(ctx, 'step', lines(r.steps).map(noAt), stW, s);
      fIng = flow(ing.items, [{ x: ingX, w: ingW }], top + mm(9), promoTop);
      fSt = flow(st.items, [{ x: stX, w: stW }, { x: stX2, w: stW }], top + mm(9), promoTop);
      if (!fIng.rest.length && !fSt.rest.length) break;
    }
    s = Math.max(s, .7);
    heading(ctx, tt('Ingrediënten'), ingX, top, ingW);
    heading(ctx, tt('Bereiding'), stX, top, stX2 + stW - stX);
    fIng.placed.forEach(p => drawBlock(ctx, p.b, p.x, p.y, p.w, ing.fs, ing.lh, s));
    fSt.placed.forEach(p => drawBlock(ctx, p.b, p.x, p.y, p.w, st.fs, st.lh, s));
    const links = [{ page: 0, ...promo(ctx, url, from) }];
    if (r.source) sourceLine(ctx, r.source, from);
    // Wat niet paste: op volgende bladzijden in drie kolommen
    let restIng = fIng.rest, restSt = fSt.rest;
    while (restIng.length || restSt.length) {
      ({ cv, ctx } = newPage()); pages.push(cv);
      wordmark(ctx, mm(14), mm(20), pt(18));
      ctx.fillStyle = C.muted; ctx.font = `500 ${pt(7)}px Oswald`; spaced(ctx, `${(r.title || '').toUpperCase()} · VERVOLG`, W - mm(14), mm(19), pt(7) * .18, 'right');
      const cols = [0, 1, 2].map(i => ({ x: mm(14) + i * mm(62), w: mm(56) }));
      let yy = mm(30);
      if (restIng.length) { heading(ctx, tt('Ingrediënten (vervolg)'), mm(14), yy, mm(182)); const f = flow(restIng, cols, yy + mm(9), H - mm(16)); f.placed.forEach(p => drawBlock(ctx, p.b, p.x, p.y, p.w, ing.fs, ing.lh, s)); restIng = f.rest; yy = Math.max(...f.placed.map(p => p.y + p.b.h), yy) + mm(8); }
      if (!restIng.length && restSt.length) { heading(ctx, 'Bereiding (vervolg)', mm(14), yy, mm(182)); const f = flow(restSt, cols, yy + mm(9), H - mm(16)); f.placed.forEach(p => drawBlock(ctx, p.b, p.x, p.y, p.w, st.fs, st.lh, s)); restSt = f.rest; }
      if (pages.length > 4) break;
    }
    return { pages, links };
  }

  // Eenvoudige pdf met per bladzijde één JPEG-afbeelding en een klikbare link op de QR-code
  async function toPdf(pages, links, url, title) {
    const enc = new TextEncoder(), parts = [], offsets = [];
    let size = 0;
    const add = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; };
    const obj = (n, body) => { offsets[n] = size; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
    const jpgs = await Promise.all(pages.map(cv => new Promise(ok => cv.toBlob(b => b.arrayBuffer().then(a => ok(new Uint8Array(a))), 'image/jpeg', .88))));
    const pw = 595.28, ph = 841.89, k = pw / W;
    const esc = s => String(s).replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7e]/g, '');
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = pages.length, first = 4, per = 5;   // 1 catalog, 2 pages, 3 info; per bladzijde: page, content, image en twee links
    obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => add(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${first + i * per} 0 R`).join(' ')}] >>`));
    obj(3, () => add(`<< /Title (${esc(title)}) /Creator (Ricetta) /Producer (Ricetta) >>`));
    pages.forEach((cv, i) => {
      const pn = first + i * per, cn = pn + 1, im = pn + 2;
      // links op deze bladzijde: de QR-code (naar de deellink) en eventueel de bron van het recept
      const ls = links.filter(x => x.page === i).flatMap(x => [x.qr && { r: [x.qr[0], x.qr[1], x.qr[2], x.qr[2]], u: x.url || url }, x.src && { r: x.src, u: x.srcUrl }]).filter(Boolean).slice(0, 2);
      obj(pn, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im${i} ${im} 0 R >> >> /Contents ${cn} 0 R${ls.length ? ` /Annots [${ls.map((_, j) => `${pn + 3 + j} 0 R`).join(' ')}]` : ''} >>`));
      const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im${i} Do Q`;
      obj(cn, () => { add(`<< /Length ${content.length} >>\nstream\n`); add(content); add('\nendstream'); });
      obj(im, () => { add(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgs[i].length} >>\nstream\n`); add(jpgs[i]); add('\nendstream'); });
      [0, 1].forEach(j => obj(pn + 3 + j, () => {
        const l = ls[j];
        if (!l) { add('null'); return; }
        const [x, y, w, h] = l.r, x1 = x * k, y1 = ph - (y + h) * k, x2 = (x + w) * k, y2 = ph - y * k;
        add(`<< /Type /Annot /Subtype /Link /Rect [${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}] /Border [0 0 0] /A << /S /URI /URI (${esc(l.u)}) >> >>`);
      }));
    });
    const total = first + n * per, xref = size;
    add(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) add(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    add(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function make(r, opts) {
    const { pages, links } = await render(r, opts);
    return toPdf(pages, links, opts.url, r.title || tt('Recept'));
  }
  // Menukaart (A4) voor op tafel of om te versturen
  const MLEAF = 'M0,0 Q4,-6 8,-5 L10,-10 L14,-6 Q18,-9 22,-7 L25,-12 L28,-7 Q33,-8 36,-5 L42,0 L36,5 Q33,8 28,7 L25,12 L22,7 Q18,9 14,6 L10,10 L8,5 Q4,6 0,0Z';
  function holly(ctx, x, y, s, flip) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    const leaf = new Path2D(MLEAF);
    [[46, 30, -28, '#2f7a3d', 1], [44, 34, 200, '#3b8f4a', 1], [46, 31, 95, '#286c35', .8]].forEach(([tx, ty, rot, col, sc]) => {
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(rot * Math.PI / 180); ctx.scale(sc, sc); ctx.fillStyle = col; ctx.fill(leaf); ctx.restore();
    });
    [[42, 30, 5.5, '#c62d1f'], [51, 33, 5, '#b02418'], [45, 39, 5, '#d23a2a']].forEach(([cx, cy, r, col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); });
    ctx.restore();
  }
  function eggs(ctx, x, y, s, flip) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    const egg = (cx, cy, rx, ry, rot, col) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.fill(); ctx.restore(); };
    egg(38, 34, 13, 17, -.28, '#f2c94c'); egg(58, 38, 11, 14, .24, '#9fd3c7');
    ctx.fillStyle = '#fff'; [[55, 34, 2], [61, 40, 2], [56, 44, 1.6]].forEach(([cx, cy, r]) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); });
    ctx.restore();
  }
  async function menuCanvas(m, groups) {
    await Promise.all([...['400 40px "Bebas Neue"', '500 20px Oswald'].map(f => document.fonts.load(f).catch(() => {})), loadFork()]);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
    // kaart met gouden lijst
    const cx0 = mm(18), cy0 = mm(18), cw = W - mm(36), ch = H - mm(36);
    ctx.fillStyle = C.paper; ctx.fillRect(cx0, cy0, cw, ch);
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = mm(.6); ctx.strokeRect(cx0 + mm(5), cy0 + mm(5), cw - mm(10), ch - mm(10));
    ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = mm(.3); ctx.strokeRect(cx0 + mm(8), cy0 + mm(8), cw - mm(16), ch - mm(16));
    if (m.kind === 'kerst') { holly(ctx, cx0 - mm(8), cy0 - mm(8), mm(.42), false); holly(ctx, cx0 + cw + mm(8), cy0 - mm(8), mm(.42), true); }
    if (m.kind === 'pasen') { eggs(ctx, cx0 - mm(4), cy0 - mm(6), mm(.4), false); eggs(ctx, cx0 + cw + mm(4), cy0 - mm(6), mm(.4), true); }
    // kop
    let y = cy0 + mm(32);
    ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(11)}px Oswald`; spaced(ctx, tt('MENU'), W / 2, y, pt(11) * .34, 'center');
    let ts = pt(46); const title = (m.title || tt('Menu')).toUpperCase();
    ctx.font = `400 ${ts}px "Bebas Neue"`;
    while (spacedWidth(ctx, title, ts * .04) > cw - mm(40) && ts > pt(26)) { ts *= .94; ctx.font = `400 ${ts}px "Bebas Neue"`; }
    y += mm(4) + ts * .85; ctx.fillStyle = C.red; spaced(ctx, title, W / 2, y, ts * .04, 'center');
    const sub = [m.dateText, `${tn(m.persons, '{n} persoon', '{n} personen')}`].filter(Boolean).join(' · ');
    y += mm(9); ctx.fillStyle = C.muted; ctx.font = `italic 400 ${pt(12)}px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText(sub, W / 2, y); ctx.textAlign = 'left';
    const orn = yy => { ctx.fillStyle = '#c9a24a'; ctx.font = `400 ${pt(13)}px ${SANS}`; spaced(ctx, '✦ ✦ ✦', W / 2, yy, pt(13) * .4, 'center'); };
    y += mm(12); orn(y);
    // gangen en gerechten; ruimte gelijk verdelen over de kaart
    const nDish = groups.reduce((s, g) => s + g.dishes.length, 0);
    const avail = cy0 + ch - mm(30) - (y + mm(8));
    const rowH = Math.min(mm(34), avail / Math.max(1, nDish + groups.length * .75));
    const imgSize = Math.min(mm(25), rowH * .8);
    // Plaatjes zonder vaste maat (getekende borden, svg) eerst op 400×300 tekenen, zodat het uitsnijden klopt
    const imgs = (await Promise.all(groups.flatMap(g => g.dishes).map(r => loadImg(r.photo || r._ph)))).map(rasterImg);
    let k = 0;
    y += mm(8);
    for (const g of groups) {
      y += rowH * .45;
      ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(11)}px Oswald`; spaced(ctx, g.course.toUpperCase(), W / 2, y, pt(11) * .3, 'center');
      y += rowH * .3;
      for (const r of g.dishes) {
        const img = imgs[k++];
        ctx.font = `400 ${pt(24)}px "Bebas Neue"`;
        const t = (r.title || '').toUpperCase();
        let fs = pt(24); while (spacedWidth(ctx, t, fs * .03) > mm(110) && fs > pt(12)) { fs *= .94; ctx.font = `400 ${fs}px "Bebas Neue"`; }
        const tw = spacedWidth(ctx, t, fs * .03), blockW = imgSize + mm(5) + tw, bx = W / 2 - blockW / 2, cy = y + rowH / 2;
        if (img) {
          ctx.save(); ctx.beginPath(); ctx.arc(bx + imgSize / 2, cy, imgSize / 2, 0, 7); ctx.clip(); drawCover(ctx, img, bx, cy - imgSize / 2, imgSize, imgSize); ctx.restore();
          ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = mm(.4); ctx.beginPath(); ctx.arc(bx + imgSize / 2, cy, imgSize / 2 + mm(.8), 0, 7); ctx.stroke();
        }
        ctx.fillStyle = C.ink; spaced(ctx, t, bx + imgSize + mm(5), cy + fs * .32, fs * .03);
        y += rowH;
      }
    }
    orn(cy0 + ch - mm(22));
    wordmark(ctx, W / 2, cy0 + ch - mm(12), pt(14), 'center');
    return cv;
  }
  async function menu(m, groups) { return toPdf([await menuCanvas(m, groups)], [], '', m.title || tt('Menu')); }
  // Menukaart als afbeelding (jpg), om te delen in bijvoorbeeld WhatsApp
  async function menuImage(m, groups) {
    const cv = await menuCanvas(m, groups);
    return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error(tt('De afbeelding maken lukte niet.'))), 'image/jpeg', 0.9));
  }
  // Menukaart met daarachter alle volledige recepten, in één pdf
  const book = async (m, groups, recipes, opts) => bookOf([await menuCanvas(m, groups)], [], recipes, opts, m.title || tt('Menu'));
  async function bookOf(pages, links, recipes, { from, urlOf, placeholderOf, onStep }, title) {
    for (const [i, r] of recipes.entries()) {
      onStep && onStep(i + 1, recipes.length);
      const url = urlOf(r);
      const out = await render(r, { url, from, placeholder: placeholderOf(r) });
      out.links.forEach(l => links.push({ ...l, page: l.page + pages.length, url }));
      pages.push(...out.pages);
    }
    return toPdf(pages, links, '', title);
  }

  // Weekplanning (A4): zeven dagen onder elkaar, met onderaan het logo en de QR-code naar Ricetta
  const PEOPLE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#7a6a5c" stroke-width="1.7" stroke-linecap="round"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6"/></svg>');
  async function weekCanvas(d, { url, from }) {
    await Promise.all([...['400 40px "Bebas Neue"', '500 20px Oswald'].map(f => document.fonts.load(f).catch(() => {})), loadFork(), loadQr()]);
    const { cv, ctx } = newPage(), L = mm(14), R = W - mm(14), people = await loadImg(PEOPLE);
    ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(12)}px Oswald`; spaced(ctx, tt('Dit eten we').toUpperCase(), W / 2, mm(16.5), pt(12) * .22, 'center');
    ctx.fillStyle = C.red; ctx.font = `400 ${pt(62)}px "Bebas Neue"`; spaced(ctx, d.title.toUpperCase(), W / 2, mm(36), pt(62) * .04, 'center');
    ctx.fillStyle = C.muted; ctx.font = `400 ${pt(14)}px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText(d.sub, W / 2, mm(45)); ctx.textAlign = 'left';
    ctx.fillStyle = C.ink; ctx.fillRect(L, mm(50), R - L, mm(.45));
    const h = mm(28), ph = mm(24.2);
    for (const [i, day] of d.days.entries()) {
      const y = mm(50.6) + i * h, cy = y + h / 2;
      if (i) { ctx.save(); ctx.strokeStyle = '#cbbd9f'; ctx.lineWidth = mm(.25); ctx.setLineDash([mm(1), mm(.8)]); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); ctx.restore(); }
      ctx.fillStyle = C.mustard; ctx.font = `500 ${pt(11)}px Oswald`; spaced(ctx, day.name.toUpperCase(), L, cy - mm(3), pt(11) * .16);
      ctx.fillStyle = C.red; ctx.font = `400 ${pt(29)}px "Bebas Neue"`; ctx.fillText(day.date.toUpperCase(), L, cy + mm(6.5));
      const px = mm(57), pw = mm(45), n = Math.min(2, day.dishes.length), one = n === 2 ? (pw - mm(1.6)) / 2 : pw;
      for (let k = 0; k < n; k++) { const im = rasterImg(await loadImg(day.dishes[k].img)); if (im) drawCover(ctx, im, px + k * (one + mm(1.6)), y + (h - ph) / 2, one, ph); }
      const tx = mm(108.5), tw = mm(69);
      if (!day.dishes.length) { ctx.fillStyle = C.muted; ctx.font = `400 ${pt(12)}px ${SANS}`; ctx.fillText(tt('Nog niets gepland'), px, cy + mm(1.5)); continue; }
      // Zo groot als past: bij veel of lange namen kleiner, en als het dan nog niet past 'en n meer'
      let fs = pt(day.dishes.length > 1 ? 15 : 18), lines;
      for (;; fs *= .93) { ctx.font = `500 ${fs}px Oswald`; lines = day.dishes.map(x => wrap(ctx, String(x.title || '').toUpperCase(), tw)); if ((lines.flat().length * fs * 1.24 <= mm(25) && lines.flat().every(l => ctx.measureText(l).width <= tw)) || fs < pt(8.5)) break; }
      const cut = l => { if (ctx.measureText(l).width <= tw) return l; while (l && ctx.measureText(l + '…').width > tw) l = l.slice(0, -1); return l + '…'; };
      const max = Math.floor(mm(25) / (fs * 1.24)); let left = lines.length; const out = [];
      for (const l of lines) { if (out.length + l.length > max - (left > 1 ? 1 : 0)) break; out.push(...l); left--; }
      if (left) out.push(tt('en {n} meer', { n: left }).toUpperCase());
      ctx.fillStyle = C.ink; out.forEach((t, k) => ctx.fillText(cut(t), tx, cy + (k - (out.length - 1) / 2) * fs * 1.24 + fs * .36));
      ctx.fillStyle = C.muted; ctx.font = `500 ${pt(15)}px Oswald`; const c = String(day.persons), cw = ctx.measureText(c).width;
      ctx.fillText(c, R - cw, cy + pt(15) * .36); if (people) ctx.drawImage(people, R - cw - mm(7), cy - mm(2.9), mm(5.6), mm(5.6));
    }
    const { qr } = promo(ctx, url, from, { head: tt('PLAN JE EIGEN WEEK IN RICETTA'), body: tt('Scan de code met je telefoon. Al je recepten bij elkaar, een weekplanning, een kookstand met timers en een slimme boodschappenlijst.') });
    return { cv, links: [{ page: 0, qr, url }] };
  }
  async function weekImage(d, opts) {
    const { cv } = await weekCanvas(d, opts);
    return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error(tt('De afbeelding maken lukte niet.'))), 'image/jpeg', 0.9));
  }
  async function week(d, recipes, opts) { const { cv, links } = await weekCanvas(d, opts); return bookOf([cv], links, recipes, opts, d.title); }

  return { make, render, menu, menuImage, book, week, weekImage };
})();
