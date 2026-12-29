// The new tab page of Frii Tools: off until chosen. Pure functions for its greeting, its
// clock and the quick links the person saves; nothing here reads the network.

export const NEWTAB_KEY = 'newtab';
export const LINKS_KEY = 'links';
export const MAX_LINKS = 12;
/** Where a new tab goes while the page is off: the browser's own. */
export const BROWSER_NEWTAB = 'chrome://new-tab-page';

export interface Link {
  name: string;
  url: string;
}

/** The message key of the greeting for an hour of the day. */
export function greetingKey(hour: number): 'greetMorning' | 'greetAfternoon' | 'greetEvening' {
  if (hour >= 5 && hour < 12) return 'greetMorning';
  return hour >= 12 && hour < 19 ? 'greetAfternoon' : 'greetEvening';
}

/** The time as the person's language writes it, without seconds. */
export function clockText(date: Date, lang: string): string {
  return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(date);
}

/** The date in words: "jueves, 24 de diciembre". */
export function dateText(date: Date, lang: string): string {
  return new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}

/** A link from what the person typed, or null when the address is not a web page. */
export function linkFrom(name: string, address: string): Link | null {
  const typed = address.trim();
  if (typed === '') return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname.includes('.')) return null;
  const label = name.trim().slice(0, 40);
  return { name: label === '' ? url.hostname.replace(/^www\./, '') : label, url: url.href };
}

/** Keeps only well-formed links to web pages, up to the limit. Stored data is not trusted blindly. */
export function cleanLinks(value: unknown): Link[] {
  if (!Array.isArray(value)) return [];
  const out: Link[] = [];
  for (const item of value) {
    const raw = item as { name?: unknown; url?: unknown } | null;
    if (typeof raw?.name !== 'string' || typeof raw.url !== 'string') continue;
    const link = linkFrom(raw.name, raw.url);
    if (link !== null && out.length < MAX_LINKS) out.push(link);
  }
  return out;
}

export const addLink = (links: Link[], link: Link): Link[] => cleanLinks([...links, link]);
export const removeLink = (links: Link[], index: number): Link[] => links.filter((_, i) => i !== index);

// ── What the person chooses ─────────────────────────────────────────────────
export const CONFIG_KEY = 'newtabConfig';
export const PARTS = ['greeting', 'clock', 'date', 'weather', 'links'] as const;
export type Part = (typeof PARTS)[number];
export type Unit = 'c' | 'f';
export type Background = 'none' | 'daily';

export interface Place {
  name: string;
  lat: number;
  lon: number;
}
export interface Config {
  /** Which parts of the page show. */
  show: Record<Part, boolean>;
  /** Said after the greeting; empty for none. */
  name: string;
  unit: Unit;
  /** Where the weather is for: null when the person removed it, absent until a first city is found. */
  place?: Place | null;
  background: Background;
}

export const DEFAULT_CONFIG: Config = {
  show: { greeting: true, clock: true, date: true, weather: true, links: true },
  name: '',
  unit: 'c',
  background: 'daily',
};

const inRange = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** A place with a name and coordinates that exist, or null. */
export function cleanPlace(value: unknown): Place | null {
  const raw = value as { name?: unknown; lat?: unknown; lon?: unknown } | null;
  if (typeof raw?.name !== 'string' || raw.name.trim() === '' || !inRange(raw.lat, -90, 90) || !inRange(raw.lon, -180, 180)) return null;
  return { name: raw.name.trim().slice(0, 60), lat: raw.lat, lon: raw.lon };
}

/** The stored choices, with the usual value wherever one is missing or wrong. */
export function cleanConfig(value: unknown): Config {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Config, unknown>>;
  const shown = (typeof raw.show === 'object' && raw.show !== null ? raw.show : {}) as Record<string, unknown>;
  const show = { ...DEFAULT_CONFIG.show };
  for (const part of PARTS) if (typeof shown[part] === 'boolean') show[part] = shown[part];
  const place = cleanPlace(raw.place);
  return {
    show,
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 30) : '',
    unit: raw.unit === 'f' ? 'f' : 'c',
    ...(raw.place === null || place !== null ? { place } : {}),
    background: raw.background === 'none' ? 'none' : 'daily',
  };
}

