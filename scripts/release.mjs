// Sends Frii and Frii Tools to the Chrome Web Store from this computer.
//   pnpm release                  shows what is published and what would be sent; changes nothing
//   pnpm release frii --apply     checks, builds, tests and sends one (or: tools, or none for both)
// Access: a one-hour token of a service account, asked of gcloud each time. No key is kept.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blocker, sourceBlocker, storeStatus } from './lib/release.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ITEMS = {
  frii: { name: 'Frii', id: 'pdakaghabnignmohfcbefoccbakacien', version: () => JSON.parse(read('package.json')).version, zip: (v) => `.output/frii-${v}-chrome.zip`, steps: ['build', 'zip'], browser: ['test/e2e/smoke.mjs'] },
  tools: { name: 'Frii Tools', id: 'npnlfjpjcfoccfegldjhaoeplfoiiipm', version: () => /version: '([\d.]+)'/.exec(read('tools/wxt.config.ts'))[1], zip: (v) => `tools/.output/frii-tools-${v}-chrome.zip`, steps: ['build:tools', 'zip:tools'], browser: ['test/e2e/tools.mjs', 'test/e2e/blocks.mjs', 'test/e2e/account.mjs'] },
};
const read = (file) => readFileSync(join(root, file), 'utf8');
const out = (command, args, env) => execFileSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } }).trim();
const run = (command, args, env) => execFileSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
const stop = (message) => {
  console.error(`\n${message}`);
  process.exit(1);
};

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const named = args.filter((a) => a !== '--apply');
const wrong = named.find((a) => !Object.hasOwn(ITEMS, a));
if (wrong !== undefined) stop(`Unknown: ${wrong}. Use frii, tools and --apply.`);
const chosen = Object.keys(ITEMS).filter((key) => named.length === 0 || named.includes(key));

// Neither is a secret, but both belong to one account: they stay out of the public repository.
const settings = join(root, 'local/store.json');
if (!existsSync(settings)) stop('local/store.json is missing: see "Acceso para publicar" in store/README.md.');
const { publisherId, serviceAccount } = JSON.parse(readFileSync(settings, 'utf8'));
if (!publisherId || !serviceAccount) stop('local/store.json needs publisherId and serviceAccount.');

function askToken() {
  try {
    // The "frii" configuration keeps this apart from any other account gcloud has on this computer.
    return out('gcloud', ['auth', 'print-access-token', `--impersonate-service-account=${serviceAccount}`, '--scopes=https://www.googleapis.com/auth/chromewebstore', '--quiet'], { CLOUDSDK_ACTIVE_CONFIG_NAME: 'frii' });
  } catch {
    return stop('gcloud gave no access. Sign in again: CLOUDSDK_ACTIVE_CONFIG_NAME=frii gcloud auth login');
  }
}
let token = askToken();
async function statusOf(id) {
  const response = await fetch(`https://chromewebstore.googleapis.com/v2/publishers/${publisherId}/items/${id}:fetchStatus`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) stop(`The store answered ${response.status} for ${id}. Is the service account added in the dashboard, under Account?`);
  return storeStatus(await response.json());
}
const words = (r) => (r === null ? 'none' : `${r.version ?? '?'} (${r.state})`);

out('git', ['fetch', '--quiet', 'origin', 'main']);
const source = sourceBlocker({ dirty: out('git', ['status', '--porcelain']) !== '', head: out('git', ['rev-parse', 'HEAD']), main: out('git', ['rev-parse', 'origin/main']) });
const ready = [];
for (const key of chosen) {
  const item = ITEMS[key];
  const version = item.version();
  const status = await statusOf(item.id);
  const why = blocker(version, status);
  console.log(`${item.name}: here ${version} · published ${words(status.published)} · sent ${words(status.submitted)} -> ${why || 'can be sent'}`);
  if (why === '') ready.push({ ...item, version });
}
if (source !== '') console.log(`Source: ${source}; only the latest main is sent.`);
if (!apply) process.exit(0);
if (source !== '' || ready.length === 0) stop('Nothing was sent.');

// The same checks as CI, on exactly what is sent.
run('pnpm', ['install', '--frozen-lockfile']);
run('pnpm', ['prepare:all']);
if (out('git', ['status', '--porcelain']) !== '') stop('The generated files do not match the pinned sources. Nothing was sent.');
run('pnpm', ['typecheck']);
run('pnpm', ['test:coverage']);
for (const item of ready) {
  for (const step of item.steps) run('pnpm', [step]);
  for (const file of item.browser) run('node', [file]);
}
token = askToken();
for (const item of ready) {
  run('pnpm', ['exec', 'wxt', 'submit', '--chrome-zip', item.zip(item.version)], {
    CHROME_API_VERSION: 'v2', CHROME_EXTENSION_ID: item.id, CHROME_PUBLISHER_ID: publisherId, CHROME_SERVICE_ACCOUNT_ACCESS_TOKEN: token,
  });
  // The store has the last word on whether it arrived.
  const { published, submitted } = await statusOf(item.id);
  if (submitted?.version !== item.version && published?.version !== item.version) stop(`${item.name} ${item.version} does not show in the store: check the dashboard.`);
  console.log(`${item.name} ${item.version}: published ${words(published)} · sent ${words(submitted)}`);
}
