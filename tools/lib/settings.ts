import { browser } from 'wxt/browser';
import { ACCOUNT_KEY, cleanAccount, type Account } from './account';
import { BLOCKS_KEY, MEMORY_KEY, cleanBlocks, cleanMemory, type Block, type Memory } from './blocks';
import { HISTORY_KEY, addToHistory, cleanHistory, removeFromHistory } from './color';
import { LAYOUT_KEY, cleanLayout, type Layout } from './layout';
import { ACTIVE_KEY, CONFIG_KEY, GROUPS_KEY, LINKS_KEY, NEWTAB_KEY, OLD_ICONS_KEY, cleanConfig, cleanGroups, cleanLinks, type Config, type Group } from './newtab';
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

/**
 * The groups of shortcuts; the single list of earlier versions counts as the first group.
 * `usual` are the ones shown until the person saves something. They are not stored: a new
 * computer would send them over what the others have.
 */
export async function getGroups(usual: Group[] = []): Promise<Group[]> {
  const stored = await browser.storage.local.get([GROUPS_KEY, LINKS_KEY]);
  return cleanGroups(stored[GROUPS_KEY] ?? (stored[LINKS_KEY] === undefined ? usual : [{ name: '', links: cleanLinks(stored[LINKS_KEY]) }]));
}

export async function setGroups(groups: Group[]): Promise<Group[]> {
  const next = cleanGroups(groups);
  await browser.storage.local.set({ [GROUPS_KEY]: next });
  return next;
}

/** Rewrites the list of an earlier version as a group, once. */
export async function moveOldLinks(): Promise<void> {
  await browser.storage.local.remove(OLD_ICONS_KEY);
  const stored = await browser.storage.local.get([GROUPS_KEY, LINKS_KEY]);
  if (stored[LINKS_KEY] === undefined) return;
  if (stored[GROUPS_KEY] === undefined) await setGroups(await getGroups());
  await browser.storage.local.remove(LINKS_KEY);
}

/** The group open the last time, on this computer. */
export async function getActive(): Promise<number> {
  const stored = (await browser.storage.local.get(ACTIVE_KEY))[ACTIVE_KEY];
  return typeof stored === 'number' && Number.isInteger(stored) && stored >= 0 ? stored : 0;
}

export async function setActive(index: number): Promise<void> {
  await browser.storage.local.set({ [ACTIVE_KEY]: index });
}

export async function getBlocks(): Promise<Block[]> {
  return cleanBlocks((await browser.storage.local.get(BLOCKS_KEY))[BLOCKS_KEY]);
}

export async function setBlocks(blocks: Block[]): Promise<Block[]> {
  const next = cleanBlocks(blocks);
  await browser.storage.local.set({ [BLOCKS_KEY]: next });
  return next;
}

/** What the blocks remember; only in this computer. */
export async function getMemory(blocks: Block[]): Promise<Memory> {
  return cleanMemory((await browser.storage.local.get(MEMORY_KEY))[MEMORY_KEY], blocks);
}

export async function setMemory(memory: Memory, blocks: Block[]): Promise<void> {
  await browser.storage.local.set({ [MEMORY_KEY]: cleanMemory(memory, blocks) });
}

export async function getSpeedKeys(): Promise<SpeedKeys> {
  return cleanKeys((await browser.storage.local.get(KEYS_KEY))[KEYS_KEY]);
}

export async function setSpeedKeys(keys: SpeedKeys): Promise<SpeedKeys> {
  const next = cleanKeys(keys);
  await browser.storage.local.set({ [KEYS_KEY]: next });
  return next;
}

/** The Google account of this computer; it is never shared with the others. */
export async function getAccount(): Promise<Account> {
  return cleanAccount((await browser.storage.local.get(ACCOUNT_KEY))[ACCOUNT_KEY]);
}

export async function setAccount(account: Account): Promise<Account> {
  const next = cleanAccount(account);
  await browser.storage.local.set({ [ACCOUNT_KEY]: next });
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
