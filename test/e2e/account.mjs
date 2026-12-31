// The Google account on the new tab page. Google itself is not asked: its answer is made up here.
//   node test/e2e/account.mjs [folder]    with a folder, it also leaves pictures there
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const extension = join(root, 'tools/.output/chrome-mv3');
const pictures = process.argv[2];
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};
const profile = mkdtempSync(join(tmpdir(), 'frii-account-'));
const context = await chromium.launchPersistentContext(profile, { channel: 'chromium', headless: true, viewport: { width: 1400, height: 800 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // The settings fold one at a time; here they all stay open, to reach any of them.
  await context.addInitScript(() => addEventListener('DOMContentLoaded', () => document.querySelectorAll('.fold').forEach((fold) => { fold.removeAttribute('name'); fold.open = true; })));
  await context.route(/open-meteo\.com|picsum\.photos/, (route) => route.abort());
  await context.route('https://lh3.googleusercontent.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="#7a5cff"/></svg>' }));
  await worker.evaluate(() => chrome.storage.local.set({ lang: 'es', newtab: true, groups: [{ name: 'Personal', links: [{ name: 'Gmail', url: 'https://mail.google.com/' }, { name: 'Otro', url: 'https://example.org/' }] }] }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/newtab.html`);
  await page.locator('body[data-ready="true"]').waitFor();
  const hrefs = () => page.locator('.link a').evaluateAll((all) => all.map((a) => a.href).join(' '));
  await page.locator('#customize').click();
  check('without a choice, the shortcuts stay as they are', (await hrefs()) === 'https://mail.google.com/ https://example.org/', await hrefs());
  await page.locator('#opens').fill('1');
  await page.locator('#opens').press('Enter');
  await page.waitForFunction(() => document.querySelector('.link a').href.includes('authuser=1'), null, { timeout: 4000 }).catch(() => {});
  check('a number sends the shortcuts of Google, and only those, to that account', (await hrefs()) === 'https://mail.google.com/?authuser=1 https://example.org/', await hrefs());
  check('and so does the Gmail link at the top', (await page.locator('#gmail').getAttribute('href')) === 'https://mail.google.com/mail/?authuser=1');
  await page.locator('#opens').fill('12');
  await page.locator('#opens').press('Enter');
  check('a number that cannot be is put back', (await page.locator('#opens').inputValue()) === '1' && (await hrefs()).includes('authuser=1 '));
  await page.locator('#opens').fill('');
  await page.locator('#opens').press('Enter');
  await page.waitForFunction(() => !document.querySelector('.link a').href.includes('authuser'), null, { timeout: 4000 }).catch(() => {});
  if (await page.locator('#google-connect').isHidden()) console.log('skip connecting: there is no Google client yet');
  else {
    if (pictures) await page.screenshot({ path: join(pictures, 'before.png') });
    const answerWith = (good, name = 'Ana') => page.evaluate(({ good, name }) => {
      chrome.identity.launchWebAuthFlow = async ({ url }) => {
        const asked = new URL(url).searchParams;
        const claims = { iss: 'https://accounts.google.com', aud: asked.get('client_id'), nonce: good ? asked.get('nonce') : 'x', exp: Date.now() / 1000 + 600, name: `${name} Ruiz`, given_name: name, email: `${name.toLowerCase()}@example.com`, picture: 'https://lh3.googleusercontent.com/a/x' };
        return `${asked.get('redirect_uri')}#id_token=h.${btoa(JSON.stringify(claims))}.s`;
      };
    }, { good, name });
    await answerWith(false);
    await page.locator('#google-connect').click();
    await page.waitForFunction(() => document.getElementById('google-error').textContent !== '', null, { timeout: 4000 }).catch(() => {});
    check('an answer to another question is refused, and it says so', (await page.locator('#google-error').textContent()) !== '' && (await page.locator('#google-linked').isHidden()));
    await answerWith(true);
    await page.locator('#google-connect').click();
    await page.locator('#google-linked').waitFor({ timeout: 4000 }).catch(() => {});
    const shown = await page.evaluate(() => ({ picture: document.querySelector('#account-button img')?.src, greeting: document.getElementById('greeting').textContent, who: document.getElementById('google-email').textContent }));
    check('connected, the page shows the picture and greets by name', shown.picture === 'https://lh3.googleusercontent.com/a/x' && shown.greeting.endsWith(', Ana') && shown.who === 'ana@example.com', JSON.stringify(shown));
    check('and the shortcuts of Google open that account', (await hrefs()).startsWith('https://mail.google.com/?authuser=ana%40example.com '), await hrefs());
    check('with it, the number is not asked', (await page.locator('#opens-linked').isChecked()) && (await page.locator('#number-field').isHidden()));
    await page.waitForTimeout(1500);
    check('the account is not shared with other computers', !JSON.stringify(await worker.evaluate(() => chrome.storage.sync.get(null))).includes('ana@example.com'));
    if (pictures) {
      await page.locator('#account-button').click();
      await page.screenshot({ path: join(pictures, 'after.png') });
      await page.keyboard.press('Escape');
    }
    check('with an account there is no picture to choose', await page.locator('#avatar-part').isHidden());
    await answerWith(true, 'Zoe');
    await page.locator('#account-button').click();
    await page.locator('#menu-switch').click();
    await page.waitForFunction(() => document.getElementById('greeting').textContent.endsWith(', Zoe'), null, { timeout: 4000 }).catch(() => {});
    const manage = await page.locator('#account-menu a').last().getAttribute('href');
    check('changing the account replaces the connected one everywhere', (await page.locator('#google-email').textContent()) === 'zoe@example.com' && (await hrefs()).includes('zoe%40example.com') && manage === 'https://myaccount.google.com/?authuser=zoe%40example.com', manage);
    await page.reload();
    await page.locator('body[data-ready="true"]').waitFor();
    check('and it is still the one in the next tab', (await page.locator('#greeting').textContent()).endsWith(', Zoe'));
    await page.locator('#customize').click();
    await page.locator('#google-leave').click();
    await page.locator('#google-connect').waitFor({ timeout: 4000 }).catch(() => {});
    const left = await worker.evaluate(async () => JSON.stringify(await chrome.storage.local.get('googleAccount')));
    check('and a picture can be chosen again, with no account to change', (await page.locator('#avatar-part').isVisible()) && (await page.locator('#menu-switch').getAttribute('hidden')) !== null);
    check('disconnecting deletes the details', !left.includes('zoe@example.com') && (await hrefs()).startsWith('https://mail.google.com/ '), left);
  }
} finally {
  await context.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed === 0 ? 0 : 1);
