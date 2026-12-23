// Language shared by Frii and Frii Tools. The browser picks an extension's language from its
// own; to let the person choose, the popups read the message files themselves.
import { browser } from 'wxt/browser';

export const LANGS = ['es', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_KEY = 'lang';

/** The chosen language, or the browser's when none was chosen: Spanish for "es-*", else English. */
export function pickLang(stored: unknown, ui: string): Lang {
  if (LANGS.includes(stored as Lang)) return stored as Lang;
  return ui.toLowerCase().startsWith('es') ? 'es' : 'en';
}

/** Puts the substitution where the message says "$1". */
export const fill = (message: string, sub = ''): string => message.replace(/\$1/g, () => sub);

export type Messages = Record<string, string>;
/** The message file as shipped, flattened to key -> text. */
export function flatten(raw: unknown): Messages {
  const out: Messages = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [key, value] of Object.entries(raw)) {
    const message = (value as { message?: unknown } | null)?.message;
    if (typeof message === 'string') out[key] = message;
  }
  return out;
}

export interface Translator {
  lang: Lang;
  t: (key: string, sub?: string) => string;
}

export async function loadTranslator(): Promise<Translator> {
  const stored = (await browser.storage.local.get(LANG_KEY))[LANG_KEY];
  const lang = pickLang(stored, browser.i18n.getUILanguage());
  const url = browser.runtime.getURL(`/_locales/${lang}/messages.json` as Parameters<typeof browser.runtime.getURL>[0]);
  const messages = flatten(await (await fetch(url)).json());
  return { lang, t: (key, sub) => fill(messages[key] ?? '', sub) };
}

export async function setLang(lang: Lang): Promise<void> {
  await browser.storage.local.set({ [LANG_KEY]: lang });
}
