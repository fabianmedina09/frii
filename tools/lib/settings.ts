import { browser } from 'wxt/browser';
import { HISTORY_KEY, addToHistory, cleanHistory } from './color';
import { TOOLS_KEY, cleanTools, type Tool } from './tools';

export async function getTools(): Promise<Tool[]> {
  return cleanTools((await browser.storage.local.get(TOOLS_KEY))[TOOLS_KEY]);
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
