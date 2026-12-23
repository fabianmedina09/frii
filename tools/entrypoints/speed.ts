import { changeFor, label, nextRate } from '../lib/speed';

// Runs in pages while the speed tool is on. It only listens for S and D, and only acts when
// the page has a video or audio; it reads nothing from the page and sends nothing anywhere.
export default defineUnlistedScript(() => {
  const FLAG = '__friiToolsSpeed';
  const scope = window as unknown as Record<string, unknown>;
  if (scope[FLAG] === true) return;
  scope[FLAG] = true;

  let badge: HTMLElement | undefined;
  let hide: ReturnType<typeof setTimeout> | undefined;

  /** Shows the new speed over the media for a moment, in a closed shadow tree of its own. */
  function show(media: HTMLMediaElement, text: string): void {
    if (badge === undefined) {
      const host = document.createElement('div');
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none';
      const root = host.attachShadow({ mode: 'closed' });
      badge = document.createElement('div');
      badge.style.cssText =
        'padding:4px 8px;border-radius:6px;background:rgb(12 42 51 / 0.85);color:#fff;font:600 13px/1.2 system-ui,sans-serif';
      root.append(badge);
      document.documentElement.append(host);
    }
    const host = (badge.getRootNode() as ShadowRoot).host as HTMLElement;
    const box = media.getBoundingClientRect();
    host.style.left = `${Math.max(8, box.left + 8)}px`;
    host.style.top = `${Math.max(8, box.top + 8)}px`;
    host.style.display = 'block';
    badge.textContent = text;
    clearTimeout(hide);
    hide = setTimeout(() => (host.style.display = 'none'), 1200);
  }

  window.addEventListener(
    'keydown',
    (event) => {
      const direction = changeFor(event, event.target as HTMLElement | null);
      if (direction === 0) return;
      const media = [...document.querySelectorAll<HTMLMediaElement>('video, audio')];
      const first = media[0];
      if (first === undefined) return;
      const rate = nextRate(first.playbackRate, direction);
      for (const m of media) m.playbackRate = rate;
      show(media.find((m) => m instanceof HTMLVideoElement) ?? first, label(rate));
    },
    true,
  );
});
