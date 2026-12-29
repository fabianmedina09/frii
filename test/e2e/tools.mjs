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
  check('it asks for no more than storage, scripting, the tab in use and the browser\'s site icons', JSON.stringify(start.permissions) === '["storage","scripting","activeTab","favicon"]');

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
  await own.locator('#customize').click();
  await own.locator('label:has(#show-date)').click();
  await own.locator('#name').fill('Ana');
  await own.locator('#name').blur();
  await own.locator('#city').fill('lisboa');
  await own.locator('#city-save').click();
  await own.waitForFunction(() => document.getElementById('weather-text').textContent.endsWith('Lisboa'), null, { timeout: 5000 }).catch(() => {});
  check('parts can be hidden, the greeting takes a name and the weather follows the city typed', (await own.locator('#date').isHidden()) && ((await own.locator('#greeting').textContent()) ?? '').endsWith(', Ana') && (await own.locator('#weather-text').textContent()) === '18° · Lisboa' && ((await own.locator('#sky-path').getAttribute('d')) ?? '').length > 20, `${await own.locator('#greeting').textContent()} | ${await own.locator('#weather').textContent()}`);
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
  const brought = await worker.evaluate(async () => (await chrome.storage.local.get('links')).links);
  check('shortcuts exported from Bonjourr come in, in their order', JSON.stringify(brought.map((l) => l.name)) === '["First","Second"]', JSON.stringify(brought));
  await worker.evaluate(() => chrome.storage.local.set({ links: [] }));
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
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get('links')).links);
  check('a shortcut is saved from a typed address, and a wrong one is refused', refused && JSON.stringify(saved) === '[{"name":"Example","url":"https://example.org/docs"}]' && (await own.locator('.link a').getAttribute('href')) === 'https://example.org/docs', JSON.stringify(saved));
  await own.locator('.link').hover();
  await own.locator('.link .remove').click();
  await own.locator('.link').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check('and it can be removed', JSON.stringify(await worker.evaluate(async () => (await chrome.storage.local.get('links')).links)) === '[]');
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
