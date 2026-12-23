// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const local = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: Record<string, unknown>) => void Object.assign(data, items),
  };
});
vi.mock('wxt/browser', () => ({
  browser: {
    storage: { local },
    i18n: { getUILanguage: () => 'en-US' },
    runtime: { getURL: (path: string) => `ext://frii${path}` },
  },
}));

import { fill, flatten, loadTranslator, pickLang, setLang } from '../common/i18n';
import { DONATE_URL, countSteps, countUp, explain, footer, languageControl, reportUrl, segmented } from '../common/ui';
import { removeFromHistory } from '../tools/lib/color';
import { cleanLayout, moveBefore, shown, toggled } from '../tools/lib/layout';
import { forgetColor, getLayout, rememberColor, setLayout } from '../tools/lib/settings';
import { applyRate, clampRate, readRate } from '../tools/lib/speed';

beforeEach(() => {
  for (const k of Object.keys(local.data)) delete local.data[k];
  document.body.innerHTML = '';
});

describe('language', () => {
  it('uses the chosen language, else the browser\'s', () => {
    expect(pickLang('es', 'en-US')).toBe('es');
    expect(pickLang(undefined, 'es-CO')).toBe('es');
    expect(pickLang('fr', 'pt-BR')).toBe('en');
  });
  it('reads message files and fills substitutions', () => {
    expect(flatten({ a: { message: 'Hola $1' }, b: {}, c: null })).toEqual({ a: 'Hola $1' });
    expect(flatten(null)).toEqual({});
    expect(fill('Activo en $1', 'example.org')).toBe('Activo en example.org');
    expect(fill('Hola $1', '$&')).toBe('Hola $&');
  });
  it('loads the messages of the chosen language', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return { json: async () => ({ hi: { message: url.includes('/es/') ? 'Hola $1' : 'Hello $1' } }) };
    });
    expect((await loadTranslator()).t('hi', 'F')).toBe('Hello F');
    await setLang('es');
    const { lang, t } = await loadTranslator();
    expect([lang, t('hi', 'F'), t('missing')]).toEqual(['es', 'Hola F', '']);
    expect(asked.at(-1)).toBe('ext://frii/_locales/es/messages.json');
    vi.unstubAllGlobals();
  });
});

describe('shared interface pieces', () => {
  it('counts up to the value, or jumps when motion is unwanted', () => {
    expect(countSteps(0, 10, 1)).toEqual([10]);
    expect(countSteps(5, 3, 24)).toEqual([3]);
    const steps = countSteps(0, 100, 10);
    expect(steps).toHaveLength(10);
    expect(steps.at(-1)).toBe(100);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });
  it('writes the final number', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const el = document.createElement('p');
    countUp(el, 1234, (n) => `${n}!`);
    vi.unstubAllGlobals();
    expect(el.textContent).toBe('1234!');
    expect(el.dataset.value).toBe('1234');
  });
  it('builds the language control and reports the pick', () => {
    const picked: string[] = [];
    const control = languageControl('es', (l) => picked.push(l));
    const buttons = [...control.querySelectorAll('button')];
    expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Español', 'true'], ['English', 'false']]);
    buttons[1]?.click();
    expect(picked).toEqual(['en']);
  });
  it('builds a group where one option is chosen', () => {
    const picked: string[] = [];
    const group = segmented([{ value: 'week', label: 'Semana' }, { value: 'all', label: 'Total' }], 'week', (v) => picked.push(v));
    const buttons = [...group.querySelectorAll('button')];
    buttons[1]?.click();
    expect(picked).toEqual(['all']);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });
  it('builds the foot: version, support, report and licence', () => {
    const url = reportUrl('Frii Tools', '0.0.1');
    expect(decodeURIComponent(url)).toContain('Frii Tools 0.0.1');
    const el = footer({ about: 'Frii 0.0.1', note: 'Filtros del 2026-12-23', donate: 'Apoyar', report: 'Reportar', reportUrl: url, license: 'Licencia GPL-3.0' }, 2026);
    expect(el.querySelector('#about')?.textContent).toBe('Frii 0.0.1');
    expect(el.querySelector<HTMLAnchorElement>('#donate')?.href).toBe(DONATE_URL);
    expect(el.querySelector<HTMLAnchorElement>('#report')?.href).toBe(url);
    expect(el.textContent).toContain('Filtros del 2026-12-23');
    expect(el.querySelector('.foot-legal')?.textContent).toBe('© 2026 Floki · Frii 0.0.1 · Licencia GPL-3.0');
    expect(el.querySelector('.foot-top')?.textContent).toBe('Filtros del 2026-12-23ApoyarReportar');
    expect(footer({ about: 'A', donate: 'd', report: 'r', reportUrl: url, license: 'l' }).querySelectorAll('p')).toHaveLength(2);
  });
  it('makes a label explain itself, reachable by keyboard', () => {
    const el = document.createElement('span');
    explain(el, 'Qué hace');
    expect([el.className, el.dataset.tip, el.tabIndex]).toEqual(['tip', 'Qué hace', 0]);
  });
});

describe('layout of Frii Tools', () => {
  it('always holds every section once', () => {
    expect(cleanLayout(undefined)).toEqual({ order: ['color', 'speed', 'tech'], hidden: [], collapsed: [] });
    expect(cleanLayout({ order: ['tech', 'tech', 'x'], hidden: ['speed', 5], collapsed: 'no' })).toEqual({
      order: ['tech', 'color', 'speed'],
      hidden: ['speed'],
      collapsed: [],
    });
  });
  it('moves a section before another, or to the end', () => {
    const base = cleanLayout(undefined);
    expect(moveBefore(base, 'tech', 'color').order).toEqual(['tech', 'color', 'speed']);
    expect(moveBefore(base, 'color', null).order).toEqual(['speed', 'tech', 'color']);
    expect(moveBefore(base, 'speed', 'speed')).toBe(base);
  });
  it('hides, folds and lists what shows', () => {
    expect(toggled([], 'tech')).toEqual(['tech']);
    expect(toggled(['tech', 'color'], 'tech')).toEqual(['color']);
    expect(shown({ order: ['tech', 'color', 'speed'], hidden: ['color'], collapsed: [] })).toEqual(['tech', 'speed']);
  });
  it('is remembered', async () => {
    await setLayout({ order: ['tech', 'color', 'speed'], hidden: ['speed'], collapsed: ['color'] });
    expect(await getLayout()).toEqual({ order: ['tech', 'color', 'speed'], hidden: ['speed'], collapsed: ['color'] });
  });
});

describe('saved colours', () => {
  it('takes one out', async () => {
    expect(removeFromHistory(['#111111', '#222222'], '#222')).toEqual(['#111111']);
    await rememberColor('#111111');
    await rememberColor('#222222');
    expect(await forgetColor('#111111')).toEqual(['#222222']);
  });
});

describe('speed from the popup', () => {
  it('accepts a typed speed within limits', () => {
    expect(clampRate('1,5')).toBe(1.5);
    expect(clampRate('40')).toBe(16);
    expect(clampRate(0.01)).toBe(0.1);
    expect(clampRate('abc')).toBe(0);
    expect(clampRate('-2')).toBe(0);
  });
  it('reads and sets the speed of the media in the page', () => {
    expect(readRate()).toBeNull();
    expect(applyRate(2)).toBeNull();
    document.body.innerHTML = '<audio></audio><video></video>';
    expect(readRate()).toBe(1);
    expect(applyRate(1.5)).toBe(1.5);
    expect([...document.querySelectorAll<HTMLMediaElement>('video, audio')].map((m) => m.playbackRate)).toEqual([1.5, 1.5]);
  });
});
