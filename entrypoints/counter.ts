// Runs in the extension's isolated world on covered sites and counts the elements
// Frii's hiding rules matched, so the popup can show a number. It reads nothing else.
import data from '../generated/scriptlets.json';
import { appliesTo } from '../lib/run-scriptlets';
import { HIDDEN_MESSAGE, MAX_DELTA, type HiddenMessage } from '../lib/stats';

export default defineUnlistedScript(() => {
  const host = location.hostname;
  const selectors = data.scopedSelectors.filter((s) => appliesTo(s, host)).map((s) => s.selector);
  const seen = new WeakSet<Element>();
  let fresh = true;

  const scan = (): void => {
    let delta = 0;
    for (const selector of selectors) {
      let found: NodeListOf<Element>;
      try {
        found = document.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const el of found) {
        if (seen.has(el)) continue;
        seen.add(el);
        delta++;
      }
    }
    if (delta === 0 && !fresh) return;
    const message: HiddenMessage = { type: HIDDEN_MESSAGE, delta: Math.min(delta, MAX_DELTA), fresh };
    fresh = false;
    // The background may be restarting; the next scan reports again.
    browser.runtime.sendMessage(message).catch(() => {});
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = (): void => {
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      scan();
    }, 1000);
  };

  scan();
  if (selectors.length !== 0) {
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  }
});
