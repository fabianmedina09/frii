// Downloads the pinned uBlock Origin sources that Frii bundles (scriptlets
// and their helpers). Pinned by commit so a moved tag cannot change the code.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { ublock } = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8'));
const dest = join(root, 'vendor', 'ublock');

if (!/^[0-9a-f]{40}$/.test(ublock.commit)) {
  throw new Error('sources.json: ublock.commit must be a full commit SHA');
}

const url = `https://codeload.github.com/${ublock.repo}/tar.gz/${ublock.commit}`;
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
const tarball = Buffer.from(await res.arrayBuffer());

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
const tarPath = join(dest, 'source.tar.gz');
writeFileSync(tarPath, tarball);
// GitHub names the archive's top folder "<repository>-<commit>"; exact paths work in every tar.
const top = `${ublock.repo.split('/')[1]}-${ublock.commit}`;
execFileSync(
  'tar',
  ['-xzf', tarPath, '--strip-components=1', '-C', dest, ...ublock.paths.map((p) => `${top}/${p}`)],
  { stdio: 'inherit' },
);
rmSync(tarPath);
writeFileSync(
  join(dest, 'PINNED.json'),
  JSON.stringify({ repo: ublock.repo, tag: ublock.tag, commit: ublock.commit }, null, 2) + '\n',
);
console.log(`vendor/ublock ready: ${ublock.repo}@${ublock.tag} (${ublock.commit.slice(0, 7)})`);
