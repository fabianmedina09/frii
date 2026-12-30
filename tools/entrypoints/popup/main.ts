import { browser } from 'wxt/browser';
import { loadTranslator, setLang } from '../../../common/i18n';
import { getSync, setSync } from '../../../common/sync';
import { explain, footer, languageControl, reportUrl } from '../../../common/ui';
import { formats, inkFor } from '../../lib/color';
import { SECTIONS, moveBefore, toggled, type Layout, type Section } from '../../lib/layout';
import { forgetColor, getColors, getGroups, getLayout, getNewTab, getSpeedKeys, getTools, rememberColor, setGroups, setLayout, setNewTab, setSpeedKeys, setTool } from '../../lib/settings';
import { MAX_LINKS, findLink, linkFrom, moveLink, titleName, withLinks, type Group } from '../../lib/newtab';
import { applyRate, clampRate, keyFrom, nextRate, readRate } from '../../lib/speed';
import { FIRST_SHOWN, byCategory, cleanLogos, collectGlobals, collectHeaders, collectPage, detect, domQueries, flat, jsChains, logoPath, tileHue, type Db, type Logos } from '../../lib/tech';
import { PAGE_ORIGINS } from '../../lib/tools';

const { lang, t } = await loadTranslator();
document.documentElement.lang = lang;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Opening this popup gives access to the tab in use, and to nothing else.
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const tabId = tab?.id !== undefined && /^https?:/.test(tab.url ?? '') ? tab.id : undefined;

// ── Settings ────────────────────────────────────────────────────────────────
const settingsToggle = $<HTMLButtonElement>('settings-toggle');
settingsToggle.setAttribute('aria-label', t('settings'));
settingsToggle.title = t('settings');
settingsToggle.addEventListener('click', () => {
  const open = $('settings').hidden;
  $('settings').hidden = !open;
  // The settings take the whole window while they are open.
  $('sections').hidden = open;
  void showHome();
  settingsToggle.setAttribute('aria-expanded', String(open));
});
$('sync-label').textContent = t('syncPopup');
explain($('sync-label'), t('syncNote'));
const syncSwitch = $<HTMLInputElement>('sync');
syncSwitch.checked = await getSync();
syncSwitch.addEventListener('change', () => void setSync(syncSwitch.checked));
$('language-label').textContent = t('language');
$('language').append(
  languageControl(lang, async (next) => {
    await setLang(next);
    location.reload();
  }),
);
$('visible-title').textContent = t('visibleTools');

// ── The page open now, on the new tab page ──────────────────────────────────
// Like a bookmark: one click adds it to the group chosen, another takes it off.
const homeGroup = $<HTMLSelectElement>('home-group');
const homeButton = $<HTMLButtonElement>('home-add');
homeGroup.setAttribute('aria-label', t('homeGroup'));
const page = tabId === undefined ? null : linkFrom(titleName(tab?.title ?? ''), tab?.url ?? '');
const readGroups = (): Promise<Group[]> => getGroups([{ name: t('groupPersonal'), links: [] }, { name: t('groupWork'), links: [] }]);

async function showHome(): Promise<void> {
  // Only while the new tab page is on: elsewhere the shortcut would show nowhere.
  const shown = page !== null && !$('settings').matches(':not([hidden])') && (await getNewTab());
  $('home').hidden = !shown;
  if (!shown || page === null) return;
  const groups = await readGroups();
  const at = findLink(groups, page.url);
  const chosen = at?.group ?? Math.max(0, homeGroup.selectedIndex);
  homeGroup.replaceChildren(...groups.map((group, i) => new Option(group.name === '' ? t('groupFirst') : group.name, String(i))));
  homeGroup.selectedIndex = Math.min(chosen, groups.length - 1);
  homeButton.setAttribute('aria-pressed', String(at !== null));
  $('home-text').textContent = t(at === null ? 'homeAdd' : 'homeAdded');
  homeButton.title = at === null ? page.name : t('homeRemove');
  // Said before trying: a full group takes no more.
  const full = at === null && (groups[homeGroup.selectedIndex]?.links.length ?? 0) >= MAX_LINKS;
  homeButton.disabled = full;
  $('home-status').textContent = full ? t('homeFull') : '';
}
homeButton.addEventListener('click', async () => {
  if (page === null) return;
  // Read again: the page may have changed in another tab.
  const groups = await readGroups();
  const at = findLink(groups, page.url);
  const index = at?.group ?? homeGroup.selectedIndex;
  const links = groups[index]?.links ?? [];
  await setGroups(withLinks(groups, index, at === null ? [...links, page] : links.filter((_, i) => i !== at.index)));
  await showHome();
});
homeGroup.addEventListener('change', async () => {
  const groups = await readGroups();
  const at = page === null ? null : findLink(groups, page.url);
  if (at !== null) await setGroups(moveLink(groups, at, { group: homeGroup.selectedIndex }));
  await showHome();
});
await showHome();

