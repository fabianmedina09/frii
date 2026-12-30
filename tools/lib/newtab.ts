// The new tab page of Frii Tools: off until chosen. Pure functions for its greeting, its
// clock and the quick links the person saves; nothing here reads the network.

import { cleanPhotoFrom, type PhotoFrom } from './photos';
import { cleanBlocks, type Block } from './blocks';

export const NEWTAB_KEY = 'newtab';
/** The single list of earlier versions; now each group has its own. */
export const LINKS_KEY = 'links';
export const GROUPS_KEY = 'groups';
export const ACTIVE_KEY = 'activeGroup';
/** What fits under the clock without the page having to scroll. */
export const MAX_LINKS = 20;
export const MAX_GROUPS = 6;
/** Where a new tab goes while the page is off: the browser's own. */
export const BROWSER_NEWTAB = 'chrome://new-tab-page';

export interface Link {
  name: string;
  url: string;
  /** The person's own logo: an https picture, a picture inside the text ("data:image/…") or an emoji. */
  icon?: string;
}
export interface Group {
  /** Empty for the first one until it is named. */
  name: string;
  links: Link[];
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

/** Room for a small picture written inside the settings, so they still fit in the shared copy. */
export const MAX_OWN_ICON = 12_000;
/** A logo the person chose, or '' when it is none of the kinds allowed. */
export function cleanIcon(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (/^data:image\/(png|svg\+xml|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(text)) return text.length <= MAX_OWN_ICON ? text : '';
  if (text.startsWith('https://')) return text.length <= 2000 && URL.canParse(text) ? new URL(text).href : '';
  return text !== '' && [...new Intl.Segmenter().segment(text)].length <= 2 ? text : '';
}

/** Keeps only well-formed links to web pages, up to the limit. Stored data is not trusted blindly. */
export function cleanLinks(value: unknown): Link[] {
  if (!Array.isArray(value)) return [];
  const out: Link[] = [];
  for (const item of value) {
    const raw = item as { name?: unknown; url?: unknown; icon?: unknown } | null;
    if (typeof raw?.name !== 'string' || typeof raw.url !== 'string') continue;
    const link = linkFrom(raw.name, raw.url);
    const icon = cleanIcon(raw.icon);
    if (link !== null && out.length < MAX_LINKS) out.push(icon === '' ? link : { ...link, icon });
  }
  return out;
}

// ── Groups of shortcuts ─────────────────────────────────────────────────────
/** Well-formed groups, up to the limit; there is always at least one. */
export function cleanGroups(value: unknown): Group[] {
  const out: Group[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const raw = item as { name?: unknown; links?: unknown } | null;
    if (typeof raw !== 'object' || raw === null || out.length >= MAX_GROUPS) continue;
    out.push({ name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 20) : '', links: cleanLinks(raw.links) });
  }
  return out.length === 0 ? [{ name: '', links: [] }] : out;
}
export const allLinks = (groups: Group[]): Link[] => groups.flatMap((group) => group.links);
/** The groups with the links of one changed. */
export const withLinks = (groups: Group[], index: number, links: Link[]): Group[] => groups.map((group, i) => (i === index ? { ...group, links } : group));
/** Where a page is among the shortcuts, or null. */
export function findLink(groups: Group[], url: string): { group: number; index: number } | null {
  for (const [group, { links }] of groups.entries()) {
    const index = links.findIndex((link) => link.url === url);
    if (index !== -1) return { group, index };
  }
  return null;
}
/** The name for a page added from the browser: its title without the count of messages in front. */
export const titleName = (title: string): string => title.replace(/^\s*\(\d+\+?\)\s*/, '');
/** Puts a link in the place of another, or at the end; also into another group while it has room. */
export function moveLink(groups: Group[], from: { group: number; index: number }, to: { group: number; index?: number }): Group[] {
  const link = groups[from.group]?.links[from.index];
  const target = groups[to.group];
  if (link === undefined || target === undefined || (from.group !== to.group && target.links.length >= MAX_LINKS)) return groups;
  const taken = withLinks(groups, from.group, (groups[from.group] as Group).links.filter((_, i) => i !== from.index));
  const links = [...(taken[to.group] as Group).links];
  links.splice(to.index ?? links.length, 0, link);
  return withLinks(taken, to.group, links);
}
/** What two computers had before they met: the shared groups, plus the groups and links only this one had. */
export function mergeGroups(shared: unknown, local: unknown): Group[] {
  const out = cleanGroups(shared);
  for (const group of cleanGroups(local)) {
    const same = out.find((other) => other.name === group.name);
    const known = new Set(allLinks(out).map((link) => link.url));
    const extra = group.links.filter((link) => !known.has(link.url));
    if (same !== undefined) same.links = cleanLinks([...same.links, ...extra]);
    else if (extra.length !== 0) out.push({ name: group.name, links: extra });
  }
  return cleanGroups(out);
}

// ── What the person chooses ─────────────────────────────────────────────────
export const CONFIG_KEY = 'newtabConfig';
export const PARTS = ['greeting', 'clock', 'date', 'weather', 'links', 'account'] as const;
export type Part = (typeof PARTS)[number];
export type Unit = 'c' | 'f';
export type Background = 'none' | 'daily';
export const SHADOWS = ['none', 'soft', 'strong'] as const;
export type Shadow = (typeof SHADOWS)[number];
/** Smallest, largest and first value of each size: pixels, and for the logo its share of the icon. */
export const SIZES = { iconSize: [36, 80, 52], logoSize: [40, 100, 66], gap: [0, 48, 12] } as const;

export interface Place {
  name: string;
  lat: number;
  lon: number;
}
/** A look for the text, ready to pick: its colour ('' follows the background) and its shadow. */
export interface Style {
  name: string;
  textColor: string;
  shadow: Shadow;
  shadowColor: string;
}
export const MAX_STYLES = 8;
/** The ones that come with the page. They live in the settings, so the JSON can change them. */
export const DEFAULT_STYLES: readonly Style[] = [
  { name: 'Frii Tools', textColor: '#162c84', shadow: 'strong', shadowColor: '#ffffff' },
  { name: 'Frii', textColor: '#3fe3b4', shadow: 'strong', shadowColor: '#06343a' },
  { name: 'Rosé', textColor: '#ffc4de', shadow: 'strong', shadowColor: '#6d1b4a' },
  { name: 'Neutral', textColor: '', shadow: 'soft', shadowColor: '#000000' },
];

export interface Config {
  /** Which parts of the page show. */
  show: Record<Part, boolean>;
  /** Said after the greeting: empty when the person wants none, absent (a word for anyone is said) until they choose. */
  name?: string;
  unit: Unit;
  /** Where the weather is for: null when the person removed it, absent until a first city is found. */
  place?: Place | null;
  background: Background;
  /** The site the photo of the day comes from. */
  photoFrom: PhotoFrom;
  /** Colour of the greeting, the clock, the date and the names; empty to follow the background. */
  textColor: string;
  shadow: Shadow;
  shadowColor: string;
  /** The looks offered to pick from. */
  styles: Style[];
  /** The icon of the browser tab: a picture, an https address or an emoji; empty for the one of Frii Tools. */
  tabIcon: string;
  /** The picture of the account button, of the same kinds; empty for the initial of the name. */
  avatar: string;
  /** The whole icon, glass included. */
  iconSize: number;
  /** The logo inside it, as a percentage of the icon. */
  logoSize: number;
  /** Space between shortcuts. */
  gap: number;
}

export const DEFAULT_CONFIG: Config = {
  show: { greeting: true, clock: true, date: true, weather: true, links: true, account: true },
  unit: 'c',
  background: 'daily',
  photoFrom: 'picsum',
  textColor: '',
  shadow: 'soft',
  shadowColor: '#000000',
  styles: [...DEFAULT_STYLES],
  tabIcon: '',
  avatar: '',
  iconSize: SIZES.iconSize[2],
  logoSize: SIZES.logoSize[2],
  gap: SIZES.gap[2],
};

const inRange = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** A place with a name and coordinates that exist, or null. */
export function cleanPlace(value: unknown): Place | null {
  const raw = value as { name?: unknown; lat?: unknown; lon?: unknown } | null;
  if (typeof raw?.name !== 'string' || raw.name.trim() === '' || !inRange(raw.lat, -90, 90) || !inRange(raw.lon, -180, 180)) return null;
  return { name: raw.name.trim().slice(0, 60), lat: raw.lat, lon: raw.lon };
}

const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const size = (value: unknown, [min, max, usual]: readonly [number, number, number]): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : usual;

/** The stored choices, with the usual value wherever one is missing or wrong. */
const cleanLook = (raw: Partial<Record<keyof Style, unknown>>): Omit<Style, 'name'> => ({
  textColor: isColor(raw.textColor) ? raw.textColor.toLowerCase() : '',
  shadow: SHADOWS.includes(raw.shadow as Shadow) ? (raw.shadow as Shadow) : 'soft',
  shadowColor: isColor(raw.shadowColor) ? raw.shadowColor.toLowerCase() : '#000000',
});
/** The styles to pick from: the usual ones when none were ever written, and an empty list is respected. */
export function cleanStyles(value: unknown): Style[] {
  if (!Array.isArray(value)) return [...DEFAULT_STYLES];
  return value
    .flatMap((raw: Partial<Record<keyof Style, unknown>> | null) => (typeof raw?.name === 'string' && raw.name.trim() !== '' ? [{ name: raw.name.trim().slice(0, 20), ...cleanLook(raw) }] : []))
    .slice(0, MAX_STYLES);
}
export const wears = (config: Config, style: Style): boolean => config.textColor === style.textColor && config.shadow === style.shadow && config.shadowColor === style.shadowColor;

export function cleanConfig(value: unknown): Config {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Config, unknown>>;
  const shown = (typeof raw.show === 'object' && raw.show !== null ? raw.show : {}) as Record<string, unknown>;
  const show = { ...DEFAULT_CONFIG.show };
  for (const part of PARTS) if (typeof shown[part] === 'boolean') show[part] = shown[part];
  const place = cleanPlace(raw.place);
  return {
    show,
    ...(typeof raw.name === 'string' ? { name: raw.name.trim().slice(0, 30) } : {}),
    unit: raw.unit === 'f' ? 'f' : 'c',
    ...(raw.place === null || place !== null ? { place } : {}),
    background: raw.background === 'none' ? 'none' : 'daily',
    photoFrom: cleanPhotoFrom(raw.photoFrom),
    ...cleanLook(raw),
    styles: cleanStyles(raw.styles),
    tabIcon: cleanIcon(raw.tabIcon),
    avatar: cleanIcon(raw.avatar),
    iconSize: size(raw.iconSize, SIZES.iconSize),
    logoSize: size(raw.logoSize, SIZES.logoSize),
    gap: size(raw.gap, SIZES.gap),
  };
}

/**
 * What two computers had chosen before they met: a choice always beats the usual value, whichever
 * computer made it, and between two different choices the shared one stays.
 */
export function mergeConfig(shared: unknown, local: unknown): Config {
  const [ours, mine] = [cleanConfig(shared), cleanConfig(local)];
  const pick = <T>(a: T, b: T, usual: T): T => (JSON.stringify(a) === JSON.stringify(usual) ? b : a);
  const out = { ...ours } as Record<string, unknown>;
  for (const key of new Set([...Object.keys(ours), ...Object.keys(mine)]) as Set<keyof Config>) {
    out[key] = pick<unknown>(ours[key], mine[key], DEFAULT_CONFIG[key]);
  }
  // An empty name may come from a version that wrote it without asking: a written one always wins.
  out.name = ours.name || mine.name || (ours.name ?? mine.name);
  out.show = Object.fromEntries(PARTS.map((part) => [part, pick(ours.show[part], mine.show[part], DEFAULT_CONFIG.show[part])]));
  return cleanConfig(out);
}

/** "Buenos días" or "Buenos días, Ana". */
export const greetingText = (greeting: string, name: string): string => (name === '' ? greeting : `${greeting}, ${name}`);

// ── A file to keep or move the page ─────────────────────────────────────────
export interface Saved {
  frii: 'newtab';
  version: 2;
  config: Config;
  groups: Group[];
  blocks?: Block[];
}

export const exportData = (config: Config, groups: Group[], blocks?: Block[]): Saved => ({ frii: 'newtab', version: 2, config: cleanConfig(config), groups: cleanGroups(groups), ...(blocks && { blocks: cleanBlocks(blocks) }) });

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

export interface Brought {
  /** Null when the text says nothing about it: what is there stays. */
  config: Config | null;
  /** All the groups, from a file or text of this page. */
  groups: Group[] | null;
  /** One list, from an earlier version or from Bonjourr: it goes to the open group. */
  links: Link[] | null;
  /** Absent when the text says nothing about them. */
  blocks?: Block[];
  /** Shortcuts and blocks left out: without a web address or code, or over the limit. */
  dropped: number;
}
const sizeOf = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

/** What a text brings: the settings of this page, or the shortcuts of Bonjourr. Null when it is neither. */
export function importData(text: string): Brought | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  if (raw.frii !== 'newtab') {
    const links = bonjourrLinks(raw);
    return links.length === 0 ? null : { config: null, groups: null, links, dropped: 0 };
  }
  const config = typeof raw.config === 'object' && raw.config !== null ? cleanConfig(raw.config) : null;
  const blocks = Array.isArray(raw.blocks) ? cleanBlocks(raw.blocks) : undefined;
  const lost = sizeOf(raw.blocks) - (blocks?.length ?? 0);
  const extra = blocks && { blocks };
  if (Array.isArray(raw.groups)) {
    const groups = cleanGroups(raw.groups);
    const written = raw.groups.reduce((sum: number, group: { links?: unknown } | null) => sum + sizeOf(group?.links), 0);
    return { config, groups, links: null, dropped: written - allLinks(groups).length + lost, ...extra };
  }
  if (Array.isArray(raw.links)) {
    const links = cleanLinks(raw.links);
    return { config, groups: null, links, dropped: raw.links.length - links.length + lost, ...extra };
  }
  return config === null && blocks === undefined ? null : { config, groups: null, links: null, dropped: lost, ...extra };
}

