// Connecties: iemand vragen met een e-mailadres, verzoeken beantwoorden, de pagina bij Instellingen, bolletje, kaartje en mailkeuze.
const { test, expect } = require('@playwright/test');
const { openApp, hash } = require('./helpers');

const PAGE = '#/kookboeken';
const ANNA = { id: 11, name: 'Anna <i>de</i> Wit', at: Date.UTC(2026, 11, 30) };
const BRAM = { id: 3, name: 'Bram', accept: true };
// Nepserver in de pagina; __srv is de stand op de server, __calls wat de app stuurde, __fout[actie] een fout die de server geeft
async function server(page, { people = [BRAM], asks = [], out = [], links = 0, email = true, old = false, vis, tellShare } = {}) {   // vis: wie mijn recepten ziet; weggelaten is een api.php van vóór 1.95
  await page.evaluate(({ people, asks, out, links, email, old, vis, tellShare }) => {
    window.__calls = []; window.__fout = {}; window.__srv = { people, in: asks, out, links, email, mail: true, vis, tellShare };
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true }, me: { recipes: 3 } });
    const answer = async (action, body = {}) => {
      __calls.push({ action, body });
      if (__fout[action]) throw Object.assign(new Error(__fout[action].text), { status: __fout[action].status });
      const s = __srv;
      if (old && action.startsWith('connect_')) throw Object.assign(new Error('Onbekende actie'), { status: 400 });
      switch (action) {
        case 'people': return { people: s.people.map(p => ({ ...p })), top: [], invites: true, ...(old ? {} : { connect: true }) };
        case 'inbox_list': return [];
        case 'share_get': return { visibility: s.vis || 'some', ...(s.vis ? { brigade: true } : {}), accept: true, people: [], ...(old ? {} : { connectMail: s.mail }) };
        case 'share_set': if (body.visibility) s.vis = body.visibility; if (body.visibility || body.told) s.tellShare = false; if ('connectMail' in body) s.mail = body.connectMail; return { ok: true };
        case 'connect_list': return JSON.parse(JSON.stringify({ in: s.in, out: s.out, links: s.links, email: s.email, vis: s.vis, tellShare: s.tellShare }));
        case 'connect_ask': s.out.push({ id: 90 + s.out.length, email: body.email, at: Date.now(), until: Date.now() + 1e9 }); return { ok: true };
        case 'connect_answer': { const r = s.in.find(x => x.id === body.id); s.in = s.in.filter(x => x !== r); if (body.yes) s.people.push({ id: 50, name: r.name, accept: true }); return { ok: true, id: 50, name: r.name }; }
        case 'connect_cancel': if (body.links) s.links = 0; else s.out = s.out.filter(x => x.id !== body.id); return { ok: true };
        case 'invite_create': s.links++; return { code: 'ABCDEFGHJK', expires: Date.now() + 1e8, uses: 1 };
        case 'book': { const p = s.people.find(x => x.id === body.owner); if (!p) throw Object.assign(new Error('Deze Ricette worden niet (meer) met je gedeeld.'), { status: 403 }); return { owner: { id: p.id, name: p.name }, recipes: [] }; }
        case 'contact_remove': s.people = s.people.filter(p => p.id !== body.id); return { ok: true };
      }
      return { ok: true };
    };
    Sync.call = answer; Sync.publicCall = answer;
  }, { people, asks, out, links, email, old, vis, tellShare });
}
const calls = (page, action) => page.evaluate(a => __calls.filter(c => c.action === a).map(c => c.body), action);
const open = async page => { await page.evaluate(h => { location.hash = h; }, PAGE); await expect(page.locator('#conBox .opt-head').first()).toBeVisible(); };

test('verzoek: bolletje, kaartje en accepteren', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await page.evaluate(() => Connecties.check());
  await expect(page.locator('body')).toHaveClass(/has-connects/);
  await expect(page.locator('#inboxBanner')).toContainText('Anna <i>de</i> Wit wil bij je brigade');   // als tekst, niet als html
  await page.click('#inboxBanner a');
  await expect.poll(() => hash(page)).toBe(PAGE);
  await expect(page.locator('.con-in li b')).toContainText('Anna <i>de</i> Wit');
  await page.click('[data-yes]');
  await expect(page.locator('.my-people li')).toHaveCount(2);
  await expect(page.locator('.con-in')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/has-connects/);
  expect(await calls(page, 'connect_answer')).toEqual([{ id: 11, yes: true }]);
  expect(errors).toEqual([]);
});