// ── Sections: order, folding and which ones show ────────────────────────────
const TITLES: Record<Section, string> = { color: t('sectionColor'), speed: t('sectionSpeed'), tech: t('sectionTech') };
const sectionOf = (name: Section) => document.querySelector<HTMLElement>(`[data-section="${name}"]`) as HTMLElement;
let layout: Layout = await getLayout();

function applyLayout(): void {
  for (const name of layout.order) {
    const section = sectionOf(name);
    $('sections').append(section);
    section.hidden = layout.hidden.includes(name);
    const collapsed = layout.collapsed.includes(name);
    section.dataset.collapsed = String(collapsed);
    const button = section.querySelector<HTMLButtonElement>('.collapse') as HTMLButtonElement;
    button.setAttribute('aria-expanded', String(!collapsed));
    $<HTMLInputElement>(`show-${name}`).checked = !layout.hidden.includes(name);
  }
}
async function change(next: Layout): Promise<void> {
  layout = next;
  applyLayout();
  await setLayout(layout);
}

let dragged: Section | undefined;
for (const name of SECTIONS) {
  const section = sectionOf(name);
  $(`${name}-title`).textContent = TITLES[name];
  $(`show-${name}-label`).textContent = TITLES[name];
  const collapse = section.querySelector<HTMLButtonElement>('.collapse') as HTMLButtonElement;
  collapse.setAttribute('aria-label', TITLES[name]);
  collapse.addEventListener('click', () => void change({ ...layout, collapsed: toggled(layout.collapsed, name) }));
  $<HTMLInputElement>(`show-${name}`).addEventListener('change', () => void change({ ...layout, hidden: toggled(layout.hidden, name) }));

  const head = section.querySelector<HTMLElement>('.tool-head') as HTMLElement;
  head.addEventListener('dragstart', (event) => {
    dragged = name;
    section.classList.add('dragging');
    event.dataTransfer?.setData('text/plain', name);
  });
  head.addEventListener('dragend', () => {
    dragged = undefined;
    for (const s of SECTIONS) sectionOf(s).classList.remove('dragging', 'over');
  });
  section.addEventListener('dragover', (event) => {
    if (dragged === undefined || dragged === name) return;
    event.preventDefault();
    section.classList.add('over');
  });
  section.addEventListener('dragleave', () => section.classList.remove('over'));
  section.addEventListener('drop', (event) => {
    event.preventDefault();
    if (dragged !== undefined) void change(moveBefore(layout, dragged, name));
  });
}
applyLayout();

// ── Colour ──────────────────────────────────────────────────────────────────
// The browser's own eyedropper: it needs no access to pages, and hands over one colour,
// nothing else. Browsers without it do not show the tool.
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

function showColor(hex: string | undefined): void {
  $('picked').hidden = hex === undefined;
  if (hex === undefined) return;
  const f = formats(hex);
  const hexButton = $<HTMLButtonElement>('copy-hex');
  hexButton.style.background = f.hex;
  hexButton.style.color = inkFor(f.hex);
  for (const kind of ['hex', 'rgb', 'hsl'] as const) $(`copy-${kind}`).textContent = f[kind];
}

function showRecent(colors: string[]): void {
  $('recent').replaceChildren(
    ...colors.map((hex) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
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
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `${t('removeColor')} ${hex}`);
      remove.title = t('removeColor');
      remove.addEventListener('click', async () => {
        const left = await forgetColor(hex);
        showRecent(left);
        if ($('copy-hex').textContent === hex) showColor(left[0]);
        $('copied').textContent = '';
      });
      chip.append(swatch, remove);
      return chip;
    }),
  );
}

