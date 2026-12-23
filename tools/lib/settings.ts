import { browser } from 'wxt/browser';
import { TOOLS_KEY, cleanTools, type Tool } from './tools';

export async function getTools(): Promise<Tool[]> {
  return cleanTools((await browser.storage.local.get(TOOLS_KEY))[TOOLS_KEY]);
}

export async function setTool(name: Tool, on: boolean): Promise<void> {
  const rest = (await getTools()).filter((n) => n !== name);
  await browser.storage.local.set({ [TOOLS_KEY]: cleanTools(on ? [...rest, name] : rest) });
}
