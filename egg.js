/* ---------- Verrassing: tik 5× snel op de vork in het logo ----------
   De vork vliegt uit het logo naar het midden, draait (wiebelend) spaghetti met tomatensaus op,
   legt het nestje op een bord ("Buon appetito!") en vliegt terug. Eén sliertje blijft onderaan
   liggen; dat kun je wegvegen of het verdwijnt vanzelf. Tik tijdens de animatie om over te slaan.
   Alles speelt zich af op een 'toneel' van 390×844 dat op het scherm wordt geschaald. */
const Egg = (() => {
  const W = 390, H = 844;
  let root, stage, busy = false, skip = false, noodT, taps = 0, tapT;
  const q = sel => root.querySelector(sel);
  const pasta = (d, len = true) => {
    const pl = len ? ' pathLength="100"' : '';
    return `<path class="eg-pd"${pl} d="${d}"/><path class="eg-pl"${pl} d="${d}"/>`;
  };
  const strand = (id, d) =>
    `<mask id="egm${id}" maskUnits="userSpaceOnUse" x="-100" y="0" width="600" height="900"><path class="eg-mk" pathLength="100" d="${d}"/></mask>` +
    `<g>${pasta(d)}<g mask="url(#egm${id})"><path class="eg-s1" pathLength="100" d="${d}"/><path class="eg-s2" pathLength="100" d="${d}"/></g></g>`;
  // Rode plekjes: per sliert 1 tot 3 plekken op een willekeurige plaats en lengte, zodat er geen patroon ontstaat
  function spots() {
    const n = 1 + Math.floor(Math.random() * 3), out = []; let pos = 0;
    for (let k = 0; k < n; k++) {
      const room = 100 - pos - (n - k) * 22; if (room < 4) break;
      const gap = 3 + Math.random() * room * .7, len = 8 + Math.random() * 14;
      out.push(gap.toFixed(1), len.toFixed(1)); pos += gap + len;
    }
    return '0 ' + out.join(' ') + ' ' + Math.max(1, 100 - pos).toFixed(1);
  }

  function build() {
    if (root) return;
    const loops = [[30, 8, -6, -18], [34, 9, 5, -9], [28, 7, -3, 0], [36, 10, 8, 9], [31, 8, -8, 17], [25, 6, 4, 24]];
    const nest = loops.map(([rx, ry, rot, y]) => {
      const d = `M ${-rx} ${y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
      return `<g transform="rotate(${rot})">${pasta(d)}<path class="eg-ph" pathLength="100" d="${d}" transform="translate(0 -1.5)"/>` +
        `<g class="eg-sauce" opacity="0"><path class="eg-s1" pathLength="100" d="${d}"/><path class="eg-s2" pathLength="100" d="${d}"/></g></g>`;
    }).join('');
    const nd = 'M8 40 C 40 10, 60 58, 95 34 S 150 8, 175 36 S 225 52, 242 22';
    root = document.createElement('div');
    root.className = 'egg';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="eg-dim"></div>
      <div class="eg-stage">
        <svg class="eg-str" viewBox="0 0 390 844">
          ${strand('L', 'M-30 520 C 40 470, 70 610, 120 540 S 160 440, 195 414')}
          ${strand('R', 'M420 600 C 340 650, 330 520, 280 560 S 220 450, 196 418')}
        </svg>
        <svg class="eg-plate" viewBox="0 0 260 92">
          <ellipse cx="130" cy="50" rx="128" ry="40" fill="rgb(0 0 0 / .25)"/>
          <ellipse cx="130" cy="44" rx="128" ry="40" fill="#fffdf8" stroke="#e4d9c6" stroke-width="2"/>
          <ellipse cx="130" cy="44" rx="112" ry="33" fill="none" stroke="#c62d1f" stroke-width="2.5" opacity=".75"/>
          <ellipse cx="130" cy="46" rx="80" ry="22" fill="#f3ece0"/>
          <g class="eg-puddle" opacity="0"><path d="M70 48 C 66 36, 96 30, 130 33 C 166 30, 196 38, 190 50 C 196 60, 160 64, 130 61 C 100 64, 64 60, 70 48 Z" fill="#a9261a"/><path d="M84 47 C 84 40, 106 37, 130 39 C 156 37, 178 42, 174 49 C 176 55, 150 57, 130 55 C 108 57, 84 54, 84 47 Z" fill="#c2321f"/><circle cx="72" cy="40" r="3" fill="#b02a1a"/><circle cx="186" cy="52" r="2.4" fill="#b02a1a"/><circle cx="168" cy="36" r="1.8" fill="#b02a1a"/></g>
        </svg>
        <div class="eg-fork"><div class="eg-spin"><img src="images/fork.png" alt=""></div></div>
        <svg class="eg-nest" viewBox="-80 -50 160 100">${nest}</svg>
        <div class="eg-buon">Buon appetito!<small>Ricetta · fatto con amore</small></div>
        <div class="eg-skip">${esc(tt('Tik om over te slaan'))}</div>
      </div>
      <svg class="eg-nood" viewBox="0 0 250 60">
        <path class="eg-hit" d="${nd}"/>${pasta(nd, false)}<path class="eg-ph" d="M10 37 C 40 9, 60 55, 95 31 S 150 5, 175 33 S 225 49, 240 20"/>
        <path class="eg-s1" d="${nd}"/><path class="eg-s2" pathLength="100" d="${nd}"/>
      </svg>
      <div class="eg-hint">${esc(tt('Veeg het sliertje weg'))}</div>`;
    document.body.appendChild(root);
    stage = q('.eg-stage');
    // Overslaan: tik ergens tijdens de animatie
    q('.eg-dim').addEventListener('pointerdown', doSkip);
    stage.addEventListener('pointerdown', doSkip);
    bindNoodle();
  }

  // De eerste seconde niet overslaan: dan tik je vaak nog door op de vork
  let started = 0;
  function doSkip() {
    if (!busy || skip || performance.now() - started < 1200) return;
    skip = true;
    root.querySelectorAll('*').forEach(el => el.getAnimations().forEach(x => { try { x.finish(); } catch {} }));
  }

  function a(el, kf, opt) {
    return el.animate(kf, { fill: 'forwards', easing: 'ease', ...opt, duration: skip ? 1 : opt.duration, delay: skip ? 0 : (opt.delay || 0) })
      .finished.catch(() => {});
  }
  const wait = ms => skip ? Promise.resolve() : new Promise(r => setTimeout(r, ms));

  // De vork in het logo is een ::before van de titel; zijn plek rekenen we uit
  function logoFork() {
    const h1 = document.getElementById('title');
    if (!h1 || !document.body.classList.contains('brand-head')) return null;
    const r = h1.getBoundingClientRect(), cs = getComputedStyle(h1), before = getComputedStyle(h1, '::before');
    const h = parseFloat(before.height) || parseFloat(cs.fontSize) * .73;
    const w = h * 79 / 489;
    let top = r.top + (r.height - h) / 2;
    const txt = [...h1.childNodes].find(n => n.nodeType === 3);
    if (txt) {   // even hoog als de letters
      const rg = document.createRange(); rg.selectNodeContents(txt);
      const t = rg.getBoundingClientRect();
      if (t.height) top = t.top + (t.height - h) / 2;
    }
    return { left: r.left + (parseFloat(cs.paddingLeft) || 0), top, width: w, height: h, bottom: r.bottom };
  }

  // Toneel schalen en neerzetten; de vork in het midden staat op 195,299 (toneelmaat)
  let S = 1, OX = 0, OY = 0;
  function place() {
    S = Math.min(innerWidth / W, innerHeight / H, 1.25);
    OX = (innerWidth - W * S) / 2; OY = (innerHeight - H * S) / 2;
    stage.style.transform = `translate(${OX}px, ${OY}px) scale(${S})`;
    const bar = document.querySelector('.topbar');
    q('.eg-dim').style.top = (bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0) + 'px';
  }
  function fromLogo() {
    const f = logoFork();
    if (!f) return 'translate(0, -400px) scale(.1) rotate(180deg)';
    const cx = (f.left + f.width / 2 - OX) / S, cy = (f.top + f.height / 2 - OY) / S;
    return `translate(${cx - 195}px, ${cy - 299}px) scale(${f.height / S / 378}) rotate(180deg)`;
  }

  // Lukt de animatie niet, dan alles netjes opruimen en laten zien wat er misging (om het te kunnen oplossen)
  async function play() {
    if (busy) return;
    try { await run(); }
    catch (err) {
      busy = false; document.body.classList.remove('egg-out');
      if (root) { root.classList.remove('on'); root.querySelectorAll('*').forEach(el => el.getAnimations?.().forEach(x => x.cancel())); }
      toast('Verrassing mislukt: ' + (err && err.message || err));
    }
  }
  async function run() {
    build(); place();
    busy = true; skip = false; started = performance.now(); hideNoodle(true);
    const bf = q('.eg-fork'), nest = q('.eg-nest'), str = q('.eg-str'), body = document.body;
    const nestLoops = [...nest.querySelectorAll(':scope > g')];
    root.querySelectorAll('*').forEach(el => el.getAnimations().forEach(x => x.cancel()));
    root.querySelectorAll('.eg-s2').forEach(p => p.style.strokeDasharray = spots());
    nestLoops.forEach(g => g.querySelectorAll('.eg-pd, .eg-pl, .eg-ph').forEach(p => { p.style.strokeDasharray = '100 100'; p.style.strokeDashoffset = '100'; }));
    str.querySelectorAll('.eg-pd, .eg-pl, .eg-mk').forEach(p => { p.style.strokeDasharray = '100 100'; p.style.strokeDashoffset = '0'; });
    str.style.opacity = 0; nest.style.opacity = 1; bf.style.opacity = 0;
    root.classList.add('on');

    // 1. Vork vliegt uit het logo naar het midden en draait om (tanden naar beneden)
    body.classList.add('egg-out');
    a(q('.eg-dim'), [{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
    a(q('.eg-skip'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 600 });
    await a(bf, [{ opacity: 1, transform: fromLogo() }, { opacity: 1, transform: 'translate(0,-30px) scale(1.08) rotate(-18deg)', offset: .7 },
      { opacity: 1, transform: 'translate(0,0) scale(1) rotate(0deg)' }], { duration: 650, easing: 'cubic-bezier(.3,.7,.3,1)' });
    bf.getAnimations().forEach(x => x.cancel()); bf.style.opacity = 1;

    // 2. Ronddraaien (met wat gewiebel): sliertjes worden binnengetrokken, het nestje groeit
    str.style.opacity = 1;
    a(q('.eg-spin'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(720deg)' }], { duration: 2400, easing: 'cubic-bezier(.45,0,.45,1)' });
    str.querySelectorAll('.eg-pd, .eg-pl, .eg-mk').forEach(p => a(p, [{ strokeDashoffset: 0 }, { strokeDashoffset: -100 }], { duration: 2000, delay: 200, easing: 'ease-in' }));
    nestLoops.forEach((g, i) => {
      g.querySelectorAll('.eg-pd, .eg-pl, .eg-ph').forEach(p => a(p, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 520, delay: 300 + i * 300, easing: 'ease-out' }));
      a(g.querySelector('.eg-sauce'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 520 + i * 300 });
    });
    a(nest, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.88)' }, { transform: 'scaleX(1.05)' }, { transform: 'scaleX(.92)' }, { transform: 'scaleX(1)' }], { duration: 2400 });
    bf.style.transformOrigin = '50% 85%';
    a(bf, [{ transform: 'rotate(0) translateX(0)' }, { transform: 'rotate(4deg) translateX(2px)' }, { transform: 'rotate(-3deg) translateX(-3px)' },
      { transform: 'rotate(5deg) translateX(1px)' }, { transform: 'rotate(-4deg) translateX(-2px)' }, { transform: 'rotate(2deg) translateX(2px)' },
      { transform: 'rotate(0) translateX(0)' }], { duration: 2400, easing: 'ease-in-out' });
    await wait(2450);
    bf.getAnimations().forEach(x => x.cancel()); bf.style.transformOrigin = '';

    // 3. Bord schuift omhoog, nestje valt erop
    const plate = q('.eg-plate');
    await a(plate, [{ opacity: 1, transform: 'translateY(300px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    a(bf, [{ transform: 'none' }, { transform: 'translateY(-70px)' }], { duration: 300 });
    await a(nest, [{ transform: 'translateY(0)', easing: 'cubic-bezier(.5,0,1,.6)' }, { transform: 'translateY(250px) scale(1.1,.95)', offset: .75, easing: 'ease-out' },
      { transform: 'translateY(232px) scale(1.06)', offset: .88 }, { transform: 'translateY(240px) scale(1.1)' }], { duration: 560 });
    a(plate, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 1, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 220 });
    a(q('.eg-puddle'), [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 260 });

    // 4. Buon appetito; de vork vliegt terug in het logo
    a(q('.eg-buon'), [{ opacity: 0, transform: 'scale(.6) rotate(-6deg)' }, { opacity: 1, transform: 'scale(1.08) rotate(-3deg)', offset: .7 },
      { opacity: 1, transform: 'scale(1) rotate(-3deg)' }], { duration: 420, easing: 'ease-out' });
    await wait(250);
    await a(bf, [{ transform: 'translateY(-70px)' }, { transform: fromLogo() }], { duration: 620, easing: 'cubic-bezier(.5,0,.3,1)' });
    bf.getAnimations().forEach(x => x.cancel()); bf.style.opacity = 0;
    body.classList.remove('egg-out');
    bounceLogo('egg-pop');
    await wait(1100);

    // 5. Alles weg; één sliertje blijft liggen
    const fade = [{ opacity: 1 }, { opacity: 0 }];
    [q('.eg-buon'), plate, nest, q('.eg-skip')].forEach(el => a(el, fade, { duration: 300 }));
    await a(q('.eg-dim'), fade, { duration: 350 });
    root.classList.remove('on');
    root.querySelectorAll('.eg-stage *, .eg-stage, .eg-dim').forEach(el => el.getAnimations().forEach(x => x.cancel()));
    str.style.opacity = 0; nest.style.opacity = 0; bf.style.opacity = 0;
    body.classList.remove('egg-out');
    if (!skip) showNoodle();
    busy = false;
  }

  // Wiebel of veer van de vork in het logo (een ::before; kan niet overal, dan gewoon niet)
  // Met een CSS-klasse: dat werkt ook in Safari (animate() op een ::before niet overal)
  function bounceLogo(kind, k = 0) {
    const h1 = document.getElementById('title');
    if (!h1) return;
    h1.classList.remove('egg-wig', 'egg-pop');
    h1.style.setProperty('--egk', k);
    void h1.offsetWidth;   // animatie opnieuw laten beginnen
    h1.classList.add(kind);
  }

  // Het sliertje onderaan: boven de tabbalk (iPhone) of onderin (iPad/laptop)
  function noodBottom() {
    const tb = document.querySelector('.tabbar');
    const r = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect() : null;
    return (r && r.top < innerHeight ? innerHeight - r.top : 0) + 14;
  }
  function showNoodle() {
    const n = q('.eg-nood'), hint = q('.eg-hint'), b = noodBottom();
    n.style.bottom = b + 'px'; hint.style.bottom = b + 66 + 'px';
    n.style.transform = ''; n.classList.add('on');
    n.animate([{ opacity: 0, transform: 'translateY(-260px) rotate(-14deg) scale(.7)' }, { opacity: 1, transform: 'translateY(8px) rotate(3deg)', offset: .7 },
      { opacity: 1, transform: 'none' }], { duration: 650, easing: 'ease-in', fill: 'forwards' });
    n.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(1.5deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'rotate(0)' }],
      { duration: 2600, delay: 700, iterations: Infinity, composite: 'add' });
    hint.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 1200, fill: 'forwards' });
    clearTimeout(noodT); noodT = setTimeout(() => hideNoodle(), 8000);
  }
  function hideNoodle(now) {
    clearTimeout(noodT);
    if (!root) return;
    const n = q('.eg-nood');
    q('.eg-hint').getAnimations().forEach(x => x.cancel());
    if (!n.classList.contains('on')) return;
    n.classList.remove('on');
    if (now) { n.getAnimations().forEach(x => x.cancel()); return; }
    n.getAnimations().forEach(x => x.cancel());
    n.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(40px)' }], { duration: 400, fill: 'forwards' });
  }
  function bindNoodle() {
    const n = q('.eg-nood'); let sx, sy, t0, drag = false;
    n.addEventListener('pointerdown', e => {
      drag = true; sx = e.clientX; sy = e.clientY; t0 = performance.now();
      try { n.setPointerCapture(e.pointerId); } catch {}
      clearTimeout(noodT);
      n.getAnimations().forEach(x => x.cancel()); n.style.opacity = 1;
      q('.eg-hint').getAnimations().forEach(x => x.cancel());
    });
    n.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      n.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 12}deg)`;
    });
    const up = e => {
      if (!drag) return; drag = false;
      const dx = e.clientX - sx, dy = e.clientY - sy, dt = performance.now() - t0, dist = Math.hypot(dx, dy);
      if (dist > 70 || (dist > 25 && dt < 250)) {   // weggeveegd
        const k = 600 / (dist || 1);
        n.classList.remove('on');
        n.animate([{ transform: n.style.transform, opacity: 1 }, { transform: `translate(${dx * k}px, ${dy * k}px) rotate(${dx / 2}deg)`, opacity: 0 }],
          { duration: 380, easing: 'ease-in', fill: 'forwards' });
      } else {   // niet ver genoeg: veert terug
        n.animate([{ transform: n.style.transform }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.5,.5,1)' });
        n.style.transform = '';
        noodT = setTimeout(() => hideNoodle(), 5000);
      }
    };
    n.addEventListener('pointerup', up);
    n.addEventListener('pointercancel', up);
  }

  // Rood kringetje om de vork bij elke tik, steeds iets groter
  function ring(f, n) {
    const el = document.createElement('div');
    el.className = 'eg-ring';
    const d = 30 + n * 4;
    el.style.cssText = `left:${f.left + f.width / 2 - d / 2}px;top:${f.top + f.height / 2 - d / 2}px;width:${d}px;height:${d}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 500);
  }

  // Tikken op de vork in het logo: vijf keer snel achter elkaar
  function onTap(e) {
    if (busy || (typeof Anim !== 'undefined' && !Anim.on())) return;   // animaties uit in Instellingen › App
    const f = logoFork();
    // ruim tikvlak: de vork is maar een paar pixels breed
    if (!f || e.clientX < f.left - 24 || e.clientX > f.left + f.width + 18) return;
    taps++; clearTimeout(tapT); tapT = setTimeout(() => taps = 0, 900);
    const k = 6 + taps * 3;
    ring(f, taps);
    bounceLogo('egg-wig', k);
    if (taps >= 3) try { navigator.vibrate?.(12); } catch {}
    if (taps >= 5) { taps = 0; play(); }
  }
  document.getElementById('title')?.addEventListener('pointerdown', onTap);
  addEventListener('hashchange', () => { if (!busy) hideNoodle(true); });

  return { play };
})();
