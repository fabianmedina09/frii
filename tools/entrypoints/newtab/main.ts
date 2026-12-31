import { browser } from 'wxt/browser';
import { loadTranslator } from '../../../common/i18n';
import { segmented } from '../../../common/ui';
import { getSync, setSync, stable } from '../../../common/sync';
import {
  AUTO_PLACE_KEY, MAX_ANNOUNCED, BROWSER_NEWTAB, CONFIG_KEY, GROUPS_KEY, ICONS_KEY, MAX_GROUPS, MAX_ICON_BYTES, MAX_LINKS, MAX_OWN_ICON, PARTS, SHADOWS, SIZES, SKY_PATH, UNKNOWN_SITE, WEATHER_KEY, allLinks, askAgain, bestLogos, brokenLine, cleanConfig, cleanGroups, cleanIcon, cleanPlace,
  cleanIcons, clockText, dateText, exportData, forecastUrl, freshWeather, geocodeUrl, greetingKey, greetingText, iconPages, importData, isPublicHost, keptLogo, knownLogo, linkFrom, manifestLogos, moveLink, noLogo, parsePlace, placeInZone, parseWeather,
  siteIconPath, siteIconUrl, standInLogo, siteOf, skyFor, weatherKeyFor, weatherText, wears, withLinks, zoneCity,
  type Announced, type Background, type Brought, type Config, type Group, type Link, type Place, type Shadow, type Unit,
} from '../../lib/newtab';
import { ACCOUNT_KEY, ACCOUNT_LINKS, GOOGLE_CLIENT_ID, MAIL, OPENS, forAccount, initialOf, profileFrom, signInUrl, type Account } from '../../lib/account';
import { PHOTO_KEY, PHOTO_SOURCES, cleanPhotoFrom, commonsUrl, dayKey, keptPhoto, parseCommons, photoOf, type Photo, type PhotoFrom } from '../../lib/photos';
import { BLOCKS_KEY, BLOCK_SIZES, MAX_BLOCKS, MAX_CODE, MAX_MEMORY, MEMORY_KEY, PLACES, blockGuide, blockIdeas, blockPage, cleanBlock, cleanBlocks, cleanMemory, codeMark, codeSize, readBlock, writeBlock, type Block, type BlockPlace, type Memory } from '../../lib/blocks';
import { getAccount, getActive, getBlocks, getConfig, getGroups, getMemory, getNewTab, setAccount, setActive, setBlocks, setConfig, setGroups, setMemory } from '../../lib/settings';
import bike from '../../blocks/anime-bike.html?raw';
import focus from '../../blocks/focus.html?raw';
import water from '../../blocks/water.html?raw';
import { tileHue } from '../../lib/tech';