test('verzoek weigeren: geen connectie', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await open(page);
  await page.click('[data-no]');
  await expect(page.locator('.con-in')).toHaveCount(0);
  await expect(page.locator('.my-people li')).toHaveCount(1);
  expect(await calls(page, 'connect_answer')).toEqual([{ id: 11, yes: false }]);
});

test('op een ander toestel al geaccepteerd: de lijst klopt, zonder foutmelding', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await open(page);
  await page.evaluate(() => { __fout.connect_answer = { status: 410, text: 'Deze uitnodiging is er niet meer.' }; __srv.in = []; __srv.people.push({ id: 50, name: 'Anna <i>de</i> Wit', accept: true }); });
  await page.click('[data-yes]');
  await expect(page.locator('.my-people li')).toHaveCount(2);
  await expect(page.locator('#toast')).toContainText('hoort nu bij je brigade');
});

test('vragen met een e-mailadres: gewone tekst, staat bij Wacht op antwoord, en intrekken', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await open(page);
  await page.click('#addBtn');
  expect(await calls(page, 'invite_create'), 'pas een code als je erom vraagt').toEqual([]);
  await page.fill('#askMail', 'geen adres');
  await page.click('#askForm button');
  await expect(page.locator('#askErr')).toHaveText('Vul een geldig e-mailadres in.');
  expect(await calls(page, 'connect_ask')).toEqual([]);
  await page.fill('#askMail', 'iemand@voorbeeld.nl');
  await page.click('#askForm button');
  await expect(page.locator('.ask-done')).toContainText('Heeft iemand met het adres iemand@voorbeeld.nl een account');
  expect(await calls(page, 'connect_ask')).toEqual([{ email: 'iemand@voorbeeld.nl' }]);
  await page.locator('.sheet [data-close]').first().click();
  await expect(page.locator('.con-out li')).toContainText('iemand@voorbeeld.nl');
  await page.click('.con-out [data-cancel]');
  await expect(page.locator('.con-out')).toHaveCount(0);
  expect(await calls(page, 'connect_cancel')).toEqual([{ id: 90 }]);
  expect(errors).toEqual([]);
});

test('link of code: voor één persoon, zichtbaar op de pagina en in één keer in te trekken', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await open(page);
  await page.click('#addBtn');
  await page.click('#invMake');
  await expect(page.locator('#invCode')).toHaveText('ABCDE-FGHJK');
  await expect(page.locator('#invBody')).toContainText('voor één persoon');
  expect(await calls(page, 'invite_create')).toEqual([{ one: true }]);
  await page.locator('.sheet [data-close]').first().click();
  await expect(page.locator('.con-out')).toContainText('1 link of code die nog werkt');
  await page.click('[data-cancel=links]');
  await expect(page.locator('.con-out')).toHaveCount(0);
  expect(await calls(page, 'connect_cancel')).toEqual([{ links: true }]);
});

test('fout van de server bij vragen blijft in het venster staan', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { __fout.connect_ask = { status: 429, text: 'Je hebt vandaag al veel mensen uitgenodigd.' }; openInviteSheet(); });
  await page.fill('#askMail', 'iemand@voorbeeld.nl');
  await page.click('#askForm button');
  await expect(page.locator('#askErr')).toHaveText('Je hebt vandaag al veel mensen uitgenodigd.');
  await expect(page.locator('#askForm button')).toBeEnabled();
});

test('link maken lukt niet: opnieuw proberen in hetzelfde venster', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { __fout.invite_create = { text: 'Geen verbinding' }; openInviteSheet(); });
  await page.click('#invMake');
  await expect(page.locator('#invBody')).toContainText('Geen verbinding');
  await page.evaluate(() => { __fout = {}; });
  await page.click('#invRetry');
  await expect(page.locator('#invCode')).toHaveText('ABCDE-FGHJK');
});

test('terug in de app terwijl de pagina open staat: nieuw verzoek staat er meteen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await open(page);
  await page.waitForTimeout(3100);
  await page.evaluate(a => { __srv.in = [a]; document.dispatchEvent(new Event('visibilitychange')); }, ANNA);
  await expect(page.locator('[data-yes]')).toBeVisible();
});

test('mail uitzetten, en een mislukte keuze springt terug', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/settings/meldingen'; });
  await expect(page.locator('#conMail')).toBeChecked();
  await page.locator('label', { has: page.locator('#conMail') }).click();
  await expect.poll(() => calls(page, 'share_set')).toEqual([{ connectMail: false }]);
  await expect(page.locator('#conMail')).toBeEnabled();
  await page.evaluate(() => { __fout.share_set = { status: 500, text: 'Storing' }; });
  await page.locator('label', { has: page.locator('#conMail') }).click();
  await expect(page.locator('#conMail')).toBeEnabled();
  await expect(page.locator('#conMail')).not.toBeChecked();
});

