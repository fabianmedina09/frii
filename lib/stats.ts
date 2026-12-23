import { browser } from 'wxt/browser';
import { blockLimits } from './lists';

/** Lifetime count of hidden ads, kept on this device only. */
export const TOTAL_KEY = 'hiddenTotal';
export const tabKey = (tabId: number): string => `hidden:${tabId}`;
export const HIDDEN_MESSAGE = 'frii:hidden';

export interface HiddenMessage {
  type: typeof HIDDEN_MESSAGE;
  /** Newly hidden elements since the last message. */
  delta: number;
  /** True on the first message of a page load: the tab count starts over. */
  fresh: boolean;
}

const asCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export async function getTotal(): Promise<number> {
  return asCount((await browser.storage.local.get(TOTAL_KEY))[TOTAL_KEY]);
}

export async function getTabCount(tabId: number): Promise<number> {
  const key = tabKey(tabId);
  return asCount((await browser.storage.session.get(key))[key]);
}

/** Largest number of elements one message may add; a page cannot inflate the count past it. */
export const MAX_DELTA = 200;

export function isHiddenMessage(message: unknown): message is HiddenMessage {
  if (typeof message !== 'object' || message === null) return false;
  const m = message as Record<string, unknown>;
  return (
    m.type === HIDDEN_MESSAGE &&
    typeof m.fresh === 'boolean' &&
    Number.isInteger(m.delta) &&
    (m.delta as number) >= 0 &&
    (m.delta as number) <= MAX_DELTA
  );
}

export async function record(tabId: number, message: HiddenMessage): Promise<number> {
  const key = tabKey(tabId);
  const tab = (message.fresh ? 0 : await getTabCount(tabId)) + message.delta;
  await browser.storage.session.set({ [key]: tab });
  if (message.delta !== 0) await browser.storage.local.set({ [TOTAL_KEY]: (await getTotal()) + message.delta });
  return tab;
}

const SAMPLED_KEY = 'blockedSampledAt';
/** The browser allows 20 reads per 10 minutes; one a minute stays well under. */
const SAMPLE_EVERY_MS = 60_000;

let limits: Promise<Map<string, number>> | undefined;
function getLimits(): Promise<Map<string, number>> {
  limits ??= fetch(browser.runtime.getURL('/generated/network-meta.json'))
    .then((r) => r.json())
    .then(blockLimits)
    .catch(() => blockLimits(null));
  return limits;
}

type Matched = { rule: { ruleId: number; rulesetId: string } };
async function blockedSince(filter: { tabId?: number; minTimeStamp?: number }): Promise<number> {
  // Not every browser can report matched rules; the count is then left out.
  const dnr = browser.declarativeNetRequest as { getMatchedRules?: (f: object) => Promise<{ rulesMatchedInfo: Matched[] }> };
  if (typeof dnr.getMatchedRules !== 'function') return 0;
  try {
    const limit = await getLimits();
    const { rulesMatchedInfo } = await dnr.getMatchedRules(filter);
    return rulesMatchedInfo.filter((m) => m.rule.ruleId <= (limit.get(m.rule.rulesetId) ?? 0)).length;
  } catch {
    return 0;
  }
}

/** Requests blocked in a tab since its last navigation. */
export const getTabBlocked = (tabId: number): Promise<number> => blockedSince({ tabId });

/** Adds the requests blocked since the last sample to the lifetime total, at most once a minute. */
export async function sampleBlocked(): Promise<void> {
  const now = Date.now();
  const last = asCount((await browser.storage.session.get(SAMPLED_KEY))[SAMPLED_KEY]);
  if (now - last < SAMPLE_EVERY_MS) return;
  await browser.storage.session.set({ [SAMPLED_KEY]: now });
  const blocked = await blockedSince(last === 0 ? {} : { minTimeStamp: last });
  if (blocked !== 0) await browser.storage.local.set({ [TOTAL_KEY]: (await getTotal()) + blocked });
}
