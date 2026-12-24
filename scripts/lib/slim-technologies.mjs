// Reduces the technology fingerprints to what Frii Tools reads in a page: addresses of
// scripts, meta tags, elements, global names, cookie names, the page address and the headers
// the site answers with. Left out: DNS, requests and raw HTML, which Frii Tools never looks at.

const list = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter((x) => typeof x === 'string');
const table = (v) =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).map(([k, p]) => [k, list(p)]).filter(([, p]) => p.length !== 0))
    : {};
const bare = (name) => name.split('\\;')[0];

/** selector -> { exists, text, attributes } whatever shape the source used. */
function dom(v) {
  const out = {};
  if (typeof v === 'string' || Array.isArray(v)) {
    for (const selector of list(v)) out[selector] = { exists: true };
    return out;
  }
  if (typeof v !== 'object' || v === null) return out;
  for (const [selector, checks] of Object.entries(v)) {
    if (typeof checks !== 'object' || checks === null) continue;
    const entry = {};
    if ('exists' in checks) entry.exists = true;
    if (typeof checks.text === 'string') entry.text = checks.text;
    const attributes = table(checks.attributes);
    if (Object.keys(attributes).length !== 0) entry.attributes = attributes;
    if (Object.keys(entry).length !== 0) out[selector] = entry;
  }
  return out;
}

export function slimTechnologies(technologies, categories) {
  const out = {};
  const implied = new Set();
  for (const [name, t] of Object.entries(technologies)) {
    const entry = { c: Array.isArray(t.cats) ? t.cats.filter(Number.isInteger) : [] };
    if (typeof t.website === 'string' && /^https?:\/\//.test(t.website)) entry.w = t.website;
    const implies = list(t.implies).map(bare);
    if (implies.length !== 0) entry.i = implies;
    const requires = list(t.requires);
    if (requires.length !== 0) entry.r = requires;
    const signals = {
      s: list(t.scriptSrc),
      u: list(t.url),
      j: table(t.js),
      m: table(t.meta),
      k: Object.keys(table(t.cookies)).length !== 0 ? Object.keys(t.cookies) : [],
      d: dom(t.dom),
      h: table(t.headers),
    };
    let usable = false;
    for (const [key, value] of Object.entries(signals)) {
      if ((Array.isArray(value) ? value.length : Object.keys(value).length) === 0) continue;
      entry[key] = value;
      usable = true;
    }
    if (usable) {
      out[name] = entry;
      for (const n of implies) implied.add(n);
    }
  }
  // A technology with no signal of its own is kept only if another one implies it.
  for (const name of implied) {
    const t = technologies[name];
    if (out[name] === undefined && t !== undefined) {
      out[name] = { c: Array.isArray(t.cats) ? t.cats.filter(Number.isInteger) : [] };
      if (typeof t.website === 'string' && /^https?:\/\//.test(t.website)) out[name].w = t.website;
    }
  }
  const names = {};
  for (const [id, c] of Object.entries(categories)) if (typeof c?.name === 'string') names[id] = c.name;
  return { technologies: out, categories: names };
}
