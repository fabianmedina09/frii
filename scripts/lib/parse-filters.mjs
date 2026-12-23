// Turns uBlock Origin filter-list text into the data Frii packages:
// scriptlet calls and plain CSS selectors, limited to the hosts Frii covers.
//
// `ArglistParser` is injected so this module has no dependency on vendor/.

const SCRIPTLET_RE = /^([^#]*)(#@?#)\+js\((.*)\)\s*$/;
const COSMETIC_RE = /^([^#]*)(#@?#)(?!\+js\()(?![?$%^])(.+)$/;
// Operators that need uBlock's procedural engine; plain CSS cannot express them.
const PROCEDURAL_RE =
  /:(?:has-text|contains|matches-(?:attr|css|css-before|css-after|media|path|prop)|min-text-length|others|upward|watch-attr|xpath|style|remove(?:-attr|-class)?|if(?:-not)?|shadow|spath)\(|:remove\(\)/;

/**
 * A selector is only packaged when it cannot break out of its own CSS rule:
 * outside quoted strings it may not open or close a block, start a comment or an
 * at-rule, and it may not end with a dangling escape or an unclosed string.
 */
export function isSafeSelector(selector) {
  if (selector === '' || /[\u0000-\u001f]/.test(selector)) return false;
  let quote = '';
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '\\') {
      if (i === selector.length - 1) return false;
      i++;
      continue;
    }
    if (quote !== '') {
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{' || c === '}' || c === '@' || c === ';') return false;
    if (c === '/' && selector[i + 1] === '*') return false;
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') { depth--; if (depth < 0) return false; }
  }
  return quote === '' && depth === 0;
}

/** A filter hostname pattern applies to `host` when host equals it or is a subdomain. */
export function hostMatches(pattern, host) {
  if (pattern.endsWith('.*')) {
    // Entity pattern: "name.*" matches name.<any public suffix>.
    const entity = pattern.slice(0, -2);
    const labels = host.split('.');
    for (let i = 0; i < labels.length - 1; i++) {
      if (labels.slice(i, i + entity.split('.').length).join('.') === entity) {
        const rest = labels.slice(i + entity.split('.').length);
        if (rest.length >= 1) return true;
      }
    }
    return false;
  }
  return host === pattern || host.endsWith('.' + pattern);
}

/** Splits "a.com,~b.a.com" into included and excluded hostname patterns. */
export function parseDomains(raw) {
  const include = [];
  const exclude = [];
  for (const part of raw.split(',')) {
    const d = part.trim().toLowerCase();
    if (d === '') continue;
    // Regex-based hostnames are not supported; drop the whole filter.
    if (d.startsWith('/') || d.startsWith('~/')) return null;
    if (d.startsWith('~')) exclude.push(d.slice(1));
    else include.push(d);
  }
  return { include, exclude };
}

/** True when the filter applies to at least one of the covered hosts. */
export function appliesToAny(domains, hosts) {
  if (domains.include.length === 0) return false; // generic filters are out of scope
  return hosts.some(
    (h) =>
      domains.include.some((p) => hostMatches(p, h)) &&
      !domains.exclude.some((p) => hostMatches(p, h)),
  );
}

export function parseScriptletArgs(raw, ArglistParser) {
  const parser = new ArglistParser(',');
  const args = [];
  let i = 0;
  while (i < raw.length) {
    const d = parser.nextArg(raw, i);
    let arg = raw.slice(d.argBeg, d.argEnd);
    if (d.transform) arg = parser.normalizeArg(arg);
    args.push(arg);
    if (d.separatorEnd <= i) break;
    i = d.separatorEnd;
  }
  return args;
}

/**
 * @param {string} text filter-list text
 * @param {string[]} hosts hostnames Frii covers
 * @param {{ ArglistParser: new (sep: string) => any }} deps
 */
export function parseFilterList(text, hosts, { ArglistParser }) {
  const scriptlets = [];
  const scriptletExceptions = [];
  const selectors = [];
  const selectorExceptions = [];
  const skipped = { procedural: 0, regexDomain: 0, unsafeSelector: 0 };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('!') || line.startsWith('[')) continue;

    let m = SCRIPTLET_RE.exec(line);
    if (m !== null) {
      const domains = parseDomains(m[1]);
      if (domains === null) { skipped.regexDomain++; continue; }
      if (!appliesToAny(domains, hosts)) continue;
      const [name, ...args] = parseScriptletArgs(m[3], ArglistParser);
      if (name === undefined || name === '') continue;
      const entry = { name, args, include: domains.include, exclude: domains.exclude };
      (m[2] === '#@#' ? scriptletExceptions : scriptlets).push(entry);
      continue;
    }

    m = COSMETIC_RE.exec(line);
    if (m !== null) {
      // Network filters can contain "##" inside a URL; they never start with a bare hostname list.
      if (/[/$|*^]/.test(m[1])) continue;
      const domains = parseDomains(m[1]);
      if (domains === null) { skipped.regexDomain++; continue; }
      if (!appliesToAny(domains, hosts)) continue;
      const selector = m[3].trim();
      if (PROCEDURAL_RE.test(selector)) { skipped.procedural++; continue; }
      if (!isSafeSelector(selector)) { skipped.unsafeSelector++; continue; }
      const entry = { selector, include: domains.include, exclude: domains.exclude };
      (m[2] === '#@#' ? selectorExceptions : selectors).push(entry);
    }
  }
  return { scriptlets, scriptletExceptions, selectors, selectorExceptions, skipped };
}

/**
 * Scriptlets run code in the page, so only sources explicitly trusted for them may
 * contribute any. For every other source, scriptlet filters and their exceptions are dropped.
 */
export function restrictToCosmetic(parsed) {
  const dropped = parsed.scriptlets.length + parsed.scriptletExceptions.length;
  return {
    ...parsed,
    scriptlets: [],
    scriptletExceptions: [],
    skipped: { ...parsed.skipped, untrustedScriptlet: dropped },
  };
}

const sameCall = (a, b) =>
  a.name === b.name && a.args.length === b.args.length && a.args.every((x, i) => x === b.args[i]);

/** Merges parsed lists, removes duplicates and applies exception filters. */
export function mergeParsed(parsedLists) {
  const scriptlets = [];
  const selectors = [];
  const skipped = { procedural: 0, regexDomain: 0, unsafeSelector: 0, untrustedScriptlet: 0 };
  const scriptletExceptions = parsedLists.flatMap((p) => p.scriptletExceptions);
  const selectorExceptions = parsedLists.flatMap((p) => p.selectorExceptions);

  for (const p of parsedLists) {
    skipped.procedural += p.skipped.procedural;
    skipped.regexDomain += p.skipped.regexDomain;
    skipped.unsafeSelector += p.skipped.unsafeSelector;
    skipped.untrustedScriptlet += p.skipped.untrustedScriptlet ?? 0;
    for (const s of p.scriptlets) {
      const dup = scriptlets.find(
        (o) => sameCall(o, s) && o.include.join() === s.include.join() && o.exclude.join() === s.exclude.join(),
      );
      if (dup) continue;
      // An exception with the same call excludes its hosts; an empty-args exception disables the scriptlet name.
      const extraExclude = scriptletExceptions
        .filter((e) => (e.args.length === 0 ? e.name === s.name : sameCall(e, s)))
        .flatMap((e) => e.include);
      scriptlets.push({ ...s, exclude: [...new Set([...s.exclude, ...extraExclude])] });
    }
    for (const s of p.selectors) {
      if (selectors.some((o) => o.selector === s.selector && o.include.join() === s.include.join())) continue;
      const extraExclude = selectorExceptions
        .filter((e) => e.selector === s.selector)
        .flatMap((e) => e.include);
      selectors.push({ ...s, exclude: [...new Set([...s.exclude, ...extraExclude])] });
    }
  }
  return { scriptlets, selectors, skipped };
}
