import { browser } from 'wxt/browser';
import { cleanSites } from './sites';
export const ENABLED_KEY = 'enabled';

export async function isEnabled(): Promise<boolean> {
  const stored = await browser.storage.local.get(ENABLED_KEY);
  return stored[ENABLED_KEY] !== false; // on by default
}

export async function setEnabled(value: boolean): Promise<void> {
  await browser.storage.local.set({ [ENABLED_KEY]: value });
}

export const PAUSED_SITES_KEY = 'pausedSites';

export async function getPausedSites(): Promise<string[]> {
  return cleanSites((await browser.storage.local.get(PAUSED_SITES_KEY))[PAUSED_SITES_KEY]);
}

export async function setSitePaused(site: string, paused: boolean): Promise<void> {
  const rest = (await getPausedSites()).filter((s) => s !== site);
  await browser.storage.local.set({ [PAUSED_SITES_KEY]: cleanSites(paused ? [...rest, site] : rest) });
}