// De regels voor de naam staan in CLAUDE.md
test('naam: keukenbrigade in beeld, nergens connectie of verzoek; uitleg in de rondleiding', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA], out: [{ id: 1, email: 'a@voorbeeld.nl', at: Date.now() }], links: 1 });
  await open(page);
  await expect(page.locator('#view')).toContainText('Keukenbrigade');
  await page.click('#addBtn');
  await expect(page.locator('.sheet')).toContainText('Nodig uit voor je keukenbrigade');
  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/connectie|verzoek|vrienden|volgers/i);
  await page.locator('.sheet [data-close]').first().click();
  await page.evaluate(async () => {
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: false }, me: { recipes: 0 } }); state.recipes = [];
    await maybeOnboard();
  });
  while (!(await page.locator('#obMail').count())) await page.click('.ob-next');
  await expect(page.locator('.ob')).toContainText('Je keukenbrigade is het team met wie jij kookt');
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + '/rondleiding.png' });
});

test('geen bevestigd e-mailadres: uitleg dat vragen alleen met een link of code kan', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { people: [], email: false });
  await open(page);
  await expect(page.locator('#conBox')).toContainText('nog geen bevestigd e-mailadres');
  await expect(page.locator('#conBox')).toContainText('Je brigade is nog leeg');
});

test('oudere server: geen verzoeken, geen e-mailveld, geen mailkeuze', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { old: true });
  await open(page);
  await expect(page.locator('.my-people li')).toHaveCount(1);
  await page.click('#addBtn');
  await expect(page.locator('#invMake')).toBeVisible();
  await expect(page.locator('#askForm')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('geen internet: melding met opnieuw proberen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(h => { __fout.people = __fout.connect_list = { text: 'Geen verbinding' }; location.hash = h; }, PAGE);
  await expect(page.locator('[data-again]')).toBeVisible();
  await page.evaluate(() => { __fout = {}; });
  await page.click('[data-again]');
  await expect(page.locator('.my-people li')).toHaveCount(1);
});

test('uitgelogd of een ander account: het bolletje gaat weg', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await page.evaluate(() => Connecties.check());
  await expect(page.locator('body')).toHaveClass(/has-connects/);
  await page.evaluate(() => { Sync.status = () => ({ state: 'loggedout', user: null }); return Connecties.check(); });
  await expect(page.locator('body')).not.toHaveClass(/has-connects/);
  await expect(page.locator('#inboxBanner')).toBeHidden();
});

test('lange naam en lang adres blijven binnen beeld', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { people: [{ id: 5, name: 'W'.repeat(40) }], asks: [{ ...ANNA, name: 'M'.repeat(40) }], out: [{ id: 1, email: 'x'.repeat(60) + '@voorbeeld.nl', at: Date.now() }] });
  await open(page);
  expect(await page.evaluate(() => [...document.querySelectorAll('#conBox li b, #conBox li, #conBox')].filter(e => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Engels: alles vertaald', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ricetta-lang', 'en'));
  await openApp(page, { recipes: 1 });
  expect(await page.evaluate(() => I18N.lang)).toBe('en');
  const missing = [];
  page.on('console', m => { if (m.text().includes('geen vertaling')) missing.push(m.text()); });
  await server(page, { asks: [ANNA], out: [{ id: 1, email: 'a@voorbeeld.nl', at: Date.now() }], links: 2, email: false });
  await page.evaluate(() => { I18N.debug = true; });
  await open(page);
  await expect(page.locator('#conBox')).toContainText('Want to join your brigade');
  await page.click('#addBtn');
  await page.fill('#askMail', 'iemand@voorbeeld.nl');
  await page.click('#askForm button');
  await expect(page.locator('.ask-done')).toBeVisible();
  await page.click('#invMake');
  await expect(page.locator('#invCode')).toBeVisible();
  await page.locator('.sheet [data-close]').first().click();
  await page.click('[data-yes]');
  await expect(page.locator('.my-people li')).toHaveCount(2);
  await page.evaluate(() => { location.hash = '#/settings/privacy'; });
  await page.waitForTimeout(300);
  expect(missing).toEqual([]);
});

test('postvak gaat voor het kaartje van een verzoek; het bolletje blijft', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await page.evaluate(async () => {
    const call = Sync.call;
    Sync.call = (a, b) => a === 'inbox_list' ? Promise.resolve([{ id: 7, data: { kind: 'recipe', from: { id: 3, name: 'Bram' }, title: 'Soep', recipe: { title: 'Soep' } } }]) : call(a, b);
    await Connecties.check();
    await Importer.checkInbox();
  });
  await expect(page.locator('#inboxBanner')).toContainText('Bram stuurde je een recept');
  await expect(page.locator('#inboxBanner')).not.toContainText('brigade');
  await expect(page.locator('body')).toHaveClass(/has-connects/);
});