if (EyeDropper === undefined) {
  sectionOf('color').remove();
  ($('show-color').closest('.row') as HTMLElement).remove();
} else {
  $('pick').textContent = t('pickColor');
  for (const kind of ['hex', 'rgb', 'hsl'] as const) {
    const button = $(`copy-${kind}`);
    button.addEventListener('click', () => void copy(button.textContent ?? ''));
  }
  const colors = await getColors();
  showRecent(colors);
  showColor(colors[0]);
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

// ── Video speed ─────────────────────────────────────────────────────────────
const rateInput = $<HTMLInputElement>('rate');
const speedButtons = [$<HTMLButtonElement>('slower'), $<HTMLButtonElement>('faster')];
rateInput.setAttribute('aria-label', t('sectionSpeed'));
$('tool-speed-label').textContent = t('toolSpeedKeys');
explain($('tool-speed-label'), '');
$('speed-settings-title').textContent = t('sectionSpeed');

/** Runs a function in every frame of the tab and gives the first answer that is a number. */
async function inTab<A extends unknown[]>(func: (...args: A) => number | null, args: A): Promise<number | null> {
  if (tabId === undefined) return null;
  try {
    const results = await browser.scripting.executeScript({ target: { tabId, allFrames: true }, func, args });
    return results.map((r) => r.result).find((r): r is number => typeof r === 'number') ?? null;
  } catch {
    return null; // a page the browser keeps extensions out of
  }
}

function showRate(rate: number | null): void {
  const has = rate !== null;
  rateInput.disabled = !has;
  for (const button of speedButtons) button.disabled = !has;
  rateInput.value = has ? String(Number(rate.toFixed(2))) : '';
  rateInput.placeholder = has ? '' : '–';
}
async function setRate(rate: number): Promise<void> {
  if (rate === 0) return showRate(await inTab(readRate, []));
  showRate(await inTab(applyRate, [rate]));
}
showRate(await inTab(readRate, []));
// The keys and the badge over the video work in this tab from now on: opening the popup is
// enough for that. Everywhere else they need the access asked for below.
if (tabId !== undefined) {
  void browser.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['/speed.js'] }).catch(() => {});
}
$('slower').addEventListener('click', () => void setRate(nextRate(clampRate(rateInput.value) || 1, -1)));
$('faster').addEventListener('click', () => void setRate(nextRate(clampRate(rateInput.value) || 1, 1)));
rateInput.addEventListener('change', () => void setRate(clampRate(rateInput.value)));

const keysSwitch = $<HTMLInputElement>('tool-speed');
const enableKeys = $<HTMLButtonElement>('enable-keys');
enableKeys.textContent = t('enableKeys');
async function showKeys(): Promise<void> {
  keysSwitch.checked = (await browser.permissions.contains({ origins: PAGE_ORIGINS })) && (await getTools()).includes('speed');
  enableKeys.hidden = keysSwitch.checked;
}
async function setKeys(on: boolean): Promise<void> {
  // Asked here, on the click, and only for the keys, which must work in every page.
  const asked = on ? browser.permissions.request({ origins: PAGE_ORIGINS }) : undefined;
  // The choice is saved before the answer: the browser's question can close this window, and
  // the background switches the keys on by itself once access is given. Without access the
  // saved choice does nothing.
  await setTool('speed', on);
  if (asked !== undefined && !(await asked)) return showKeys();
  await showKeys();
  $('hint').textContent = t('reloadHint');
  $('hint').hidden = on;
}
await showKeys();

