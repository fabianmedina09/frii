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