test('dubbel tikken: één venster, één verzoek en één antwoord', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await open(page);
  await page.locator('#addBtn').dblclick();
  await expect(page.locator('.sheet-backdrop')).toHaveCount(1);
  await page.fill('#askMail', 'iemand@voorbeeld.nl');
  await page.locator('#askForm button').dblclick();
  await expect(page.locator('.ask-done')).toBeVisible();
  expect(await calls(page, 'connect_ask')).toHaveLength(1);
  await page.locator('.sheet [data-close]').first().click();
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await page.locator('[data-no]').dblclick();
  await expect(page.locator('.con-in')).toHaveCount(0);
  expect(await calls(page, 'connect_answer')).toHaveLength(1);
});

test('antwoorden zonder internet: melding, het verzoek blijft staan en de knoppen werken weer', async ({ page, context }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await open(page);
  await context.setOffline(true);
  await page.evaluate(() => { __fout.connect_answer = { text: 'Failed to fetch' }; });
  await page.click('[data-yes]');
  await expect(page.locator('#toast')).toContainText('Geen internet');
  await expect(page.locator('.con-in li')).toHaveCount(1);
  await expect(page.locator('[data-yes]')).toBeEnabled();
  await expect(page.locator('[data-no]')).toBeEnabled();
});

test('melding bij een nieuw verzoek: schakelaar ook bij Meldingen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/settings/meldingen'; });
  await expect(page.locator('.push-toggle[data-kind=connect]')).toHaveCount(1);
  await expect(page.locator('#conMail')).toBeChecked();
  await open(page);
  await expect(page.locator('#conMail, .push-toggle')).toHaveCount(0);   // niet meer op het tabblad zelf
});

// Naamregel uit CLAUDE.md: in zichtbare teksten (ook op de pdf) nooit "connecties", "vrienden" of "volgers"
test('geen connecties, vrienden of volgers in de teksten van de app', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => typeof I18N_EN !== 'undefined');
  const fout = await page.evaluate(() => Object.entries(I18N_EN)
    .filter(([nl, en]) => /connecties?\b|vriend(en)?\b|volgers?\b/i.test(nl) || /\bconnections\b|connect with|\bfriends?\b|\bfollowers?\b/i.test(en))
    .map(([nl]) => nl.slice(-90)));
  expect(fout).toEqual([]);
});

const BOOKS = [{ id: 3, name: 'Bram', count: 7, new: 1, thumbs: [] }, { id: 8, name: 'Dora <i>x</i>', count: 2, new: 0, thumbs: [] }];
// Nepserver die ook kookboeken kent; __books is wat er met je gedeeld is
const metBoeken = (page, books) => page.evaluate(b => {
  const c = Sync.call; window.__books = b;
  Sync.call = async (action, body) => action === 'books' ? (__calls.push({ action }), JSON.parse(JSON.stringify(__books)))
    : action === 'book' ? { owner: { id: body.owner, name: __books.find(x => x.id === body.owner).name }, recipes: [] }
    : action === 'invite_info' ? { name: 'Carla' }
    : action === 'invite_accept' ? (__books.push({ id: 21, name: 'Carla', count: 1, thumbs: [] }), __srv.people.push({ id: 21, name: 'Carla', accept: true }), { id: 21, name: 'Carla' })
    : c(action, body);
  Sync.publicCall = Sync.call;
}, books);

