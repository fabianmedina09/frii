// Builds the network rules Frii ships (declarativeNetRequest) from the filter lists
// pinned in sources.json, with uBlock Origin's own converter at its pinned commit.
// Only rules that block or allow a request are kept: nothing here can rewrite a page.
//   public/generated/network.json       the ruleset (not versioned: rebuilt from the pins)
//   public/generated/cosmetic.json      lookup tables of hiding rules (not versioned either)
//   public/generated/network-meta.json  counts and a checksum of the ruleset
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

const lists = [];
for (const source of filters) {
  if (!SHA_RE.test(source.commit ?? '')) throw new Error(`sources.json: ${source.repo} needs a full commit SHA`);
  for (const file of source.network ?? []) {
    const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${file}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
    lists.push({ name: `${source.repo}/${file}`, text: await res.text() });
  }
  // A broad list from which only the hiding rules for the named sites are taken.
  for (const { file, hosts } of source.scoped ?? []) {
    const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${file}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
    lists.push({ name: `${source.repo}/${file} (${hosts.join(', ')})`, text: pickHidingRulesFor(await res.text(), hosts) });
  }
}

const converted = await dnrRulesetFromRawLists(lists, {
  env: ['chromium', 'mv3', 'ublock', 'ubol', 'user_stylesheet', 'native_css_has'],
  extensionPaths: [],
});
const { rules, blockRules, dropped } = toShippedRules(converted.network.ruleset);

// Browsers guarantee room for this many static rules per extension.
const GUARANTEED = 30000;
if (rules.length > GUARANTEED) throw new Error(`${rules.length} rules exceed the guaranteed ${GUARANTEED}`);

const json = JSON.stringify(rules);
mkdirSync(join(root, 'public/generated'), { recursive: true });
writeFileSync(join(root, 'public/generated/network.json'), json);
const cosmetic = buildCosmeticIndex(converted);
const cosmeticJson = JSON.stringify(cosmetic.index);
writeFileSync(join(root, 'public/generated/cosmetic.json'), cosmeticJson);

const meta = {
  rules: rules.length,
  blockRules,
  dropped,
  sha256: createHash('sha256').update(json).digest('hex'),
  cosmetic: { ...cosmetic.counts, sha256: createHash('sha256').update(cosmeticJson).digest('hex') },
};
writeFileSync(join(root, 'public/generated/network-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('network', meta);
