import { defineConfig } from 'wxt';

// Frii Tools: small tools for people who build for the web. Each tool is off until chosen,
// and the extension asks for access to pages only when a tool that needs it is switched on.
export default defineConfig({
  manifest: ({ browser }) => ({
    name: 'Frii Tools',
    version: '0.0.1',
    description: '__MSG_extDescription__',
    default_locale: 'es',
    // activeTab: reading the current tab for the technology list, on a click in the popup only.
    permissions: ['storage', 'scripting', 'activeTab'],
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'frii-tools@fabianmedina09.github.io',
              strict_min_version: '128.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {}),
  }),
});
