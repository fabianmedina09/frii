// Builds the data Frii ships from community filter lists, at the commit pinned in
// sources.json. The output is versioned, so a change of filters is always a reviewable diff.
// `--update` moves the pin to the latest commit of the lists' branch before building.
//
//   generated/scriptlets.json      scriptlet calls per hostname
//   public/generated/cosmetic.css  plain CSS hiding rules (hostname-agnostic subset)
//   public/generated/meta.json     source commit and date, shown in the popup
// Filters are data only. The scriptlet code itself comes pinned from vendor/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hostMatches, mergeParsed, parseFilterList, restrictToCosmetic } from './lib/parse-filters.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8'));
const { filters, hosts } = sources;

const { ArglistParser } = await import(
  pathToFileURL(join(root, 'vendor/ublock/src/js/arglist-parser.js')).href
);

const SHA_RE = /^[0-9a-f]{40}$/;
const headers = { 'User-Agent': 'frii-build', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const update = process.argv.includes('--update');
const parsed = [];
const metaSources = [];
for (const source of filters) {
  if (update) {
    const res = await fetch(`https://api.github.com/repos/${source.repo}/commits/${source.branch}`, { headers });
    if (!res.ok) throw new Error(`Cannot resolve ${source.repo}@${source.branch}: ${res.status}`);
    const latest = await res.json();
    if (!SHA_RE.test(latest.sha)) throw new Error('Unexpected commit id from the API');
    source.commit = latest.sha;
    source.date = latest.commit.committer.date;
  }
  if (!SHA_RE.test(source.commit ?? '')) {
    throw new Error(`sources.json: ${source.repo} needs a full commit SHA`);
  }
  if (Number.isNaN(Date.parse(source.date ?? ''))) {
    throw new Error(`sources.json: ${source.repo} needs the date of its pinned commit (run pnpm update:filters)`);
  }
  metaSources.push({ repo: source.repo, commit: source.commit, date: source.date });

  for (const file of source.files) {
    const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${file}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
    const list = parseFilterList(await res.text(), hosts, { ArglistParser });
    // Only sources marked "scriptlets": true in sources.json may add code that runs in the page.
    parsed.push(source.scriptlets === true ? list : restrictToCosmetic(list));
  }
}
if (update) writeFileSync(join(root, 'sources.json'), JSON.stringify(sources, null, 2) + '\n');
// The date shown to people is the newest among the sources.
const newest = metaSources.map((s) => s.date).sort().at(-1);
const { scriptlets, selectors, skipped } = mergeParsed(parsed);
if (scriptlets.length === 0) throw new Error('No scriptlet filters found: refusing to build an empty package');

// A selector goes into the shared stylesheet only when it applies to every covered host
// the stylesheet is injected into; host-specific ones are scoped by the content script later.
const cssLines = [];
const scopedSelectors = [];
for (const s of selectors) {
  const all = hosts.every(
    (h) => s.include.some((p) => hostMatches(p, h)) && !s.exclude.some((p) => hostMatches(p, h)),
  );
  if (all) cssLines.push(`${s.selector} { display: none !important; }`);
  else scopedSelectors.push(s);
}

mkdirSync(join(root, 'generated'), { recursive: true });
mkdirSync(join(root, 'public/generated'), { recursive: true });
writeFileSync(
  join(root, 'generated/scriptlets.json'),
  JSON.stringify({ scriptlets, scopedSelectors }, null, 1) + '\n',
);
writeFileSync(join(root, 'public/generated/cosmetic.css'), cssLines.join('\n') + '\n');
const { paths: _paths, ...engine } = sources.ublock;
const meta = {
  filters: { date: newest, sources: metaSources },
  engine,
  counts: {
    scriptlets: scriptlets.length,
    selectors: cssLines.length,
    scopedSelectors: scopedSelectors.length,
    skippedProcedural: skipped.procedural,
    skippedRegexDomain: skipped.regexDomain,
    skippedUnsafeSelector: skipped.unsafeSelector,
    skippedUntrustedScriptlet: skipped.untrustedScriptlet,
  },
};
writeFileSync(join(root, 'public/generated/meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(`filters ${newest}`, metaSources.map((s) => `${s.repo}@${s.commit.slice(0, 7)}`).join(' '), meta.counts);