test('tabblad Brigade: iedereen staat erop, met en zonder recepten, en wie met iedereen deelt apart', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM, { id: 4, name: 'Cees', accept: true }] });
  await metBoeken(page, BOOKS);
  await open(page);
  await expect(page.locator('[data-tab=ricette]:visible')).toHaveText('Brigade');
  await expect(page.locator('.page-title')).toHaveText('Keukenbrigade');
  await expect(page.locator('#addBtn')).toHaveAccessibleName('Nodig uit voor je brigade');
  // de uitleg staat achter het i-knopje
  await expect(page.locator('#bkIntro')).toBeHidden();
  await page.click('.bk-info');
  await expect(page.locator('#bkIntro')).toHaveText('Met wie jij kookt, en welke recepten er met je gedeeld zijn.');
  await page.click('.bk-info');
  await expect(page.locator('#bkIntro')).toBeHidden();
  const mijn = page.locator('.my-people:not(.con-open) > li'), iedereen = page.locator('.con-open > li');
  await expect(mijn).toHaveCount(2);
  await expect(mijn.nth(0)).toContainText('7 recepten · 1 nieuw');
  await expect(mijn.nth(0).locator('.bk-strip span')).toHaveCount(5);
  await expect(mijn.nth(1)).toContainText('Deelt nog geen recepten met jou');
  await expect(mijn.nth(1).locator('.bk-strip')).toHaveCount(0);
  await expect(page.locator('#conBox [data-gone]')).toHaveCount(0);
  await expect(iedereen).toHaveCount(1);
  await expect(iedereen).toContainText('Dora <i>x</i>');   // als tekst, niet als html
  expect(await calls(page, 'books')).toHaveLength(1);
  // uit je brigade gehaald, maar deelt met iedereen: dan naar de andere groep
  page.once('dialog', d => d.accept());
  await page.evaluate(() => { location.hash = '#/kookboek/3'; });
  await page.click('[data-gone="3"]');
  await expect(iedereen).toHaveCount(2);
  await expect(mijn).toHaveCount(1);
  // een kookboek openen en weer terug
  await iedereen.nth(0).locator('.bk-strip').click();
  await expect.poll(() => hash(page)).toBe('#/kookboek/3');
  await page.click('.bk-name [data-back]');
  await expect(mijn).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('oud adres en Instellingen: naar het tabblad Brigade', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await expect.poll(() => hash(page)).toBe(PAGE);
  await expect(page.locator('.my-people li')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/settings/delen'; });
  await page.locator('.st-row', { hasText: 'Mijn brigade' }).click();
  await expect.poll(() => hash(page)).toBe(PAGE);
});

test('zonder internet: je brigade en kookboeken van de vorige keer staan er nog', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await metBoeken(page, BOOKS);
  await open(page);
  await expect(page.locator('.con-open li')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/'; Sync.call = async () => { throw new Error('Failed to fetch'); }; });
  await page.waitForTimeout(200);
  await page.evaluate(h => { location.hash = h; }, PAGE);
  await expect(page.locator('.my-people:not(.con-open) li')).toContainText('Bram');
  await expect(page.locator('.con-open li')).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(page.locator('[data-again]')).toHaveCount(0);
});

test('iPad liggend: strook met Mijn brigade en kookboeken; een code invullen werkt beide bij', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await metBoeken(page, BOOKS);
  await open(page);
  const strook = page.locator('.bk-side .mm-item');
  await expect(strook).toHaveCount(3);
  await expect(strook.nth(0)).toHaveClass(/on/);
  await expect(strook.nth(0).locator('[data-connects]')).toHaveText('1');
  await page.click('#addBtn');
  await page.click('.sheet [data-invcode]');
  await page.fill('.inv-input', 'ABCDE-FGHJK');
  await page.click('#invForm button');
  await page.locator('.sheet [data-yes]').click();
  await expect(strook).toHaveCount(4);
  await expect(page.locator('.my-people:not(.con-open) li')).toHaveCount(2);
  await strook.nth(1).click();
  await expect.poll(() => hash(page)).toBe('#/kookboek/3');
  await expect(page.locator('#bkMain h1')).toHaveText('Bram');
  await expect(strook.nth(1)).toHaveClass(/on/);
  await strook.nth(0).click();
  await expect(page.locator('#bkMain #conBox .con-in')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('weghalen terwijl de kookboeken nog onderweg zijn: niet alsnog bij "Deelt met iedereen"', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await metBoeken(page, [BOOKS[0]]);   // Bram deelt alleen met jou: na weghalen is zijn kookboek weg
  await open(page);
  await expect(page.locator('.my-people .bk-strip')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('#conBox')).toHaveCount(0);
  // Traag netwerk: het antwoord op de eerste vraag (van vóór het weghalen) komt pas later binnen
  await page.evaluate(() => {
    const c = Sync.call; window.__traag = null;
    Sync.call = async (action, body) => {
      if (action === 'contact_remove') __books = [];
      const res = await c(action, body);
      if (action === 'books' && !__traag) await new Promise(klaar => { __traag = klaar; });
      return res;
    };
  });
  await page.evaluate(h => { location.hash = h; }, PAGE);   // het bewaarde staat er meteen
  await page.waitForFunction(() => __traag);
  page.once('dialog', d => d.accept());
  await page.evaluate(() => { location.hash = '#/kookboek/3'; });
  await page.click('[data-gone="3"]');
  await expect.poll(() => calls(page, 'contact_remove')).toHaveLength(1);
  await page.waitForTimeout(300);
  await page.evaluate(() => __traag());
  await expect(page.locator('#conBox')).toContainText('Je brigade is nog leeg');
  await expect(page.locator('.con-open li')).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => shareStore.get('people').people), 'ook niet meer bewaard op het toestel').toEqual([]);
});

