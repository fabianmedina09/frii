// Loads the built extension in Chromium and checks, on a covered hostname, that:
//   1. the page script runs without errors and strips ad fields from player data;
//   2. pausing Frii from its popup stops that on the next load.
// Hermetic: requests to the covered host are answered locally with a fixture page,
// so nothing is sent to the real site.
// Run with: pnpm build && pnpm test:e2e
import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const extension = join(root, '.output/chrome-mv3');
const url = 'https://www.youtube.com/watch?v=fixture';
const playerJson = JSON.stringify({
  adPlacements: [{ ad: 1 }],
  adSlots: [{ ad: 1 }],
  playerAds: [{ ad: 1 }],
  videoDetails: { videoId: 'fixture' },
});
const fixtureHtml = `<!doctype html><html><head><title>fixture</title>
<script>var ytInitialPlayerResponse = ${playerJson};</script>
<script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js"></script>
</head><body><div id="player"></div>
<div id="contents"><ytd-rich-item-renderer id="feed-ad"><ytd-ad-slot-renderer>ad</ytd-ad-slot-renderer></ytd-rich-item-renderer>
<ytd-rich-item-renderer id="feed-video">video</ytd-rich-item-renderer></div>
<div id="AD_160">a generic rule would hide this</div></body></html>`;
const profile = mkdtempSync(join(tmpdir(), 'frii-e2e-'));

const probe = async () => {
  const sample = JSON.parse('{"playerResponse":{"adPlacements":[1],"adSlots":[1]},"keep":1}');
  const initial = globalThis.ytInitialPlayerResponse;
  const fetched = await (await fetch('/youtubei/v1/player?prettyPrint=false', { method: 'POST' })).json();
  const shown = (id) => getComputedStyle(document.getElementById(id)).display !== 'none';
  return {
    feedAdShown: shown('feed-ad'),
    feedVideoShown: shown('feed-video'),
    genericShown: shown('AD_160'),
    fetchHasAds: fetched.adPlacements !== undefined || fetched.adSlots !== undefined,
    fetchKeepsVideo: fetched.videoDetails?.videoId === 'fixture',
    keepsVideo: initial?.videoDetails?.videoId === 'fixture',
    host: location.hostname,
    prunesJson: sample.playerResponse.adPlacements === undefined && sample.keep === 1,
    hasInitialResponse: initial !== undefined && initial !== null,
    initialHasAds:
      initial != null &&
      (initial.adPlacements !== undefined || initial.playerAds !== undefined || initial.adSlots !== undefined),
  };
};

