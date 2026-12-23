import { browser } from 'wxt/browser';
import { loadTranslator, setLang } from '../../common/i18n';
import { countUp, explain, languageControl } from '../../common/ui';
import { OPTIONAL_LISTS } from '../../lib/lists';
import { getLists, getPausedSites, isEnabled, setEnabled, setList, setSitePaused } from '../../lib/settings';
import { isPaused, siteOf } from '../../lib/sites';
import { getTabBlocked, getTabCount, getTotal } from '../../lib/stats';

const { lang, t } = await loadTranslator();
document.documentElement.lang = lang;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const format = new Intl.NumberFormat(lang);

const checkbox = $<HTMLInputElement>('enabled');
checkbox.setAttribute('aria-label', t('toggleLabel'));

// activeTab reveals the current tab's address for this click only. Frii acts on web pages;
// browser pages and other extensions are out of reach.
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const host = siteOf(tab?.url ?? '');

async function render(): Promise<void> {
  const enabled = await isEnabled();
  checkbox.checked = enabled;
  const sitePaused = host !== '' && isPaused(await getPausedSites(), host);
  const state = !enabled ? 'paused' : host === '' ? 'uncovered' : sitePaused ? 'site-paused' : 'active';
  document.body.dataset.state = state;
  $('site').textContent =
    state === 'paused'
      ? t('statePaused')
      : state === 'uncovered'
        ? t('stateUncovered')
        : state === 'site-paused'
          ? t('stateSitePaused', host)
          : t('stateActive', host);
  const siteToggle = $<HTMLButtonElement>('site-toggle');
  siteToggle.hidden = state !== 'active' && state !== 'site-paused';
  siteToggle.textContent = t(sitePaused ? 'resumeSite' : 'pauseSite');
  siteToggle.dataset.paused = String(sitePaused);
  if (state === 'active' && tab?.id !== undefined) {
    countUp($('count'), (await getTabCount(tab.id)) + (await getTabBlocked(tab.id)), (n) => format.format(n));
    $('count-label').textContent = t('hiddenInTab');
  }
  const lists = await getLists();
  for (const name of OPTIONAL_LISTS) $<HTMLInputElement>(`list-${name}`).checked = lists.includes(name);
  $('total-label').textContent = t('totalLabel');
  countUp($('total'), await getTotal(), (n) => format.format(n));
}

const showReloadHint = (): void => {
  if (host === '') return;
  $('reload-hint').textContent = t('reloadHint');
  $('reload-hint').hidden = false;
};
const settingsToggle = $<HTMLButtonElement>('settings-toggle');
settingsToggle.setAttribute('aria-label', t('settings'));
settingsToggle.title = t('settings');
settingsToggle.addEventListener('click', () => {
  const open = $('settings').hidden;
  $('settings').hidden = !open;
  settingsToggle.setAttribute('aria-expanded', String(open));
});
$('language-label').textContent = t('language');
$('language').append(
  languageControl(lang, async (next) => {
    await setLang(next);
    location.reload();
  }),
);
explain($('list-cookies-label'), t('tipCookies'));
explain($('list-annoyances-label'), t('tipAnnoyances'));
$('extras-title').textContent = t('extrasTitle');
for (const name of OPTIONAL_LISTS) {
  $(`list-${name}-label`).textContent = t(name === 'cookies' ? 'listCookies' : 'listAnnoyances');
  const input = $<HTMLInputElement>(`list-${name}`);
  input.addEventListener('change', async () => {
    await setList(name, input.checked);
    showReloadHint();
  });
}

await render();
browser.storage.onChanged.addListener(() => void render());
$<HTMLButtonElement>('site-toggle').addEventListener('click', async (event) => {
  const paused = (event.currentTarget as HTMLButtonElement).dataset.paused === 'true';
  await setSitePaused(host, !paused);
  $('reload-hint').textContent = t('reloadHint');
  $('reload-hint').hidden = false;
});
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

$('donate').textContent = t('donate');
const report = $<HTMLAnchorElement>('report');
report.textContent = t('report');
const body = `Frii ${version}\nFilters: ${filtersDate}\nBrowser: \nSite: \n\nWhat happened:\n`;
report.href = `https://github.com/fabianmedina09/frii/issues/new?title=${encodeURIComponent('Blocking failed')}&body=${encodeURIComponent(body)}`;
