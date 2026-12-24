import { browser } from 'wxt/browser';
import { blockLimits } from './lists';

/** Lifetime count of hidden ads, kept on this device only. */
export const TOTAL_KEY = 'hiddenTotal';
/** Counts per day, kept for the last weeks only, so the popup can show a week or a month. */
export const DAILY_KEY = 'hiddenDaily';
export const KEEP_DAYS = 35;
export const PERIODS = ['week', 'month', 'all'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_KEY = 'statsPeriod';
export const PERIOD_DAYS: Record<Exclude<Period, 'all'>, number> = { week: 7, month: 30 };

/** "2026-12-23" for a moment, in the device's own time zone. */
export function dayKey(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** The stored counts per day, without anything malformed. */
export function cleanDaily(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return out;
  for (const [day, count] of Object.entries(value)) {
    if (DAY_RE.test(day) && typeof count === 'number' && Number.isFinite(count) && count > 0) out[day] = Math.floor(count);
  }
  return out;
}

/** Adds to a day and drops the days older than what is kept. */
export function addToDay(daily: Record<string, number>, today: Date, amount: number): Record<string, number> {
  const oldest = new Date(today);
  oldest.setDate(oldest.getDate() - (KEEP_DAYS - 1));
  const from = dayKey(oldest);
  const key = dayKey(today);
  const out: Record<string, number> = {};
  for (const [day, count] of Object.entries(daily)) if (day >= from && day <= key) out[day] = count;
  out[key] = (out[key] ?? 0) + amount;
  return out;
}

/** What was counted in the last days, today included. */
export function sumLast(daily: Record<string, number>, today: Date, days: number): number {
  const first = new Date(today);
  first.setDate(first.getDate() - (days - 1));
  const from = dayKey(first);
  const to = dayKey(today);
  return Object.entries(daily).reduce((sum, [day, count]) => (day >= from && day <= to ? sum + count : sum), 0);
}

export const cleanPeriod = (value: unknown): Period => (PERIODS.includes(value as Period) ? (value as Period) : 'week');

/** How a count is written in the popup: whole up to 999,999, shortened from a million on so it fits its row. */
export function countText(count: number, lang: string): string {
  return count >= 1_000_000
    ? new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(count)
    : new Intl.NumberFormat(lang).format(count);
}
/** The longer the text of a count, the smaller it is drawn: '' up to 5 characters, then 'long', then 'longer'. */
export const countSize = (text: string): '' | 'long' | 'longer' => (text.length <= 5 ? '' : text.length === 6 ? 'long' : 'longer');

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

/** Adds to the lifetime total and to today's count. */
async function addToTotal(amount: number): Promise<void> {
  if (amount === 0) return;
  const stored = await browser.storage.local.get([TOTAL_KEY, DAILY_KEY]);
  await browser.storage.local.set({
    [TOTAL_KEY]: asCount(stored[TOTAL_KEY]) + amount,
    [DAILY_KEY]: addToDay(cleanDaily(stored[DAILY_KEY]), new Date(), amount),
  });
}

/** The count for the period the popup shows. */
export async function getCount(period: Period, today = new Date()): Promise<number> {
  if (period === 'all') return getTotal();
  return sumLast(cleanDaily((await browser.storage.local.get(DAILY_KEY))[DAILY_KEY]), today, PERIOD_DAYS[period]);
}

export async function getPeriod(): Promise<Period> {
  return cleanPeriod((await browser.storage.local.get(PERIOD_KEY))[PERIOD_KEY]);
}

export async function setPeriod(period: Period): Promise<void> {
  await browser.storage.local.set({ [PERIOD_KEY]: period });
}

/** Starts every count over. */
export async function resetCounts(): Promise<void> {
  await browser.storage.local.set({ [TOTAL_KEY]: 0, [DAILY_KEY]: {} });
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
  await addToTotal(message.delta);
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

type Matched = { rule: { ruleId: number; rulesetId: string }; tabId: number; timeStamp: number };
/** Every blocked request the browser still remembers, or null when it cannot tell right now. */
async function readBlocked(filter: { tabId?: number; minTimeStamp?: number }): Promise<Matched[] | null> {
  // Not every browser can report matched rules, and the ones that do limit how often.
  const dnr = browser.declarativeNetRequest as { getMatchedRules?: (f: object) => Promise<{ rulesMatchedInfo: Matched[] }> };
  if (typeof dnr?.getMatchedRules !== 'function') return null;
  try {
    const limit = await getLimits();
    const { rulesMatchedInfo } = await dnr.getMatchedRules(filter);
    return rulesMatchedInfo.filter((m) => m.rule.ruleId <= (limit.get(m.rule.rulesetId) ?? 0));
  } catch {
    return null;
  }
}

/** Adds the requests blocked since the last sample to the lifetime total, at most once a minute. */
export async function sampleBlocked(): Promise<void> {
  const now = Date.now();
  const last = asCount((await browser.storage.session.get(SAMPLED_KEY))[SAMPLED_KEY]);
  if (now - last < SAMPLE_EVERY_MS) return;
  await browser.storage.session.set({ [SAMPLED_KEY]: now });
  await addToTotal((await readBlocked(last === 0 ? {} : { minTimeStamp: last }))?.length ?? 0);
}

export const blockedKey = (tabId: number): string => `blocked:${tabId}`;

/**
 * For the popup: with a single read, brings the totals up to this moment and tells how many
 * requests were blocked in the tab since its last navigation. When the browser will not answer,
 * the last known number for the tab is used, so the count never drops by itself.
 */
export async function refreshBlocked(tabId: number, now = Date.now()): Promise<number> {
  const key = blockedKey(tabId);
  const stored = await browser.storage.session.get([SAMPLED_KEY, key]);
  const all = await readBlocked({});
  if (all === null) return asCount(stored[key]);
  const last = asCount(stored[SAMPLED_KEY]);
  const inTab = all.filter((m) => m.tabId === tabId).length;
  await browser.storage.session.set({ [SAMPLED_KEY]: now, [key]: inTab });
  await addToTotal(all.filter((m) => m.timeStamp > last).length);
  return inTab;
}
