// Connecties: iemand vragen met een e-mailadres, verzoeken beantwoorden, de pagina bij Instellingen, bolletje, kaartje en mailkeuze.
const { test, expect } = require('@playwright/test');
const { openApp, hash } = require('./helpers');

const PAGE = '#/settings/delen/connecties';
const ANNA = { id: 11, name: 'Anna <i>de</i> Wit', at: Date.UTC(2026, 11, 30) };
const BRAM = { id: 3, name: 'Bram', accept: true };
// Nepserver in de pagina; __srv is de stand op de server, __calls wat de app stuurde, __fout[actie] een fout die de server geeft
async function server(page, { people = [BRAM], asks = [], out = [], links = 0, email = true, old = false } = {}) {
  await page.evaluate(({ people, asks, out, links, email, old }) => {
    window.__calls = []; window.__fout = {}; window.__srv = { people, in: asks, out, links, email, mail: true };
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true }, me: { recipes: 3 } });
    const answer = async (action, body = {}) => {
      __calls.push({ action, body });
      if (__fout[action]) throw Object.assign(new Error(__fout[action].text), { status: __fout[action].status });
      const s = __srv;
      if (old && action.startsWith('connect_')) throw Object.assign(new Error('Onbekende actie'), { status: 400 });
      switch (action) {
        case 'people': return { people: s.people.map(p => ({ ...p })), top: [], invites: true, ...(old ? {} : { connect: true }) };
        case 'inbox_list': return [];
        case 'share_get': return { visibility: 'some', accept: true, people: [], ...(old ? {} : { connectMail: s.mail }) };
        case 'share_set': if ('connectMail' in body) s.mail = body.connectMail; return { ok: true };
        case 'connect_list': return JSON.parse(JSON.stringify({ in: s.in, out: s.out, links: s.links, email: s.email }));
        case 'connect_ask': s.out.push({ id: 90 + s.out.length, email: body.email, at: Date.now(), until: Date.now() + 1e9 }); return { ok: true };
        case 'connect_answer': { const r = s.in.find(x => x.id === body.id); s.in = s.in.filter(x => x !== r); if (body.yes) s.people.push({ id: 50, name: r.name, accept: true }); return { ok: true, id: 50, name: r.name }; }
        case 'connect_cancel': if (body.links) s.links = 0; else s.out = s.out.filter(x => x.id !== body.id); return { ok: true };
        case 'invite_create': s.links++; return { code: 'ABCDEFGHJK', expires: Date.now() + 1e8, uses: 1 };
        case 'contact_remove': s.people = s.people.filter(p => p.id !== body.id); return { ok: true };
      }
      return { ok: true };
    };
    Sync.call = answer; Sync.publicCall = answer;
  }, { people, asks, out, links, email, old });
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
  await page.click('#conBox [data-invite]');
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
  await page.click('#conBox [data-invite]');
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
  await open(page);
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
  await page.click('#conBox [data-invite]');
  await expect(page.locator('.sheet')).toContainText('Nodig uit voor je keukenbrigade');
  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/connectie|verzoek|vrienden|volgers/i);
  await page.locator('.sheet [data-close]').first().click();
  await page.evaluate(async () => {
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: false }, me: { recipes: 0 } }); state.recipes = [];
    await maybeOnboard();
  });
  while (!(await page.locator('.ob-opt[data-g=share]').count())) await page.click('.ob-next');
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
  await expect(page.locator('#conTell')).toBeHidden();
  await page.click('#conBox [data-invite]');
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
  await page.click('#conBox [data-invite]');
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
  await page.locator('#conBox [data-invite]').dblclick();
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

test('tabblad Brigade: uitnodigen vanaf daar, en een bolletje bij een nieuwe uitnodiging', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { asks: [ANNA] });
  await page.evaluate(() => { const c = Sync.call; window.__books = []; Sync.call = (a, b) => a === 'books' ? Promise.resolve(__books) : c(a, b); return Connecties.check(); });
  await page.evaluate(() => { location.hash = '#/kookboeken'; });
  await expect(page.locator('[data-tab=ricette]:visible')).toHaveText('Brigade');
  await expect(page.locator('.bk-side .page-title')).toHaveText('Keukenbrigade');
  await expect(page.locator('.bk-side')).toContainText('Er deelt nog niemand recepten met je.');
  await expect(page.locator('.bk-team [data-connects]')).toHaveText('1');
  await page.click('#bkInvite');
  await page.fill('#askMail', 'iemand@voorbeeld.nl');
  await page.click('#askForm button');
  await expect(page.locator('.ask-done')).toBeVisible();
  expect(await calls(page, 'connect_ask')).toEqual([{ email: 'iemand@voorbeeld.nl' }]);
  await page.locator('.sheet [data-close]').first().click();
  // met kookboeken erbij staat de knop er ook
  await page.evaluate(() => { __books = [{ id: 3, name: 'Bram', count: 2, thumbs: [] }]; location.hash = '#/'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/kookboeken'; });
  await expect(page.locator('.bk-side')).toContainText('Bram');
  await expect(page.locator('#bkInvite')).toBeVisible();
  await page.click('.bk-team .link');
  await expect.poll(() => hash(page)).toBe(PAGE);
  // terug: via het pad bovenaan en via de terugknop meteen weer op het tabblad
  await expect(page.locator('.st-crumb a')).toHaveText('Brigade');
  await page.click('.st-crumb a');
  await expect(page.locator('#bkInvite')).toBeVisible();
  await page.click('.bk-team .link');
  await expect.poll(() => hash(page)).toBe(PAGE);
  await page.evaluate(() => document.querySelector('#backBtn').click());
  await expect(page.locator('#bkInvite')).toBeVisible();
  expect(errors).toEqual([]);
});

test('tabblad Brigade: code invullen vanuit het venster toont het nieuwe kookboek, en de strook past', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => {
    const c = Sync.call; window.__books = [];
    Sync.call = async (action, body) => {
      if (action === 'books') return JSON.parse(JSON.stringify(__books));
      if (action === 'book') return { owner: { id: 21, name: 'Carla' }, recipes: [] };
      if (action === 'inbox_list') return [];
      if (action === 'invite_info') return { name: 'Carla' };
      if (action === 'invite_accept') { __books.push({ id: 21, name: 'Carla', count: 1, thumbs: [] }); return { id: 21, name: 'Carla' }; }
      return c(action, body);
    };
    Sync.publicCall = Sync.call;
  });
  // knop en link blijven binnen de strook: smalle iPhone en de smalste indeling met twee kolommen
  const past = () => page.evaluate(() => {
    const side = document.querySelector('.bk-side').getBoundingClientRect();
    return [...document.querySelectorAll('#bkInvite, .bk-team .link')].every(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= side.left - 1 && r.right <= side.right + 1 && r.height >= 44; })
      && document.documentElement.scrollWidth <= innerWidth;
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { location.hash = '#/kookboeken'; });
  await expect(page.locator('#bkInvite')).toBeVisible();
  expect(await past()).toBe(true);
  await page.click('#bkInvite');
  await page.click('[data-invcode]');
  await page.fill('.inv-input', 'ABCDE-FGHJK');
  await page.click('#invForm button');
  await page.click('[data-yes]');
  await expect(page.locator('.bk-row')).toContainText('Carla');
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  expect(await hash(page)).toBe('#/kookboeken');
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator('.bk-split #bkInvite')).toBeVisible();
  expect(await past()).toBe(true);
  await page.click('#bkInvite');   // ook na het opnieuw opbouwen van de strook doet de knop het
  await expect(page.locator('.sheet #askForm')).toBeVisible();
  expect(errors).toEqual([]);
});
