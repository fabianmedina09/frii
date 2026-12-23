import { HOST_PATTERNS } from '../lib/hosts';
import { ENABLED_KEY, isEnabled } from '../lib/settings';
import { isHiddenMessage, record, sampleBlocked, tabKey, type HiddenMessage } from '../lib/stats';

const SCRIPT_IDS = ['frii-page', 'frii-counter'];
const RULESET = 'network';

async function sync(): Promise<void> {
  const enabled = await isEnabled();
  await browser.declarativeNetRequest.updateEnabledRulesets(
    enabled ? { enableRulesetIds: [RULESET] } : { disableRulesetIds: [RULESET] },
  );
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: SCRIPT_IDS });
  if (existing.length !== 0) {
    await browser.scripting.unregisterContentScripts({ ids: existing.map((s) => s.id) });
  }
  if (!enabled) return;
  await browser.scripting.registerContentScripts([
    {
      id: 'frii-page',
      matches: HOST_PATTERNS,
      js: ['page.js'],
      css: ['generated/cosmetic.css'],
      runAt: 'document_start',
      world: 'MAIN',
      allFrames: true,
      persistAcrossSessions: true,
    },
    {
      id: 'frii-counter',
      matches: HOST_PATTERNS,
      js: ['counter.js'],
      runAt: 'document_idle',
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

// Counts are read, added and written back; one at a time so none is lost.
let queue: Promise<unknown> = Promise.resolve();

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => void sync());
  browser.runtime.onStartup.addListener(() => void sync());
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && ENABLED_KEY in changes) void sync();
  });

  void browser.action.setBadgeBackgroundColor({ color: '#0a8f8a' });
  browser.runtime.onMessage.addListener((message, sender) => {
    const tabId = sender.tab?.id;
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
  browser.tabs.onRemoved.addListener((tabId) => void browser.storage.session.remove(tabKey(tabId)));
});
