import { browser } from 'wxt/browser';
import { OPTIONAL_LISTS, cleanLists, type OptionalList } from './lists';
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

export const LISTS_KEY = 'lists';

export async function getLists(): Promise<OptionalList[]> {
  const stored = (await browser.storage.local.get(LISTS_KEY))[LISTS_KEY];
  // Until the person chooses, every list is on.
  return stored === undefined ? [...OPTIONAL_LISTS] : cleanLists(stored);
}

export async function setList(name: OptionalList, on: boolean): Promise<void> {
  const rest = (await getLists()).filter((n) => n !== name);
  await browser.storage.local.set({ [LISTS_KEY]: cleanLists(on ? [...rest, name] : rest) });
}
