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
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const start = await worker.evaluate(async () => ({
    scripts: (await chrome.scripting.getRegisteredContentScripts()).length,
    access: await chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] }),
    permissions: chrome.runtime.getManifest().permissions,
  }));
  check('a fresh install runs nothing in pages and has no access to them', start.scripts === 0 && !start.access);
  check('it asks for no more than storage and scripting', JSON.stringify(start.permissions) === '["storage","scripting"]');

  await context.route('https://example.org/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v</title><video id="v"></video><input id="q"><p id="p">text</p>' }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('https://example.org/');
  const rate = () => page.evaluate(() => document.getElementById('v').playbackRate);
  await page.keyboard.press('d');
  check('without the tool, the keys do nothing', (await rate()) === 1);

  // The page script as built, run the way the extension would once the tool is on.
  await page.addScriptTag({ path: join(extension, 'speed.js') });
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  check('D speeds the video up', (await rate()) === 1.2, `rate ${await rate()}`);
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  check('S slows it down', (await rate()) === 0.9, `rate ${await rate()}`);
  await page.focus('#q');
  await page.keyboard.type('sd');
  check('typing in a field leaves the speed alone', (await rate()) === 0.9 && (await page.inputValue('#q')) === 'sd');
  check('no errors in the page', errors.length === 0, errors.join('; '));
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
if (failed !== 0) process.exit(1);