// The new tab page: a greeting, a clock, the weather and the person's own shortcuts, each one
// optional. Once the page is switched on, the weather starts with the city of the time zone and
// the background with the photo of the day; both can be changed or removed.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function start(): Promise<void> {
  // Off until chosen in the settings: the tab goes back to the browser's own page.
  if (!(await getNewTab())) {
    await browser.tabs.update({ url: BROWSER_NEWTAB });
    return;
  }
  const { lang, t } = await loadTranslator();
  document.documentElement.lang = lang;
  document.title = t('newTabPage');
  let config = await getConfig();
  let google = await getAccount();
  /** The name greeted: the one chosen, the one of the account, or a word for anyone. */
  const nameNow = (): string => config.name ?? (google.profile?.given || t('nameUsual'));
  let autoPlace: Place | null = null;
  /** The city in use: the one chosen, none when it was removed, or the one of the time zone. */
  const placeNow = (): Place | null => (config.place === undefined ? autoPlace : config.place);
  /** What a new person starts with; empty until something is added. */
  const usualGroups = (): Group[] => [{ name: t('groupPersonal'), links: [] }, { name: t('groupWork'), links: [] }];
  let groups = await getGroups(usualGroups());
  let blocks = await getBlocks();
  let memory: Memory = await getMemory(blocks);
  let active = Math.min(await getActive(), groups.length - 1);
  const links = (): Link[] => groups[active]?.links ?? [];
  const groupName = (group: Group): string => (group.name === '' ? t('groupFirst') : group.name);

  // ── What shows ────────────────────────────────────────────────────────────
  const tick = (): void => {
    const now = new Date();
    $('greeting').textContent = greetingText(t(greetingKey(now.getHours())), nameNow());
    $('clock').textContent = clockText(now, lang);
    $('date').textContent = dateText(now, lang);
  };

  async function showWeather(): Promise<void> {
    const place = placeNow();
    $('weather').hidden = !config.show.weather || place === null;
    if (!config.show.weather || place === null) return;
    const kept = (await browser.storage.local.get(WEATHER_KEY))[WEATHER_KEY];
    let weather = freshWeather(kept, place, config.unit, Date.now());
    if (weather === null) {
      try {
        weather = parseWeather(await (await fetch(forecastUrl(place, config.unit))).json());
      } catch {
        weather = null; // offline: the line stays out rather than show an old reading as new
      }
      if (weather !== null) await browser.storage.local.set({ [WEATHER_KEY]: { ...weather, at: Date.now(), key: weatherKeyFor(place, config.unit) } });
    }
    $('weather').hidden = weather === null;
    if (weather === null) return;
    $('sky-path').setAttribute('d', SKY_PATH[skyFor(weather.code)]);
    $('weather-text').textContent = weatherText(weather, place);
  }

  function showAvatar(): void {
    const button = $('account-button');
    const [name, picture] = [config.name || (google.profile?.name ?? ''), google.profile?.picture || config.avatar];
    // With an account connected the picture is the one of Google, and there is none to choose.
    $('avatar-part').hidden = !config.show.account || google.profile !== null;
    if (/^(https:|data:)/.test(picture)) {
      if (button.querySelector('img')?.src === picture) return;
      const img = document.createElement('img');
      img.alt = '';
      // Google's own pictures only load when the page asking stays unnamed.
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => (button.textContent = initialOf(name) || '🧑‍🚀'));
      img.src = picture;
      return button.replaceChildren(img);
    }
    button.textContent = picture || initialOf(name) || '🧑‍🚀';
  }

  /** The picture of Commons, asked once a day; null when there is none or no connection. */
  async function commonsPhoto(today: Date): Promise<Photo | null> {
    const kept = keptPhoto((await browser.storage.local.get(PHOTO_KEY))[PHOTO_KEY], today);
    if (kept !== null) return kept;
    try {
      const found = parseCommons(await (await fetch(commonsUrl(today))).json());
      if (found !== null) await browser.storage.local.set({ [PHOTO_KEY]: { ...found, day: dayKey(today) } });
      return found;
    } catch {
      return null;
    }
  }
  const loads = (url: string): Promise<boolean> =>
    new Promise((done) => {
      const picture = new Image();
      picture.onload = () => done(true);
      picture.onerror = () => done(false);
      picture.src = url;
    });
  /** What is on the page now, so another change does not ask for it again. */
  let photoShown = '';
  async function showPhoto(): Promise<void> {
    const today = new Date();
    const from = config.photoFrom;
    const wanted = config.background === 'daily' ? `${from} ${dayKey(today)}` : '';
    if (wanted === photoShown) return;
    photoShown = wanted;
    let photo: Photo | null = wanted === '' ? null : from === 'commons' ? await commonsPhoto(today) : photoOf(from, today);
    // When the chosen site does not answer, the usual photo takes its place.
    if (wanted !== '' && from !== 'picsum' && (photo === null || !(await loads(photo.url)))) photo = photoOf('picsum', today);
    if (photoShown !== wanted) return; // another choice was made meanwhile
    document.body.style.backgroundImage = photo === null ? '' : `url("${photo.url}")`;
    const credit = $<HTMLAnchorElement>('credit');
    credit.hidden = photo === null || photo.credit === '';
    credit.textContent = photo?.credit ?? '';
    credit.href = photo?.link || '#';
  }

  /** Colours and sizes, which can also be tried while a control moves. */
  function look(as: Config): void {
    const { style, dataset } = document.body;
    dataset.shadow = as.shadow;
    if (as.textColor === '') style.removeProperty('--ink');
    else style.setProperty('--ink', as.textColor);
    style.setProperty('--shadow', as.shadowColor);
    style.setProperty('--icon', `${as.iconSize}px`);
    style.setProperty('--logo', String(as.logoSize / 100));
    style.setProperty('--gap', `${as.gap}px`);
  }
  function apply(): void {
    for (const part of PARTS) if (part !== 'weather') $(part).hidden = !config.show[part];
    if (!config.show.links) $('link-form').hidden = true;
    look(config);
    drawGroups();
    drawBlocks();
    document.body.dataset.photo = String(config.background === 'daily');
    void showPhoto();
    showAvatar();
    tick();
    void showWeather();
    void showTabIcon();
  }
  /** Writes of this page still on their way: until they land, the store holds something older. */
  let saving = 0;
  async function save(write: Promise<unknown>): Promise<void> {
    saving += 1;
    await write.finally(() => (saving -= 1));
  }
  async function change(next: Config): Promise<void> {
    // Taken at once, so another change right behind builds on this one.
    config = cleanConfig(next);
    await save(setConfig(config));
    apply();
    fillJson();
  }
  /** Saves the groups; the open one stays open while it exists. */
  async function changeGroups(next: Group[], open = active): Promise<void> {
    groups = cleanGroups(next);
    active = Math.max(0, Math.min(open, groups.length - 1));
    await save(Promise.all([setGroups(groups), setActive(active)]));
    draw();
    drawGroups();
    fillJson();
  }

  /** The first city, from the computer's time zone; asked once per zone, and never over a choice of the person. */
  async function firstCity(): Promise<void> {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const named = zoneCity(zone);
    if (config.place !== undefined || !config.show.weather || named === '') return;
    const kept = (await browser.storage.local.get(AUTO_PLACE_KEY))[AUTO_PLACE_KEY] as { zone?: unknown; place?: unknown } | undefined;
    if (kept?.zone === zone) autoPlace = cleanPlace(kept.place);
    else {
      try {
        const response = await fetch(geocodeUrl(named, lang, 10));
        if (!response.ok) return;
        autoPlace = placeInZone(await response.json(), zone);
      } catch {
        return; // offline: the next new tab tries again
      }
      // Not part of the settings: saving them here would send this computer's usual values over
      // what the person chose in another one, before that had time to arrive.
      await browser.storage.local.set({ [AUTO_PLACE_KEY]: { zone, place: autoPlace } });
    }
    void showWeather();
    fill();
  }

  // ── Shortcuts ─────────────────────────────────────────────────────────────
  const form = $<HTMLFormElement>('link-form');
  const nameInput = $<HTMLInputElement>('link-name');
  const urlInput = $<HTMLInputElement>('link-url');
  $('link-name-label').textContent = t('linkName');
  $('link-url-label').textContent = t('linkUrl');
  $('link-save').textContent = t('save');
  $('link-cancel').textContent = t('cancel');
  const iconInput = $<HTMLInputElement>('link-icon');
  $('link-icon-label').textContent = t('linkIcon');
  iconInput.placeholder = t('linkIconPlaceholder');
  $('link-icon-file').textContent = t('chooseImage');
  $('link-icon-note').textContent = t('linkIconNote');

  // A site that gives no logo may still have a small one in the browser's own store. For a site
  // it does not know, that store hands out a stand-in, the same for all: then the initial stays.
  const pixels = (img: HTMLImageElement): string => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    if (context === null) return '';
    context.drawImage(img, 0, 0, 32, 32);
    return canvas.toDataURL();
  };
  const load = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  const iconUrl = (pageUrl: string): string => browser.runtime.getURL(siteIconPath(pageUrl, 64) as Parameters<typeof browser.runtime.getURL>[0]);
  const unknown = load(iconUrl(UNKNOWN_SITE)).then((img) => (img === null ? null : pixels(img)));
  /** Everything whose picture is kept: the shortcuts, and the icon of the tab when it is an address. */
  const pictured = (): Link[] => [...allLinks(groups), ...(config.tabIcon.startsWith('https://') ? [{ name: '', url: config.tabIcon, icon: config.tabIcon }] : [])];
  let icons = cleanIcons((await browser.storage.local.get(ICONS_KEY))[ICONS_KEY], pictured());
  /**
   * Reads an answer up to a size. A site cannot keep the page waiting or hand it more than that.
   * Only the address of a shortcut, chosen by the person, may be redirected (a.co to www.a.co).
   */
  async function read(url: string, max: number, accept: (type: string) => boolean, { partial = false, announced = false } = {}): Promise<{ blob: Blob; url: string } | null> {
    try {
      const response = await fetch(url, { redirect: announced ? 'error' : 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const type = (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      // An answer that came from inside the home network is not used.
      const from = new URL(response.url);
      if (from.origin !== new URL(url).origin && !isPublicHost(from.hostname)) return null;
      if (!response.ok || !accept(type) || response.body === null) return null;
      const reader = response.body.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let total = 0;
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        total += part.value.byteLength;
        if (total > max) {
          await reader.cancel();
          if (partial) break;
          return null;
        }
        chunks.push(new Uint8Array(part.value));
      }
      return chunks.length === 0 ? null : { blob: new Blob(chunks, { type }), url: response.url };
    } catch {
      return null;
    }
  }
  /** A picture as text to keep, or ''. */
  async function picture(url: string, announced = false): Promise<string> {
    const found = await read(url, MAX_ICON_BYTES, (type) => type.startsWith('image/'), { announced });
    if (found === null) return '';
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(found.blob);
    });
  }
  /** The best logo a site publishes: its home page and its manifest say where they are. */
  async function sitePicture(site: string): Promise<string> {
    const home = await read(`${site}/`, 600_000, (type) => type === 'text/html', { partial: true });
    let announced: Announced[] = [];
    let base = `${site}/`;
    if (home !== null) {
      base = home.url;
      // Parsed as text: nothing in it runs or loads.
      const page = new DOMParser().parseFromString(await home.blob.text(), 'text/html');
      for (const el of page.querySelectorAll('link[rel][href]')) {
        if (announced.length >= MAX_ANNOUNCED) break;
        const rel = (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
        if (!rel.includes('icon') && !rel.some((r) => r.startsWith('apple-touch-icon'))) continue;
        announced.push({ href: el.getAttribute('href') ?? '', sizes: el.getAttribute('sizes') ?? '', type: el.getAttribute('type') ?? '', touch: !rel.includes('icon') });
      }
      const manifest = page.querySelector('link[rel="manifest"][href]')?.getAttribute('href');
      const [address] = manifest == null ? [] : bestLogos([{ href: manifest }], base, site);
      const text = address === undefined ? null : await read(address, 200_000, () => true, { announced: true });
      if (address !== undefined && text !== null) {
        try {
          announced = [...announced, ...manifestLogos(JSON.parse(await text.blob.text())).map((logo) => ({ ...logo, href: new URL(logo.href, address).href }))];
        } catch {
          // A manifest that is not one: the logos of the page are enough.
        }
      }
    }
    for (const url of [...bestLogos(announced, base, site).slice(0, 4), siteIconUrl(site)]) {
      const found = await picture(url, true);
      if (found !== '' && (await load(found)) !== null) return url === siteIconUrl(site) && !announced.some(({ href }) => href === url) ? standInLogo(found, Date.now()) : found;
    }
    return '';
  }

  function put(into: HTMLElement, img: HTMLImageElement): void {
    img.alt = '';
    // A tiny picture is not stretched beyond twice its size.
    if (img.naturalWidth > 0 && img.naturalWidth < 32 && !img.src.startsWith('data:image/svg')) img.style.maxWidth = img.style.maxHeight = `${img.naturalWidth * 2}px`;
    delete into.dataset.tint;
    into.replaceChildren(img);
  }
  /** A picture asked for once and kept; a site that gave none is asked again later. */
  async function keptPicture(key: string, ask: () => Promise<string>): Promise<HTMLImageElement | null> {
    let kept = icons[key];
    if (kept === undefined || askAgain(kept, Date.now())) {
      // A new attempt that brings nothing does not lose the one there was.
      const before = kept === undefined ? '' : keptLogo(kept);
      kept = (await ask()) || (before === '' ? noLogo(Date.now()) : standInLogo(before, Date.now()));
      // Without a connection there is no answer to keep.
      if (kept.startsWith('none:') && !navigator.onLine) return null;
      icons = cleanIcons({ ...icons, [key]: kept }, pictured());
      await browser.storage.local.set({ [ICONS_KEY]: icons });
    }
    const src = keptLogo(kept);
    return src === '' ? null : load(src);
  }
  async function logo(into: HTMLElement, link: Link): Promise<void> {
    // The person's own logo comes first.
    if (link.icon !== undefined) {
      if (!/^(data:|https:)/.test(link.icon)) {
        delete into.dataset.tint;
        into.dataset.emoji = '';
        into.textContent = link.icon;
        return;
      }
      const own = link.icon.startsWith('data:') ? await load(link.icon) : await keptPicture(link.icon, () => picture(link.icon as string));
      if (own !== null) {
        into.dataset.own = '';
        put(into, own);
        return;
      }
    }
    const known = knownLogo(link.url);
    const site = siteOf(link.url);
    const sharp = (known === '' ? null : await keptPicture(known, () => picture(known))) ?? (site === '' ? null : await keptPicture(site, () => sitePicture(site)));
    if (sharp !== null) return put(into, sharp);
    // The site gave none: the browser may have kept one from a visit, small as it is.
    const standIn = await unknown;
    if (standIn === null) return;
    for (const page of iconPages(link.url)) {
      const img = await load(iconUrl(page));
      if (img === null || pixels(img) === standIn) continue;
      return put(into, img);
    }
  }

  /** The icon of the browser tab: the person's, or the one of Frii Tools. */
  async function showTabIcon(): Promise<void> {
    const wanted = config.tabIcon;
    let href = '/icon/32.png';
    if (wanted.startsWith('data:')) href = wanted;
    else if (wanted.startsWith('https://')) href = (await keptPicture(wanted, () => picture(wanted)))?.src ?? href;
    else if (wanted !== '') {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d');
      if (context !== null) {
        context.font = '600 50px Outfit, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = '#2f63e6';
        context.fillText(wanted, 32, 35, 64);
        href = canvas.toDataURL();
      }
    }
    if (config.tabIcon === wanted) $<HTMLLinkElement>('tab-icon').href = href;
  }

  function tile(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'tile';
    el.textContent = text;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  function label(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'label';
    el.textContent = text;
    return el;
  }
  /** The shortcut being dragged, by its place in the open group. */
  let dragged: number | null = null;
  /** Lets a shortcut be dropped on an element. */
  function dropOn(element: HTMLElement, drop: (index: number) => Promise<void>): void {
    element.addEventListener('dragover', (event) => {
      if (dragged === null) return;
      event.preventDefault();
      element.dataset.over = 'true';
    });
    element.addEventListener('dragleave', () => delete element.dataset.over);
    element.addEventListener('drop', (event) => {
      delete element.dataset.over;
      if (dragged === null) return;
      event.preventDefault();
      const index = dragged;
      dragged = null;
      void drop(index);
    });
  }
  function toolButton(name: string, sign: string, text: string, onClick: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = name;
    button.textContent = sign;
    button.title = text;
    button.setAttribute('aria-label', text);
    button.addEventListener('click', onClick);
    return button;
  }
  function item(link: Link, index: number): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'link';
    wrap.draggable = true;
    wrap.addEventListener('dragstart', (event) => {
      dragged = index;
      event.dataTransfer?.setData('text/plain', link.url);
    });
    wrap.addEventListener('dragend', () => (dragged = null));
    dropOn(wrap, (from) => changeGroups(moveLink(groups, { group: active, index: from }, { group: active, index })));
    const a = document.createElement('a');
    a.href = forAccount(link.url, google);
    a.title = link.url;
    a.draggable = false;
    const initial = tile([...link.name][0]?.toUpperCase() ?? '');
    initial.dataset.tint = '';
    initial.style.setProperty('--hue', String(tileHue(link.name)));
    void logo(initial, link);
    a.append(initial, label(link.name));
    const tools = document.createElement('div');
    tools.className = 'link-tools';
    tools.append(
      toolButton('edit', '✎', t('editLink', link.name), () => openForm(index)),
      toolButton('remove', '×', t('removeLink', link.name), () => void changeGroups(withLinks(groups, active, links().filter((_, i) => i !== index)))),
    );
    wrap.append(a, tools);
    return wrap;
  }
  /** The place of the shortcut being edited; null for a new one. */
  let editing: number | null = null;
  function openForm(index: number | null): void {
    form.reset();
    $('link-error').hidden = true;
    editing = index;
    const link = index === null ? undefined : links()[index];
    nameInput.value = link?.name ?? '';
    urlInput.value = link?.url ?? '';
    iconInput.value = link?.icon ?? '';
    form.hidden = false;
    nameInput.focus();
    form.scrollIntoView({ block: 'nearest' });
  }
  function closeForm(): void {
    form.hidden = true;
    form.reset();
    editing = null;
    $('link-error').hidden = true;
  }
  function refuse(key: string): void {
    $('link-error').textContent = t(key);
    $('link-error').hidden = false;
  }
  function draw(): void {
    const nodes = links().map(item);
    if (links().length < MAX_LINKS) {
      const add = document.createElement('button');
      add.type = 'button';
      add.id = 'add-link';
      add.className = 'add';
      add.append(tile('+'), label(t('addLink')));
      add.addEventListener('click', () => openForm(null));
      nodes.push(add);
    }
    $('links').replaceChildren(...nodes);
  }
  $('link-cancel').addEventListener('click', closeForm);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const link = linkFrom(nameInput.value, urlInput.value);
    if (link === null) return refuse('linkInvalid');
    const icon = cleanIcon(iconInput.value);
    if (icon === '' && iconInput.value.trim() !== '') return refuse('iconInvalid');
    const next = icon === '' ? link : { ...link, icon };
    const list = editing === null ? [...links(), next] : links().map((old, i) => (i === editing ? next : old));
    closeForm();
    void changeGroups(withLinks(groups, active, list));
  });
  // A picture from the computer is made small, so it fits inside the settings.
  const iconFile = $<HTMLInputElement>('link-icon-input');
  $('link-icon-file').addEventListener('click', () => iconFile.click());
  /** A picture small enough to be written inside the settings, or ''. */
  async function shrink(input: HTMLInputElement): Promise<string> {
    const file = input.files?.[0];
    input.value = '';
    if (file === undefined) return '';
    const address = URL.createObjectURL(file);
    const img = await load(address);
    URL.revokeObjectURL(address);
    for (const side of [96, 64, 48]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const context = canvas.getContext('2d');
      if (img === null || context === null || img.naturalWidth === 0) break;
      const scale = Math.min(side / img.naturalWidth, side / img.naturalHeight);
      const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
      context.drawImage(img, (side - w) / 2, (side - h) / 2, w, h);
      const small = canvas.toDataURL('image/webp', 0.85);
      if (small.length <= MAX_OWN_ICON) return small;
    }
    return '';
  }
  iconFile.addEventListener('change', async () => {
    const small = await shrink(iconFile);
    if (small === '') return refuse('iconInvalid');
    iconInput.value = small;
    $('link-error').hidden = true;
  });

  // ── Groups ────────────────────────────────────────────────────────────────
  function drawGroups(): void {
    $('groups').hidden = groups.length < 2 || !config.show.links;
    $('groups').replaceChildren(
      ...groups.map((group, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = groupName(group);
        button.setAttribute('aria-pressed', String(index === active));
        button.addEventListener('click', async () => {
          closeForm();
          active = index;
          await setActive(index);
          draw();
          drawGroups();
        });
        dropOn(button, (from) => changeGroups(moveLink(groups, { group: active, index: from }, { group: index })));
        return button;
      }),
    );
  }
  function fillGroups(): void {
    $('group-list').replaceChildren(
      ...groups.map((group, index) => {
        const row = document.createElement('div');
        row.className = 'inline';
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 20;
        input.value = group.name;
        input.placeholder = groupName(group);
        input.setAttribute('aria-label', t('groupName'));
        input.addEventListener('change', () => void changeGroups(groups.map((g, i) => (i === index ? { ...g, name: input.value } : g))));
        row.append(input);
        if (groups.length > 1) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'text-button';
          remove.textContent = t('groupRemove');
          const calm = (): void => {
            remove.dataset.armed = 'false';
            remove.textContent = t('groupRemove');
          };
          remove.addEventListener('blur', calm);
          remove.addEventListener('click', async () => {
            // With shortcuts inside, the first click asks and the second one does it.
            if (group.links.length !== 0 && remove.dataset.armed !== 'true') {
              remove.dataset.armed = 'true';
              remove.textContent = t('groupRemoveSure');
              return;
            }
            await changeGroups(groups.filter((_, i) => i !== index), active > index ? active - 1 : active);
            fillGroups();
          });
          row.append(remove);
        }
        return row;
      }),
    );
    $('group-add').hidden = groups.length >= MAX_GROUPS;
  }
  $('group-add').addEventListener('click', async () => {
    await changeGroups([...groups, { name: t('groupNew', String(groups.length + 1)), links: [] }], groups.length);
    fillGroups();
    const inputs = $('group-list').querySelectorAll('input');
    inputs[inputs.length - 1]?.select();
  });

  // ── Blocks ────────────────────────────────────────────────────────────────
  // What the person pasted runs in a page apart (block.html), with no way back to this one:
  // nothing it says is listened to.
  const frames = new Map<string, HTMLIFrameElement>();
  function drawBlocks(): void {
    const ink = getComputedStyle(document.body).getPropertyValue('--ink').trim();
    const wanted = new Map(blocks.filter((block) => block.on).map((block) => [stable([block, ink]), block]));
    // The ones that did not change are left alone, so their animation goes on.
    for (const [key, frame] of frames) {
      if (wanted.has(key)) continue;
      frame.remove();
      frames.delete(key);
    }
    for (const [key, block] of wanted) {
      if (frames.has(key)) continue;
      const frame = document.createElement('iframe');
      frame.className = 'block';
      frame.title = block.name === '' ? t('blockUnnamed') : block.name;
      frame.dataset.place = block.place;
      frame.dataset.click = String(block.click);
      frame.dataset.mark = codeMark(block.code);
      if (!block.click) {
        frame.tabIndex = -1;
        frame.setAttribute('aria-hidden', 'true');
      }
      frame.style.setProperty('--w', `${block.width}px`);
      frame.style.setProperty('--h', `${block.height}px`);
      frame.addEventListener('load', () => frame.contentWindow?.postMessage({ page: blockPage(block.code, ink, lang, memory[codeMark(block.code)] ?? '') }, '*'), { once: true });
      frame.src = browser.runtime.getURL('/block.html' as Parameters<typeof browser.runtime.getURL>[0]);
      frames.set(key, frame);
      $('blocks').append(frame);
    }
  }
  // A block asks to keep its text. It is written at once, and then at most twice a second.
  // Only what changed here is written over what is stored: another tab may have saved another block.
  const unsaved = new Set<string>();
  let keeping = false;
  const keepMemory = async (): Promise<void> => {
    if (keeping) return;
    keeping = true;
    while (unsaved.size > 0) {
      const mine = Object.fromEntries([...unsaved].map((mark) => [mark, memory[mark] ?? '']));
      await setMemory({ ...(await getMemory(blocks)), ...mine }, blocks);
      for (const [mark, text] of Object.entries(mine)) if ((memory[mark] ?? '') === text) unsaved.delete(mark);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    keeping = false;
  };
  addEventListener('message', (event) => {
    const text = (event.data as { friiSave?: unknown } | null)?.friiSave;
    const mark = [...frames.values()].find((frame) => frame.contentWindow === event.source)?.dataset.mark;
    if (mark === undefined || typeof text !== 'string' || text.length > MAX_MEMORY || memory[mark] === text) return;
    memory[mark] = text;
    unsaved.add(mark);
    void keepMemory();
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(MEMORY_KEY in changes)) return;
    for (const [mark, text] of Object.entries(cleanMemory(changes[MEMORY_KEY]?.newValue, blocks))) {
      if (unsaved.has(mark) || memory[mark] === text) continue;
      memory[mark] = text;
      for (const frame of frames.values()) if (frame.dataset.mark === mark) frame.contentWindow?.postMessage({ friiSaved: text }, '*');
    }
  });

  async function changeBlocks(next: Block[]): Promise<void> {
    blocks = cleanBlocks(next);
    await save(setBlocks(blocks));
    // What a removed block kept goes with it.
    const left = cleanMemory(memory, blocks);
    if (Object.keys(left).length < Object.keys(memory).length) {
      memory = left;
      await setMemory(await getMemory(blocks), blocks);
    }
    drawBlocks();
    fillBlocks();
    fillJson();
  }

  const blockForm = $<HTMLFormElement>('block-form');
  const blockCode = $<HTMLTextAreaElement>('block-code');
  const blockName = $<HTMLInputElement>('block-name');
  const blockPlace = $<HTMLSelectElement>('block-place');
  const blockSize = { width: $<HTMLInputElement>('block-width'), height: $<HTMLInputElement>('block-height') };
  const blockClick = $<HTMLInputElement>('block-click');
  for (const [id, key] of [['blocks-title', 'blocksTitle'], ['blocks-note', 'blocksNote'], ['block-add', 'blockAdd'], ['block-guide', 'blockGuide'], ['block-code-label', 'blockCode'], ['block-name-label', 'linkName'], ['block-place-label', 'blockPlace'], ['block-width-label', 'blockWidth'], ['block-height-label', 'blockHeight'], ['block-click-label', 'blockClick'], ['block-copy', 'copy'], ['block-cancel', 'cancel'], ['block-save', 'save']] as const) {
    $(id).textContent = t(key);
  }
  blockCode.placeholder = '<style>…</style>\n<div>…</div>\n<script>…</script>';
  const PLACE_LABEL: Record<BlockPlace, string> = { bottom: 'placeBottom', top: 'placeTop', 'bottom-left': 'placeBottomLeft', 'bottom-right': 'placeBottomRight', 'top-left': 'placeTopLeft', 'top-right': 'placeTopRight', full: 'placeFull' };
  blockPlace.append(...PLACES.map((place) => new Option(t(PLACE_LABEL[place]), place)));
  for (const key of ['width', 'height'] as const) [blockSize[key].min, blockSize[key].max] = [String(BLOCK_SIZES[key][0]), String(BLOCK_SIZES[key][1])];
  /** Only the sizes that place uses. */
  function showSizes(): void {
    $('block-width-field').hidden = ['bottom', 'top', 'full'].includes(blockPlace.value);
    $('block-height-field').hidden = blockPlace.value === 'full';
  }
  blockPlace.addEventListener('change', showSizes);
  function fillBlockForm(block: Partial<Block>): void {
    if (block.code !== undefined) blockCode.value = block.code;
    if (block.name !== undefined) blockName.value = block.name;
    if (block.place !== undefined) blockPlace.value = block.place;
    for (const key of ['width', 'height'] as const) if (block[key] !== undefined) blockSize[key].value = String(block[key]);
    if (block.click !== undefined) blockClick.checked = block.click;
    showSizes();
  }
  /** The place of the block being edited; null for a new one. */
  let editingBlock: number | null = null;
  function openBlock(index: number | null): void {
    editingBlock = index;
    blockForm.reset();
    $('block-error').hidden = true;
    $('block-status').textContent = '';
    fillBlockForm(blocks[index ?? -1] ?? { place: 'bottom-right', width: BLOCK_SIZES.width[2], height: BLOCK_SIZES.height[2] });
    blockForm.hidden = false;
    blockCode.focus();
    blockForm.scrollIntoView({ block: 'nearest' });
  }
  const written = (): Block | null => cleanBlock({ name: blockName.value, on: editingBlock === null || blocks[editingBlock]?.on, place: blockPlace.value, width: blockSize.width.value, height: blockSize.height.value, click: blockClick.checked, code: readBlock(blockCode.value).code });
  const closeBlock = (): void => {
    blockForm.hidden = true;
    editingBlock = null;
  };
  // A pasted block says in its first comment where it goes: the fields fill themselves.
  blockCode.addEventListener('input', () => {
    const { code, header } = readBlock(blockCode.value);
    if (header !== null) fillBlockForm({ ...header, code });
  });
  $('block-add').addEventListener('click', () => openBlock(null));
  $('block-cancel').addEventListener('click', closeBlock);
  $('block-copy').addEventListener('click', async () => {
    const block = written();
    if (block === null) return;
    await navigator.clipboard.writeText(writeBlock(block));
    $('block-status').textContent = t('copied');
  });
  $('block-ideas-title').textContent = t('blockIdeas');
  $('block-ideas').append(
    ...blockIdeas(lang).map((idea) => {
      const row = document.createElement('div');
      row.className = 'idea';
      const text = document.createElement('p');
      text.textContent = idea;
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'text-button';
      copy.textContent = t('copy');
      copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText(blockGuide(lang) + idea);
        $('block-status').textContent = t('blockIdeaCopied');
      });
      row.append(text, copy);
      return row;
    }),
  );
  $('block-guide').addEventListener('click', async () => {
    await navigator.clipboard.writeText(blockGuide(lang));
    $('block-status').textContent = t('blockGuideCopied');
  });
  blockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const block = written();
    if (block === null) return;
    const next = editingBlock === null ? [...blocks, block] : blocks.map((old, i) => (i === editingBlock ? block : old));
    if (codeSize(next) > MAX_CODE) {
      $('block-error').textContent = t('blockTooLong', String(codeSize(next) - MAX_CODE));
      $('block-error').hidden = false;
      return;
    }
    closeBlock();
    void changeBlocks(next);
  });
  /** The ones that come to try. They are only offered: nothing runs until the person switches it on. */
  const examples = ([['exampleBike', bike], ['exampleWater', water], ['exampleFocus', focus]] as const).flatMap(([key, text]) => {
    const { code, header } = readBlock(text);
    const block = cleanBlock({ ...header, code, name: t(key) });
    return block === null ? [] : [block];
  });
  function fillBlocks(): void {
    $('block-list').replaceChildren(
      ...blocks.map((block, index) => {
        const name = block.name === '' ? t('blockUnnamed') : block.name;
        const row = document.createElement('div');
        row.className = 'block-row';
        const toggle = document.createElement('label');
        toggle.className = 'switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.setAttribute('role', 'switch');
        input.setAttribute('aria-label', name);
        input.checked = block.on;
        input.addEventListener('change', () => void changeBlocks(blocks.map((b, i) => (i === index ? { ...b, on: input.checked } : b))));
        const track = document.createElement('span');
        track.className = 'track';
        toggle.append(input, track);
        const text = document.createElement('span');
        text.className = 'block-name';
        text.textContent = text.title = name;
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'text-button';
        edit.textContent = t('blockEdit');
        edit.addEventListener('click', () => openBlock(index));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'text-button';
        remove.textContent = t('groupRemove');
        remove.addEventListener('blur', () => (remove.textContent = t('groupRemove')));
        remove.addEventListener('click', () => {
          // The code may be nowhere else: the first click asks and the second one does it.
          if (remove.textContent !== t('groupRemoveSure')) return void (remove.textContent = t('groupRemoveSure'));
          closeBlock();
          void changeBlocks(blocks.filter((_, i) => i !== index));
        });
        row.append(text, edit, remove, toggle);
        return row;
      }),
      // An example is one more of the list, switched off; switched on, it becomes a block of the person.
      ...examples
        .filter((example) => blocks.length < MAX_BLOCKS && !blocks.some(({ code }) => code === example.code))
        .map((example) => {
          const row = document.createElement('label');
          row.className = 'block-row';
          row.dataset.example = '';
          const text = document.createElement('span');
          text.className = 'block-name';
          text.textContent = example.name;
          const tag = document.createElement('span');
          tag.className = 'hint';
          tag.textContent = t('blockExample');
          const toggle = document.createElement('span');
          toggle.className = 'switch';
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.setAttribute('role', 'switch');
          input.setAttribute('aria-label', `${example.name} (${t('blockExample')})`);
          input.addEventListener('change', () => {
            if (codeSize([...blocks, example]) <= MAX_CODE) return void changeBlocks([...blocks, example]);
            input.checked = false;
            $('block-status').textContent = t('blockTooLong', String(codeSize([...blocks, example]) - MAX_CODE));
          });
          const track = document.createElement('span');
          track.className = 'track';
          toggle.append(input, track);
          row.append(text, tag, toggle);
          return row;
        }),
    );
    $('block-add').hidden = blocks.length >= MAX_BLOCKS;
  }

  // ── Customising ───────────────────────────────────────────────────────────
  const customize = $<HTMLButtonElement>('customize');
  customize.title = t('customize');
  customize.setAttribute('aria-label', t('customize'));
  customize.addEventListener('click', () => {
    const open = $('panel').hidden;
    $('panel').hidden = !open;
    customize.setAttribute('aria-expanded', String(open));
  });
  for (const [id, key] of [['panel-title', 'customize'], ['show-title', 'showTitle'], ['name-label', 'nameLabel'], ['name-note', 'nameNote'], ['weather-title', 'partWeather'], ['unit-label', 'unitLabel'], ['background-title', 'backgroundTitle'], ['background-label', 'backgroundLabel'], ['groups-title', 'groupsTitle'], ['group-add', 'groupAdd'], ['groups-note', 'groupsNote'], ['icons-title', 'iconsTitle'], ['iconSize-label', 'iconSizeLabel'], ['logoSize-label', 'logoSizeLabel'], ['gap-label', 'gapLabel'], ['text-title', 'textTitle'], ['styles-note', 'stylesNote'], ['tabIcon-title', 'tabIconTitle'], ['tabIcon-file', 'chooseImage'], ['avatar-title', 'avatarTitle'], ['avatar-file', 'chooseImage'], ['avatar-note', 'avatarNote'], ['avatar-reset', 'avatarReset'], ['tabIcon-reset', 'tabIconReset'], ['tabIcon-note', 'tabIconNote'], ['textColor-label', 'textColorLabel'], ['shadow-label', 'shadowLabel'], ['shadowColor-label', 'shadowColorLabel'], ['sync-title', 'syncTitle'], ['sync-label', 'syncLabel'], ['sync-note', 'syncNote'], ['json-note', 'jsonNote'], ['copy', 'copy'], ['paste', 'paste'], ['export', 'exportFile'], ['import', 'importFile'], ['city-save', 'save'], ['weather-note', 'weatherNote'], ['background-note', 'backgroundNote'], ['photoFrom-label', 'photoFrom']] as const) {
    $(id).textContent = t(key);
  }
  const PART_LABEL: Record<(typeof PARTS)[number], string> = { greeting: 'partGreeting', clock: 'partClock', date: 'partDate', weather: 'partWeather', links: 'partLinks', account: 'partAccount' };
  for (const part of PARTS) {
    $(`show-${part}-label`).textContent = t(PART_LABEL[part]);
    const input = $<HTMLInputElement>(`show-${part}`);
    input.addEventListener('change', () => void change({ ...config, show: { ...config.show, [part]: input.checked } }));
  }
  const account = $('account-button');
  const accountMenu = $('account-menu');
  account.title = t('accountTitle');
  account.setAttribute('aria-label', t('accountTitle'));
  accountMenu.append(
    ...ACCOUNT_LINKS.map(({ key, url }) => {
      const link = document.createElement('a');
      [link.href, link.textContent] = [url, t(key)];
      return link;
    }),
  );
  for (const [id, key] of [['google-title', 'accountTitle'], ['google-connect-label', 'googleConnect'], ['fold-account', 'foldAccount'], ['fold-links', 'partLinks'], ['fold-scene', 'foldScene'], ['fold-more', 'foldMore'], ['opens-linked-label', 'opensLinked'], ['google-leave', 'googleLeave'], ['menu-switch', 'accountSwitch'], ['google-note', 'googleNote'], ['opens-label', 'opensLabel'], ['opens-note', 'opensNote']] as const) $(id).textContent = t(key);
  const opens = $<HTMLInputElement>('opens');
  const byLinked = $<HTMLInputElement>('opens-linked');
  function showGoogle(): void {
    const { profile } = google;
    const offered = GOOGLE_CLIENT_ID !== '' && profile === null;
    $('google-connect').hidden = $('google-note').hidden = !offered;
    $('google-linked').hidden = $('menu-who').hidden = profile === null;
    $('menu-switch').hidden = profile === null || GOOGLE_CLIENT_ID === '';
    for (const link of accountMenu.querySelectorAll('a')) link.href = forAccount(link.href.replace(/[?&]authuser=[^&#]*/, ''), google);
    $('google-name').textContent = profile?.name ?? '';
    $('google-email').textContent = $('menu-who').textContent = profile?.email ?? '';
    $('linked-field').hidden = profile === null;
    byLinked.checked = $('number-field').hidden = google.opens === 'linked';
    show(opens, /^\d$/.test(google.opens) ? google.opens : '');
    $<HTMLAnchorElement>('gmail').href = forAccount(MAIL, google);
  }
  /** Everything on the page that depends on the account. */
  function applyGoogle(): void {
    showGoogle();
    showAvatar();
    tick();
    draw();
    show(nameField, nameNow());
  }
  async function changeGoogle(next: Account): Promise<void> {
    google = await setAccount(next);
    applyGoogle();
  }
  async function connect(): Promise<void> {
    $('google-error').textContent = '';
    const nonce = crypto.randomUUID();
    let answer: string | undefined;
    try {
      answer = await browser.identity.launchWebAuthFlow({ url: signInUrl(GOOGLE_CLIENT_ID, browser.identity.getRedirectURL(), nonce), interactive: true });
    } catch {
      return; // the window was closed: nothing changes
    }
    const profile = profileFrom(answer ?? '', GOOGLE_CLIENT_ID, nonce, Date.now());
    if (profile === null) {
      // The reason is read in the settings, also when it was asked from the menu.
      if ($('panel').hidden) customize.click();
      ($('fold-account').parentElement as HTMLDetailsElement).open = true;
      $('google-error').textContent = t('googleFailed');
      return;
    }
    // The shortcuts follow the account just connected, unless a number was chosen before.
    await changeGoogle({ profile, opens: google.opens === 'auto' ? 'linked' : google.opens });
  }
  $('google-connect').addEventListener('click', () => void connect());
  // Another account takes the place of the connected one, once Google confirms it.
  $('menu-switch').addEventListener('click', () => {
    openAccount(false);
    void connect();
  });
  $('google-leave').addEventListener('click', () => void changeGoogle({ ...google, profile: null }));
  // Empty leaves it to Google; anything that is not a number from 0 to 9 goes back to what it was.
  opens.addEventListener('change', () => {
    const chosen = opens.value === '' && !opens.validity.badInput ? 'auto' : OPENS.find((one) => one === opens.value);
    if (chosen === undefined) opens.value = /^\d$/.test(google.opens) ? google.opens : '';
    else void changeGoogle({ ...google, opens: chosen });
  });
  byLinked.addEventListener('change', () => void changeGoogle({ ...google, opens: byLinked.checked ? 'linked' : 'auto' }));
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(ACCOUNT_KEY in changes)) return;
    void getAccount().then((next) => {
      if (stable(next) === stable(google)) return;
      google = next;
      applyGoogle();
    });
  });
  const openAccount = (open: boolean): void => {
    accountMenu.hidden = !open;
    account.setAttribute('aria-expanded', String(open));
  };
  account.addEventListener('click', () => openAccount(accountMenu.hidden !== false));
  document.addEventListener('click', (event) => {
    if (!$('account').contains(event.target as Node)) openAccount(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || accountMenu.hidden) return;
    openAccount(false);
    account.focus();
  });
  $('version').textContent = `Frii Tools ${browser.runtime.getManifest().version}`;
  const PHOTO_LABEL: Record<PhotoFrom, string> = { picsum: 'photoPicsum', commons: 'photoCommons', earth: 'photoEarth', space: 'photoSpace' };
  const photoFrom = $<HTMLSelectElement>('photoFrom');
  photoFrom.append(...PHOTO_SOURCES.map((source) => new Option(t(PHOTO_LABEL[source]), source)));
  photoFrom.addEventListener('change', () => void change({ ...config, photoFrom: cleanPhotoFrom(photoFrom.value) }));
  const nameField = $<HTMLInputElement>('name');
  nameField.addEventListener('change', () => void change({ ...config, name: nameField.value }));

  for (const key of ['iconSize', 'logoSize', 'gap'] as const) {
    const input = $<HTMLInputElement>(key);
    [input.min, input.max] = [String(SIZES[key][0]), String(SIZES[key][1])];
    input.addEventListener('input', () => look({ ...config, [key]: Number(input.value) }));
    input.addEventListener('change', () => void change({ ...config, [key]: Number(input.value) }));
  }
  for (const key of ['textColor', 'shadowColor'] as const) {
    const input = $<HTMLInputElement>(key);
    input.addEventListener('input', () => look({ ...config, [key]: input.value }));
    input.addEventListener('change', () => void change({ ...config, [key]: input.value }).then(fill));
    // The same colour by its code, to copy it from somewhere else.
    const code = $<HTMLInputElement>(`${key}-code`);
    code.addEventListener('change', () => {
      // An empty text colour follows the background again.
      if (code.value.trim() === '' && key === 'textColor') return void change({ ...config, textColor: '' }).then(fill);
      const hex = `#${code.value.trim().replace(/^#/, '')}`;
      void change(/^#[0-9a-f]{6}$/i.test(hex) ? { ...config, [key]: hex } : config).then(fill);
    });
  }
  $<HTMLInputElement>('textColor-code').placeholder = t('automatic');
  // The pictures the person may set: an address, an emoji or a file.
  const PICTURES = { tabIcon: 'tabIconTitle', avatar: 'avatarTitle' } as const;
  for (const key of ['tabIcon', 'avatar'] as const) {
    const field = $<HTMLInputElement>(key);
    const file = $<HTMLInputElement>(`${key}-input`);
    field.placeholder = t('linkIconPlaceholder');
    field.setAttribute('aria-label', t(PICTURES[key]));
    const take = async (value: string, asked = value): Promise<void> => {
      const icon = cleanIcon(value);
      const wrong = icon === '' && asked.trim() !== '';
      $(`${key}-error`).textContent = wrong ? t('iconInvalid') : '';
      if (wrong) return;
      await change({ ...config, [key]: icon });
      fill();
    };
    field.addEventListener('change', () => void take(field.value));
    $(`${key}-file`).addEventListener('click', () => file.click());
    file.addEventListener('change', async () => void take(await shrink(file), 'file'));
    $(`${key}-reset`).addEventListener('click', () => void take(''));
  }
  /** The looks ready to pick, each one written in its own colours. */
  function fillStyles(): void {
    $('styles').hidden = $('styles-note').hidden = config.styles.length === 0;
    $('styles').replaceChildren(
      ...config.styles.map((style) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'style';
        button.textContent = style.name;
        button.dataset.shadow = style.shadow;
        button.style.setProperty('--ink', style.textColor === '' ? '#ffffff' : style.textColor);
        button.style.setProperty('--shadow', style.shadowColor);
        button.setAttribute('aria-pressed', String(wears(config, style)));
        button.addEventListener('click', () => void change({ ...config, textColor: style.textColor, shadow: style.shadow, shadowColor: style.shadowColor }).then(fill));
        return button;
      }),
    );
  }
  const syncSwitch = $<HTMLInputElement>('sync');
  syncSwitch.checked = await getSync();
  syncSwitch.addEventListener('change', () => void setSync(syncSwitch.checked));

  const city = $<HTMLInputElement>('city');
  city.placeholder = t('cityPlaceholder');
  city.setAttribute('aria-label', t('cityPlaceholder'));
  $('city-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (city.value.trim() === '') {
      $('city-status').textContent = '';
      return change({ ...config, place: null });
    }
    $('city-status').textContent = t('citySearching');
    let place = null;
    try {
      // The city typed goes to Open-Meteo, which answers with its coordinates.
      place = parsePlace(await (await fetch(geocodeUrl(city.value, lang))).json());
    } catch {
      place = null;
    }
    $('city-status').textContent = place === null ? t('cityNotFound') : '';
    if (place !== null) await change({ ...config, place });
    fill();
  });

  // A field being written is left alone until the person finishes with it.
  $('panel').addEventListener('input', ({ target }) => ((target as HTMLElement).dataset.writing = ''), true);
  for (const done of ['change', 'focusout']) $('panel').addEventListener(done, ({ target }) => delete (target as HTMLElement).dataset.writing, true);
  const show = (input: HTMLInputElement, value: string): void => {
    if (input.dataset.writing === undefined) input.value = value;
  };
  function fill(): void {
    showGoogle();
    for (const part of PARTS) $<HTMLInputElement>(`show-${part}`).checked = config.show[part];
    show(nameField, nameNow());
    show(city, placeNow()?.name ?? '');
    for (const key of ['iconSize', 'logoSize', 'gap'] as const) $<HTMLInputElement>(key).value = String(config[key]);
    // A colour input cannot be empty: on automatic it shows the colour in use.
    $<HTMLInputElement>('textColor').value = config.textColor === '' ? (config.background === 'daily' ? '#ffffff' : '#0c2a33') : config.textColor;
    $<HTMLInputElement>('shadowColor').value = config.shadowColor;
    for (const key of ['textColor', 'shadowColor'] as const) show($<HTMLInputElement>(`${key}-code`), config[key]);
    for (const key of ['tabIcon', 'avatar'] as const) {
      show($<HTMLInputElement>(key), config[key]);
      $(`${key}-reset`).hidden = config[key] === '';
    }
    fillStyles();
    $('shadowColor-field').hidden = config.shadow === 'none';
    const SHADOW_LABEL: Record<Shadow, string> = { none: 'shadowNone', soft: 'shadowSoft', strong: 'shadowStrong' };
    $('shadow').replaceChildren(segmented<Shadow>(SHADOWS.map((value) => ({ value, label: t(SHADOW_LABEL[value]) })), config.shadow, (shadow) => void change({ ...config, shadow }).then(fill)));
    fillGroups();
    fillBlocks();
    $('unit').replaceChildren(
      segmented<Unit>([{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }], config.unit, (unit) => {
        void change({ ...config, unit }).then(fill);
      }),
    );
    $('background').replaceChildren(
      segmented<Background>([{ value: 'none', label: t('backgroundNone') }, { value: 'daily', label: t('backgroundDaily') }], config.background, (background) => {
        void change({ ...config, background }).then(fill);
      }),
    );
    $('photoFrom-field').hidden = $('background-note').hidden = config.background === 'none';
    photoFrom.value = config.photoFrom;
  }

  // ── Everything as text ────────────────────────────────────────────────────
  // One JSON with the whole page: edited in place, copied, pasted, or kept in a file.
  const json = $<HTMLTextAreaElement>('json');
  json.setAttribute('aria-label', t('jsonLabel'));
  const asText = (): string => JSON.stringify(exportData(config, groups, blocks), null, 2);
  const say = (text: string, bad = false): void => {
    $('file-status').textContent = text;
    $('file-status').dataset.kind = bad ? 'bad' : '';
  };
  /** Shows the settings as they are, unless the person is writing. */
  function fillJson(): void {
    if (document.activeElement !== json) json.value = asText();
  }
  async function take(brought: Brought): Promise<void> {
    closeForm();
    if (brought.config !== null) config = await setConfig(brought.config);
    if (brought.groups !== null) await changeGroups(brought.groups);
    else if (brought.links !== null) await changeGroups(withLinks(groups, active, brought.links));
    if (brought.blocks !== undefined) {
      closeBlock();
      await changeBlocks(brought.blocks);
    }
    apply();
    fill();
    fillJson();
  }
  let writing: ReturnType<typeof setTimeout> | undefined;
  async function applyText(): Promise<void> {
    clearTimeout(writing);
    const brought = importData(json.value);
    if (brought === null) {
      const line = brokenLine(json.value);
      return say(line === 0 ? t('jsonNotFrii') : t('jsonBroken', String(line)), true);
    }
    await take(brought);
    say(brought.dropped === 0 ? t('jsonSaved') : t('jsonDropped', String(brought.dropped)), brought.dropped !== 0);
  }
  json.addEventListener('input', () => {
    clearTimeout(writing);
    writing = setTimeout(() => void applyText(), 700);
  });
  // Leaving the text applies what was still waiting, and tidies it up when it was understood.
  json.addEventListener('blur', () => {
    if (json.value !== asText()) void applyText();
  });

  const openTab = (tab: 'settings' | 'json'): void => {
    $('panel').dataset.tab = tab;
    $('tab-settings').hidden = tab !== 'settings';
    $('tab-json').hidden = tab !== 'json';
    if (tab === 'json') {
      say('');
      json.value = asText();
    }
  };
  $('panel-tabs').append(segmented([{ value: 'settings', label: t('tabSettings') }, { value: 'json', label: t('tabJson') }], 'settings', openTab));

  $('copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(json.value);
    say(t('copied'));
  });
  $('paste').addEventListener('click', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // Not allowed to read the clipboard: the keyboard still can.
    }
    if (text === '') {
      json.focus();
      json.select();
      return say(t('pasteHere'));
    }
    json.value = text;
    await applyText();
  });
  $('export').addEventListener('click', () => {
    const file = new Blob([asText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'frii-tools-new-tab.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  const fileInput = $<HTMLInputElement>('import-file');
  $('import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file === undefined) return;
    const brought = file.size > 1_000_000 ? null : importData(await file.text());
    if (brought === null) return say(t('importFailed'), true);
    await take(brought);
    say(t('importDone', String((brought.groups === null ? brought.links : allLinks(brought.groups))?.length ?? 0)));
  });

  // A change from another tab or another computer shows here at once.
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(CONFIG_KEY in changes || GROUPS_KEY in changes || BLOCKS_KEY in changes)) return;
    void (async () => {
      const [nextConfig, nextGroups, nextBlocks] = [await getConfig(), await getGroups(usualGroups()), await getBlocks()];
      if (saving > 0 || stable([nextConfig, nextGroups, nextBlocks]) === stable([config, groups, blocks])) return;
      // A block half written here is not lost to a change from elsewhere, unless the list itself moved.
      if (stable(nextBlocks) !== stable(blocks) && editingBlock !== null) closeBlock();
      blocks = nextBlocks;
      config = nextConfig;
      groups = nextGroups;
      active = Math.min(active, groups.length - 1);
      closeForm();
      draw();
      apply();
      fill();
      fillJson();
    })();
  });

  fill();
  draw();
  apply();
  void firstCity();
  setInterval(tick, 1000);
  document.body.dataset.ready = 'true';
}

void start();
