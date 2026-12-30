import { browser } from 'wxt/browser';

export const COSMETIC_MESSAGE = 'frii:cosmetic';
export const MAX_KEYS = 1000;

export interface CosmeticMessage {
  type: typeof COSMETIC_MESSAGE;
  /** Ids ("#x") and classes (".x") newly seen in the page. */
  keys: string[];
  /** True on the first request of a document: site rules are included. */
  first: boolean;
}

export function isCosmeticMessage(message: unknown): message is CosmeticMessage {
  if (typeof message !== 'object' || message === null) return false;
  const m = message as Record<string, unknown>;
  return (
    m.type === COSMETIC_MESSAGE &&
    typeof m.first === 'boolean' &&
    Array.isArray(m.keys) &&
    m.keys.length <= MAX_KEYS &&
    m.keys.every((k) => typeof k === 'string' && k.length <= 200)
  );
}

export interface CosmeticIndex {
  generic: Map<string, string[]>;
  high: string[];
  specific: Map<string, string[]>;
  except: Map<string, string[]>;
  /** Hostnames where the lists switch generic rules off; only site rules apply there. */
  noGeneric: Set<string>;
}

/** Hostname forms a filter may be written for: each parent domain, and "name.*" entities. */
export function hostForms(hostname: string): string[] {
  const labels = hostname.toLowerCase().split('.').filter(Boolean);
  const forms: string[] = [];
  for (let i = 0; i < labels.length; i++) {
    forms.push(labels.slice(i).join('.'));
    for (const tld of [1, 2]) {
      if (labels.length - tld > i) forms.push(`${labels.slice(i, labels.length - tld).join('.')}.*`);
    }
  }
  return forms;
}

/** False where a list says generic rules must not run: the site and its subdomains. */
export function allowsGeneric(index: CosmeticIndex, hostname: string): boolean {
  return !hostForms(hostname).some((form) => index.noGeneric.has(form));
}

/** Selectors to hide for this page: site rules on the first request, plus generic rules for the keys. */
export function selectorsFor(
  index: CosmeticIndex,
  hostname: string,
  keys: string[],
  first: boolean,
  generic = allowsGeneric(index, hostname),
): string[] {
  const forms = hostForms(hostname);
  const excluded = new Set<string>();
  for (const form of forms) for (const s of index.except.get(form) ?? []) excluded.add(s);
  const out = new Set<string>();
  const add = (list: string[] | undefined): void => {
    for (const s of list ?? []) if (!excluded.has(s)) out.add(s);
  };
  if (first) {
    if (generic) add(index.high);
    for (const form of forms) add(index.specific.get(form));
  }
  if (generic) for (const key of keys) add(index.generic.get(key));
  return [...out];
}

/** One rule per selector: a selector the browser rejects only loses its own rule. */
export const toCss = (selectors: string[]): string =>
  selectors.map((s) => `${s}{display:none!important}`).join('\n');

/**
 * Selectors from several tables together; each table applies its own exceptions.
 * A site where one table switches generic rules off gets none from any of them.
 */
export function selectorsForAll(indexes: CosmeticIndex[], hostname: string, keys: string[], first: boolean): string[] {
  const generic = indexes.every((index) => allowsGeneric(index, hostname));
  return [...new Set(indexes.flatMap((index) => selectorsFor(index, hostname, keys, first, generic)))];
}

const loaded = new Map<string, Promise<CosmeticIndex>>();
/** Reads one table of hiding rules shipped with the extension, once. */
export function loadIndex(file = 'cosmetic'): Promise<CosmeticIndex> {
  let index = loaded.get(file);
  if (index === undefined) {
    index = fetch(browser.runtime.getURL(`/generated/${file}.json` as Parameters<typeof browser.runtime.getURL>[0]))
      .then((r) => r.json())
      .then((raw) => ({
        generic: new Map(Object.entries(raw.generic as Record<string, string[]>)),
        high: raw.high as string[],
        specific: new Map(Object.entries(raw.specific as Record<string, string[]>)),
        except: new Map(Object.entries(raw.except as Record<string, string[]>)),
        noGeneric: new Set((raw.noGeneric as string[] | undefined) ?? []),
      }));
    loaded.set(file, index);
  }
  return index;
}
