import { browser } from 'wxt/browser';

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