/** "Buenos días" or "Buenos días, Ana". */
export const greetingText = (greeting: string, name: string): string => (name === '' ? greeting : `${greeting}, ${name}`);

// ── A file to keep or move the page ─────────────────────────────────────────
export interface Saved {
  frii: 'newtab';
  version: 1;
  config: Config;
  links: Link[];
}

export const exportData = (config: Config, links: Link[]): Saved => ({ frii: 'newtab', version: 1, config: cleanConfig(config), links: cleanLinks(links) });

/** The shortcuts inside a file exported by Bonjourr: its entries named "links…", in their order. */
export function bonjourrLinks(data: Record<string, unknown>): Link[] {
  const found: { order: number; name: string; url: string }[] = [];
  for (const [key, value] of Object.entries(data)) {
    const raw = value as { title?: unknown; url?: unknown; order?: unknown; folder?: unknown } | null;
    if (!key.startsWith('links') || typeof raw?.url !== 'string' || raw.folder === true) continue;
    found.push({ order: typeof raw.order === 'number' ? raw.order : found.length, name: typeof raw.title === 'string' ? raw.title : '', url: raw.url });
  }
  return cleanLinks(found.sort((a, b) => a.order - b.order));
}

/**
 * What a file brings: a file of this page brings choices and shortcuts; one from Bonjourr,
 * its shortcuts only. Null when the text is neither.
 */
