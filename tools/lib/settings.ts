import { browser } from 'wxt/browser';
import { HISTORY_KEY, addToHistory, cleanHistory, removeFromHistory } from './color';
import { LAYOUT_KEY, cleanLayout, type Layout } from './layout';
import { CONFIG_KEY, LINKS_KEY, NEWTAB_KEY, cleanConfig, cleanLinks, type Config, type Link } from './newtab';
import { KEYS_KEY, cleanKeys, type SpeedKeys } from './speed';
import { TOOLS, TOOLS_KEY, cleanTools, type Tool } from './tools';

export async function getTools(): Promise<Tool[]> {
  const stored = (await browser.storage.local.get(TOOLS_KEY))[TOOLS_KEY];
  // Until the person chooses, every tool is on.
  return stored === undefined ? [...TOOLS] : cleanTools(stored);
}

export async function setTool(name: Tool, on: boolean): Promise<void> {
  const rest = (await getTools()).filter((n) => n !== name);
  await browser.storage.local.set({ [TOOLS_KEY]: cleanTools(on ? [...rest, name] : rest) });
}

export async function getColors(): Promise<string[]> {
  return cleanHistory((await browser.storage.local.get(HISTORY_KEY))[HISTORY_KEY]);
}

export async function rememberColor(hex: string): Promise<string[]> {
  const next = addToHistory(await getColors(), hex);
  await browser.storage.local.set({ [HISTORY_KEY]: next });
  return next;
}

export async function forgetColor(hex: string): Promise<string[]> {
  const next = removeFromHistory(await getColors(), hex);
  await browser.storage.local.set({ [HISTORY_KEY]: next });
  return next;
}

export async function getLayout(): Promise<Layout> {
  return cleanLayout((await browser.storage.local.get(LAYOUT_KEY))[LAYOUT_KEY]);
}

export async function setLayout(layout: Layout): Promise<void> {
  await browser.storage.local.set({ [LAYOUT_KEY]: cleanLayout(layout) });
}

/** Whether new tabs open the page of Frii Tools; off until the person switches it on. */
export async function getNewTab(): Promise<boolean> {
  return (await browser.storage.local.get(NEWTAB_KEY))[NEWTAB_KEY] === true;
}

export async function setNewTab(on: boolean): Promise<void> {
  await browser.storage.local.set({ [NEWTAB_KEY]: on });
}

export async function getLinks(): Promise<Link[]> {
  return cleanLinks((await browser.storage.local.get(LINKS_KEY))[LINKS_KEY]);
}

export async function setLinks(links: Link[]): Promise<Link[]> {
  const next = cleanLinks(links);
  await browser.storage.local.set({ [LINKS_KEY]: next });
  return next;
}

export async function getSpeedKeys(): Promise<SpeedKeys> {
  return cleanKeys((await browser.storage.local.get(KEYS_KEY))[KEYS_KEY]);
}

export async function setSpeedKeys(keys: SpeedKeys): Promise<SpeedKeys> {
  const next = cleanKeys(keys);
  await browser.storage.local.set({ [KEYS_KEY]: next });
  return next;
}

export async function getConfig(): Promise<Config> {
  return cleanConfig((await browser.storage.local.get(CONFIG_KEY))[CONFIG_KEY]);
}

export async function setConfig(config: Config): Promise<Config> {
  const next = cleanConfig(config);
  await browser.storage.local.set({ [CONFIG_KEY]: next });
  return next;
}
