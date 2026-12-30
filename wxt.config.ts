import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'wxt';
import { withoutHeaderRules } from './scripts/lib/network-rules.mjs';

export default defineConfig({
  hooks: {
    'build:done': (wxt) => {
      if (wxt.config.browser !== 'firefox') return;
      for (const name of ['network', 'network-cookies', 'network-annoyances']) {
        const file = join(wxt.config.outDir, `generated/${name}.json`);
        writeFileSync(file, JSON.stringify(withoutHeaderRules(JSON.parse(readFileSync(file, 'utf8')))));
      }
    },
  },
  manifest: ({ browser }) => ({
    name: 'Frii',
    description: '__MSG_extDescription__',
    default_locale: 'es',
    // activeTab: the popup reads the current tab's address and its blocked count, on click only.
    permissions: ['storage', 'scripting', 'activeTab', 'declarativeNetRequest', 'declarativeNetRequestFeedback'],
    declarative_net_request: {
      rule_resources: [
        { id: 'network', enabled: true, path: 'generated/network.json' },
        // On from the start; the person can switch them off in the popup.
        { id: 'cookies', enabled: true, path: 'generated/network-cookies.json' },
        { id: 'annoyances', enabled: true, path: 'generated/network-annoyances.json' },
      ],
    },
    // Hiding ads inside pages needs access to the pages; nothing is read from them but ids and classes.
    host_permissions: ['http://*/*', 'https://*/*'],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'frii@fabianmedina09.github.io',
              // First Firefox version with world: "MAIN" in scripting.registerContentScripts
              // (static network rulesets need 113).
              strict_min_version: '128.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : // First version whose network rules can look at response headers; an older one would ignore that part.
        { minimum_chrome_version: '128' }),
  }),
  vite: () => ({
    // uBlock Origin scriptlets read this free identifier; Frii has no logger channel.
    define: { scriptletGlobals: '({})' },
  }),
});
