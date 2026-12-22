// Builds the data Frii ships from community filter lists:
//   generated/scriptlets.json      scriptlet calls per hostname
//   public/generated/cosmetic.css  plain CSS hiding rules (hostname-agnostic subset)
//   public/generated/meta.json     source commit and date, shown in the popup
// Filters are data only. The scriptlet code itself comes pinned from vendor/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hostMatches, mergeParsed, parseFilterList } from './lib/parse-filters.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8'));
const { filters, hosts } = sources;

const { ArglistParser } = await import(
  pathToFileURL(join(root, 'vendor/ublock/src/js/arglist-parser.js')).href
);

const headers = { 'User-Agent': 'frii-build', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const refRes = await fetch(
  `https://api.github.com/repos/${filters.repo}/commits/${filters.branch}`,
  { headers },
);
if (!refRes.ok) throw new Error(`Cannot resolve ${filters.repo}@${filters.branch}: ${refRes.status}`);
const ref = await refRes.json();
const commit = ref.sha;
const commitDate = ref.commit.committer.date;

const parsed = [];
for (const file of filters.files) {
  const url = `https://raw.githubusercontent.com/${filters.repo}/${commit}/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
  parsed.push(parseFilterList(await res.text(), hosts, { ArglistParser }));
}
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
const meta = {
  filters: { repo: filters.repo, commit, date: commitDate },
  engine: sources.ublock,
  counts: {
    scriptlets: scriptlets.length,
    selectors: cssLines.length,
    scopedSelectors: scopedSelectors.length,
    skippedProcedural: skipped.procedural,
    skippedRegexDomain: skipped.regexDomain,
  },
};
delete meta.engine.paths;
writeFileSync(join(root, 'public/generated/meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(`filters ${commit.slice(0, 7)} (${commitDate})`, meta.counts);
