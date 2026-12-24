// Builds the technology fingerprints Frii Tools ships, from the commit pinned in sources.json.
//   tools/public/generated/technologies.json       the fingerprints (not versioned: rebuilt from the pin)
//   tools/public/generated/logos/ and logos.json    the logos of the most common ones (not versioned either)
//   tools/public/generated/technologies-meta.json  count, source and checksum
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logoFile, logoProblem } from './lib/logos.mjs';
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

// Logos ship inside the package, from the same pinned commit: showing them asks no server.
const logoDir = join(out, 'logos');
rmSync(logoDir, { recursive: true, force: true });
mkdirSync(logoDir, { recursive: true });
const logos = {};
const fromIcon = new Map();
const logoHash = createHash('sha256');
let logoBytes = 0;
for (const name of source.logos ?? []) {
  const icon = all[name]?.icon;
  if (typeof icon !== 'string' || !(name in slim.technologies)) throw new Error(`sources.json: no logo for "${name}"`);
  const url = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/src/images/icons/${encodeURIComponent(icon)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const problem = logoProblem(icon, bytes);
  if (problem !== '') throw new Error(`sources.json: the logo of "${name}" is ${problem}`);
  const file = logoFile(icon);
  // Several technologies of one maker share a logo; two different logos never share a name.
  if (fromIcon.has(file) && fromIcon.get(file) !== icon) throw new Error(`sources.json: two logos would be named ${file}`);
  logos[name] = file;
  if (fromIcon.has(file)) continue;
  fromIcon.set(file, icon);
  writeFileSync(join(logoDir, file), bytes);
  logoHash.update(file).update(bytes);
  logoBytes += bytes.length;
}
writeFileSync(join(out, 'logos.json'), JSON.stringify(logos));

const meta = {
  repo: source.repo,
  commit: source.commit,
  date: source.date,
  source: Object.keys(all).length,
  technologies: Object.keys(slim.technologies).length,
  bytes: json.length,
  sha256: createHash('sha256').update(json).digest('hex'),
  logos: { technologies: Object.keys(logos).length, files: fromIcon.size, bytes: logoBytes, sha256: logoHash.digest('hex') },
};
writeFileSync(join(out, 'technologies-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('technologies', meta);
