// Shows the built extensions before a release, the way a new person gets them.
//   pnpm preview              pictures of each window, in local/preview/<lang>/
//   pnpm preview --open       a window with both extensions loaded, to try them by hand
// Both use a profile of their own, empty and deleted at the end: your Chrome is not touched.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = { frii: join(root, '.output/chrome-mv3'), tools: join(root, 'tools/.output/chrome-mv3') };
const missing = Object.values(DIRS).find((dir) => !existsSync(join(dir, 'manifest.json')));
if (missing !== undefined) {
  console.error('Build first: pnpm build && pnpm build:tools');
  process.exit(1);
}

async function withBoth(options, run) {
  const profile = mkdtempSync(join(tmpdir(), 'frii-preview-'));
  const dirs = Object.values(DIRS).join(',');
  const context = await chromium.launchPersistentContext(profile, { channel: 'chromium', args: [`--disable-extensions-except=${dirs}`, `--load-extension=${dirs}`], ...options });
  try {
    while (context.serviceWorkers().length < 2) await context.waitForEvent('serviceworker');
    const found = {};
    for (const worker of context.serviceWorkers()) {
      const name = await worker.evaluate(() => chrome.runtime.getManifest().name);
      found[name === 'Frii' ? 'frii' : 'tools'] = { worker, origin: `chrome-extension://${new URL(worker.url()).host}` };
    }
    await run(context, found);
  } finally {
    await context.close().catch(() => {});
    rmSync(profile, { recursive: true, force: true });
  }
}

