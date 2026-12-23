import { browser } from 'wxt/browser';
import { formats, inkFor } from '../../lib/color';
import { getColors, getTools, rememberColor, setTool } from '../../lib/settings';
import { byCategory, collectGlobals, collectPage, detect, domQueries, jsChains, type Db } from '../../lib/tech';
import { PAGE_ORIGINS, TOOLS } from '../../lib/tools';

type MessageKey = Parameters<typeof browser.i18n.getMessage>[0];
const t = (key: MessageKey) => browser.i18n.getMessage(key);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

$('tool-speed-label').textContent = t('toolSpeed');
$('tool-speed-keys').textContent = t('toolSpeedKeys');

async function render(): Promise<void> {
  const hasAccess = await browser.permissions.contains({ origins: PAGE_ORIGINS });
  const tools = await getTools();
  for (const name of TOOLS) $<HTMLInputElement>(`tool-${name}`).checked = hasAccess && tools.includes(name);
}

for (const name of TOOLS) {
  const input = $<HTMLInputElement>(`tool-${name}`);
  input.addEventListener('change', async () => {
    // Asked here, on the click, and only when a tool that works inside pages is switched on.
    if (input.checked && !(await browser.permissions.request({ origins: PAGE_ORIGINS }))) {
      input.checked = false;
      return;
    }
    await setTool(name, input.checked);
    $('hint').textContent = t('reloadHint');
    $('hint').hidden = false;
  });
}

// The colour picker uses the browser's own eyedropper: it needs no access to pages, and the
// browser hands over one colour, nothing else. Browsers without it do not show the tool.
type Dropper = new () => { open: () => Promise<{ sRGBHex: string }> };
const EyeDropper = (window as unknown as { EyeDropper?: Dropper }).EyeDropper;

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = t('copied');
  } catch {
    $('copied').textContent = '';
  }
}

function showColor(hex: string): void {
  const f = formats(hex);
  const hexButton = $<HTMLButtonElement>('copy-hex');
  hexButton.style.background = f.hex;
  hexButton.style.color = inkFor(f.hex);
  for (const kind of ['hex', 'rgb', 'hsl'] as const) $(`copy-${kind}`).textContent = f[kind];
  $('picked').hidden = false;
}

function showRecent(colors: string[]): void {
  $('recent').replaceChildren(
    ...colors.map((hex) => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'swatch';
      swatch.style.background = hex;
      swatch.title = hex;
      swatch.setAttribute('aria-label', hex);
      swatch.addEventListener('click', () => {
        showColor(hex);
        void copy(hex);
      });
      return swatch;
    }),
  );
}

if (EyeDropper !== undefined) {
  $('color').hidden = false;
  $('pick').textContent = t('pickColor');
  for (const kind of ['hex', 'rgb', 'hsl'] as const) {
    const button = $(`copy-${kind}`);
    button.addEventListener('click', () => void copy(button.textContent ?? ''));
  }
  const colors = await getColors();
  showRecent(colors);
  if (colors[0] !== undefined) showColor(colors[0]);
  $('pick').addEventListener('click', async () => {
    let picked: string;
    try {
      picked = (await new EyeDropper().open()).sRGBHex;
    } catch {
      return; // closed with Escape
    }
    const hex = formats(picked).hex;
    showRecent(await rememberColor(hex));
    showColor(hex);
    await copy(hex);
  });
}

// Technologies of the current page. Opening this popup gives access to that one tab; the page
// is read only when the button is pressed, and the matching happens here, in the popup.
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const detectButton = $<HTMLButtonElement>('detect');
detectButton.textContent = t('detectTech');
detectButton.disabled = tab?.id === undefined || !/^https?:/.test(tab.url ?? '');

function showTech(groups: ReturnType<typeof byCategory>): void {
  const nodes: HTMLElement[] = [];
  for (const [category, items] of groups) {
    const title = document.createElement('h2');
    title.textContent = category;
    const list = document.createElement('ul');
    for (const item of items) {
      const row = document.createElement('li');
      const name = document.createElement(item.website === '' ? 'span' : 'a');
      name.textContent = item.name;
      if (name instanceof HTMLAnchorElement) {
        name.href = item.website;
        name.target = '_blank';
        name.rel = 'noreferrer';
      }
      const version = document.createElement('span');
      version.className = 'version';
      version.textContent = item.version;
      row.append(name, version);
      list.append(row);
    }
    nodes.push(title, list);
  }
  if (nodes.length === 0) {
    const none = document.createElement('p');
    none.textContent = t('noTech');
    nodes.push(none);
  }
  $('tech-list').replaceChildren(...nodes);
}

detectButton.addEventListener('click', async () => {
  const tabId = tab?.id;
  if (tabId === undefined) return;
  detectButton.disabled = true;
  try {
    const db = (await (await fetch(browser.runtime.getURL('/generated/technologies.json'))).json()) as Db;
    const [page] = await browser.scripting.executeScript({ target: { tabId }, func: collectPage, args: [domQueries(db)] });
    const [globals] = await browser.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: collectGlobals,
      args: [jsChains(db)],
    });
    if (page?.result === undefined) throw new Error('unreadable');
    showTech(byCategory(detect(db, { ...page.result, js: globals?.result ?? {} })));
  } catch {
    const failed = document.createElement('p');
    failed.textContent = t('techFailed');
    $('tech-list').replaceChildren(failed);
  } finally {
    detectButton.disabled = false;
  }
});

await render();
browser.storage.onChanged.addListener(() => void render());
