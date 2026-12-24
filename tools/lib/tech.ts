// Technology detection: what to look for in a page, how to read it, and how to match it
// against the fingerprints. Everything happens on the device; nothing is sent anywhere.

export interface DomCheck {
  exists?: true;
  text?: string;
  attributes?: Record<string, string[]>;
}
export interface Tech {
  c: number[];
  w?: string;
  i?: string[];
  r?: string[];
  s?: string[];
  u?: string[];
  j?: Record<string, string[]>;
  m?: Record<string, string[]>;
  k?: string[];
  d?: Record<string, DomCheck>;
  h?: Record<string, string[]>;
}
export interface Db {
  technologies: Record<string, Tech>;
  categories: Record<string, string>;
}
export interface FoundElement {
  text: string;
  attributes: Record<string, string>;
}
export interface PageSignals {
  url: string;
  scripts: string[];
  meta: Record<string, string[]>;
  cookies: string[];
  dom: Record<string, FoundElement[]>;
}
export interface Signals extends PageSignals {
  js: Record<string, string>;
  /** Header name in lower case -> value. Absent when the site could not be asked. */
  headers?: Record<string, string>;
}
export interface Found {
  name: string;
  version: string;
  website: string;
  categories: string[];
}

/** Selectors to try in the page, each with the attributes worth reading. */
export function domQueries(db: Db): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const tech of Object.values(db.technologies)) {
    for (const [selector, check] of Object.entries(tech.d ?? {})) {
      const names = (out[selector] ??= []);
      for (const name of Object.keys(check.attributes ?? {})) if (!names.includes(name)) names.push(name);
    }
  }
  return out;
}

/** Global names to look up in the page, such as "React.version". */
export function jsChains(db: Db): string[] {
  const out = new Set<string>();
  for (const tech of Object.values(db.technologies)) for (const chain of Object.keys(tech.j ?? {})) out.add(chain);
  return [...out];
}

/**
 * Runs inside the page. Reads addresses of scripts, meta tags, cookie names and whether the
 * given selectors match. Self-contained: the browser copies this function into the page.
 */
export function collectPage(selectors: Record<string, string[]>): PageSignals {
  const cut = (value: string | null | undefined, max: number): string => (value ?? '').slice(0, max);
  const scripts = [...document.querySelectorAll('script[src]')]
    .slice(0, 300)
    .map((s) => cut(s.getAttribute('src'), 1000));
  const meta: Record<string, string[]> = {};
  for (const tag of [...document.querySelectorAll('meta[name], meta[property]')].slice(0, 300)) {
    const name = cut(tag.getAttribute('name') ?? tag.getAttribute('property'), 100).toLowerCase();
    if (name !== '') (meta[name] ??= []).push(cut(tag.getAttribute('content'), 500));
  }
  const cookies = document.cookie
    .split(';')
    .map((c) => cut(c.split('=')[0], 100).trim())
    .filter((name) => name !== '');
  const dom: Record<string, { text: string; attributes: Record<string, string> }[]> = {};
  for (const [selector, names] of Object.entries(selectors)) {
    let elements: Element[];
    try {
      elements = [...document.querySelectorAll(selector)].slice(0, 3);
    } catch {
      continue; // a selector this browser does not accept
    }
    if (elements.length === 0) continue;
    dom[selector] = elements.map((element) => {
      const attributes: Record<string, string> = {};
      for (const name of names) {
        const value = element.getAttribute(name);
        if (value !== null) attributes[name] = cut(value, 300);
      }
      return { text: cut(element.textContent, 200), attributes };
    });
  }
  return { url: location.href.slice(0, 2000), scripts, meta, cookies, dom };
}

/**
 * Runs inside the page, next to the page's own scripts. Says which of the given global names
 * exist, with their value when it is a short text or a number. Self-contained.
 */
export function collectGlobals(chains: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const chain of chains) {
    try {
      let value: unknown = window;
      for (const part of chain.split('.')) {
        if (value === null || value === undefined) break;
        value = (value as Record<string, unknown>)[part];
      }
      if (value === undefined || value === null) continue;
      out[chain] = typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, 100) : '';
    } catch {
      // a getter that throws: treated as absent
    }
  }
  return out;
}

/**
 * Runs inside the page. Asks the site of the page for its own address once more and reads the
 * headers of the answer, which say what serves the page (the server, the network in front of
 * it). The request goes to that site only. Self-contained.
 */
export async function collectHeaders(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const response = await fetch(location.href, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' });
    let count = 0;
    response.headers.forEach((value, name) => {
      if (count++ < 100) out[name.toLowerCase().slice(0, 100)] = value.slice(0, 500);
    });
  } catch {
    // offline, or a site that refuses the question: the rest of the reading still counts
  }
  return out;
}

interface Pattern {
  regex: RegExp;
  version: string;
}

const compiled = new Map<string, Pattern | null>();
/** "regex\;version:\1" as written in the fingerprints; null when the regex is not valid here. */
export function parsePattern(source: string): Pattern | null {
  let pattern = compiled.get(source);
  if (pattern !== undefined) return pattern;
  const [expression = '', ...tags] = source.split('\\;');
  const version = tags.find((tag) => tag.startsWith('version:'))?.slice('version:'.length) ?? '';
  try {
    pattern = { regex: new RegExp(expression, 'i'), version };
  } catch {
    pattern = null;
  }
  compiled.set(source, pattern);
  return pattern;
}

