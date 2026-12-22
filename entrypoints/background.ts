import { HOST_PATTERNS } from '../lib/hosts';
import { ENABLED_KEY, isEnabled } from '../lib/settings';

const SCRIPT_ID = 'frii-page';

async function sync(): Promise<void> {
  const enabled = await isEnabled();
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (existing.length !== 0) {
    await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  }
  if (!enabled) return;
  await browser.scripting.registerContentScripts([
    {
      id: SCRIPT_ID,
      matches: HOST_PATTERNS,
      js: ['page.js'],
      css: ['generated/cosmetic.css'],
      runAt: 'document_start',
      world: 'MAIN',
      allFrames: true,
      persistAcrossSessions: true,
    },
  ]);
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => void sync());
  browser.runtime.onStartup.addListener(() => void sync());
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && ENABLED_KEY in changes) void sync();
  });
});
