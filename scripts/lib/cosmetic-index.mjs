// Turns the converter's hiding filters into the lookup tables Frii ships.
import { isSafeSelector } from './parse-filters.mjs';

/**
 * generic   key ("#id" or ".class") -> selectors, looked up as pages use those ids and classes
 * high      selectors with no key, applied on every page
 * specific  hostname -> selectors for that site
 * except    hostname -> selectors that must not apply there
 * Procedural filters (uBlock Origin's own operators) and unsafe selectors are left out.
 */
export function buildCosmeticIndex({ genericCosmeticFilters = [], genericCosmeticExceptions = [], specificCosmetic = new Map() }) {
  const skipped = { procedural: 0, unsafe: 0 };
  const usable = (selector) => {
    if (typeof selector !== 'string' || selector.startsWith('{')) { skipped.procedural++; return false; }
    if (!isSafeSelector(selector)) { skipped.unsafe++; return false; }
    return true;
  };
  const push = (table, key, selector) => {
    const list = table.get(key);
    if (list === undefined) table.set(key, [selector]);
    else if (!list.includes(selector)) list.push(selector);
  };

  const off = new Set(genericCosmeticExceptions.map((e) => e.selector));
  const generic = new Map();
  const high = new Set();
  for (const { key, selector } of genericCosmeticFilters) {
    if (off.has(selector) || !usable(selector)) continue;
    if (typeof key === 'string' && key.length > 1) push(generic, key, selector);
    else high.add(selector);
  }

  const specific = new Map();
  const except = new Map();
  for (const [selector, details] of specificCosmetic) {
    if (!usable(selector)) continue;
    for (const host of details.matches ?? []) push(specific, host, selector);
    for (const host of details.excludeMatches ?? []) push(except, host, selector);
  }

  const counts = {
    generic: [...generic.values()].reduce((n, l) => n + l.length, 0),
    high: high.size,
    specificHosts: specific.size,
    exceptHosts: except.size,
    skipped,
  };
  return {
    index: {
      generic: Object.fromEntries(generic),
      high: [...high],
      specific: Object.fromEntries(specific),
      except: Object.fromEntries(except),
    },
    counts,
  };
}