/** Fills a version template such as "\1" or "\1?\1:\2" with what the regex captured. */
export function versionFrom(template: string, match: RegExpExecArray): string {
  if (template === '') return '';
  let out = template.replace(/\\(\d)\?([^:]*):(.*)$/, (_all, n: string, yes: string, no: string) => (match[Number(n)] ? yes : no));
  out = out.replace(/\\(\d)/g, (_all, n: string) => match[Number(n)] ?? '');
  return /^[\w.+-]{1,30}$/.test(out) ? out : '';
}

/** Whether any pattern matches any value, and the version it reveals. */
function test(patterns: string[], values: string[]): { hit: boolean; version: string } {
  let hit = false;
  for (const source of patterns) {
    const pattern = parsePattern(source);
    if (pattern === null) continue;
    for (const value of values) {
      const match = pattern.regex.exec(value);
      if (match === null) continue;
      hit = true;
      const version = versionFrom(pattern.version, match);
      if (version !== '') return { hit, version };
    }
  }
  return { hit, version: '' };
}

function check(tech: Tech, signals: Signals): { hit: boolean; version: string } {
  const results: { hit: boolean; version: string }[] = [];
  if (tech.s) results.push(test(tech.s, signals.scripts));
  if (tech.u) results.push(test(tech.u, [signals.url]));
  for (const [name, patterns] of Object.entries(tech.m ?? {})) {
    const values = signals.meta[name.toLowerCase()];
    if (values !== undefined) results.push(test(patterns, values));
  }
  if (tech.k) {
    const names = signals.cookies.map((c) => c.toLowerCase());
    results.push({ hit: tech.k.some((k) => names.includes(k.toLowerCase())), version: '' });
  }
  for (const [chain, patterns] of Object.entries(tech.j ?? {})) {
    const value = signals.js[chain];
    if (value !== undefined) results.push(test(patterns, [value]));
  }
  for (const [name, patterns] of Object.entries(tech.h ?? {})) {
    const value = signals.headers?.[name.toLowerCase()];
    if (value !== undefined) results.push(test(patterns, [value]));
  }
  for (const [selector, wanted] of Object.entries(tech.d ?? {})) {
    const elements = signals.dom[selector];
    if (elements === undefined || elements.length === 0) continue;
    if (wanted.exists) results.push({ hit: true, version: '' });
    if (wanted.text !== undefined) results.push(test([wanted.text], elements.map((e) => e.text)));
    for (const [name, patterns] of Object.entries(wanted.attributes ?? {})) {
      const values = elements.map((e) => e.attributes[name]).filter((v): v is string => v !== undefined);
      if (values.length !== 0) results.push(test(patterns, values));
    }
  }
  return { hit: results.some((r) => r.hit), version: results.find((r) => r.version !== '')?.version ?? '' };
}

/** The technologies the signals reveal, with what they imply, sorted by name. */
export function detect(db: Db, signals: Signals): Found[] {
  const found = new Map<string, string>();
  for (const [name, tech] of Object.entries(db.technologies)) {
    const { hit, version } = check(tech, signals);
    if (hit) found.set(name, version);
  }
  // Some fingerprints only count next to another technology.
  for (const name of [...found.keys()]) {
    const requires = db.technologies[name]?.r;
    if (requires !== undefined && !requires.some((r) => found.has(r))) found.delete(name);
  }
  const queue = [...found.keys()];
  for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
    for (const implied of db.technologies[name]?.i ?? []) {
      if (found.has(implied) || db.technologies[implied] === undefined) continue;
      found.set(implied, '');
      queue.push(implied);
    }
  }
  return [...found]
    .map(([name, version]) => {
      const tech = db.technologies[name] as Tech;
      return {
        name,
        version,
        website: tech.w ?? '',
        categories: tech.c.map((id) => db.categories[String(id)]).filter((c): c is string => c !== undefined),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Results under their first category, categories in alphabetical order. */
export function byCategory(found: Found[]): [string, Found[]][] {
  const groups = new Map<string, Found[]>();
  for (const item of found) {
    const category = item.categories[0] ?? '';
    const group = groups.get(category);
    if (group === undefined) groups.set(category, [item]);
    else group.push(item);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

/** How many technologies the popup lists before "show all". */
export const FIRST_SHOWN = 8;

/** One flat list, in category order, each technology once. */
export function flat(groups: [string, Found[]][]): Found[] {
  const seen = new Set<string>();
  return groups.flatMap(([, items]) => items).filter((item) => !seen.has(item.name) && seen.add(item.name) !== undefined);
}

/** Which technologies have a logo in the package, and its file name. */
export type Logos = Record<string, string>;

/** Keeps only plain file names from the logo list. Stored data is not trusted blindly. */
export function cleanLogos(value: unknown): Logos {
  const out: Logos = {};
  if (typeof value !== 'object' || value === null) return out;
  for (const [name, file] of Object.entries(value)) {
    if (typeof file === 'string' && /^[a-z0-9-]+\.(svg|png)$/.test(file)) out[name] = file;
  }
  return out;
}

/** The path of a technology's logo inside the package, or '' when it has none. */
export function logoPath(logos: Logos, name: string): string {
  return Object.hasOwn(logos, name) ? `/generated/logos/${logos[name]}` : '';
}

/** A steady colour for a technology's initial, from its name. */
export function tileHue(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return hash;
}