// The two keys can be any other pair: click a box and press the key wanted.
let speedKeys = await getSpeedKeys();
const keyInputs = { slower: $<HTMLInputElement>('key-slower'), faster: $<HTMLInputElement>('key-faster') };
$('key-slower-label').textContent = t('keySlower');
$('key-faster-label').textContent = t('keyFaster');
function showSpeedKeys(): void {
  for (const which of ['slower', 'faster'] as const) {
    const shown = speedKeys[which].toUpperCase();
    keyInputs[which].value = shown;
    $(`kbd-${which}`).textContent = shown;
    $(which).title = t(which, shown);
    $(which).setAttribute('aria-label', t(which, shown));
  }
  $('tool-speed-label').dataset.tip = t('tipSpeedKeys', `${speedKeys.slower.toUpperCase()} / ${speedKeys.faster.toUpperCase()}`);
}
for (const which of ['slower', 'faster'] as const) {
  keyInputs[which].addEventListener('keydown', async (event) => {
    if (event.key === 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const key = keyFrom(event.key);
    // One visible key, and not the one the other direction already has.
    if (key === '' || key === speedKeys[which === 'slower' ? 'faster' : 'slower']) return;
    speedKeys = await setSpeedKeys({ ...speedKeys, [which]: key });
    showSpeedKeys();
  });
}
showSpeedKeys();
keysSwitch.addEventListener('change', () => void setKeys(keysSwitch.checked));
enableKeys.addEventListener('click', () => void setKeys(true));

// ── New tab page ────────────────────────────────────────────────────────────
// Off until chosen. Where the browser has no such page to replace, the switch is not shown.
const newTabSwitch = $<HTMLInputElement>('tool-newtab');
$('newtab-settings').hidden = browser.runtime.getManifest().chrome_url_overrides?.newtab === undefined;
$('newtab-title').textContent = t('newTabTitle');
$('tool-newtab-label').textContent = t('newTabSwitch');
explain($('tool-newtab-label'), t('tipNewTab'));
newTabSwitch.checked = await getNewTab();
newTabSwitch.addEventListener('change', () => void setNewTab(newTabSwitch.checked).then(showHome));

// ── Technologies ────────────────────────────────────────────────────────────
// The page is read only when the button is pressed, and the matching happens here.
const detectButton = $<HTMLButtonElement>('detect');
detectButton.textContent = t('detectTech');
detectButton.disabled = tabId === undefined;

let showAll = false;
// The most common technologies have their logo in the package; the rest show their initial.
let logos: Logos = {};
function showTech(groups: ReturnType<typeof byCategory>): void {
  const found = flat(groups);
  const nodes: HTMLElement[] = (showAll ? found : found.slice(0, FIRST_SHOWN)).map((item) => {
    const chip = document.createElement(item.website === '' ? 'span' : 'a');
    chip.className = 'chip-tech';
    chip.title = item.categories.join(', ');
    if (chip instanceof HTMLAnchorElement) {
      chip.href = item.website;
      chip.target = '_blank';
      chip.rel = 'noreferrer';
    }
    const tile = document.createElement('span');
    tile.className = 'tile';
    tile.setAttribute('aria-hidden', 'true');
    const initial = (): void => {
      tile.textContent = [...item.name][0]?.toUpperCase() ?? '';
      tile.style.background = `hsl(${tileHue(item.name)} 55% 42%)`;
    };
    const logo = logoPath(logos, item.name);
    if (logo === '') initial();
    else {
      const img = document.createElement('img');
      img.alt = '';
      img.src = browser.runtime.getURL(logo as Parameters<typeof browser.runtime.getURL>[0]);
      img.addEventListener('error', () => { img.remove(); initial(); });
      tile.dataset.logo = '';
      tile.append(img);
    }
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = item.name;
    chip.append(tile, name);
    if (item.version !== '') {
      const version = document.createElement('span');
      version.className = 'version';
      version.textContent = item.version;
      chip.append(version);
    }
    return chip;
  });
  if (found.length === 0) {
    const none = document.createElement('p');
    none.textContent = t('noTech');
    nodes.push(none);
  }
  $('tech-list').replaceChildren(...nodes);
  const more = $<HTMLButtonElement>('tech-more');
  more.hidden = showAll || found.length <= FIRST_SHOWN;
  more.textContent = t('showAll', String(found.length));
  more.onclick = () => {
    showAll = true;
    showTech(groups);
  };
}

let detected = false;
async function runDetect(): Promise<void> {
  if (tabId === undefined) return;
  detected = true;
  detectButton.disabled = true;
  try {
    const db = (await (await fetch(browser.runtime.getURL('/generated/technologies.json'))).json()) as Db;
    logos = await fetch(browser.runtime.getURL('/generated/logos.json' as Parameters<typeof browser.runtime.getURL>[0])).then((r) => r.json()).then(cleanLogos, () => ({}));
    const [page] = await browser.scripting.executeScript({ target: { tabId }, func: collectPage, args: [domQueries(db)] });
    const [globals] = await browser.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: collectGlobals,
      args: [jsChains(db)],
    });
    if (page?.result === undefined) throw new Error('unreadable');
    // What serves the page (server, network in front of it) shows only in the site's answer.
    const [headers] = await browser.scripting.executeScript({ target: { tabId }, func: collectHeaders }).catch(() => []);
    showTech(byCategory(detect(db, { ...page.result, js: globals?.result ?? {}, headers: headers?.result ?? {} })));
  } catch {
    const failed = document.createElement('p');
    failed.textContent = t('techFailed');
    $('tech-list').replaceChildren(failed);
  } finally {
    detectButton.disabled = false;
    detectButton.textContent = t('detectAgain');
  }
}
detectButton.addEventListener('click', () => void runDetect());
// Opening the popup already gives access to this tab, so the answer is there without a click
// whenever the section is in view.
const techInView = (): boolean => tabId !== undefined && !layout.hidden.includes('tech') && !layout.collapsed.includes('tech');
if (techInView()) void runDetect();
new MutationObserver(() => {
  if (!detected && techInView()) void runDetect();
}).observe(sectionOf('tech'), { attributes: true, attributeFilter: ['hidden', 'data-collapsed'] });

const version = browser.runtime.getManifest().version;
document.body.append(
  footer({ about: `Frii Tools ${version}`, donate: t('donate'), report: t('report'), reportUrl: reportUrl('Frii Tools', version), license: t('license') }),
);
