// Draws the pictures the Chrome Web Store asks for, from the built extensions: screenshots of
// 1280 by 800 and a small tile of 440 by 280, in Spanish and in English. Nothing here ships.
//   pnpm build && pnpm build:tools && pnpm store:assets   ->   store/assets/<extension>/<lang>/
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const font = readFileSync(join(root, 'node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2')).toString('base64');
const b64 = (file) => readFileSync(file).toString('base64');

const TEXT = {
  frii: {
    accent: ['#3fe3b4', '#0a8f8a', '#0c2a33'],
    es: {
      tile: 'Bloqueador de anuncios libre',
      shots: [
        ['Navega sin anuncios ni rastreadores', 'Bloquea anuncios, rastreadores, avisos de cookies y otras molestias. Sin plan pago y sin anuncios aceptables.'],
        ['Tú decides, sitio por sitio', 'Pausa Frii en un sitio con un clic y mira cuánto se bloqueó esta semana, este mes o en total.'],
      ],
    },
    en: {
      tile: 'Free and open ad blocker',
      shots: [
        ['Browse without ads or trackers', 'Blocks ads, trackers, cookie notices and other annoyances. No paid plan and no acceptable ads.'],
        ['You decide, site by site', 'Pause Frii on a site with one click and see how much was blocked this week, this month or in total.'],
      ],
    },
  },
  tools: {
    accent: ['#6aa5ff', '#2f63e6', '#162c84'],
    es: {
      tile: 'Herramientas pequeñas para la web',
      shots: [
        ['Color, velocidad de video y tecnologías', 'Toma un color de la pantalla, cambia la velocidad de cualquier video y mira con qué está hecha una página.'],
        ['Todo se ajusta a tu gusto', 'Elige qué herramientas ver, las teclas de velocidad y el idioma. Sin anuncios y sin datos.'],
        ['Una nueva pestaña opcional', 'Saludo, reloj, clima y tus accesos rápidos. Viene apagada y se personaliza desde la misma página.'],
      ],
    },
    en: {
      tile: 'Small tools for the web',
      shots: [
        ['Colour, video speed and technologies', 'Pick a colour from the screen, change the speed of any video and see what a page is built with.'],
        ['Everything adjusts to your taste', 'Choose which tools show, the speed keys and the language. No ads and no data.'],
        ['An optional new tab page', 'Greeting, clock, weather and your shortcuts. It comes switched off and is customized on the page itself.'],
      ],
    },
  },
};

const page = (width, height, accent, body) => `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Outfit; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: ${width}px; height: ${height}px; display: flex; align-items: center; gap: 56px; padding: 0 88px; font-family: Outfit, sans-serif; color: #fff; background: radial-gradient(1200px 700px at 15% 0%, ${accent[1]}, ${accent[2]}); overflow: hidden; }
.words { flex: 1; }
.brand { display: flex; align-items: center; gap: 12px; margin-bottom: 28px; font-size: 26px; font-weight: 700; }
.brand img { width: 44px; height: 44px; }
h1 { font-size: 52px; line-height: 1.08; letter-spacing: -0.02em; font-weight: 700; }
p { margin-top: 20px; font-size: 22px; line-height: 1.4; color: rgb(255 255 255 / 0.86); max-width: 520px; }
.shot { flex: none; border-radius: 18px; box-shadow: 0 30px 80px rgb(0 0 0 / 0.45); display: block; }
.tile { justify-content: center; text-align: center; flex-direction: column; gap: 14px; padding: 0 28px; }
.tile img { width: 84px; height: 84px; }
.tile strong { font-size: 40px; letter-spacing: -0.02em; }
.tile span { font-size: 19px; color: rgb(255 255 255 / 0.9); }
</style><body${body}`;

