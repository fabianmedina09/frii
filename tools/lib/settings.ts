import { browser } from 'wxt/browser';
import { HISTORY_KEY, addToHistory, cleanHistory, removeFromHistory } from './color';
import { LAYOUT_KEY, cleanLayout, type Layout } from './layout';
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