/** The line where a JSON text stops making sense, or 0 when it is well written. */
export function brokenLine(text: string): number {
  try {
    JSON.parse(text);
    return 0;
  } catch (error) {
    const message = String(error);
    const line = /line (\d+)/.exec(message);
    if (line !== null) return Number(line[1]);
    const position = /position (\d+)/.exec(message);
    return text.slice(0, position === null ? text.length : Number(position[1])).split('\n').length;
  }
}

// ── Weather, from Open-Meteo: for the city of the time zone until another is chosen ──
export const WEATHER_KEY = 'weatherCache';
/** The city found from the time zone. It stays in each computer: nobody chose it, so it is not a setting to share. */
export const AUTO_PLACE_KEY = 'autoPlace';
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

// The browser keeps logos too small to look sharp, so each site is asked once for the best one
// it publishes, and the answer is kept.
export const ICONS_KEY = 'siteLogos';
/** Where earlier versions kept them, small. */
export const OLD_ICONS_KEY = 'linkIcons';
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

/** Sites that show their logo only after signing in, or to no one but a person: where it is published. */
const GOOGLE = 'https://www.gstatic.com/images/branding/product/2x/';
const KNOWN: [start: string, logo: string][] = [
  ['gmail.com/', `${GOOGLE}gmail_2020q4_96dp.png`],
  ['mail.google.com/', `${GOOGLE}gmail_2020q4_96dp.png`],
  ['calendar.google.com/', `${GOOGLE}calendar_2020q4_96dp.png`],
  ['drive.google.com/', `${GOOGLE}drive_2020q4_96dp.png`],
  ['docs.google.com/spreadsheets', `${GOOGLE}sheets_2020q4_96dp.png`],
  ['docs.google.com/presentation', `${GOOGLE}slides_2020q4_96dp.png`],
  ['docs.google.com/forms', `${GOOGLE}forms_2020q4_96dp.png`],
  ['docs.google.com/', `${GOOGLE}docs_2020q4_96dp.png`],
  ['meet.google.com/', `${GOOGLE}meet_2020q4_96dp.png`],
  ['chat.google.com/', `${GOOGLE}chat_2020q4_96dp.png`],
  ['keep.google.com/', `${GOOGLE}keep_2020q4_96dp.png`],
  ['photos.google.com/', `${GOOGLE}photos_96dp.png`],
  ['maps.google.com/', `${GOOGLE}maps_96dp.png`],
  ['crunchyroll.com/', 'https://static.crunchyroll.com/cxweb/assets/img/favicons/favicon-96x96.png'],
];
export function knownLogo(pageUrl: string): string {
  const page = pageUrl.replace(/^https?:\/\/(www\.)?/, '');
  return KNOWN.find(([start]) => page.startsWith(start))?.[1] ?? '';
}
/** What a shortcut's picture is kept under: the logo's own address when there is one, or its site. */
export const logoKey = (link: Link): string => (link.icon?.startsWith('https://') ? link.icon : knownLogo(link.url) || siteOf(link.url));

