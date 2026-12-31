// Frii Tools in a real Chromium: the extension starts clean, and the speed tool answers S and D.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const extension = join(root, 'tools/.output/chrome-mv3');
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

const profile = mkdtempSync(join(tmpdir(), 'frii-tools-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  timezoneId: 'America/Bogota',
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // The settings fold one at a time; here they all stay open, to reach any of them.
  await context.addInitScript(() => addEventListener('DOMContentLoaded', () => document.querySelectorAll('.fold').forEach((fold) => { fold.removeAttribute('name'); fold.open = true; })));
  // The background registers the page script right after the install.
  for (let i = 0; i < 50 && (await worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length)) === 0; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  const start = await worker.evaluate(async () => ({
    scripts: (await chrome.scripting.getRegisteredContentScripts()).length,
    access: await chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] }),
    permissions: chrome.runtime.getManifest().permissions,
  }));
  check('a fresh install has the speed keys ready in every page', start.scripts === 1 && start.access, JSON.stringify(start));
  check('it asks for no more than storage, scripting, the tab in use, the browser\'s site icons and Google\'s consent window', JSON.stringify(start.permissions) === '["storage","scripting","activeTab","favicon","identity"]');

  await context.route('https://example.org/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v</title><video id="small" style="width:0;height:0"></video><video id="v" style="display:block;width:640px;height:360px"></video><input id="q"><p id="p">text</p>' }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('https://example.org/');
  const rate = () => page.evaluate(() => document.getElementById('v').playbackRate);
  // The badge sits in the page as the last child of the root, over the video being watched.
  const badge = () =>
    page.evaluate(() => {
      const host = document.documentElement.lastElementChild;
      const video = document.getElementById('v').getBoundingClientRect();
      return host instanceof HTMLDivElement && host.style.display === 'block' && Number.parseFloat(host.style.left) === Math.max(8, video.left + 8);
    });
  await page.waitForFunction(() => document.documentElement.lastElementChild instanceof HTMLDivElement, null, { timeout: 3000 }).catch(() => {});
  check('the speed shows over the video as the page loads', await badge());
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  check('D speeds the video up', (await rate()) === 1.2, `rate ${await rate()}`);
  check('and the speed stays over the main video, not on a hidden one', await badge());
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  check('S slows it down', (await rate()) === 0.9, `rate ${await rate()}`);
  await page.focus('#q');
  await page.keyboard.type('sd');
  check('typing in a field leaves the speed alone', (await rate()) === 0.9 && (await page.inputValue('#q')) === 'sd');
  check('no errors in the page', errors.length === 0, errors.join('; '));

  // The browser's eyedropper cannot be driven here; a stand-in hands the popup a colour.
  const popup = await context.newPage();
  await popup.addInitScript(() => {
    window.EyeDropper = class {
      open() {
        return Promise.resolve({ sRGBHex: '#3FE3B4' });
      }
    };
  });
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  await popup.locator('#pick').click();
  await popup.locator('#picked').waitFor({ state: 'visible' });
  const shown = await popup.evaluate(() => ['hex', 'rgb', 'hsl'].map((k) => document.getElementById(`copy-${k}`).textContent));
  check('a picked colour is shown as hex, rgb and hsl', JSON.stringify(shown) === '["#3fe3b4","rgb(63, 227, 180)","hsl(163, 75%, 57%)"]', JSON.stringify(shown));
  const kept = await worker.evaluate(async () => (await chrome.storage.local.get('colors')).colors);
  check('and kept among the recent ones', JSON.stringify(kept) === '["#3fe3b4"]' && (await popup.locator('.swatch').count()) === 1);
  const tech = await popup.evaluate(async () => {
    const db = await (await fetch('/generated/technologies.json')).json();
    return { count: Object.keys(db.technologies).length, react: 'React' in db.technologies, button: document.getElementById('detect').textContent !== '' };
  });
  check('the technology fingerprints ship with the extension', tech.count > 5000 && tech.react && tech.button, `count ${tech.count}`);
  const logos = await popup.evaluate(async () => {
    const map = await (await fetch('/generated/logos.json')).json();
    const react = await fetch(`/generated/logos/${map.React}`);
    return { count: Object.keys(map).length, react: react.ok && (await react.text()).includes('<svg') };
  });
  check('the logos of the common technologies ship with the extension', logos.count >= 150 && logos.react, JSON.stringify(logos));
  await popup.locator('.chip').hover();
  await popup.locator('.remove').click();
  await popup.locator('.chip').waitFor({ state: 'detached' });
  const left = await worker.evaluate(async () => (await chrome.storage.local.get('colors')).colors);
  check('a saved colour can be removed', JSON.stringify(left) === '[]' && (await popup.locator('#picked').isHidden()), `${JSON.stringify(left)} hidden=${await popup.locator('#picked').isHidden()}`);

  // With the keys switched off the link brings them back. The browser's question can close
  // the popup before it is answered: it never answers here.
  await worker.evaluate(() => chrome.storage.local.set({ tools: [] }));
  await popup.reload();
  await popup.evaluate(() => {
    chrome.permissions.request = () => new Promise(() => {});
  });
  await popup.locator('#enable-keys').click();
  await popup.waitForTimeout(300);
  const chosen = await worker.evaluate(async () => (await chrome.storage.local.get('tools')).tools);
  check('choosing the keys is saved even if the question closes the popup', JSON.stringify(chosen) === '["speed"]', JSON.stringify(chosen));

  await popup.locator('[data-collapse="tech"]').click();
  check('a tool folds away', await popup.locator('#tech-body').isHidden());
  await popup.locator('#settings-toggle').click();
  check('open settings take the whole window', await popup.locator('#sections').isHidden());
  await popup.locator('label:has(#show-speed)').click();
  await popup.locator('#key-faster').press('f');
  await popup.locator('#key-slower').press('f');
  await popup.waitForFunction(() => document.getElementById('kbd-faster').textContent === 'F');
  const keys = await worker.evaluate(async () => (await chrome.storage.local.get('speedKeys')).speedKeys);
  check('the speed keys can be changed, and never to the same key twice', JSON.stringify(keys) === '{"faster":"f","slower":"s"}' && (await popup.locator('#key-slower').inputValue()) === 'S', JSON.stringify(keys));
  await page.bringToFront();
  await page.locator('#p').click();
  const before = await rate();
  await page.keyboard.press('d');
  const untouched = (await rate()) === before;
  await page.keyboard.press('f');
  check('and the page follows the new key at once', untouched && (await rate()) === Math.round((before + 0.1) * 100) / 100, `rate ${await rate()}`);
  await popup.bringToFront();
  await popup.locator('#settings-toggle').click();
  check('a tool can be hidden from settings', await popup.locator('[data-section="speed"]').isHidden() && (await popup.locator('#sections').isVisible()));
  await popup.locator('[data-section="tech"] .tool-head').dragTo(popup.locator('[data-section="color"]'));
  await popup.waitForFunction(() => document.querySelector('#sections > section')?.dataset.section === 'tech', null, { timeout: 3000 }).catch(() => {});
  const stored = await worker.evaluate(async () => (await chrome.storage.local.get('layout')).layout);
  check('dragging a tool up changes the order, and all of it is remembered', JSON.stringify(stored) === '{"collapsed":["tech"],"hidden":["speed"],"order":["tech","color","speed"]}', JSON.stringify(stored));
  check('the foot shows the version, support and report', /^Frii Tools \d/.test((await popup.locator('#about').textContent()) ?? '') && (await popup.locator('#donate').getAttribute('href')) === 'https://github.com/sponsors/fabianmedina09' && ((await popup.locator('#report').getAttribute('href')) ?? '').includes('/issues/new'));

  // The new tab page is off until chosen: a new tab lands on the browser's own page.
  const fresh = await context.newPage();
  await fresh.goto('chrome://newtab/').catch(() => {});
  await fresh.waitForURL('chrome://new-tab-page/', { timeout: 5000 }).catch(() => {});
  check('with the new tab page off, a new tab is the browser\'s own', fresh.url() === 'chrome://new-tab-page/', fresh.url());
  await popup.locator('#settings-toggle').click();
  await popup.locator('label:has(#tool-newtab)').click();
  await popup.waitForFunction(() => document.getElementById('tool-newtab').checked);
  const asked = [];
  await context.route(/open-meteo\.com|picsum\.photos/, (route) => {
    const url = route.request().url();
    asked.push(new URL(url).hostname);
    if (url.includes('name=Bogota&')) return route.fulfill({ json: { results: [{ name: 'Bogota', latitude: 40.88, longitude: -74.03, timezone: 'America/New_York' }, { name: 'Bogotá', latitude: 4.61, longitude: -74.08, timezone: 'America/Bogota' }] } });
    if (url.includes('geocoding')) return route.fulfill({ json: { results: [{ name: 'Lisboa', latitude: 38.72, longitude: -9.13 }] } });
    if (url.includes('forecast')) return route.fulfill({ json: { current: { temperature_2m: 17.6, weather_code: 61 } } });
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
  });
  const own = await context.newPage();
  await own.goto('chrome://newtab/').catch(() => {});
  await own.locator('body[data-ready="true"]').waitFor({ timeout: 5000 }).catch(() => {});
  await own.locator('#weather').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  check('switched on in the settings, it starts with the clock, the photo of the day and the weather of the time zone\'s city, and no search box', /\d:\d\d/.test((await own.locator('#clock').textContent()) ?? '') && (await own.locator('input[type="search"]').count()) === 0 && (await own.evaluate(() => document.body.style.backgroundImage.includes('picsum.photos/seed/frii-'))) && (await own.locator('#weather-text').textContent()) === '18° · Bogotá', `${await own.locator('#weather').textContent()} ${own.url()}`);
  const nothingSaved = await worker.evaluate(async () => (await chrome.storage.local.get('newtabConfig')).newtabConfig === undefined);
  check('opening it saves no settings, so a new computer cannot overwrite the others', nothingSaved);
  const off = await own.evaluate(() => { const { top, height } = document.querySelector('main').getBoundingClientRect(); return (top + height / 2) / innerHeight - 0.5; });
  check('the clock and the shortcuts sit in the middle of the page', Math.abs(off) < 0.05, `off by ${(off * 100).toFixed(1)}% of the height`);
  await own.locator('#customize').click();
  await own.locator('label:has(#show-date)').click();
  await own.locator('#name').fill('Ana');
  await own.locator('#name').blur();
  await own.locator('#city').fill('lisboa');
  await own.locator('#city-save').click();
  await own.waitForFunction(() => document.getElementById('weather-text').textContent.endsWith('Lisboa'), null, { timeout: 5000 }).catch(() => {});
  check('parts can be hidden, the greeting takes a name and the weather follows the city typed', (await own.locator('#date').isHidden()) && ((await own.locator('#greeting').textContent()) ?? '').endsWith(', Ana') && (await own.locator('#weather-text').textContent()) === '18° · Lisboa' && ((await own.locator('#sky-path').getAttribute('d')) ?? '').length > 20, `${await own.locator('#greeting').textContent()} | ${await own.locator('#weather').textContent()}`);
  await own.locator('#account-button').click();
  const accountLinks = await own.locator('#account-menu a').evaluateAll((all) => all.map((a) => new URL(a.href).hostname));
  const opened = await own.locator('#account-menu').isVisible();
  await own.keyboard.press('Escape');
  check('the account button opens the pages of Google, and Escape closes it', opened && accountLinks.join() === 'accounts.google.com,accounts.google.com,myaccount.google.com' && (await own.locator('#account-menu').isHidden()), accountLinks.join());
  await own.locator('#avatar').fill('🚀');
  await own.locator('#avatar').press('Enter');
  check('it shows the initial of the name, or the picture chosen', await own.waitForFunction(() => document.getElementById('account-button').textContent === '🚀', null, { timeout: 3000 }).then(() => true, () => false));
  {
  // The window of the extension, told that a site is the tab in use.
  const home = await context.newPage();
  await home.addInitScript(() => { chrome.tabs.query = async () => [{ id: 1, url: 'https://news.example.org/today', title: '(4) News of today' }]; });
  await home.goto(popup.url());
  await home.locator('#home-group').waitFor({ timeout: 5000 }).catch(() => {});
  const inGroups = () => worker.evaluate(async () => JSON.stringify(((await chrome.storage.local.get('groups')).groups ?? []).map((g) => g.links.map((l) => l.name))));
  const becomes = async (text) => { for (let i = 0; i < 30; i++) { if ((await inGroups()) === text) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  await home.locator('#home-group').selectOption('1');
  await home.locator('#home-add').click();
  const added = await becomes('[[],["News of today"]]');
  await home.locator('#home-group').selectOption('0');
  const moved = await becomes('[["News of today"],[]]');
  await home.locator('#home-add[aria-pressed="true"]').click();
  const taken = await becomes('[[],[]]');
  check('the open page is added to a group from the extension, moved to another and taken off', added && moved && taken, `${added} ${moved} ${taken} ${await inGroups()}`);
  await home.close();
  }
  const photoIs = (text) => own.waitForFunction((text) => document.body.style.backgroundImage.includes(text), text, { timeout: 5000 }).then(() => true, () => false);
  let nasa = true;
  await context.route(/wikimedia\.org|nasa\.gov/, (route) => {
    const url = route.request().url();
    if (url.includes('api.php')) return route.fulfill({ json: { query: { pages: [{ imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://thumb.wikimedia.org/day.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Day.jpg', extmetadata: { Artist: { value: '<b>Ana</b>' }, LicenseShortName: { value: 'CC BY 4.0' } } }] }] } } });
    if (url.includes('nasa.gov') && !nasa) return route.abort();
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' });
  });
  await own.locator('#photoFrom').selectOption('commons');
  check('the photo can come from Commons, with its author and licence', (await photoIs('thumb.wikimedia.org/day.jpg')) && (await own.locator('#credit').textContent()) === 'Ana · CC BY 4.0 · Wikimedia Commons' && (await own.locator('#credit').isVisible()), await own.locator('#credit').textContent());
  await own.locator('#photoFrom').selectOption('earth');
  check('or from NASA', (await photoIs('images-assets.nasa.gov')) && (await own.locator('#credit').textContent()) === 'NASA');
  nasa = false;
  await own.locator('#photoFrom').selectOption('space');
  check('and the usual one shows when the chosen site does not answer', (await photoIs('picsum.photos')) && (await own.locator('#credit').isHidden()));
  await own.locator('#city').fill('');
  await own.locator('#city-save').click();
  await own.locator('#background button[data-value="none"]').click();
  await own.waitForFunction(() => document.body.dataset.photo === 'false');
  const quiet = asked.length;
  await own.reload();
  await own.locator('body[data-ready="true"]').waitFor({ timeout: 5000 }).catch(() => {});
  await own.waitForTimeout(500);
  check('without a city or a photo, it stays that way and asks nothing of the network', asked.length === quiet && (await own.locator('#weather').isHidden()) && (await own.evaluate(() => document.body.style.backgroundImage)) === '', asked.slice(quiet).join());
  await own.locator('#import-file').setInputFiles({ name: 'bonjourr.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ about: { version: '22.3.0' }, linksb: { _id: 'linksb', order: 1, title: 'Second', url: 'https://b.example.org' }, linksa: { _id: 'linksa', order: 0, title: 'First', url: 'https://a.example.org' } })) });
  await own.locator('.link a').first().waitFor({ timeout: 3000 }).catch(() => {});
  const firstLinks = () => worker.evaluate(async () => (await chrome.storage.local.get('groups')).groups[0].links);
  const brought = await firstLinks();
  check('shortcuts exported from Bonjourr come in, in their order', JSON.stringify(brought.map((l) => l.name)) === '["First","Second"]', JSON.stringify(brought));
  await worker.evaluate(() => chrome.storage.local.set({ groups: [{ name: '', links: [] }] }));
  await own.reload();
  await own.locator('body[data-ready="true"]').waitFor({ timeout: 5000 }).catch(() => {});
  await own.locator('#add-link').click();
  await own.locator('#link-url').fill('not an address');
  await own.locator('#link-save').click();
  const refused = await own.locator('#link-error').isVisible();
  await own.locator('#link-name').fill('Example');
  await own.locator('#link-url').fill('example.org/docs');
  await own.locator('#link-save').click();
  await own.locator('.link a').waitFor({ timeout: 3000 }).catch(() => {});
  const saved = await firstLinks();
  check('a shortcut is saved from a typed address, and a wrong one is refused', refused && JSON.stringify(saved) === '[{"name":"Example","url":"https://example.org/docs"}]' && (await own.locator('.link a').getAttribute('href')) === 'https://example.org/docs', JSON.stringify(saved));
  await own.locator('.link').hover();
  await own.locator('.link .remove').click();
  await own.locator('.link').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check('and it can be removed', JSON.stringify(await firstLinks()) === '[]');

  // Groups, looks, and the whole page as one JSON edited in place.
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="100" height="100"><circle cx="5" cy="5" r="5" fill="teal"/></svg>';
  let logoAsks = 0;
  await context.route('https://logo.example.net/**', (route) => {
    logoAsks += 1;
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<link rel="shortcut icon" href="/small.ico"><link rel="icon" type="image/svg+xml" href="/best.svg"><script>window.ran = true</script>' });
    if (pathname === '/best.svg') return route.fulfill({ contentType: 'image/svg+xml', body: drawing });
    return route.fulfill({ status: 404, body: '' });
  });
  await own.locator('#customize').click();
  const layout = () => own.evaluate(() => ['panel', 'account', 'clock'].map((id) => { const { left, width } = document.getElementById(id).getBoundingClientRect(); return [id, left, width]; }).join());
  const inSettings = await layout();
  await own.locator('#panel-tabs [data-value="json"]').click();
  const inJson = await layout();
  check('the panel keeps its width in the JSON tab, and the page behind stays still', inSettings === inJson, `${inSettings} | ${inJson}`);
  const write = async (change) => {
    const text = await own.locator('#json').inputValue();
    await own.locator('#json').fill(typeof change === 'string' ? change : JSON.stringify(change(JSON.parse(text)), null, 2));
  };
  const links = (names) => names.map((name) => ({ name, url: `https://${name}.example.org/` }));
  await write((page) => ({ ...page, config: { ...page.config, textColor: '#ffcc00', iconSize: 64, gap: 30, shadow: 'strong' }, groups: [{ name: 'Home', links: links(['one', 'two', 'three']) }, { name: 'Work', links: [{ ...links(['mail'])[0], icon: '✉️' }] }, { name: 'Logo', links: [{ name: 'Logo', url: 'https://logo.example.net/app' }] }] }));
  await own.locator('#groups button').nth(1).waitFor({ timeout: 4000 }).catch(() => {});
  const look = await own.evaluate(() => ({ color: getComputedStyle(document.getElementById('clock')).color, gap: getComputedStyle(document.getElementById('links')).columnGap, icon: document.querySelector('.tile').getBoundingClientRect().width, groups: [...document.querySelectorAll('#groups button')].map((b) => b.textContent), blur: getComputedStyle(document.querySelector('.tile')).backdropFilter }));
  check('writing in the JSON changes the page at once: groups, colour, size and spacing', look.color === 'rgb(255, 204, 0)' && look.gap === '30px' && look.icon === 64 && look.groups.join() === 'Home,Work,Logo' && look.blur.includes('blur'), JSON.stringify(look));
  await write('{ "frii": "newtab",\n  "groups": [ }');
  await own.waitForFunction(() => document.getElementById('file-status').dataset.kind === 'bad', null, { timeout: 4000 }).catch(() => {});
  check('a JSON with a mistake says the line and changes nothing', /2/.test((await own.locator('#file-status').textContent()) ?? '') && (await firstLinks()).length === 3, await own.locator('#file-status').textContent());
  await own.locator('#panel-tabs [data-value="settings"]').click();
  await own.locator('#panel-tabs [data-value="json"]').click();
  check('and coming back shows the settings as they are', JSON.parse(await own.locator('#json').inputValue()).groups[1].links[0].icon === '✉️');
  await own.locator('#customize').click();
  await own.locator('#groups button').nth(1).click();
  await own.locator('.tile[data-emoji]').waitFor({ timeout: 3000 }).catch(() => {});
  check('the switcher opens the other group, with its own logo', (await own.locator('.link').count()) === 1 && (await own.locator('.tile[data-emoji]').textContent()) === '✉️');
  // As if the site had failed days ago and only its plain icon had been had.
  await worker.evaluate(async () => {
    const { siteLogos = {} } = await chrome.storage.local.get('siteLogos');
    await chrome.storage.local.set({ siteLogos: { ...siteLogos, 'https://logo.example.net': 'small:5:data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } });
  });
  await own.reload();
  await own.locator('#groups button').nth(2).click();
  await own.locator('.tile img').waitFor({ timeout: 6000 }).catch(() => {});
  const keptAs = await worker.evaluate(async () => (await chrome.storage.local.get('siteLogos')).siteLogos['https://logo.example.net'] ?? '');
  check('a small stand-in from long ago is replaced by the good logo', keptAs.startsWith('data:image/svg'), keptAs.slice(0, 20));
  const sharp = await own.evaluate(() => { const img = document.querySelector('.tile img'); return { svg: img?.src.startsWith('data:image/svg') ?? false, share: img ? img.getBoundingClientRect().width / img.closest('.tile').clientWidth : 0 }; });
  check('a shortcut shows the sharpest logo its site publishes', sharp.svg && logoAsks === 2, JSON.stringify({ ...sharp, logoAsks }));
  await own.locator('#customize').click();
  await own.locator('#panel-tabs [data-value="settings"]').click();
  await own.locator('#logoSize').fill('100');
  await own.locator('#textColor-code').fill('00ff88');
  await own.locator('#textColor-code').press('Enter');
  await own.locator('#shadowColor-code').fill('#3300aa');
  await own.locator('#shadowColor-code').press('Enter');
  await own.waitForFunction(() => document.getElementById('shadowColor').value === '#3300aa', null, { timeout: 3000 }).catch(() => {});
  const tuned = await own.evaluate(() => { const img = document.querySelector('.tile img'); return { share: img.getBoundingClientRect().width / img.closest('.tile').clientWidth, color: getComputedStyle(document.getElementById('clock')).color, shadow: document.getElementById('shadowColor').value }; });
  check('the logo has its own size, and both colours take a code', tuned.share > sharp.share + 0.2 && tuned.color === 'rgb(0, 255, 136)' && tuned.shadow === '#3300aa', JSON.stringify({ sharp, tuned }));
  await own.locator('#textColor-code').fill('');
  await own.locator('#textColor-code').press('Enter');
  await own.waitForFunction(() => document.body.style.getPropertyValue('--ink') === '', null, { timeout: 3000 }).catch(() => {});
  check('without a code, the text goes back to the automatic colour', (await own.evaluate(() => document.body.style.getPropertyValue('--ink'))) === '');
  await own.locator('.style').nth(1).click();
  await own.waitForFunction(() => document.querySelectorAll('.style')[1]?.getAttribute('aria-pressed') === 'true', null, { timeout: 3000 }).catch(() => {});
  const styled = await own.evaluate(() => ({ names: [...document.querySelectorAll('.style')].map((b) => b.textContent).join(), color: getComputedStyle(document.getElementById('clock')).color, shadow: document.body.dataset.shadow }));
  check('four styles come ready, and one click wears one', styled.names === 'Frii Tools,Frii,Rosé,Neutral' && styled.color === 'rgb(63, 227, 180)' && styled.shadow === 'strong', JSON.stringify(styled));
  const tabIcon = () => own.evaluate(() => document.getElementById('tab-icon').getAttribute('href'));
  const iconFirst = await tabIcon();
  await own.locator('#tabIcon').fill('🚀');
  await own.locator('#tabIcon').press('Enter');
  await own.waitForFunction(() => document.getElementById('tab-icon').href.startsWith('data:image/png'), null, { timeout: 3000 }).catch(() => {});
  const iconEmoji = await tabIcon();
  await own.locator('#tabIcon').fill('https://logo.example.net/best.svg');
  await own.locator('#tabIcon').press('Enter');
  await own.waitForFunction(() => document.getElementById('tab-icon').href.startsWith('data:image/svg'), null, { timeout: 3000 }).catch(() => {});
  const iconAddress = await tabIcon();
  await own.locator('#tabIcon-reset').click();
  await own.waitForFunction(() => document.getElementById('tab-icon').getAttribute('href') === '/icon/32.png', null, { timeout: 3000 }).catch(() => {});
  check('the icon of the tab can be an emoji or an address, and go back', iconFirst === '/icon/32.png' && iconEmoji.startsWith('data:image/png') && iconAddress.startsWith('data:image/svg') && (await tabIcon()) === '/icon/32.png', [iconFirst, iconEmoji.slice(0, 20), iconAddress.slice(0, 20)].join());
  logoAsks = 2;
  await own.reload();
  await own.locator('.tile img').waitFor({ timeout: 4000 }).catch(() => {});
  check('the logo is kept and not asked for again', (await own.locator('.tile img').count()) === 1 && logoAsks === 2, String(logoAsks));
  await own.locator('#groups button').nth(0).click();
  await own.locator('.link').nth(2).dragTo(own.locator('.link').nth(0));
  await own.waitForFunction(() => document.querySelector('.link .label')?.textContent === 'three', null, { timeout: 3000 }).catch(() => {});
  await own.locator('.link').nth(1).dragTo(own.locator('#groups button').nth(1));
  await own.waitForFunction(() => document.querySelectorAll('.link').length === 2, null, { timeout: 3000 }).catch(() => {});
  const moved = await worker.evaluate(async () => (await chrome.storage.local.get('groups')).groups.map((g) => g.links.map((l) => l.name).join()));
  check('dragging reorders the shortcuts and takes them to another group', JSON.stringify(moved) === '["three,two","mail,one","Logo"]', JSON.stringify(moved));
  await own.locator('.link').nth(0).hover();
  await own.locator('.link .edit').nth(0).click();
  await own.locator('#link-icon-input').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><circle cx="150" cy="150" r="140" fill="tomato"/></svg>') });
  await own.waitForFunction(() => document.getElementById('link-icon').value.startsWith('data:image/webp'), null, { timeout: 3000 }).catch(() => {});
  await own.locator('#link-save').click();
  await own.locator('.tile[data-own] img').waitFor({ timeout: 3000 }).catch(() => {});
  const edited = (await firstLinks())[0];
  check('a shortcut can be edited to take a picture as its logo', edited.name === 'three' && edited.icon?.startsWith('data:image/webp') && (await own.locator('.tile[data-own] img').count()) === 1, JSON.stringify(edited).slice(0, 90));

  // The shared copy: what is chosen here goes to storage.sync, and what arrives there shows here.
  const shared = () => worker.evaluate(async () => {
    const all = await chrome.storage.sync.get(null);
    const text = [all.groups.s, ...Array.from({ length: all.groups.n - 1 }, (_, i) => all[`groups#${i + 1}`].s)].join('');
    return { keys: Object.keys(all).filter((k) => !k.includes('#')), groups: JSON.parse(text).length };
  });
  await own.waitForTimeout(300);
  const sent = await shared();
  check('the choices are shared, and not the logos, the weather or the open group', sent.groups === 3 && ['groups', 'newtab', 'newtabConfig'].every((k) => sent.keys.includes(k)) && !sent.keys.some((k) => ['linkIcons', 'siteLogos', 'weatherCache', 'activeGroup', 'syncState'].includes(k)), JSON.stringify(sent));
  await worker.evaluate(() => chrome.storage.sync.set({ groups: { by: 'other', first: false, rev: 'x', n: 1, s: JSON.stringify([{ name: 'From afar', links: [{ name: 'Far', url: 'https://far.example.org/' }] }]) } }));
  await own.waitForFunction(() => document.querySelector('.link .label')?.textContent === 'Far', null, { timeout: 4000 }).catch(() => {});
  check('a change from another computer shows in the open page', (await own.locator('.link .label').first().textContent()) === 'Far');
  await fresh.close();
  await own.close();

  await popup.locator('[data-lang="es"]').click();
  await popup.waitForFunction(() => document.getElementById('tech-title')?.textContent === 'Tecnologías', null, { timeout: 3000 }).catch(() => {});
  check('the language switch turns the popup to Spanish', (await popup.locator('#tech-title').textContent()) === 'Tecnologías');
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
if (failed !== 0) process.exit(1);