test('terug uit een kookboek op iPhone: op dezelfde plek in de lijst', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const veel = Array.from({ length: 15 }, (_, i) => ({ id: 30 + i, name: `Lid ${i}`, accept: true }));
  await server(page, { people: veel });
  await metBoeken(page, veel.map(p => ({ id: p.id, name: p.name, count: 2, thumbs: [] })));
  await open(page);
  await expect(page.locator('.my-people > li')).toHaveCount(15);
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/kookboek/38'; });
  await expect(page.locator('.book-page h1')).toHaveText('Lid 8');
  await page.click('.bk-name [data-back]');
  await expect(page.locator('.my-people > li')).toHaveCount(15);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(800);
});

test('ronde knop: alleen op het tabblad zelf, niet in een open kookboek, en na Recepten weer die van de brigade', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await metBoeken(page, BOOKS);
  await open(page);
  const knop = page.locator('#addBtn');
  await expect(knop).toHaveAttribute('data-mode', 'brigade');
  await page.evaluate(() => { location.hash = '#/kookboek/3'; });
  await expect(knop).toBeHidden();
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(knop).toHaveAccessibleName('Nieuw recept');
  await open(page);
  await expect(knop).toHaveAccessibleName('Nodig uit voor je brigade');
  await knop.click();
  await expect(page.locator('.sheet')).toContainText('Nodig uit voor je keukenbrigade');
  await expect(page.locator('.sheet [data-invcode]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('ronde knop: een tweede tik kort daarna maakt geen code', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await open(page);
  const b = await page.locator('#addBtn').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y);
  await page.waitForTimeout(250);
  await page.mouse.click(x, y);
  await page.waitForTimeout(400);
  expect(await calls(page, 'invite_create')).toEqual([]);
  await expect(page.locator('.sheet #invMake')).toBeVisible();
  await page.click('#invMake');   // daarna werkt het venster gewoon
  await expect(page.locator('#invCode')).toBeVisible();
});

/* ---------- Standaard delen met je brigade (v1.95) ---------- */

test('kaartje over standaard delen: één keer', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { vis: 'brigade', tellShare: true });
  await page.evaluate(() => Connecties.check());
  await expect(page.locator('#inboxBanner')).toContainText('Je brigade ziet nu je recepten');
  await page.click('#inboxBanner [data-told]');
  expect(await calls(page, 'share_set')).toEqual([{ told: true }]);
  await page.evaluate(() => Connecties.check());
  await expect(page.locator('#inboxBanner')).toBeHidden();
  expect(errors).toEqual([]);
});

test('uitnodiging gaat voor op het kaartje over delen; Oké haalt het kaartje weg', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA], vis: 'brigade', tellShare: true });
  await page.evaluate(() => Connecties.check());
  await expect(page.locator('#inboxBanner')).toContainText('wil bij je brigade');
  await page.evaluate(() => { __srv.in = []; return Connecties.check(); });
  await page.click('#inboxBanner button[data-told]');
  await expect(page.locator('#inboxBanner')).toBeHidden();
});

test('knop Brigade of Privé bij een recept: bewaart meteen en laat de rest van het recept staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { vis: 'brigade' });
  await page.evaluate(async () => { await DB.put({ ...(await DB.get('x0')), shared: true }); await loadRecipes(); await Connecties.check(); location.hash = '#/r/x0'; });
  const knop = page.locator('[data-seen]');
  await expect(knop).toHaveText('Brigade');
  const box = await knop.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  // intussen op een ander toestel gewijzigd: dat mag niet verloren gaan
  await page.evaluate(async () => DB.put({ ...(await DB.get('x0')), notes: 'Van de iPad' }));
  await knop.click();
  await expect(knop).toHaveText('Privé');
  await knop.click();   // tweede tik van een dubbele tik telt niet
  await expect(knop).toHaveText('Privé');
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(async () => { const r = await DB.get('x0'); return [r.shared, r.notes]; })).toEqual([false, 'Van de iPad']);
  await knop.click();
  await expect(knop).toHaveText('Brigade');
  await expect.poll(() => page.evaluate(async () => (await DB.get('x0')).shared)).toBe(true);
  expect(errors).toEqual([]);
});

