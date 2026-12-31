import { LANG_KEY } from '../../common/i18n';
import { keepInSync } from '../../common/sync';
import { HISTORY_KEY, cleanHistory } from '../lib/color';
import { BLOCKS_KEY, mergeBlocks } from '../lib/blocks';
import { LAYOUT_KEY } from '../lib/layout';
import { CONFIG_KEY, GROUPS_KEY, NEWTAB_KEY, mergeConfig, mergeGroups } from '../lib/newtab';
import { getTools, moveOldLinks } from '../lib/settings';
import { KEYS_KEY } from '../lib/speed';
import { PAGE_ORIGINS, SCRIPT_IDS, TOOLS_KEY, scriptsFor } from '../lib/tools';

/** Keeps the registered page scripts equal to the chosen tools. */
async function sync(): Promise<void> {
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: SCRIPT_IDS });
  if (existing.length !== 0) await browser.scripting.unregisterContentScripts({ ids: existing.map((s) => s.id) });
  const hasAccess = await browser.permissions.contains({ origins: PAGE_ORIGINS });
  const scripts = scriptsFor(await getTools(), hasAccess);
  if (scripts.length !== 0) await browser.scripting.registerContentScripts(scripts);
  // Pages already open get the tool at once, without a reload.
  for (const script of scripts) {
    for (const tab of await browser.tabs.query({ url: PAGE_ORIGINS })) {
      if (tab.id === undefined) continue;
      void browser.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: script.js as Parameters<typeof browser.scripting.executeScript>[0]['files'] & string[] }).catch(() => {});
    }
  }
}

// Changes are applied one after another, never interleaved.
let syncing: Promise<unknown> = Promise.resolve();
const syncSoon = (): void => {
  syncing = syncing.then(sync).catch(() => {});
};

export default defineBackground(() => {
  // Shared between the person's computers; the weather, the city of the time zone, the logos and the open group stay in each one.
  keepInSync(
    {
      [LANG_KEY]: null,
      [TOOLS_KEY]: null,
      [LAYOUT_KEY]: null,
      [KEYS_KEY]: null,
      [NEWTAB_KEY]: null,
      [CONFIG_KEY]: mergeConfig,
      [GROUPS_KEY]: mergeGroups,
      [BLOCKS_KEY]: mergeBlocks,
      [HISTORY_KEY]: (shared, local) => cleanHistory([...cleanHistory(shared), ...cleanHistory(local)]),
    },
    moveOldLinks,
  );
  browser.runtime.onInstalled.addListener(syncSoon);
  browser.runtime.onStartup.addListener(syncSoon);
  browser.permissions.onAdded.addListener(syncSoon);
  browser.permissions.onRemoved.addListener(syncSoon);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && TOOLS_KEY in changes) syncSoon();
  });
});
