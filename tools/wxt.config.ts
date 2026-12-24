import { defineConfig } from 'wxt';

// Frii Tools: small tools for people who build for the web. Access to pages is asked at
// install, for the speed keys; they can be switched off in the settings.
export default defineConfig({
  // tools/ has no package.json of its own: the zip takes its name here and its version from the manifest.
  zip: { artifactTemplate: 'frii-tools-{{version}}-{{browser}}.zip' },
  manifest: ({ browser }) => ({
    name: 'Frii Tools',
    version: '0.0.1',
    description: '__MSG_extDescription__',
    default_locale: 'es',
    // activeTab: reading the current tab for the technology list, on a click in the popup only.
    // favicon: the new tab page shows each shortcut's logo from the browser's own store.
    permissions: ['storage', 'scripting', 'activeTab', ...(browser === 'firefox' ? [] : ['favicon'])],
    // Asked at install: the speed keys and the speed shown over a video work in every page.
    host_permissions: ['http://*/*', 'https://*/*'],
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