test('geen knop bij wie met niemand deelt; nieuw recept staat standaard op delen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { vis: 'none' });
  await page.evaluate(async () => { await Connecties.check(); location.hash = '#/r/x0'; });
  await expect(page.locator('.detail-title')).toBeVisible();
  await expect(page.locator('[data-seen]')).toHaveCount(0);
  await page.evaluate(async () => { __srv.vis = 'brigade'; await Connecties.check(); location.hash = '#/new'; });
  await expect(page.locator('input[name=private]')).not.toBeChecked();
  await expect(page.locator('.share-check')).toContainText('Privé houden');
  await expect(page.locator('.share-check')).toContainText('Uit: je brigade ziet het ook.');
});

test('schakelaar Privé houden: aan is privé, uit is delen, en niets aanraken laat het zo', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { vis: 'brigade' });
  await page.evaluate(async () => { await DB.put({ ...(await DB.get('x0')), shared: true }); await loadRecipes(); await Connecties.check(); });
  const sw = page.locator('input[name=private]'), gedeeld = () => page.evaluate(async () => (await DB.get('x0')).shared);
  const bewerk = async (was, tik) => {
    await page.evaluate(() => { location.hash = '#/edit/x0'; });
    await expect(sw).toBeChecked({ checked: !was });
    if (tik) await page.locator('.share-check').click();
    await page.click('#saveBtn');
    await expect(sw).toHaveCount(0);   // terug naar waar je vandaan kwam
    expect(await gedeeld()).toBe(tik ? !was : was);
  };
  await bewerk(true, false); await bewerk(true, true); await bewerk(false, false); await bewerk(false, true);
  expect(errors).toEqual([]);
});

test('rondleiding bij een bestaand account: een recept dat al op privé stond, blijft privé', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { vis: 'brigade' });
  await page.evaluate(async () => {
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: false }, me: { recipes: 2 } });
    await DB.putMany((await DB.all()).filter(r => !r.type).map(r => ({ ...r, shared: false })));
    await loadRecipes();
    maybeOnboard();
  });
  await expect(page.locator('.ob')).toContainText('Jullie zien elkaars recepten');
  await page.locator('.ob-check', { has: page.locator('#obMail') }).click();
  await page.click('.ob-next');
  await expect(page.locator('.ob')).toHaveCount(0);
  expect(await page.evaluate(() => state.recipes.filter(r => r.shared).map(r => r.title))).toEqual([]);
  expect(await calls(page, 'share_set')).toEqual([{ told: true, connectMail: false }]);
});

test('Instellingen: geen keuze per brigadelid, wel iedereen in Ricetta en recepten kiezen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA], vis: 'brigade' });
  await open(page);
  await expect(page.locator('#conBox')).toContainText('Jullie zien dan ook elkaars recepten, behalve wat op privé staat.');
  await page.evaluate(() => { location.hash = '#/settings/delen'; });
  await expect(page.locator('#visAll')).not.toBeChecked();
  await expect(page.locator('#shareSettings')).not.toContainText(/Niemand|Alleen deze/);
  await page.locator('#visAll').check();
  await expect(page.locator('#visAll')).toBeEnabled();
  await expect(page.locator('#visAll')).toBeChecked();
  await page.locator('#visAll').uncheck();
  await expect.poll(() => calls(page, 'share_set')).toEqual([{ visibility: 'all' }, { visibility: 'brigade' }]);
  await page.click('#pickRecipes');
  await page.click('.acc-sheet [data-close]');
  // een vinkje is privé, net als de schakelaar bij bewerken
  await page.evaluate(async () => { const r = await DB.get('x0'); await DB.put({ ...r, shared: true }); await DB.put({ ...r, id: 'x1', title: 'Geheim', shared: false }); await loadRecipes(); });
  const stand = () => page.evaluate(() => Object.fromEntries(state.recipes.map(r => [r.id, r.shared]))), rij = id => page.locator(`#recList li[data-rid="${id}"]`);
  await page.click('#pickRecipes');
  await expect(rij('x1')).toHaveClass('on'); await expect(rij('x0')).not.toHaveClass('on');
  // intussen komt er van een ander toestel een privérecept binnen: dat blijft privé, ook al heeft het hier geen vinkje
  await page.evaluate(async () => { await DB.put({ ...(await DB.get('x0')), id: 'x2', title: 'Van de iPad', shared: false }); await loadRecipes(); });
  await rij('x0').click(); await rij('x1').click();
  await expect(rij('x0')).toHaveClass('on');
  await page.click('#recSave');
  await expect.poll(stand).toMatchObject({ x0: false, x1: true, x2: false });
  await expect(page.locator('.share-count')).toContainText('op privé');
  // zoeken en twee keer op de knop: een privérecept dat het zoeken verbergt, blijft privé
  await page.click('#pickRecipes');
  await page.fill('#recQ', 'Geheim');
  await page.click('#allBtn'); await expect(rij('x1')).toHaveClass('on');
  await page.click('#allBtn'); await expect(rij('x1')).not.toHaveClass('on');
  await page.click('#recSave');
  await expect.poll(stand).toMatchObject({ x0: false, x1: true, x2: false });
  await expect(page.locator('.acc-sheet')).toHaveCount(0);
  // meer dan één recept van privé naar zichtbaar: eerst vragen; annuleren bewaart niets
  await page.click('#pickRecipes');
  await rij('x0').click(); await rij('x2').click();
  let vraag = ''; page.once('dialog', d => { vraag = d.message(); d.dismiss(); });
  await page.click('#recSave');
  await expect.poll(() => vraag).toContain('2 recepten zijn dan niet meer privé: je brigade');
  expect(await stand()).toMatchObject({ x0: false, x2: false });
  page.once('dialog', d => d.accept());
  await page.click('#recSave');
  await expect.poll(stand).toMatchObject({ x0: true, x1: true, x2: true });
});

