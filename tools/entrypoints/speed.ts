import { changeFor, label, nextRate } from '../lib/speed';

// Runs in pages while the speed tool is on, or in a tab where the popup was opened. It listens
// for S and D and shows the speed over the video in use; it reads nothing else from the page
// and sends nothing anywhere.
export default defineUnlistedScript(() => {
  const FLAG = '__friiToolsSpeed';
  const scope = window as unknown as Record<string, unknown>;
  if (scope[FLAG] === true) return;
  scope[FLAG] = true;

  let host: HTMLElement | undefined;
  let badge: HTMLElement | undefined;
  let current: HTMLVideoElement | undefined;
  let dim: ReturnType<typeof setTimeout> | undefined;

  /** The badge lives in a closed shadow tree of its own, so the page's styles do not reach it. */
  function ensure(): HTMLElement {
    if (host === undefined || badge === undefined) {
      host = document.createElement('div');
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;display:none';
      badge = document.createElement('div');
      badge.style.cssText =
        'padding:3px 7px;border-radius:6px;background:rgb(12 42 51 / 0.85);color:#fff;font:600 12px/1.2 system-ui,sans-serif;opacity:0.8;transition:opacity 0.2s';
      host.attachShadow({ mode: 'closed' }).append(badge);
    }
    // In full screen only what is inside the full-screen element is drawn.
    const parent = document.fullscreenElement ?? document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
    return host;
  }

  /** Puts the badge on the corner of the video in use, or hides it when there is none in view. */
  function place(): void {
    if (host === undefined) return;
    // Sites swap their player for another one; the badge follows to the video that is left.
    if (current?.isConnected !== true) current = document.querySelector('video') ?? undefined;
    const box = current?.getBoundingClientRect();
    if (box === undefined || box.width < 160 || box.height < 90 || box.bottom < 0 || box.top > innerHeight) {
      host.style.display = 'none';
      return;
    }
    ensure();
    host.style.left = `${Math.max(8, box.left + 8)}px`;
    host.style.top = `${Math.max(8, box.top + 8)}px`;
    host.style.display = 'block';
  }

  /** Shows the speed of a video: bright for a moment after a change, faint afterwards. */
  function show(video: HTMLVideoElement, changed: boolean): void {
    current = video;
    ensure();
    if (badge === undefined) return;
    badge.textContent = label(video.playbackRate);
    place();
    if (!changed) return;
    badge.style.opacity = '1';
    clearTimeout(dim);
    dim = setTimeout(() => badge !== undefined && (badge.style.opacity = '0.8'), 1200);
  }

  const videoOf = (target: EventTarget | null): HTMLVideoElement | undefined => (target instanceof HTMLVideoElement ? target : undefined);
  // These events do not bubble; listening while they travel down catches every video.
  document.addEventListener('play', (event) => { const v = videoOf(event.target); if (v) show(v, false); }, true);
  document.addEventListener('ratechange', (event) => { const v = videoOf(event.target); if (v) show(v, true); }, true);
  for (const type of ['scroll', 'resize', 'fullscreenchange'] as const) {
    addEventListener(type, () => { if (current !== undefined) { ensure(); place(); } }, { capture: true, passive: true });
  }
  // A video already there shows its speed at once; one that arrives later, as soon as it has data.
  const first = [...document.querySelectorAll('video')].find((v) => !v.paused) ?? document.querySelector('video');
  if (first) show(first, false);
  document.addEventListener('loadeddata', (event) => { const v = videoOf(event.target); if (v && current?.isConnected !== true) show(v, false); }, true);
  document.addEventListener('playing', (event) => { const v = videoOf(event.target); if (v) show(v, false); }, true);

  window.addEventListener(
    'keydown',
    (event) => {
      const direction = changeFor(event, event.target as HTMLElement | null);
      if (direction === 0) return;
      const media = [...document.querySelectorAll<HTMLMediaElement>('video, audio')];
      const first = media[0];
      if (first === undefined) return;
      const rate = nextRate(first.playbackRate, direction);
      // Setting the speed fires "ratechange", which is what updates the badge.
      for (const m of media) m.playbackRate = rate;
    },
    true,
  );
});