let failed = false;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed = true;
};

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const extensionId = new URL(worker.url()).host;
  // Registration happens in onInstalled; wait until it is visible.
  await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      if ((await chrome.scripting.getRegisteredContentScripts()).length !== 0) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('content script was never registered');
  });

  const outcome = (request) =>
    worker.evaluate(async (r) => (await chrome.declarativeNetRequest.testMatchOutcome(r)).matchedRules.length, request);
  const adRequest = { url: 'https://securepubads.g.doubleclick.net/tag/js/gpt.js', type: 'script', initiator: 'https://example.com' };
  const rulesLoaded = await worker.evaluate(async () => (await chrome.declarativeNetRequest.getEnabledRulesets()).includes('network'));
  check('network rules are loaded', rulesLoaded);
  check('a known ad request is blocked on any site', (await outcome(adRequest)) > 0);
  check('an ordinary request is not blocked', (await outcome({ url: 'https://example.com/app.js', type: 'script', initiator: 'https://example.com' })) === 0);

  // A badly written regular expression keeps the extension from loading; one too big is only skipped.
  const regex = await worker.evaluate(async () => {
    const files = chrome.runtime.getManifest().declarative_net_request.rule_resources.map((r) => r.path);
    const rules = (await Promise.all(files.map(async (f) => (await fetch(chrome.runtime.getURL(f))).json()))).flat().filter((r) => r.condition.regexFilter);
    const answers = await Promise.all(rules.map((r) => chrome.declarativeNetRequest.isRegexSupported({ regex: r.condition.regexFilter, isCaseSensitive: r.condition.isUrlFilterCaseSensitive === true })));
    return { total: rules.length, skipped: answers.filter((a) => !a.isSupported).map((a) => a.reason) };
  });
  check('the browser runs the regular expressions', regex.total - regex.skipped.length > 100 && regex.skipped.every((reason) => reason === 'memoryLimitExceeded'), JSON.stringify({ total: regex.total, skipped: regex.skipped.length, reasons: [...new Set(regex.skipped)] }));
  const rotating = { url: 'https://ui.madeupdomain.com/rcH87lwBrdMvW/128512', type: 'script', initiator: 'https://jkanime.net' };
  check('an ad script on a throwaway domain is blocked by its shape', (await outcome({ ...rotating, responseHeaders: { 'access-control-allow-headers': ['content-type'] } })) > 0);
  check('and a script that only looks alike is not', (await outcome({ ...rotating, responseHeaders: { 'x-other': ['1'] } })) === 0);

  await context.route('https://example.org/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>other</title><div id="AD_160">ad</div><div id="AD_300" class="second">ad</div><div id="CNIL-cookie">cookies</div><p id="text">text</p>',
    }),
  );
  await context.route('https://www.youtube.com/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/youtubei/v1/player')) {
      return route.fulfill({ contentType: 'application/json', body: playerJson });
    }
    if (path === '/watch') return route.fulfill({ contentType: 'text/html', body: fixtureHtml });
    return route.fulfill({ status: 204, body: '' });
  });

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(url, { waitUntil: 'load' });
  // Hiding rules arrive a moment after the page starts loading.
  await page.waitForFunction(() => getComputedStyle(document.getElementById('feed-ad')).display === 'none', null, { timeout: 5000 }).catch(() => {});
  const on = await page.evaluate(probe);
  console.log('enabled:', JSON.stringify(on));
  check('page script strips ad fields from parsed player JSON', on.prunesJson);
  check('initial player response carries no ad fields', on.hasInitialResponse && !on.initialHasAds && on.keepsVideo);
  check('fetched player response carries no ad fields', !on.fetchHasAds && on.fetchKeepsVideo);
  check('sponsored card in the feed is hidden, videos stay', !on.feedAdShown && on.feedVideoShown);
  // The lists switch generic rules off on this site ("generichide"): it watches for hidden elements.
  check('generic hiding rules stay off where the lists say so', on.genericShown);
  // The counter scans once the page is idle; give it a moment to report.
  const counted = await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      const { hiddenTotal } = await chrome.storage.local.get('hiddenTotal');
      if (hiddenTotal) return hiddenTotal;
      await new Promise((r) => setTimeout(r, 100));
    }
    return 0;
  });
  check('the hidden card is counted once', counted === 1, `counted ${counted}`);
  const blockedInTab = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
    // The browser records a match a moment after the request; wait for it rather than race it.
    // Few tries: the browser allows 20 of these reads per 10 minutes.
    for (let i = 0; i < 6; i++) {
      const matched = (await chrome.declarativeNetRequest.getMatchedRules({ tabId: tab.id })).rulesMatchedInfo.length;
      if (matched !== 0) return matched;
      await new Promise((r) => setTimeout(r, 500));
    }
    const all = (await chrome.declarativeNetRequest.getMatchedRules({})).rulesMatchedInfo;
    return `0 in tab ${tab.id}; all tabs: ${JSON.stringify(all.map((m) => [m.tabId, m.rule.rulesetId, m.rule.ruleId]))}`;
  });
  check('the ad request made by the page is blocked and counted', blockedInTab === 1, `counted ${blockedInTab}`);
  const other = await context.newPage();
  await other.goto('https://example.org/', { waitUntil: 'load' });
  await other.waitForFunction(() => getComputedStyle(document.getElementById('AD_160')).display === 'none', null, { timeout: 5000 }).catch(() => {});
  const otherShown = await other.evaluate(() => ({
    ad: getComputedStyle(document.getElementById('AD_160')).display !== 'none',
    ins: getComputedStyle(document.querySelector('.second')).display !== 'none',
    text: getComputedStyle(document.getElementById('text')).display !== 'none',
    styles: document.querySelectorAll('style').length,
  }));
  check('generic ads are hidden on any site, content stays', !otherShown.ad && !otherShown.ins && otherShown.text);
  check('hiding adds nothing to the page itself', otherShown.styles === 0);
  await other.evaluate(() => { document.getElementById('text').insertAdjacentHTML('afterend', '<div id="late">late</div>'); });
  await other.waitForTimeout(400);
  await other.evaluate(() => { document.getElementById('late').className = 'ad-banner-slot'; });
  const lateHidden = await other
    .waitForFunction(() => getComputedStyle(document.getElementById('late')).display === 'none', null, { timeout: 5000 })
    .then(() => true, () => false);
  check('a class set after loading is hidden too', lateHidden);
  const cookieRequest = { url: 'https://consent.cookiebot.com/uc.js', type: 'script', initiator: 'https://example.com' };
  const noticeShown = () => other.evaluate(() => getComputedStyle(document.getElementById('CNIL-cookie')).display !== 'none');
  const fromStart = await worker.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets());
  check('cookie notices and annoyances are handled from the start', fromStart.includes('cookies') && fromStart.includes('annoyances') && !(await noticeShown()) && (await outcome(cookieRequest)) > 0, JSON.stringify(fromStart));
  await worker.evaluate(() => chrome.storage.local.set({ lists: [] }));
  await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      if (!(await chrome.declarativeNetRequest.getEnabledRulesets()).includes('cookies')) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('the cookie list was never switched off');
  });
  await other.reload({ waitUntil: 'load' });
  check('switched off, cookie notices are left alone', (await noticeShown()) && (await outcome(cookieRequest)) === 0);
  await worker.evaluate(() => chrome.storage.local.set({ lists: ['cookies'] }));
  await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      if ((await chrome.declarativeNetRequest.getEnabledRulesets()).includes('cookies')) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('the cookie list was never switched on');
  });
  await other.reload({ waitUntil: 'load' });
  const noticeHidden = await other
    .waitForFunction(() => getComputedStyle(document.getElementById('CNIL-cookie')).display === 'none', null, { timeout: 5000 })
    .then(() => true, () => false);
  check('the cookie switch hides notices and blocks their scripts', noticeHidden && (await outcome(cookieRequest)) > 0);
  const annoyancesOff = await worker.evaluate(async () => !(await chrome.declarativeNetRequest.getEnabledRulesets()).includes('annoyances'));
  check('the other optional list stays off', annoyancesOff);

  await worker.evaluate(() => chrome.storage.local.set({ pausedSites: ['example.org'] }));
  await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      if ((await chrome.declarativeNetRequest.getDynamicRules()).length === 1) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('pausing a site added no rule');
  });
  await other.waitForTimeout(300);
  await other.reload({ waitUntil: 'load' });
  await other.waitForTimeout(1200);
  const pausedSiteShowsAd = await other.evaluate(() => getComputedStyle(document.getElementById('AD_160')).display !== 'none');
  check('pausing one site leaves that site alone', pausedSiteShowsAd);
  await page.reload({ waitUntil: 'load' });
  const stillHidden = await page
    .waitForFunction(() => getComputedStyle(document.getElementById('feed-ad')).display === 'none', null, { timeout: 5000 })
    .then(() => true, () => false);
  check('and Frii keeps working on the others', stillHidden);
  await other.close();

  await context.route('https://jkanime.net/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>anime</title><iframe id="fake" style="position: fixed; z-index: 2147483647"></iframe><p id="text">text</p>',
    }),
  );
  const anime = await context.newPage();
  await anime.goto('https://jkanime.net/', { waitUntil: 'load' });
  const fakeHidden = await anime
    .waitForFunction(() => getComputedStyle(document.getElementById('fake')).display === 'none', null, { timeout: 5000 })
    .then(() => true, () => false);
  const opened = await anime.evaluate(() => window.open('https://example.org/ad')?.closed ?? null);
  await anime.waitForTimeout(300);
  check('JKAnime: the floating box is hidden, the page stays, and no window opens', fakeHidden && (await anime.locator('#text').isVisible()) && !context.pages().some((p) => p.url().includes('/ad')), JSON.stringify({ fakeHidden, opened }));
  await anime.close();

  const own = pageErrors.filter((e) => e.includes(extensionId));
  check('no errors thrown from the extension', own.length === 0, own.join(' | '));

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator('#donate').filter({ hasText: /\S/ }).waitFor({ timeout: 5000 }).catch(() => {});
  check('the popup links to the donations page', (await popup.locator('#donate').getAttribute('href')) === 'https://github.com/sponsors/fabianmedina09' && (await popup.locator('#donate').textContent()) !== '');
  check('the foot shows the version and the licence', /^Frii \d+\.\d+\.\d+$/.test((await popup.locator('#about').textContent()) ?? '') && (await popup.locator('#license').getAttribute('href'))?.endsWith('/LICENSE') === true);
  await worker.evaluate(async () => {
    const d = new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await chrome.storage.local.set({ hiddenTotal: 900, hiddenDaily: { [key]: 7 } });
  });
  await popup.locator('#period [data-value="week"]').click();
  await popup.waitForFunction(() => document.getElementById('total')?.textContent === '7', null, { timeout: 3000 }).catch(() => {});
  const week = await popup.locator('#total').textContent();
  await popup.locator('#period [data-value="all"]').click();
  await popup.waitForFunction(() => document.getElementById('total')?.textContent === '900', null, { timeout: 3000 }).catch(() => {});
  check('the blocked count shows the week or the whole total', week === '7' && (await popup.locator('#total').textContent()) === '900', `${week} / ${await popup.locator('#total').textContent()}`);
  await popup.locator('#settings-toggle').click();
  await popup.locator('#reset').click();
  await popup.locator('#reset').click();
  await popup.waitForFunction(() => document.getElementById('total')?.textContent === '0', null, { timeout: 3000 }).catch(() => {});
  check('the count starts over after confirming', (await popup.locator('#total').textContent()) === '0');
  await popup.locator('#settings-toggle').click();
  const tip = await popup.locator('#list-cookies-label').getAttribute('data-tip');
  check('the optional lists explain themselves on hover', typeof tip === 'string' && tip.length > 20);
  await popup.locator('#settings-toggle').click();
  await popup.locator('[data-lang="es"]').click();
  await popup.waitForFunction(() => document.getElementById('extras-title')?.textContent === 'También ocultar', null, { timeout: 3000 }).catch(() => {});
  check('the language switch turns the popup to Spanish', (await popup.locator('#extras-title').textContent()) === 'También ocultar');
  await popup.locator('#enabled').uncheck();
  await worker.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      if ((await chrome.scripting.getRegisteredContentScripts()).length === 0) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('content script still registered after pausing');
  });
  check('pausing Frii stops network blocking', (await outcome(adRequest)) === 0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const off = await page.evaluate(probe);
  console.log('paused: ', JSON.stringify(off));
  check('pausing Frii stops the page script', off.prunesJson === false && off.initialHasAds && off.fetchHasAds && off.feedAdShown);
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
