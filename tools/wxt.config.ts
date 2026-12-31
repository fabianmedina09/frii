import { defineConfig } from 'wxt';

// Frii Tools: small tools for people who build for the web. Access to pages is asked at
// install, for the speed keys; they can be switched off in the settings.
export default defineConfig({
  // tools/ has no package.json of its own: the zip takes its name here and its version from the manifest.
  zip: { artifactTemplate: 'frii-tools-{{version}}-{{browser}}.zip' },
  manifest: ({ browser }) => ({
    name: 'Frii Tools',
    version: '0.0.5',
    description: '__MSG_extDescription__',
    default_locale: 'es',
    // activeTab: reading the current tab for the technology list, on a click in the popup only.
    // favicon: the new tab page shows each shortcut's logo from the browser's own store.
    // identity: opens Google's consent window when the person asks for their name and picture.
    permissions: ['storage', 'scripting', 'activeTab', ...(browser === 'firefox' ? [] : ['favicon', 'identity'])],
    // Asked at install: the speed keys and the speed shown over a video work in every page.
    host_permissions: ['http://*/*', 'https://*/*'],
    // The blocks of the new tab page (Chrome only) run what the person pasted in a page apart, with
    // no access to the extension. It loads pictures, sound and fonts; never scripts or data from
    // outside, and it cannot turn into another site (frame-src).
    ...(browser === 'firefox'
      ? {}
      : {
          sandbox: { pages: ['block.html'] },
          content_security_policy: {
            extension_pages: "script-src 'self'; object-src 'self'; frame-src 'self'",
            sandbox: "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data: blob:; media-src https: data: blob:; font-src https: data:",
          },
        }),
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
