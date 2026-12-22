import { browser } from 'wxt/browser';
import { isEnabled, setEnabled } from '../../lib/settings';

type MessageKey = Parameters<typeof browser.i18n.getMessage>[0];
const t = (key: MessageKey, sub?: string) => browser.i18n.getMessage(key, sub);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const checkbox = $<HTMLInputElement>('enabled');
const state = $('state');
const hint = $('reload-hint');

function render(enabled: boolean): void {
  checkbox.checked = enabled;
  state.textContent = t(enabled ? 'stateOn' : 'stateOff');
}

render(await isEnabled());
checkbox.addEventListener('change', async () => {
  await setEnabled(checkbox.checked);
  render(checkbox.checked);
  hint.textContent = t('reloadHint');
  hint.hidden = false;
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
