import { defineConfig } from 'wxt';
import sources from './sources.json';

const hostPatterns = [...new Set(sources.hosts.map((h) => h.split('.').slice(-2).join('.')))].map(
  (d) => `*://*.${d}/*`,
);

export default defineConfig({
  manifest: ({ browser }) => ({
    name: 'Frii',
    description: '__MSG_extDescription__',
    default_locale: 'es',
    // activeTab: the popup reads the current tab's address and its blocked count, on click only.
    permissions: ['storage', 'scripting', 'activeTab', 'declarativeNetRequest', 'declarativeNetRequestFeedback'],
    declarative_net_request: {
      rule_resources: [{ id: 'network', enabled: true, path: 'generated/network.json' }],
    },
    host_permissions: hostPatterns,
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
      : {}),
  }),
  vite: () => ({
    // uBlock Origin scriptlets read this free identifier; Frii has no logger channel.
    define: { scriptletGlobals: '({})' },
  }),
});
