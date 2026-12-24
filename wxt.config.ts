import { defineConfig } from 'wxt';

export default defineConfig({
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
      : {}),
  }),
  vite: () => ({
    // uBlock Origin scriptlets read this free identifier; Frii has no logger channel.
    define: { scriptletGlobals: '({})' },
  }),
});