export function importData(text: string): { config: Config | null; links: Link[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  if (raw.frii === 'newtab') return { config: cleanConfig(raw.config), links: cleanLinks(raw.links) };
  const links = bonjourrLinks(raw);
  return links.length === 0 ? null : { config: null, links };
}

// ── Weather, from Open-Meteo: for the city of the time zone until another is chosen ──
export const WEATHER_KEY = 'weatherCache';
export const WEATHER_MAX_AGE = 30 * 60 * 1000;

export const geocodeUrl = (city: string, lang: string, count = 1): string =>
  `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=${count}&language=${lang}&format=json`;

export const forecastUrl = (place: Place, unit: Unit): string =>
  `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code&temperature_unit=${unit === 'f' ? 'fahrenheit' : 'celsius'}`;

/** The first place the search answered with, or null. */
export function parsePlace(answer: unknown): Place | null {
  const first = (answer as { results?: unknown[] } | null)?.results?.[0] as { name?: unknown; latitude?: unknown; longitude?: unknown } | undefined;
  return cleanPlace({ name: first?.name, lat: first?.latitude, lon: first?.longitude });
}

// A first city without asking for the location: the one that names the computer's time zone.
/** Zones that browsers still report under the old name of their city. */
const RENAMED: Record<string, string> = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Katmandu: 'Kathmandu', Rangoon: 'Yangon', Kiev: 'Kyiv' };
/** "America/Argentina/Buenos_Aires" -> "Buenos Aires"; '' for a zone that names no city, like UTC. */
export function zoneCity(zone: string): string {
  if (!zone.includes('/') || zone.startsWith('Etc/')) return '';
  const city = zone.slice(zone.lastIndexOf('/') + 1).replaceAll('_', ' ');
  return RENAMED[city] ?? city;
}
/** One name for a zone that has several, as this browser writes it. */
function sameZoneName(zone: string): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return zone;
  }
}
/** The first place of the answer inside that time zone: a namesake in another country does not count. */
export function placeInZone(answer: unknown, zone: string): Place | null {
  const results = (answer as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return null;
  const home = sameZoneName(zone);
  const match = results.find((r: { timezone?: unknown } | null) => typeof r?.timezone === 'string' && sameZoneName(r.timezone) === home);
  return match === undefined ? null : parsePlace({ results: [match] });
}

export interface Weather {
  temp: number;
  code: number;
}
export function parseWeather(answer: unknown): Weather | null {
  const current = (answer as { current?: { temperature_2m?: unknown; weather_code?: unknown } } | null)?.current;
  if (!inRange(current?.temperature_2m, -150, 150) || !inRange(current?.weather_code, 0, 99)) return null;
  return { temp: current.temperature_2m, code: current.weather_code };
}

export type Sky = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
/** The kind of sky a WMO weather code stands for. */
export function skyFor(code: number): Sky {
  if (code <= 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}
const CLOUD = 'M7 14a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 5.5a4.25 4.25 0 0 1-.5 8.5H7z';
/** Each sky as a line drawing in a 24 by 24 box: emoji look different, or do not show, from one system to another. */
export const SKY_PATH: Record<Sky, string> = {
  clear: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  cloudy: 'M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z',
  fog: `${CLOUD}M5 18h14M8 21.5h8`,
  rain: `${CLOUD}M8 18l-1 3M12 18l-1 3M16 18l-1 3`,
  snow: `${CLOUD}M8 18.5h.01M12 21h.01M16 18.5h.01`,
  storm: `${CLOUD}M13 16l-3 4h4l-2 3`,
};

/** "24° · Bogotá" */
export const weatherText = (weather: Weather, place: Place): string => `${Math.round(weather.temp)}° · ${place.name}`;

// ── The logo of a shortcut's site ───────────────────────────────────────────
/** The address inside the extension that gives a site's logo from the browser's own store. Nothing is asked of the network. */
export const siteIconPath = (pageUrl: string, size: number): string => `/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=${size}`;
/**
 * Where to look for a shortcut's logo in the browser's store, which keeps it by exact address:
 * the address itself, the same with or without its last slash, and the start of the site.
 */
export function iconPages(pageUrl: string): string[] {
  let url: URL;
  try {
    url = new URL(pageUrl);
  } catch {
    return [];
  }
  const bare = `${url.origin}${url.pathname}`;
  const other = bare.endsWith('/') ? bare.slice(0, -1) : `${bare}/`;
  return [...new Set([pageUrl, bare, other, `${url.origin}/`])].filter((page) => page !== url.origin);
}

// When the browser has no logo for a site, the site itself is asked for it once, and the
// answer is kept so it is not asked again.
export const ICONS_KEY = 'linkIcons';
export const MAX_ICON_BYTES = 60_000;
/** The start of a link's site, the key its kept logo goes under; '' for no site. */
export function siteOf(pageUrl: string): string {
  try {
    return new URL(pageUrl).origin;
  } catch {
    return '';
  }
}
export const siteIconUrl = (site: string): string => `${site}/favicon.ico`;
/** site -> picture as a data address, or '' for a site that gave none. */
export type Icons = Record<string, string>;
/** Keeps only the pictures of sites that still have a shortcut, and only pictures. */
export function cleanIcons(value: unknown, links: Link[]): Icons {
  const out: Icons = {};
  if (typeof value !== 'object' || value === null) return out;
  const sites = new Set(links.map((link) => siteOf(link.url)));
  for (const [site, icon] of Object.entries(value)) {
    if (!sites.has(site) || typeof icon !== 'string' || icon.length > MAX_ICON_BYTES * 2) continue;
    if (icon === '' || /^data:image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(icon)) out[site] = icon;
  }
  return out;
}
/** An address no one visits: its logo is the browser's stand-in for "unknown". */
export const UNKNOWN_SITE = 'https://unknown.invalid/';

export interface WeatherCache extends Weather {
  at: number;
  /** What the reading is for: place and unit. */
  key: string;
}
export const weatherKeyFor = (place: Place, unit: Unit): string => `${place.lat},${place.lon},${unit}`;

/** The kept reading when it is recent and for the same place and unit; null otherwise. */
export function freshWeather(cache: unknown, place: Place, unit: Unit, now: number): Weather | null {
  const raw = cache as Partial<WeatherCache> | null;
  if (raw?.key !== weatherKeyFor(place, unit) || !inRange(raw.at, now - WEATHER_MAX_AGE, now)) return null;
  return parseWeather({ current: { temperature_2m: raw.temp, weather_code: raw.code } });
}

// ── Background: one photo a day, from Picsum, unless switched off ───────────
/** The same photo all day: the day is the seed. */
export function photoUrl(date: Date): string {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `https://picsum.photos/seed/frii-${day}/1920/1080`;
}
