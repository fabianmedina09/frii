import { browser } from 'wxt/browser';
import { loadTranslator } from '../../../common/i18n';
import { segmented } from '../../../common/ui';
import {
  BROWSER_NEWTAB, ICONS_KEY, MAX_ICON_BYTES, MAX_LINKS, PARTS, SKY_PATH, UNKNOWN_SITE, WEATHER_KEY, addLink, cleanIcons, clockText, dateText, exportData, forecastUrl, freshWeather, geocodeUrl,
  greetingKey, greetingText, iconPages, importData, linkFrom, parsePlace, placeInZone, parseWeather, photoUrl, removeLink, siteIconPath, siteIconUrl, siteOf, skyFor, weatherKeyFor, weatherText, zoneCity,
  type Background, type Config, type Link, type Unit,
} from '../../lib/newtab';
import { getConfig, getLinks, getNewTab, setConfig, setLinks } from '../../lib/settings';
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
  let links = await getLinks();

  // ── What shows ────────────────────────────────────────────────────────────
  const tick = (): void => {
    const now = new Date();
    $('greeting').textContent = greetingText(t(greetingKey(now.getHours())), config.name);
    $('clock').textContent = clockText(now, lang);
    $('date').textContent = dateText(now, lang);
  };

  async function showWeather(): Promise<void> {
    const place = config.place ?? null;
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

  function apply(): void {
    for (const part of PARTS) if (part !== 'weather') $(part).hidden = !config.show[part];
    if (!config.show.links) $('link-form').hidden = true;
    const photo = config.background === 'daily';
    document.body.dataset.photo = String(photo);
    document.body.style.backgroundImage = photo ? `url("${photoUrl(new Date())}")` : '';
    tick();
    void showWeather();
  }
  async function change(next: Config): Promise<void> {
    config = await setConfig(next);
    apply();
  }

  /** The first city, from the computer's time zone; asked once, and never over a choice of the person. */
  async function firstCity(): Promise<void> {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const named = zoneCity(zone);
    if (config.place !== undefined || !config.show.weather || named === '') return;
    let place;
    try {
      const response = await fetch(geocodeUrl(named, lang, 10));
      if (!response.ok) return;
      place = placeInZone(await response.json(), zone);
    } catch {
      return; // offline: the next new tab tries again
    }
    if (config.place !== undefined) return;
    await change({ ...config, place });
    if (city.value === '') city.value = place?.name ?? '';
  }

  // ── Shortcuts ─────────────────────────────────────────────────────────────
  const form = $<HTMLFormElement>('link-form');
  const nameInput = $<HTMLInputElement>('link-name');
  const urlInput = $<HTMLInputElement>('link-url');
  $('link-name-label').textContent = t('linkName');
  $('link-url-label').textContent = t('linkUrl');
  $('link-save').textContent = t('save');
  $('link-cancel').textContent = t('cancel');
  $('link-error').textContent = t('linkInvalid');

  // The logo of each site comes from the browser's own store of the sites it has shown. For a
  // site it does not know it hands out a stand-in, the same for all: then the initial stays.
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
  let icons = cleanIcons((await browser.storage.local.get(ICONS_KEY))[ICONS_KEY], links);
  async function fromSite(site: string): Promise<string> {
    try {
      // A site cannot keep the page waiting or hand it more than a logo: the answer has a time
      // limit, and the reading stops as soon as it is larger than a logo may be.
      const response = await fetch(siteIconUrl(site), { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const type = (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      if (!response.ok || !type.startsWith('image/') || Number(response.headers.get('content-length') ?? 0) > MAX_ICON_BYTES || response.body === null) return '';
      const reader = response.body.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let total = 0;
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        total += part.value.byteLength;
        if (total > MAX_ICON_BYTES) {
          await reader.cancel();
          return '';
        }
        chunks.push(new Uint8Array(part.value));
      }
      if (total === 0) return '';
      const blob = new Blob(chunks, { type });
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  }
  async function siteLogo(into: HTMLElement, pageUrl: string): Promise<void> {
    const standIn = await unknown;
    if (standIn === null) return;
    for (const page of iconPages(pageUrl)) {
      const img = await load(iconUrl(page));
      if (img === null || pixels(img) === standIn) continue;
      img.alt = '';
      into.dataset.site = '';
      into.style.background = '';
      into.replaceChildren(img);
      return;
    }
    // The browser has none: the site itself is asked once, and what it answers is kept.
    const site = siteOf(pageUrl);
    if (site === '') return;
    let kept = icons[site];
    if (kept === undefined) {
      kept = await fromSite(site);
      icons = cleanIcons({ ...icons, [site]: kept }, links);
      await browser.storage.local.set({ [ICONS_KEY]: icons });
    }
    const img = kept === '' ? null : await load(kept);
    if (img === null) return;
    img.alt = '';
    into.dataset.site = '';
    into.style.background = '';
    into.replaceChildren(img);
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
  function item(link: Link, index: number): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'link';
    const a = document.createElement('a');
    a.href = link.url;
    a.title = link.url;
    const initial = tile([...link.name][0]?.toUpperCase() ?? '');
    initial.style.background = `hsl(${tileHue(link.name)} 55% 42%)`;
    void siteLogo(initial, link.url);
    a.append(initial, label(link.name));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '×';
    remove.title = t('removeLink', link.name);
    remove.setAttribute('aria-label', t('removeLink', link.name));
    remove.addEventListener('click', async () => {
      links = await setLinks(removeLink(links, index));
      draw();
    });
    wrap.append(a, remove);
    return wrap;
  }
  function closeForm(): void {
    form.hidden = true;
    form.reset();
    $('link-error').hidden = true;
  }
  function draw(): void {
    const nodes = links.map(item);
    if (links.length < MAX_LINKS) {
      const add = document.createElement('button');
      add.type = 'button';
      add.id = 'add-link';
      add.className = 'add';
      add.append(tile('+'), label(t('addLink')));
      add.addEventListener('click', () => {
        form.hidden = false;
        nameInput.focus();
      });
      nodes.push(add);
    }
    $('links').replaceChildren(...nodes);
  }
  $('link-cancel').addEventListener('click', closeForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const link = linkFrom(nameInput.value, urlInput.value);
    $('link-error').hidden = link !== null;
    if (link === null) return;
    links = await setLinks(addLink(links, link));
    closeForm();
    draw();
  });

  // ── Customising ───────────────────────────────────────────────────────────
  const customize = $<HTMLButtonElement>('customize');
  customize.title = t('customize');
  customize.setAttribute('aria-label', t('customize'));
  customize.addEventListener('click', () => {
    const open = $('panel').hidden;
    $('panel').hidden = !open;
    customize.setAttribute('aria-expanded', String(open));
  });
  for (const [id, key] of [['panel-title', 'customize'], ['show-title', 'showTitle'], ['name-label', 'nameLabel'], ['weather-title', 'partWeather'], ['unit-label', 'unitLabel'], ['background-title', 'backgroundTitle'], ['background-label', 'backgroundLabel'], ['file-title', 'fileTitle'], ['export', 'exportFile'], ['import', 'importFile'], ['city-save', 'save'], ['weather-note', 'weatherNote'], ['background-note', 'backgroundNote']] as const) {
    $(id).textContent = t(key);
  }
  const PART_LABEL: Record<(typeof PARTS)[number], string> = { greeting: 'partGreeting', clock: 'partClock', date: 'partDate', weather: 'partWeather', links: 'partLinks' };
  for (const part of PARTS) {
    $(`show-${part}-label`).textContent = t(PART_LABEL[part]);
    const input = $<HTMLInputElement>(`show-${part}`);
    input.addEventListener('change', () => void change({ ...config, show: { ...config.show, [part]: input.checked } }));
  }
  const nameField = $<HTMLInputElement>('name');
  nameField.addEventListener('change', () => void change({ ...config, name: nameField.value }));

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

  function fill(): void {
    for (const part of PARTS) $<HTMLInputElement>(`show-${part}`).checked = config.show[part];
    nameField.value = config.name;
    city.value = config.place?.name ?? '';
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
  }

  // A file with everything, to keep or to move; a file from Bonjourr brings its shortcuts.
  $('export').addEventListener('click', () => {
    const file = new Blob([JSON.stringify(exportData(config, links), null, 2)], { type: 'application/json' });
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
    if (brought === null) {
      $('file-status').textContent = t('importFailed');
      return;
    }
    links = await setLinks(brought.links);
    if (brought.config !== null) await change(brought.config);
    draw();
    fill();
    $('file-status').textContent = t('importDone', String(links.length));
  });

  fill();
  draw();
  apply();
  void firstCity();
  setInterval(tick, 1000);
  document.body.dataset.ready = 'true';
}

void start();