async function pictures(lang) {
  const out = join(root, 'local/preview', lang);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await withBoth({ headless: true, viewport: { width: 1280, height: 800 } }, async (context, { frii, tools }) => {
    for (const { worker } of [frii, tools]) await worker.evaluate((lang) => chrome.storage.local.set({ lang }), lang);
    const site = await context.newPage();
    await site.goto('https://example.com/');
    const popup = async (origin, name) => {
      const view = await context.newPage();
      await view.setViewportSize({ width: 320, height: 640 });
      // Opened as a tab, the window would look at itself: it is told the site is the tab in use.
      const { worker } = origin === frii.origin ? frii : tools;
      const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://example.com/*' }))[0]);
      await view.addInitScript((active) => {
        chrome.tabs.query = async () => [active];
      }, { id: tab.id, url: tab.url });
      await view.goto(`${origin}/popup.html`);
      await view.waitForTimeout(1200);
      await view.screenshot({ path: join(out, `${name}.png`), fullPage: true });
      await view.locator('#settings-toggle').click();
      await view.waitForTimeout(300);
      await view.screenshot({ path: join(out, `${name}-settings.png`), fullPage: true });
      return view;
    };
    await popup(frii.origin, 'frii');
    const view = await popup(tools.origin, 'tools');
    // The new tab as it is right after switching it on: real photo, real weather, nothing chosen.
    await view.locator('label:has(#tool-newtab)').click();
    await view.waitForFunction(async () => (await chrome.storage.local.get('newtab')).newtab === true);
    const tab = await context.newPage();
    await tab.goto(`${tools.origin}/newtab.html`);
    const unfold = () => tab.evaluate(() => document.querySelectorAll('.fold').forEach((fold) => { fold.removeAttribute('name'); fold.open = true; }));
    await tab.locator('#weather').waitFor({ state: 'visible', timeout: 10_000 }).catch(() => console.warn('The weather did not arrive.'));
    await tab.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    await tab.waitForTimeout(1000);
    await tab.screenshot({ path: join(out, 'newtab.png') });
    await tab.locator('#customize').click();
    await tab.waitForTimeout(300);
    await tab.screenshot({ path: join(out, 'newtab-settings.png') });
    await unfold();
    await tab.setViewportSize({ width: 1280, height: 1800 });
    await tab.screenshot({ path: join(out, 'newtab-settings-all.png') });
    await tab.setViewportSize({ width: 1280, height: 800 });
    await tab.locator('#panel-tabs [data-value="json"]').click();
    // With a configuration of yours in local/, the page is also shown with it.
    const own = join(root, 'local/frii-tools-new-tab.json');
    if (existsSync(own)) await tab.locator('#import-file').setInputFiles(own);
    await tab.waitForTimeout(3500);
    await tab.screenshot({ path: join(out, 'newtab-json.png') });
    await tab.locator('#customize').click();
    await tab.screenshot({ path: join(out, 'newtab-own.png') });
    // The account menu, and the window of the extension with the page on, ready to add a site.
    await tab.locator('#account-button').click();
    await tab.screenshot({ path: join(out, 'newtab-account.png') });
    await tab.keyboard.press('Escape');
    await view.reload();
    await view.waitForTimeout(1200);
    await view.screenshot({ path: join(out, 'tools-home.png'), fullPage: true });
    // Each source of the photo of the day.
    for (const from of ['commons', 'earth', 'space']) {
      await tab.locator('#customize').click();
      await tab.locator('#panel-tabs [data-value="settings"]').click();
      await tab.locator('#photoFrom').selectOption(from);
      await tab.locator('#credit').waitFor({ state: 'visible', timeout: 15_000 }).catch(() => console.warn(`No photo from ${from}.`));
      await tab.locator('#customize').click();
      await tab.waitForTimeout(500);
      await tab.screenshot({ path: join(out, `newtab-photo-${from}.png`) });
    }
    // The examples of blocks, on the page and in the settings.
    await tab.locator('#customize').click();
    await tab.locator('#panel-tabs [data-value="settings"]').click();
    await tab.locator('#blocks-title').scrollIntoViewIfNeeded();
    await tab.waitForTimeout(300);
    await tab.screenshot({ path: join(out, 'newtab-blocks-off.png') });
    for (let i = 0; i < 3; i++) await tab.locator('[data-example] .switch').first().click();
    await tab.locator('#blocks-title').scrollIntoViewIfNeeded();
    await tab.waitForTimeout(4000);
    await tab.screenshot({ path: join(out, 'newtab-blocks-settings.png') });
    await tab.locator('#customize').click();
    await tab.waitForTimeout(1500);
    await tab.screenshot({ path: join(out, 'newtab-blocks.png') });
    // Used a little, as they look on a normal day.
    for (let i = 0; i < 3; i++) await tab.frameLocator('iframe.block[data-place="bottom-right"]').locator('#add').evaluate((button) => button.click());
    await tab.frameLocator('iframe.block[data-place="top-left"]').locator('#go').evaluate((button) => button.click());
    await tab.waitForTimeout(1500);
    await tab.screenshot({ path: join(out, 'newtab-blocks-used.png') });
    await tab.mouse.move(1240, 766);
    await tab.frameLocator('iframe.block[data-place="bottom-right"]').locator('#card').evaluate((card) => card.querySelector('#add').focus());
    await tab.waitForTimeout(500);
    await tab.screenshot({ path: join(out, 'newtab-water-open.png'), clip: { x: 960, y: 680, width: 320, height: 120 } });
    await tab.locator('#customize').click();
    await tab.locator('#block-ideas-title').click();
    await tab.locator('#block-ideas').scrollIntoViewIfNeeded();
    await tab.screenshot({ path: join(out, 'newtab-block-ideas.png') });
    await tab.locator('#customize').click();
    await tools.worker.evaluate(() => chrome.storage.local.set({ blocks: [] }));
    // Each style that comes ready.
    await tab.locator('#customize').click();
    await tab.locator('#panel-tabs [data-value="settings"]').click();
    for (let i = 0; i < (await tab.locator('.style').count()); i++) {
      await tab.locator('.style').nth(i).click();
      await tab.waitForTimeout(300);
      await tab.screenshot({ path: join(out, `newtab-style-${i + 1}.png`) });
    }
  });
  console.log(out);
}

if (process.argv.includes('--open')) {
  await withBoth({ headless: false, viewport: null }, async (context, { frii, tools }) => {
    // Pinned icons cannot be set from here: each window opens as a tab too.
    for (const { origin } of [frii, tools]) await (await context.newPage()).goto(`${origin}/popup.html`);
    // With a configuration of yours in local/, the page opens with it.
    const own = join(root, 'local/frii-tools-new-tab.json');
    const { config, groups, blocks } = existsSync(own) ? JSON.parse(readFileSync(own, 'utf8')) : {};
    await tools.worker.evaluate((mine) => chrome.storage.local.set({ newtab: true, ...mine }), { ...(config && { newtabConfig: config }), ...(groups && { groups }), ...(blocks && { blocks }) });
    await (await context.newPage()).goto(`${tools.origin}/newtab.html`);
    console.log('Close the window to finish.');
    await new Promise((resolve) => context.once('close', resolve));
  });
} else {
  for (const lang of ['es', 'en']) await pictures(lang);
}
