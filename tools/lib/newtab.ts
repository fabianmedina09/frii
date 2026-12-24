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
  /** Where the weather is for; null until a city is chosen. */
  place: Place | null;
  background: Background;
}

export const DEFAULT_CONFIG: Config = {
  show: { greeting: true, clock: true, date: true, weather: true, links: true },
  name: '',
  unit: 'c',
  place: null,
  background: 'none',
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
  return {
    show,
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 30) : '',
    unit: raw.unit === 'f' ? 'f' : 'c',
    place: cleanPlace(raw.place),
    background: raw.background === 'daily' ? 'daily' : 'none',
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

// ── Weather, from Open-Meteo: asked only when a city is chosen ──────────────
export const WEATHER_KEY = 'weatherCache';
export const WEATHER_MAX_AGE = 30 * 60 * 1000;

export const geocodeUrl = (city: string, lang: string): string =>
  `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=1&language=${lang}&format=json`;

export const forecastUrl = (place: Place, unit: Unit): string =>
  `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code&temperature_unit=${unit === 'f' ? 'fahrenheit' : 'celsius'}`;

/** The first place the search answered with, or null. */
export function parsePlace(answer: unknown): Place | null {
  const first = (answer as { results?: unknown[] } | null)?.results?.[0] as { name?: unknown; latitude?: unknown; longitude?: unknown } | undefined;
  return cleanPlace({ name: first?.name, lat: first?.latitude, lon: first?.longitude });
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
export const SKY_ICON: Record<Sky, string> = { clear: '☀️', cloudy: '☁️', fog: '🌫️', rain: '🌧️', snow: '❄️', storm: '⛈️' };

/** "☀️ 24° · Bogotá" */
export const weatherText = (weather: Weather, place: Place): string => `${SKY_ICON[skyFor(weather.code)]} ${Math.round(weather.temp)}° · ${place.name}`;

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

// ── Background: one photo a day, from Picsum, only when chosen ──────────────
/** The same photo all day: the day is the seed. */
export function photoUrl(date: Date): string {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `https://picsum.photos/seed/frii-${day}/1920/1080`;
}
