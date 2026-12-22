import { browser } from 'wxt/browser';
export const ENABLED_KEY = 'enabled';

export async function isEnabled(): Promise<boolean> {
  const stored = await browser.storage.local.get(ENABLED_KEY);
  return stored[ENABLED_KEY] !== false; // on by default
}

export async function setEnabled(value: boolean): Promise<void> {
  await browser.storage.local.set({ [ENABLED_KEY]: value });
}
