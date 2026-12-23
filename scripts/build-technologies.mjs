// Builds the technology fingerprints Frii Tools ships, from the commit pinned in sources.json.
//   tools/public/generated/technologies.json       the fingerprints (not versioned: rebuilt from the pin)
//   tools/public/generated/technologies-meta.json  count, source and checksum
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slimTechnologies } from './lib/slim-technologies.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { technologies: source } = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8'));
if (!/^[0-9a-f]{40}$/.test(source.commit ?? '')) throw new Error('sources.json: technologies needs a full commit SHA');

const get = async (file) => {
  const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
  return res.json();
};

const all = {};
for (const letter of ['_', ...'abcdefghijklmnopqrstuvwxyz']) Object.assign(all, await get(`src/technologies/${letter}.json`));
const slim = slimTechnologies(all, await get('src/categories.json'));
const json = JSON.stringify(slim);
const out = join(root, 'tools/public/generated');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'technologies.json'), json);
const meta = {
  repo: source.repo,
  commit: source.commit,
  date: source.date,
  source: Object.keys(all).length,
  technologies: Object.keys(slim.technologies).length,
  bytes: json.length,
  sha256: createHash('sha256').update(json).digest('hex'),
};
writeFileSync(join(out, 'technologies-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('technologies', meta);
