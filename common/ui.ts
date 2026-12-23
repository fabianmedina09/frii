// Small pieces of interface shared by the popups of Frii and Frii Tools.
import { LANGS, type Lang } from './i18n';

const calm = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

/** Values a count passes through on its way up; just the target when motion is unwanted. */
export function countSteps(from: number, to: number, steps: number): number[] {
  if (steps <= 1 || to <= from) return [to];
  return Array.from({ length: steps }, (_, i) => Math.round(from + ((to - from) * (1 - (1 - (i + 1) / steps) ** 3))));
}

/** Counts a number up to its value, once, in under half a second. */
export function countUp(element: HTMLElement, to: number, format: (n: number) => string): void {
  const from = Number(element.dataset.value ?? '0');
  element.dataset.value = String(to);
  // A newer count takes over from one still running, and a page nobody sees does not animate.
  const run = String(Number(element.dataset.run ?? '0') + 1);
  element.dataset.run = run;
  const steps = countSteps(from, to, calm() || document.hidden ? 1 : 24);
  let i = 0;
  const tick = (): void => {
    if (element.dataset.run !== run) return;
    element.textContent = format(steps[i] ?? to);
    if (++i < steps.length) requestAnimationFrame(tick);
  };
  tick();
}

/** A small group of buttons where one is chosen. */
export function segmented<T extends string>(options: { value: T; label: string }[], current: T, onPick: (value: T) => void): HTMLElement {
  const group = document.createElement('div');
  group.className = 'seg';
  group.setAttribute('role', 'group');
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.dataset.value = option.value;
    button.setAttribute('aria-pressed', String(option.value === current));
    button.addEventListener('click', () => {
      for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button));
      onPick(option.value);
    });
    group.append(button);
  }
  return group;
}

/** The two-language control of the settings panel. */
export function languageControl(current: Lang, onPick: (lang: Lang) => void): HTMLElement {
  const group = segmented(LANGS.map((lang) => ({ value: lang, label: lang === 'es' ? 'Español' : 'English' })), current, onPick);
  for (const button of group.querySelectorAll('button')) button.dataset.lang = button.dataset.value;
  return group;
}

/** Makes a label explain itself on hover or focus: dotted underline, no icon. */
export function explain(element: HTMLElement, text: string): void {
  element.classList.add('tip');
  element.dataset.tip = text;
  element.tabIndex = 0;
}

export interface FooterText {
  /** "Frii 0.0.1". */
  about: string;
  /** Shown beside the links, such as the date of the filters. */
  note?: string;
  donate: string;
  report: string;
  reportUrl: string;
  license: string;
}

export const DONATE_URL = 'https://github.com/sponsors/fabianmedina09';
export const SOURCE_URL = 'https://github.com/fabianmedina09/frii';

/** Address of a new issue with the version already written in. */
export function reportUrl(name: string, version: string, extra = ''): string {
  const body = `${name} ${version}\n${extra}Browser: \nSite: \n\nWhat happened:\n`;
  return `${SOURCE_URL}/issues/new?title=${encodeURIComponent(`${name}: `)}&body=${encodeURIComponent(body)}`;
}

/** The foot of both popups: what this is, how to support it, where to report, and its licence. */
export function footer(text: FooterText, year = new Date().getFullYear()): HTMLElement {
  const link = (id: string, label: string, href: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.id = id;
    a.textContent = label;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    return a;
  };
  const line = (...children: (HTMLElement | string)[]): HTMLElement => {
    const p = document.createElement('p');
    p.append(...children);
    return p;
  };
  const el = document.createElement('footer');
  const links = document.createElement('span');
  links.className = 'links';
  links.append(link('donate', text.donate, DONATE_URL), link('report', text.report, text.reportUrl));
  const note = document.createElement('span');
  note.textContent = text.note ?? '';
  const top = line(note, links);
  top.className = 'foot-top';
  const about = document.createElement('span');
  about.id = 'about';
  about.textContent = text.about;
  const legal = line(`© ${year} Floki · `, about, ' · ', link('license', text.license, `${SOURCE_URL}/blob/main/LICENSE`));
  legal.className = 'foot-legal';
  el.append(top, legal);
  return el;
}
