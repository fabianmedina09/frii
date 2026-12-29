import { LANG_KEY } from '../common/i18n';
import { keepInSync } from '../common/sync';
import { COSMETIC_MESSAGE, isCosmeticMessage, loadIndex, selectorsForAll, toCss } from '../lib/cosmetic';
import { HOST_PATTERNS } from '../lib/hosts';
import { cosmeticFiles, rulesetPlan } from '../lib/lists';
import { ENABLED_KEY, LISTS_KEY, PAUSED_SITES_KEY, getLists, getPausedSites, isEnabled } from '../lib/settings';
import { cleanSites, excludePatterns, isPaused, pauseRules } from '../lib/sites';
import { blockedKey, isHiddenMessage, record, sampleBlocked, tabKey, type HiddenMessage } from '../lib/stats';

const SCRIPT_IDS = ['frii-page', 'frii-cosmetic', 'frii-counter'];
const WEB_PAGES = ['http://*/*', 'https://*/*'];

async function sync(): Promise<void> {
  const enabled = await isEnabled();
  const plan = rulesetPlan(enabled, await getLists());
  try {
    await browser.declarativeNetRequest.updateEnabledRulesets(plan);
  } catch {
    // The browser had no room for the optional lists: ads and trackers still come first.
    await browser.declarativeNetRequest.updateEnabledRulesets(rulesetPlan(enabled, []));
  }
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: SCRIPT_IDS });
  if (existing.length !== 0) {
    await browser.scripting.unregisterContentScripts({ ids: existing.map((s) => s.id) });
  }
  const paused = await getPausedSites();
  const current = await browser.declarativeNetRequest.getDynamicRules();
  await browser.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: current.map((r) => r.id),
    addRules: pauseRules(paused) as Parameters<typeof browser.declarativeNetRequest.updateDynamicRules>[0]['addRules'],
  });
  if (!enabled) return;
  const excludeMatches = excludePatterns(paused);
  await browser.scripting.registerContentScripts([
    {
      id: 'frii-page',
      matches: HOST_PATTERNS,
      excludeMatches,
      js: ['page.js'],
      runAt: 'document_start',
      world: 'MAIN',
      allFrames: true,
      persistAcrossSessions: true,
    },
    {
      id: 'frii-cosmetic',
      matches: WEB_PAGES,
      excludeMatches,
      js: ['cosmetic.js'],
      runAt: 'document_start',
      allFrames: true,
      persistAcrossSessions: true,
    },
  ]);
}

type ActionOptions = { displayActionCountAsBadgeText?: boolean; tabUpdate?: { tabId: number; increment: number } };
const setActionOptions = (
  browser.declarativeNetRequest as { setExtensionActionOptions?: (o: ActionOptions) => Promise<void> }
).setExtensionActionOptions?.bind(browser.declarativeNetRequest);

/** Shows the tab's count on the icon: blocked requests (kept by the browser) plus hidden ads. */
async function showOnIcon(tabId: number, message: HiddenMessage, hidden: number): Promise<void> {
  if (setActionOptions !== undefined) {
    if (message.delta !== 0) await setActionOptions({ tabUpdate: { tabId, increment: message.delta } });
    return;
  }
  await browser.action.setBadgeText({ tabId, text: hidden === 0 ? '' : String(hidden) });
}

/** Hides what the lists say for this frame, as a user style sheet the page cannot override. */
async function hideFor(tabId: number, frameId: number, url: string, keys: string[], first: boolean): Promise<string[]> {
  const hostname = new URL(url).hostname;
  if (!(await isEnabled()) || isPaused(await getPausedSites(), hostname)) return [];
  const indexes = await Promise.all(cosmeticFiles(await getLists()).map((file) => loadIndex(file)));
  const selectors = selectorsForAll(indexes, hostname, keys, first);
  if (selectors.length !== 0) {
    await browser.scripting.insertCSS({ target: { tabId, frameIds: [frameId] }, css: toCss(selectors), origin: 'USER' });
  }
  return selectors;
}

// Settings changes are applied one after another, never interleaved.
let syncing: Promise<unknown> = Promise.resolve();
const syncSoon = (): void => {
  syncing = syncing.then(sync).catch(() => {});
};

// Counts are read, added and written back; one at a time so none is lost.
let queue: Promise<unknown> = Promise.resolve();

export default defineBackground(() => {
  // Shared between the person's computers. Whether Frii is on, and its counts, stay in each one.
  keepInSync({
    [LANG_KEY]: null,
    [LISTS_KEY]: null,
    [PAUSED_SITES_KEY]: (shared, local) => cleanSites([...cleanSites(shared), ...cleanSites(local)]),
  });
  browser.runtime.onInstalled.addListener(syncSoon);
  browser.runtime.onStartup.addListener(syncSoon);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (ENABLED_KEY in changes || PAUSED_SITES_KEY in changes || LISTS_KEY in changes)) syncSoon();
  });

  void browser.action.setBadgeBackgroundColor({ color: '#0a8f8a' });
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const tabId = sender.tab?.id;
    if (
      sender.id === browser.runtime.id &&
      tabId !== undefined &&
      sender.frameId !== undefined &&
      sender.url !== undefined &&
      (message as { type?: unknown } | null)?.type === COSMETIC_MESSAGE
    ) {
      if (!isCosmeticMessage(message)) return;
      // The site comes from the browser's own record of the frame, never from the message.
      hideFor(tabId, sender.frameId, sender.url, message.keys, message.first)
        .then((selectors) => sendResponse({ selectors }))
        .catch(() => sendResponse({ selectors: [] }));
      return true; // the reply comes later
    }
    // Only Frii's own content script, running in a tab, may report.
    if (sender.id !== browser.runtime.id || tabId === undefined || !isHiddenMessage(message)) return;
    queue = queue
      .then(() => record(tabId, message))
      .then((count) => showOnIcon(tabId, message, count))
      .then(sampleBlocked)
      .catch(() => {});
  });
  void setActionOptions?.({ displayActionCountAsBadgeText: true });
  // A page finishing its load is a good moment to add what was blocked to the total.
  browser.tabs.onUpdated.addListener((_tabId, change) => {
    if (change.status === 'complete') queue = queue.then(sampleBlocked).catch(() => {});
  });
  browser.tabs.onRemoved.addListener((tabId) => void browser.storage.session.remove([tabKey(tabId), blockedKey(tabId)]));
});
