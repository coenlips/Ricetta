/* Recept aanpassen met je eigen AI (gratis variant, zonder API):
   Ricetta maakt een vraag met het recept en je wensen, jij plakt die in Claude (of een andere AI),
   en plakt het antwoord terug. Ricetta leest het antwoord (JSON), laat zien wat er anders is,
   en bewaart het als nieuw recept of vervangt het origineel. Ricetta stuurt zelf niets naar een AI. */
const Adapt = (() => {
  const WISHES = ['Vegetarisch', 'Vegan', 'Glutenvrij', 'Lactosevrij', 'Minder calorieën', 'Sneller (< 45 min)', 'Zonder oven', 'Minder pittig', 'Kindvriendelijk'];
  const WISH_ICON = { Vegetarisch: '🌱 ', Vegan: '🌿 ' };
  const MAX = 200;   // regels per lijst

  function prompt(r, o) {
    const en = I18N.lang === 'en';
    const from = Math.max(1, +r.servings || 4), to = Math.max(1, +o.servings || from);
    const wishes = o.wishes.map(w => (en ? tt(w) : w).toLowerCase());
    const want = [...wishes, o.text.trim()].filter(Boolean);
    const recipe = [
      `${en ? 'Title' : 'Titel'}: ${r.title || ''}`,
      r.description ? `${en ? 'Description' : 'Omschrijving'}: ${r.description}` : '',
      `${en ? 'Servings' : 'Personen'}: ${from}`,
      r.prepTime ? `${en ? 'Prep time' : 'Voorbereiden'}: ${r.prepTime} min` : '',
      r.cookTime ? `${en ? 'Cooking time' : 'Koken'}: ${r.cookTime} min` : '',
      '', en ? 'Ingredients:' : 'Ingrediënten:', ...lines(r.ingredients),
      '', en ? 'Method:' : 'Bereiding:', ...lines(r.steps),
    ].filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
    const json = `{
  "title": "${en ? 'new title' : 'nieuwe titel'}",
  "summary": "${en ? 'in 2 to 4 sentences: what changed and why' : 'in 2 tot 4 zinnen: wat er anders is en waarom'}",
  "servings": ${to},
  "diet": "${en ? '"vegetarisch", "vegan" or ""' : '"vegetarisch", "vegan" of ""'}",
  "prepTime": 30,
  "cookTime": 45,
  "ingredients": [
    { "text": "# ${en ? 'Sauce' : 'Saus'}" },
    { "text": "${en ? '150 g chestnut mushrooms, finely chopped' : '150 g kastanjechampignons, fijngehakt'}", "replaces": "250 g pancetta" },
    { "text": "${en ? '1 onion, finely chopped' : '1 ui, fijngesnipperd'}" }
  ],
  "removed": ["${en ? 'ingredients that are gone without a replacement' : 'ingrediënten die zonder vervanging verdwijnen'}"],
  "steps": [
    { "text": "# ${en ? 'Sauce' : 'Saus'}" },
    { "text": "${en ? 'Fry the mushrooms until golden brown.' : 'Bak de champignons goudbruin.'}", "changed": true },
    { "text": "${en ? 'An unchanged step.' : 'Een stap die hetzelfde blijft.'}" }
  ]
}`;
    if (en) return `Adapt this recipe for me.

What I want: ${want.join('; ') || 'make it a little better'}.
The recipe is for ${from} ${from === 1 ? 'person' : 'people'}; make it for ${to} ${to === 1 ? 'person' : 'people'} and recalculate all amounts.

Rules:
- Keep the character of the dish; choose replacements that are easy to find in a regular Dutch supermarket.
- Adjust times, temperatures and steps where needed.
- Give the complete ingredient list and the complete method (not only the changes). Headings start with "# ".
- For an ingredient that replaces an original ingredient, put the original line in "replaces". Leave "replaces" out when nothing changed.
- Give "changed": true for every step you changed or added.
- Use metric units (g, ml, tbsp, tsp).

Answer with ONLY one JSON code block in exactly this format, without any other text:

\`\`\`json
${json}
\`\`\`

The recipe:

${recipe}
`;
    return `Pas dit recept voor me aan.

Wat ik wil: ${want.join('; ') || 'maak het net iets beter'}.
Het recept is voor ${from} ${from === 1 ? 'persoon' : 'personen'}; maak het voor ${to} ${to === 1 ? 'persoon' : 'personen'} en reken alle hoeveelheden om.

Regels:
- Houd het karakter van het gerecht; kies vervangers die je in een gewone Nederlandse supermarkt vindt.
- Pas tijden, temperaturen en stappen aan waar dat nodig is.
- Geef de volledige ingrediëntenlijst en de volledige bereiding (niet alleen de wijzigingen). Kopjes beginnen met "# ".
- Zet bij een ingrediënt dat een origineel ingrediënt vervangt de originele regel in "replaces". Laat "replaces" weg als er niets veranderde.
- Geef "changed": true bij elke stap die je hebt veranderd of toegevoegd.
- Gebruik metrische eenheden (g, ml, el, tl). Schrijf in het Nederlands.

Antwoord met ALLEEN één JSON-codeblok in precies deze vorm, zonder andere tekst:

\`\`\`json
${json}
\`\`\`

Het recept:

${recipe}
`;
  }

  // Het geplakte antwoord lezen: de JSON tussen de eerste { en de laatste }. Alles wordt tekst, ingekort en gecontroleerd.
  function parse(raw) {
    const s = String(raw || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error(tt('Ik vind geen recept in dit antwoord. Plak het hele antwoord van Claude, met het codeblok.'));
    let d;
    try { d = JSON.parse(s.slice(a, b + 1)); }
    catch { throw new Error(tt('Het antwoord is niet compleet of niet goed leesbaar. Kopieer het codeblok opnieuw (met de kopieerknop in Claude).')); }
    const str = (v, n = 500) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\s+/g, ' ').trim().slice(0, n);
    const num = v => { const n = parseInt(v, 10); return n > 0 && n < 10000 ? n : ''; };
    const items = v => (Array.isArray(v) ? v : []).slice(0, MAX).map(x => (typeof x === 'string' ? { text: x } : x && typeof x === 'object' ? x : {}));
    const ingredients = items(d.ingredients).map(x => ({ text: str(x.text), replaces: str(x.replaces) })).filter(x => x.text);
    const steps = items(d.steps).map(x => ({ text: str(x.text, 2000), changed: x.changed === true })).filter(x => x.text);
    if (!ingredients.length || !steps.length) throw new Error(tt('In dit antwoord ontbreken de ingrediënten of de bereiding.'));
    return {
      title: str(d.title, 120), summary: str(d.summary, 1200), servings: num(d.servings),
      diet: d.diet === undefined ? null : ['vegetarisch', 'vegan'].includes(d.diet) ? d.diet : '', prepTime: num(d.prepTime), cookTime: num(d.cookTime),
      ingredients, steps, removed: (Array.isArray(d.removed) ? d.removed : []).slice(0, MAX).map(x => str(x)).filter(Boolean),
    };
  }

  function open(r) {
    const sel = new Set();
    let servings = Math.max(1, +r.servings || 4);
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Recept aanpassen')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <div id="adBody">
        <p class="ad-kicker">✦ ${tt('Met je eigen AI')}</p>
        <p class="acc-sheet-text">${tt('Kies wat je anders wilt. Ricetta maakt er een vraag van voor Claude (of een andere AI). Daarna plak je het antwoord hier terug en zie je eerst een voorstel; je recept blijft gewoon staan.')}</p>
        <div class="ad-chips">${WISHES.map(w => `<button type="button" class="chip" data-wish="${esc(w)}" aria-pressed="false">${WISH_ICON[w] || ''}${tt(w)}</button>`).join('')}</div>
        <div class="ad-row"><span>${tt('Aantal personen')}</span><span class="stepper shop-stepper" aria-label="${tt('Aantal porties')}"><button type="button" data-n="-1" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <b id="adN">${servings}</b></span><button type="button" data-n="1" aria-label="${tt('Meer porties')}">+</button></span></div>
        <label class="sheet-label">${tt('Of zeg het zelf')}<textarea class="ad-text" id="adText" rows="2" placeholder="${tt('Bijv. zonder wijn, of met wat er nog ligt: courgette en paprika')}"></textarea></label>
        <button class="btn ad-wide" id="adCopy">${ICONS.copy} ${tt('Kopieer de vraag')}</button>
        <p class="small-note">${tt('Ricetta stuurt zelf niets naar een AI. Jij bepaalt waar je de vraag plakt.')}</p>
      </div>`, tt('Recept aanpassen'));
    s.el.querySelector('.sheet').classList.add('tall');
    s.el.querySelectorAll('[data-wish]').forEach(b => b.onclick = () => {
      const w = b.dataset.wish, on = !sel.has(w);
      if (on) sel.add(w); else sel.delete(w);
      if (on && w === 'Vegan') sel.delete('Vegetarisch');
      if (on && w === 'Vegetarisch') sel.delete('Vegan');
      s.el.querySelectorAll('[data-wish]').forEach(x => { x.classList.toggle('on', sel.has(x.dataset.wish)); x.setAttribute('aria-pressed', sel.has(x.dataset.wish)); });
    });
    s.el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { servings = Math.min(99, Math.max(1, servings + +b.dataset.n)); s.$('#adN').textContent = servings; });
    s.$('#adCopy').onclick = async () => {
      const text = prompt(r, { wishes: [...sel], servings, text: s.$('#adText').value });
      try { await navigator.clipboard.writeText(text); }
      catch { toast(tt('Kopiëren lukte niet.')); return; }
      pasteStep(s, r, true);
    };
  }

  // Stap 2: Claude openen en het antwoord terugplakken
  function pasteStep(s, r, copied) {
    s.$('#adBody').innerHTML = `
      ${copied ? `<p class="ad-ok">✓ ${tt('De vraag staat klaar om te plakken.')}</p>` : ''}
      <ol class="ad-how">
        <li>${tt('Open Claude en plak de vraag in een nieuw gesprek.')}</li>
        <li>${tt('Tik bij het antwoord op de kopieerknop van het codeblok.')}</li>
        <li>${tt('Kom terug en plak het antwoord hieronder.')}</li>
      </ol>
      <a class="btn ghost ad-wide" href="https://claude.ai/new" target="_blank" rel="noopener">${tt('Open Claude')}</a>
      <label class="sheet-label">${tt('Antwoord van Claude')}<textarea class="ad-text ad-answer" id="adAnswer" rows="5" placeholder="${tt('Plak hier het antwoord')}"></textarea></label>
      <p class="sync-msg" id="adMsg" hidden></p>
      <div class="ad-two">
        <button class="btn ghost" id="adPaste">${tt('Plak')}</button>
        <button class="btn" id="adShow">${tt('Bekijk het voorstel')}</button>
      </div>`;
    const msg = s.$('#adMsg');
    s.$('#adPaste').onclick = async () => {
      try { s.$('#adAnswer').value = await navigator.clipboard.readText(); s.$('#adShow').click(); }
      catch { s.$('#adAnswer').focus(); toast(tt('Houd je vinger in het veld en kies Plak.')); }
    };
    s.$('#adShow').onclick = () => {
      try { proposal(s, r, parse(s.$('#adAnswer').value)); }
      catch (err) { msg.hidden = false; msg.textContent = err.message; }
    };
  }

  // Stap 3: het voorstel, met wat er anders is
  function proposal(s, r, p) {
    const orig = new Set(lines(r.steps).map(l => l.replace(/\s+/g, ' ')));
    const ingHtml = p.ingredients.map(x => x.text.startsWith('#')
      ? `<li class="sec">${esc(x.text.replace(/^#+\s*/, ''))}</li>`
      : `<li>${x.replaces ? `<span class="ad-old">${esc(x.replaces)}</span><span class="ad-new">${esc(x.text)}</span>` : esc(x.text)}</li>`).join('')
      + p.removed.map(x => `<li><span class="ad-old">${esc(x)}</span></li>`).join('');
    let n = 0;
    const stepHtml = p.steps.map(x => x.text.startsWith('#')
      ? `<li class="sec">${esc(x.text.replace(/^#+\s*/, ''))}</li>`
      : `<li><span class="ad-num">${++n}.</span> ${x.changed || !orig.has(x.text) ? `<span class="ad-new">${esc(x.text)}</span>` : esc(x.text)}</li>`).join('');
    const bits = [p.title || r.title, p.diet ? tt(p.diet === 'vegan' ? 'Vegan' : 'Vegetarisch').toLowerCase() : '', p.servings ? tn(p.servings, '{n} persoon', '{n} personen') : ''].filter(Boolean);
    s.el.querySelector('.sheet-head h3').textContent = tt('Voorstel');
    s.$('#adBody').innerHTML = `
      <p class="ad-kicker">${esc(bits.join(' · '))}</p>
      ${p.summary ? `<div class="ad-sum">${esc(p.summary)}</div>` : ''}
      <div class="ad-h">${tt('Ingrediënten')}</div><ul class="ad-list">${ingHtml}</ul>
      <div class="ad-h">${tt('Bereiding')}</div><ul class="ad-list ad-steps">${stepHtml}</ul>
      <div class="ad-acts">
        <button class="btn" id="adNew">${tt('Bewaar als nieuw recept')}</button>
        <button class="btn ghost" id="adReplace">${tt('Vervang het origineel')}</button>
        <button class="text-btn" id="adMore">${tt('Nog iets anders aanpassen…')}</button>
      </div>`;
    s.el.querySelector('.sheet').scrollTop = 0;
    const fields = () => ({
      title: p.title || r.title, servings: p.servings || r.servings, diet: p.diet ?? (r.diet || ''),
      prepTime: p.prepTime || r.prepTime || '', cookTime: p.cookTime || r.cookTime || '',
      ingredients: p.ingredients.map(x => x.text).join('\n'), steps: p.steps.map(x => x.text).join('\n'), updatedAt: Date.now(),
    });
    s.$('#adNew').onclick = async () => {
      const copy = { ...r, ...fields(), id: uid(), favorite: false, links: [], createdAt: Date.now(),
        notes: [p.summary ? `${tt('Aangepast met AI')}: ${p.summary}` : '', r.notes || ''].filter(Boolean).join('\n\n') };
      delete copy._inboxId; delete copy.sample;
      await DB.put(copy); await loadRecipes();
      s.close(); toast(tt('Bewaard als nieuw recept'));
      location.hash = `#/r/${copy.id}`;
    };
    s.$('#adReplace').onclick = async () => {
      if (!confirm(tt('Het originele recept vervangen door dit voorstel?'))) return;
      const fresh = (await DB.get(r.id)) || r;
      await DB.put({ ...fresh, ...fields() }); await loadRecipes();
      s.close(); toast(tt('Recept aangepast'));
      route();
    };
    s.$('#adMore').onclick = () => {
      s.el.querySelector('.sheet-head h3').textContent = tt('Recept aanpassen');
      pasteStep(s, r, false);
      s.$('#adBody').insertAdjacentHTML('afterbegin', `<p class="acc-sheet-text">${tt('Vraag het Claude in hetzelfde gesprek, bijvoorbeeld "iets pittiger" of "zonder paddenstoelen", en plak het nieuwe antwoord hier.')}</p>`);
    };
  }

  return { open, prompt, parse };
})();
