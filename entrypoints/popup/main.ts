import { browser } from 'wxt/browser';
import { isEnabled, setEnabled } from '../../lib/settings';
import { getTabBlocked, getTabCount, getTotal } from '../../lib/stats';

type MessageKey = Parameters<typeof browser.i18n.getMessage>[0];
const t = (key: MessageKey, sub?: string) => browser.i18n.getMessage(key, sub);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const format = new Intl.NumberFormat(browser.i18n.getUILanguage());

const checkbox = $<HTMLInputElement>('enabled');
checkbox.setAttribute('aria-label', t('toggleLabel'));

// activeTab reveals the current tab's address for this click only. Frii acts on web pages;
// browser pages and other extensions are out of reach.
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
let host = '';
try {
  const url = new URL(tab?.url ?? '');
  if (url.protocol === 'https:' || url.protocol === 'http:') host = url.hostname.replace(/^www\./, '');
} catch {
  // No readable address: treated as a page Frii does not act on.
}

async function render(): Promise<void> {
  const enabled = await isEnabled();
  checkbox.checked = enabled;
  const state = !enabled ? 'paused' : host === '' ? 'uncovered' : 'active';
  document.body.dataset.state = state;
  $('site').textContent =
    state === 'paused' ? t('statePaused') : state === 'uncovered' ? t('stateUncovered') : t('stateActive', host);
  if (state === 'active' && tab?.id !== undefined) {
    $('count').textContent = format.format((await getTabCount(tab.id)) + (await getTabBlocked(tab.id)));
    $('count-label').textContent = t('hiddenInTab');
  }
  $('total-label').textContent = t('totalLabel');
  $('total').textContent = format.format(await getTotal());
}

await render();
browser.storage.onChanged.addListener(() => void render());
checkbox.addEventListener('change', async () => {
  await setEnabled(checkbox.checked);
  if (host !== '') {
    $('reload-hint').textContent = t('reloadHint');
    $('reload-hint').hidden = false;
  }
});

const version = browser.runtime.getManifest().version;
let filtersDate = '';
try {
  const meta = await (await fetch(browser.runtime.getURL('/generated/meta.json'))).json();
  filtersDate = String(meta.filters.date).slice(0, 10);
  $('filters-date').textContent = t('filtersDate', filtersDate);
} catch {
  // The date is informative only.
}

const report = $<HTMLAnchorElement>('report');
report.textContent = t('report');
const body = `Frii ${version}\nFilters: ${filtersDate}\nBrowser: \nSite: \n\nWhat happened:\n`;
report.href = `https://github.com/fabianmedina09/frii/issues/new?title=${encodeURIComponent('Blocking failed')}&body=${encodeURIComponent(body)}`;
