// Runs in the extension's isolated world on every web page. It tells the background which
// ids and classes the page uses, so only the hiding rules that can match are applied, and
// counts what they hid. The rules themselves are inserted by the background as a user
// style sheet; this script changes nothing in the page.
import { COSMETIC_MESSAGE, MAX_KEYS, type CosmeticMessage } from '../lib/cosmetic';
import { HIDDEN_MESSAGE, MAX_DELTA, type HiddenMessage } from '../lib/stats';

export default defineUnlistedScript(() => {
  const isTop = window === window.top;
  const knownKeys = new Set<string>();
  const pendingKeys: string[] = [];
  const active: string[] = [];
  const counted = new WeakSet<Element>();
  let fresh = isTop;

  const note = (el: Element): void => {
    const keys = el.id ? [`#${el.id}`] : [];
    for (const c of el.classList) keys.push(`.${c}`);
    for (const key of keys) {
      if (knownKeys.has(key)) continue;
      knownKeys.add(key);
      pendingKeys.push(key);
    }
  };
  const survey = (root: Element): void => {
    note(root);
    for (const el of root.querySelectorAll('[id],[class]')) note(el);
  };

  const count = (): void => {
    let found: Iterable<Element> = [];
    if (active.length !== 0) {
      try {
        found = document.querySelectorAll(active.join(','));
      } catch {
        // One selector this browser rejects: count the rest one by one.
        const each: Element[] = [];
        for (const selector of active) {
          try {
            each.push(...document.querySelectorAll(selector));
          } catch {
            // Skipped.
          }
        }
        found = each;
      }
    }
    let delta = 0;
    for (const el of found) {
      if (counted.has(el)) continue;
      counted.add(el);
      delta++;
    }
    if (delta === 0 && !fresh) return;
    const message: HiddenMessage = { type: HIDDEN_MESSAGE, delta: Math.min(delta, MAX_DELTA), fresh };
    fresh = false;
    browser.runtime.sendMessage(message).catch(() => {});
  };

  let first = true;
  const ask = async (): Promise<void> => {
    if (!first && pendingKeys.length === 0) return;
    const message: CosmeticMessage = { type: COSMETIC_MESSAGE, keys: pendingKeys.splice(0, MAX_KEYS), first };
    first = false;
    try {
      const reply = (await browser.runtime.sendMessage(message)) as { selectors?: string[] } | undefined;
      if (Array.isArray(reply?.selectors)) active.push(...reply.selectors);
    } catch {
      // The background may be restarting; the next change in the page asks again.
    }
    if (pendingKeys.length !== 0) await ask();
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const queue: Element[] = [];
  const flush = async (): Promise<void> => {
    timer = undefined;
    for (const el of queue.splice(0)) if (el.isConnected) survey(el);
    await ask();
    count();
  };
  const schedule = (): void => {
    timer ??= setTimeout(() => void flush(), 150);
  };

  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node instanceof Element) queue.push(node);
      // A class or id set after the element was added (ads often arrive this way).
      if (record.type === 'attributes' && record.target instanceof Element) note(record.target);
    }
    if (queue.length !== 0 || pendingKeys.length !== 0) schedule();
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'id'] });

  if (document.documentElement) queue.push(document.documentElement);
  void flush();
});