async function withExtension(dir, run) {
  const profile = mkdtempSync(join(tmpdir(), 'frii-store-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await run(context, worker, `chrome-extension://${new URL(worker.url()).host}`);
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

/** A stand-in site, so the popups have a page to talk about. */
async function demoSite(context) {
  await context.route('https://shop.example.org/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: { server: 'cloudflare', 'cf-ray': '1' },
      body: '<!doctype html><title>Shop</title><meta name="generator" content="WordPress 6.7"><script src="/wp-includes/js/jquery/jquery.min.js?ver=3.7.1"></script><script src="/static/react-18.3.1.js"></script><link href="/wp-content/themes/x.css"><video style="width:640px;height:360px"></video><script>window.React={version:"18.3.1"};window.jQuery={fn:{jquery:"3.7.1"}};</script>',
    }),
  );
  const site = await context.newPage();
  await site.goto('https://shop.example.org/');
  return site;
}

/** The popup as the toolbar would open it over the demo site. */
async function popup(context, worker, origin) {
  const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://shop.example.org/*' }))[0]);
  const view = await context.newPage();
  await view.setViewportSize({ width: 320, height: 640 });
  await view.addInitScript((active) => {
    chrome.tabs.query = async () => [active];
  }, { id: tab.id, url: tab.url });
  await view.goto(`${origin}/popup.html`);
  await view.waitForTimeout(1200);
  return view;
}

/** The popup alone, and the width to draw it at so it is whole inside the picture: 380 at most, less when it is tall. */
async function shotOf(view) {
  const height = await view.evaluate(() => document.body.scrollHeight);
  await view.setViewportSize({ width: 320, height });
  const data = (await view.screenshot({ scale: 'css' })).toString('base64');
  return { data, width: Math.min(380, Math.floor((320 * 690) / height)) };
}

async function compose(context, out, name, accent, icon, title, [heading, text], shot) {
  const canvas = await context.newPage();
  await canvas.setViewportSize({ width: 1280, height: 800 });
  await canvas.setContent(page(1280, 800, accent, `><div class="words"><div class="brand"><img src="data:image/png;base64,${icon}">${title}</div><h1>${heading}</h1><p>${text}</p></div><img class="shot" style="width:${shot.width}px" src="data:image/png;base64,${shot.data}">`));
  await canvas.screenshot({ path: join(out, name), type: 'png' });
  await canvas.close();
}

async function tile(context, out, accent, icon, title, text) {
  const canvas = await context.newPage();
  await canvas.setViewportSize({ width: 440, height: 280 });
  await canvas.setContent(page(440, 280, accent, ` class="tile"><img src="data:image/png;base64,${icon}"><strong>${title}</strong><span>${text}</span>`));
  await canvas.screenshot({ path: join(out, 'tile-440x280.png'), type: 'png' });
  await canvas.close();
}

for (const lang of ['es', 'en']) {
  // ── Frii ──────────────────────────────────────────────────────────────────
  await withExtension(join(root, '.output/chrome-mv3'), async (context, worker, origin) => {
    const out = join(root, 'store/assets/frii', lang);
    mkdirSync(out, { recursive: true });
    const icon = b64(join(root, 'public/icon/128.png'));
    const text = TEXT.frii[lang];
    await demoSite(context);
    const days = {};
    for (let i = 0; i < 20; i++) days[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 140 + ((i * 37) % 90);
    const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://shop.example.org/*' }))[0]);
    await worker.evaluate(
      async ({ lang, days, id }) => {
        await chrome.storage.local.set({ lang, hiddenTotal: 48213, hiddenDaily: days });
        await chrome.storage.session.set({ [`hidden:${id}`]: 23, [`blocked:${id}`]: 14 });
      },
      { lang, days, id: tab.id },
    );
    const main = await popup(context, worker, origin);
    await compose(context, out, '1.png', TEXT.frii.accent, icon, 'Frii', text.shots[0], await shotOf(main));
    await main.locator('#period button').nth(1).click().catch(() => {});
    await main.waitForTimeout(700);
    await compose(context, out, '2.png', TEXT.frii.accent, icon, 'Frii', text.shots[1], await shotOf(main));
    await tile(context, out, TEXT.frii.accent, icon, 'Frii', text.tile);
  });

  // ── Frii Tools ────────────────────────────────────────────────────────────
  await withExtension(join(root, 'tools/.output/chrome-mv3'), async (context, worker, origin) => {
    const out = join(root, 'store/assets/frii-tools', lang);
    mkdirSync(out, { recursive: true });
    const icon = b64(join(root, 'tools/public/icon/128.png'));
    const text = TEXT.tools[lang];
    await demoSite(context);
    await worker.evaluate((lang) => chrome.storage.local.set({ lang, colors: ['#2f63e6', '#3fe3b4', '#f8a81a', '#d6455d'] }), lang);
    const main = await popup(context, worker, origin);
    await main.locator('#tech-list .chip-tech').first().waitFor({ timeout: 8000 }).catch(() => {});
    await main.locator('.swatch').first().click().catch(() => {});
    await main.waitForTimeout(400);
    await compose(context, out, '1.png', TEXT.tools.accent, icon, 'Frii Tools', text.shots[0], await shotOf(main));
    await main.locator('#settings-toggle').click();
    await compose(context, out, '2.png', TEXT.tools.accent, icon, 'Frii Tools', text.shots[1], await shotOf(main));
    // The new tab page, with its own stand-in weather so nothing is asked of the network.
    await context.route(/open-meteo\.com/, (route) => route.fulfill({ json: { current: { temperature_2m: 19, weather_code: 2 } } }));
    await worker.evaluate(() =>
      chrome.storage.local.set({
        newtab: true,
        newtabConfig: { name: 'Ana', place: { name: 'Bogotá', lat: 4.61, lon: -74.08 } },
        groups: [{ name: 'Personal', links: ['Mail', 'Calendar', 'Docs', 'Music', 'News', 'Maps'].map((name) => ({ name, url: `https://${name.toLowerCase()}.example.org/` })) }, { name: 'Work', links: [] }],
        siteLogos: Object.fromEntries(['mail', 'calendar', 'docs', 'music', 'news', 'maps'].map((n) => [`https://${n}.example.org`, `none:${Date.now()}`])),
      }),
    );
    const tab = await context.newPage();
    await tab.setViewportSize({ width: 860, height: 620 });
    await tab.goto(`${origin}/newtab.html`);
    await tab.locator('#weather').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await compose(context, out, '3.png', TEXT.tools.accent, icon, 'Frii Tools', text.shots[2], { data: (await tab.screenshot()).toString('base64'), width: 600 });
    await tile(context, out, TEXT.tools.accent, icon, 'Frii Tools', text.tile);
  });
  console.log(`store assets: ${lang}`);
}