// Nieuwe app, api.php van voor 1.95 (nog niet geupload): die kent 'brigade' niet en laat 'all' staan, maar zegt wel ok.
test('oudere api.php: het vinkje Ook iedereen in Ricetta staat nooit uit terwijl de server nog deelt met iedereen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { vis: 'all' });
  await page.evaluate(() => {
    const answer = Sync.call;
    Sync.call = Sync.publicCall = async (action, body = {}) => {
      if (action === 'share_get') return { visibility: __srv.vis, accept: true, connectMail: true, people: [] };
      if (action === 'share_set') { if (['none', 'some', 'all'].includes(body.visibility)) __srv.vis = body.visibility; return { ok: true }; }
      return answer(action, body);
    };
    location.hash = '#/settings/delen';
  });
  await expect(page.locator('#visAll')).toBeChecked();
  await page.locator('#visAll').click();
  await page.waitForTimeout(500);
  const server_ = await page.evaluate(() => __srv.vis);
  expect(await page.locator('#visAll').isChecked()).toBe(server_ === 'all');
});

/* ---------- Connectie verbreken op de pagina van een brigadelid (v1.95.1) ---------- */

test('verbroken schakel staat rechts naast Le ricette di en haalt diegene uit je brigade', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await open(page);
  await page.click('.my-people a');
  const knop = page.locator('.bk-top [data-gone="3"]');
  await expect(knop).toBeVisible();
  const [k, h] = [await knop.boundingBox(), await page.locator('.bk-top .mm-kick').boundingBox()];
  expect(k.width).toBeGreaterThanOrEqual(44); expect(k.height).toBeGreaterThanOrEqual(44);
  expect(k.x).toBeGreaterThanOrEqual(h.x + h.width - 1);
  expect(Math.abs(k.y + k.height / 2 - h.y - h.height / 2)).toBeLessThan(4);
  // ook bij een lange naam is de onderkant van de knop van de knop, niet van de naam
  expect(await page.evaluate(() => { const h = document.querySelector('.bk-name h1'), was = h.textContent; h.textContent = 'Anna-Maria Wilhelmina van den Heuvel';
    const r = document.querySelector('.bk-top [data-gone]').getBoundingClientRect(), op = !!document.elementFromPoint(r.x + r.width / 2, r.bottom - 2).closest('[data-gone]'); h.textContent = was; return op; })).toBe(true);
  page.once('dialog', d => d.accept());
  await knop.click();
  await expect.poll(() => hash(page)).toBe(PAGE);
  await expect(page.locator('#conBox')).toContainText('Je brigade is nog leeg');
  expect(await calls(page, 'contact_remove')).toEqual([{ id: 3 }]);
  expect(errors).toEqual([]);
});

test('wie niets deelt heeft ook een pagina met de schakel; wie alleen met iedereen deelt niet', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { const c = Sync.call; Sync.call = async (a, b) => {
    if (a !== 'book') return c(a, b);
    if (b.owner === 3) throw Object.assign(new Error('Deze Ricette worden niet (meer) met je gedeeld.'), { status: 403 });
    return { owner: { id: 9, name: 'Dora' }, recipes: [] };
  }; location.hash = '#/kookboek/3'; });   // rechtstreeks geopend, zonder bewaarde lijst
  await page.evaluate(h => { location.hash = h; }, PAGE);
  await page.click('.my-people a');
  await expect(page.locator('[data-gone="3"]')).toBeVisible();
  await expect(page.locator('#bookCards')).toContainText('Deelt nog geen recepten met jou');
  await page.evaluate(() => { location.hash = '#/kookboek/9'; });
  await expect(page.locator('.bk-head h1')).toHaveText('Dora');
  await expect(page.locator('[data-gone]')).toBeHidden();
});
