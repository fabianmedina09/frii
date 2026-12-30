// Builds the network rules Frii ships (declarativeNetRequest) from the filter lists
// pinned in sources.json, with uBlock Origin's own converter at its pinned commit.
// Only rules that block or allow a request are kept: nothing here can rewrite a page.
//   public/generated/network.json       the ruleset (not versioned: rebuilt from the pins)
//   public/generated/cosmetic.json      lookup tables of hiding rules (not versioned either)
//   public/generated/network-meta.json  counts and checksums of every ruleset
// The optional lists (cookie notices, other annoyances) get the same two files each, with a suffix.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dnrRulesetFromRawLists } from '../vendor/ublock/src/js/static-dnr-filtering.js';
import { buildCosmeticIndex } from './lib/cosmetic-index.mjs';
import { pickHidingRulesFor } from './lib/scoped-filters.mjs';
import { toShippedRules } from './lib/network-rules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { filters } = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8'));
const SHA_RE = /^[0-9a-f]{40}$/;

const download = async (source, file) => {
  const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
  return res.text();
};
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** Converts lists and writes one ruleset and its hiding tables; returns their counts and checksums. */
async function build(lists, suffix) {
  const converted = await dnrRulesetFromRawLists(lists, {
    env: ['chromium', 'mv3', 'ublock', 'ubol', 'user_stylesheet', 'native_css_has'],
    extensionPaths: [],
  });
  const { rules, blockRules, regexRules, dropped } = toShippedRules(converted.network.ruleset);
  const json = JSON.stringify(rules);
  writeFileSync(join(root, `public/generated/network${suffix}.json`), json);
  const cosmetic = buildCosmeticIndex(converted);
  const cosmeticJson = JSON.stringify(cosmetic.index);
  writeFileSync(join(root, `public/generated/cosmetic${suffix}.json`), cosmeticJson);
  return {
    rules: rules.length,
    blockRules,
    regexRules,
    dropped,
    sha256: sha256(json),
    cosmetic: { ...cosmetic.counts, sha256: sha256(cosmeticJson) },
  };
}

mkdirSync(join(root, 'public/generated'), { recursive: true });
const lists = [];
for (const source of filters) {
  if (!SHA_RE.test(source.commit ?? '')) throw new Error(`sources.json: ${source.repo} needs a full commit SHA`);
  for (const file of source.network ?? []) {
    lists.push({ name: `${source.repo}/${file}`, text: await download(source, file) });
  }
  // A broad list from which only the hiding rules for the named sites are taken.
  for (const { file, hosts } of source.scoped ?? []) {
    lists.push({ name: `${source.repo}/${file} (${hosts.join(', ')})`, text: pickHidingRulesFor(await download(source, file), hosts) });
  }
}
const meta = await build(lists, '');

// Browsers guarantee room for this many static rules per extension.
const GUARANTEED = 30000;
if (meta.rules > GUARANTEED) throw new Error(`${meta.rules} rules exceed the guaranteed ${GUARANTEED}`);

// Lists the person switches on: each is its own ruleset, off until chosen. They draw on the
// browser's shared pool of rules beyond the guaranteed ones, so each has its own ceiling.
const OPTIONAL = ['cookies', 'annoyances'];
const OPTIONAL_MAX = 30000;
meta.optional = {};
for (const name of OPTIONAL) {
  const extra = [];
  for (const source of filters) {
    for (const file of source.optional?.[name] ?? []) {
      extra.push({ name: `${source.repo}/${file}`, text: await download(source, file) });
    }
  }
  const built = await build(extra, `-${name}`);
  if (built.rules > OPTIONAL_MAX) throw new Error(`${name}: ${built.rules} rules exceed ${OPTIONAL_MAX}`);
  meta.optional[name] = built;
}
// Browsers run at most this many regular expressions per extension, all its lists together.
const REGEX_MAX = 1000;
const regexTotal = [meta, ...Object.values(meta.optional)].reduce((sum, list) => sum + list.regexRules, 0);
if (regexTotal > REGEX_MAX) throw new Error(`${regexTotal} regular expressions exceed ${REGEX_MAX}`);
writeFileSync(join(root, 'public/generated/network-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('network', JSON.stringify(meta, null, 1));
