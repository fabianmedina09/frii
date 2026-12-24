import { browser } from 'wxt/browser';
import { loadTranslator } from '../../../common/i18n';
import { BROWSER_NEWTAB, MAX_LINKS, addLink, clockText, dateText, greetingKey, linkFrom, removeLink, type Link } from '../../lib/newtab';
import { getLinks, getNewTab, setLinks } from '../../lib/settings';
import { tileHue } from '../../lib/tech';

// The new tab page: a clock, a search box and the person's own shortcuts. It reads and sends
// nothing; the search goes through the browser's own search engine.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function start(): Promise<void> {
  // Off until chosen in the settings: the tab goes back to the browser's own page.
  if (!(await getNewTab())) {
    await browser.tabs.update({ url: BROWSER_NEWTAB });
    return;
  }
  const { lang, t } = await loadTranslator();
  document.documentElement.lang = lang;
  document.title = t('newTabTitle');

  const tick = (): void => {
    const now = new Date();
    $('greeting').textContent = t(greetingKey(now.getHours()));
    $('clock').textContent = clockText(now, lang);
    $('date').textContent = dateText(now, lang);
  };
  tick();
  setInterval(tick, 1000);

  const query = $<HTMLInputElement>('query');
  query.placeholder = t('searchPlaceholder');
  query.setAttribute('aria-label', t('searchPlaceholder'));
  $('search').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = query.value.trim();
    if (text !== '') void browser.search.query({ text, disposition: 'CURRENT_TAB' });
  });

  let links = await getLinks();
  const form = $<HTMLFormElement>('link-form');
  const nameInput = $<HTMLInputElement>('link-name');
  const urlInput = $<HTMLInputElement>('link-url');
  $('link-name-label').textContent = t('linkName');
  $('link-url-label').textContent = t('linkUrl');
  $('link-save').textContent = t('save');
  $('link-cancel').textContent = t('cancel');
  $('link-error').textContent = t('linkInvalid');

  function tile(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'tile';
    el.textContent = text;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  function label(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'label';
    el.textContent = text;
    return el;
  }
  function item(link: Link, index: number): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'link';
    const a = document.createElement('a');
    a.href = link.url;
    a.title = link.url;
    const initial = tile([...link.name][0]?.toUpperCase() ?? '');
    initial.style.background = `hsl(${tileHue(link.name)} 55% 42%)`;
    a.append(initial, label(link.name));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '×';
    remove.title = t('removeLink', link.name);
    remove.setAttribute('aria-label', t('removeLink', link.name));
    remove.addEventListener('click', async () => {
      links = await setLinks(removeLink(links, index));
      draw();
    });
    wrap.append(a, remove);
    return wrap;
  }
  function closeForm(): void {
    form.hidden = true;
    form.reset();
    $('link-error').hidden = true;
  }
  function draw(): void {
    const nodes = links.map(item);
    if (links.length < MAX_LINKS) {
      const add = document.createElement('button');
      add.type = 'button';
      add.id = 'add-link';
      add.className = 'add';
      add.append(tile('+'), label(t('addLink')));
      add.addEventListener('click', () => {
        form.hidden = false;
        nameInput.focus();
      });
      nodes.push(add);
    }
    $('links').replaceChildren(...nodes);
  }
  $('link-cancel').addEventListener('click', closeForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const link = linkFrom(nameInput.value, urlInput.value);
    $('link-error').hidden = link !== null;
    if (link === null) return;
    links = await setLinks(addLink(links, link));
    closeForm();
    draw();
  });
  draw();

  document.body.dataset.ready = 'true';
  query.focus();
}

void start();
