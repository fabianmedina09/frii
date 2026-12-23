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
  const steps = countSteps(from, to, calm() ? 1 : 24);
  let i = 0;
  const tick = (): void => {
    element.textContent = format(steps[i] ?? to);
    if (++i < steps.length) requestAnimationFrame(tick);
  };
  tick();
}

/** The two-language control of the settings panel. */
export function languageControl(current: Lang, onPick: (lang: Lang) => void): HTMLElement {
  const group = document.createElement('div');
  group.className = 'seg';
  group.setAttribute('role', 'group');
  for (const lang of LANGS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = lang === 'es' ? 'Español' : 'English';
    button.setAttribute('aria-pressed', String(lang === current));
    button.dataset.lang = lang;
    button.addEventListener('click', () => onPick(lang));
    group.append(button);
  }
  return group;
}

/** Makes a label explain itself on hover or focus: dotted underline, no icon. */
export function explain(element: HTMLElement, text: string): void {
  element.classList.add('tip');
  element.dataset.tip = text;
  element.tabIndex = 0;
}
