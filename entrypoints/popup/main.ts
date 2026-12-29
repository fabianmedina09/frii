import { browser } from 'wxt/browser';
import { loadTranslator, setLang } from '../../common/i18n';
import { getSync, setSync } from '../../common/sync';
import { countUp, explain, footer, languageControl, reportUrl, segmented } from '../../common/ui';
import { OPTIONAL_LISTS } from '../../lib/lists';
import { getLists, getPausedSites, isEnabled, setEnabled, setList, setSitePaused } from '../../lib/settings';
import { isPaused, siteOf } from '../../lib/sites';
import { PERIODS, countSize, countText, getCount, getPeriod, getTabCount, refreshBlocked, resetCounts, setPeriod, type Period } from '../../lib/stats';

const { lang, t } = await loadTranslator();
document.documentElement.lang = lang;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const format = { format: (n: number): string => countText(n, lang) };

const checkbox = $<HTMLInputElement>('enabled');
checkbox.setAttribute('aria-label', t('toggleLabel'));

// activeTab reveals the current tab's address for this click only. Frii acts on web pages;
// browser pages and other extensions are out of reach.
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const host = siteOf(tab?.url ?? '');
let period: Period = await getPeriod();
// One read of what the browser blocked, when the popup opens: it also brings the totals up to now.
const blockedInTab = tab?.id !== undefined && host !== '' ? await refreshBlocked(tab.id) : 0;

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
  siteToggle.title = t(sitePaused ? 'resumeSite' : 'pauseSite');
  siteToggle.setAttribute('aria-label', siteToggle.title);
  siteToggle.dataset.paused = String(sitePaused);
  if (state === 'active' && tab?.id !== undefined) {
    countUp($('count'), (await getTabCount(tab.id)) + blockedInTab, (n) => format.format(n));
    $('count-label').textContent = t('hiddenInTab');
  }
  const lists = await getLists();
  for (const name of OPTIONAL_LISTS) $<HTMLInputElement>(`list-${name}`).checked = lists.includes(name);
  $('total-label').textContent = t('totalLabel');
  const total = await getCount(period);
  $('total').dataset.size = countSize(format.format(total));
  countUp($('total'), total, (n) => format.format(n));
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
  // The settings take the whole window while they are open.
  for (const part of document.querySelectorAll<HTMLElement>('.stats, #hero, .extras')) part.hidden = open;
  settingsToggle.setAttribute('aria-expanded', String(open));
});
$('language-label').textContent = t('language');
$('language').append(
  languageControl(lang, async (next) => {
    await setLang(next);
    location.reload();
  }),
);
$('sync-label').textContent = t('syncLabel');
explain($('sync-label'), t('syncNote'));
const syncSwitch = $<HTMLInputElement>('sync');
syncSwitch.checked = await getSync();
syncSwitch.addEventListener('change', () => void setSync(syncSwitch.checked));
const PERIOD_LABELS: Record<Period, string> = { week: t('periodWeek'), month: t('periodMonth'), all: t('periodAll') };
$('period').append(
  segmented(PERIODS.map((value) => ({ value, label: PERIOD_LABELS[value] })), period, async (next) => {
    period = next;
    $('total').dataset.value = '0';
    await setPeriod(next);
    await render();
  }),
);
const reset = $<HTMLButtonElement>('reset');
$('reset-label').textContent = t('resetLabel');
reset.textContent = t('reset');
reset.addEventListener('click', async () => {
  // The first click asks, the second one does it.
  if (reset.dataset.armed !== 'true') {
    reset.dataset.armed = 'true';
    reset.textContent = t('resetConfirm');
    return;
  }
  reset.dataset.armed = 'false';
  reset.textContent = t('reset');
  await resetCounts();
});
reset.addEventListener('blur', () => {
  reset.dataset.armed = 'false';
  reset.textContent = t('reset');
});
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
} catch {
  // The date is informative only.
}
document.body.append(
  footer({
    about: `Frii ${version}`,
    note: filtersDate === '' ? '' : t('filtersDate', filtersDate),
    donate: t('donate'),
    report: t('report'),
    reportUrl: reportUrl('Frii', version, `Filters: ${filtersDate}\n`),
    license: t('license'),
  }),
);