/** A logo a site announces, in its page or in its manifest. */
export interface Announced {
  href: string;
  sizes?: string;
  type?: string;
  /** An opaque square meant for phones: good, but one with a clear background looks better on glass. */
  touch?: boolean;
}
/** Whether an address is out on the internet, and not the person's computer or home network. */
export function isPublicHost(host: string): boolean {
  // URL writes every form of an IPv4 address as four numbers, and IPv6 between brackets.
  if (host.startsWith('[')) return false;
  const name = host.toLowerCase().replace(/\.$/, '');
  const ip = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(name);
  if (ip !== null) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)));
  }
  return name.includes('.') && !/\.(local|localhost|internal|intranet|lan|home|corp|home\.arpa)$/.test(name);
}
/** More than any real page announces; the rest is not looked at. */
export const MAX_ANNOUNCED = 40;
/**
 * The addresses of the best logos first: drawings, then sizes that stay sharp, then the rest.
 * What a page announces is not trusted: only public https addresses, or the site itself.
 */
export function bestLogos(announced: Announced[], base: string, site: string): string[] {
  const score = ({ href, sizes = '', type = '', touch = false }: Announced): number => {
    if (type.includes('svg') || sizes === 'any' || /\.svg(\?|$)/.test(href)) return 2000;
    const side = Math.max(0, ...[...sizes.slice(0, 200).matchAll(/\b(\d{1,5})x\d{1,5}\b/gi)].map((m) => Number(m[1]))) || (touch ? 180 : 0);
    return (side >= 96 ? 1500 - side : side) - (touch ? 300 : 0);
  };
  return announced
    .slice(0, MAX_ANNOUNCED)
    .filter(({ href }) => href.length <= 2000)
    .map((logo) => ({ href: logo.href, score: score(logo) }))
    .sort((a, b) => b.score - a.score)
    .flatMap(({ href }) => {
      try {
        const url = new URL(href, base);
        return url.protocol === 'https:' && (url.origin === site || isPublicHost(url.hostname)) ? [url.href] : [];
      } catch {
        return [];
      }
    })
    .filter((href, i, all) => all.indexOf(href) === i);
}
/** The logos inside a site's manifest. */
export function manifestLogos(value: unknown): Announced[] {
  const icons = (value as { icons?: unknown } | null)?.icons;
  if (!Array.isArray(icons)) return [];
  return icons.slice(0, MAX_ANNOUNCED).flatMap((icon: { src?: unknown; sizes?: unknown; type?: unknown; purpose?: unknown } | null) =>
    typeof icon?.src !== 'string' || (typeof icon.purpose === 'string' && !icon.purpose.includes('any'))
      ? []
      : [{ href: icon.src, touch: true, ...(typeof icon.sizes === 'string' && { sizes: icon.sizes }), ...(typeof icon.type === 'string' && { type: icon.type }) }],
  );
}
/** A site that gave no logo is asked again after an hour: it may only have been the connection. */
export const noLogo = (now: number): string => `none:${now}`;
/** The plain favicon.ico, used when the better logo could not be had: shown, and looked for again a day later. */
export const standInLogo = (picture: string, now: number): string => `small:${now}:${picture}`;
export const keptLogo = (kept: string): string => (kept.startsWith('none:') ? '' : kept.replace(/^small:\d+:/, ''));
export function askAgain(kept: string, now: number): boolean {
  const mark = /^(none|small):(\d+)/.exec(kept);
  return mark !== null && now - Number(mark[2]) > (mark[1] === 'none' ? 1 : 24) * 36e5;
}

/** key -> picture as a data address, or "none:<when>" for a site that gave none. */
export type Icons = Record<string, string>;
/** Keeps only the pictures of sites that still have a shortcut, and only pictures. */
export function cleanIcons(value: unknown, links: Link[]): Icons {
  const out: Icons = {};
  if (typeof value !== 'object' || value === null) return out;
  const sites = new Set(links.flatMap((link) => [logoKey(link), siteOf(link.url)]));
  for (const [site, icon] of Object.entries(value)) {
    if (!sites.has(site) || typeof icon !== 'string' || icon.length > MAX_ICON_BYTES * 2) continue;
    if (/^none:\d+$/.test(icon) || /^(small:\d+:)?data:image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(icon)) out[site] = icon;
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
