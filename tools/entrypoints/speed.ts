import { browser } from 'wxt/browser';
import { DEFAULT_KEYS, KEYS_KEY, changeFor, cleanKeys, inView, label, mainVideo, nextRate } from '../lib/speed';

// Runs in pages while the speed tool is on, or in a tab where the popup was opened. It listens
// for the two speed keys (S and D unless the person chose others) and shows the speed over the video in use; it reads nothing else from the page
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

  // The keys the person chose; the usual ones until the choice is read.
  let keys = DEFAULT_KEYS;
  try {
    void browser.storage.local.get(KEYS_KEY).then((stored) => (keys = cleanKeys(stored[KEYS_KEY])));
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && KEYS_KEY in changes) keys = cleanKeys(changes[KEYS_KEY]?.newValue);
    });
  } catch {
    // no access to the settings from here: the usual keys stay
  }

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

  /** The video in use: sites keep small or hidden players around, which never take the badge. */
  function pick(): HTMLVideoElement | undefined {
    const videos = [...document.querySelectorAll('video')];
    const boxes = videos.map((v) => {
      const box = v.getBoundingClientRect();
      return { width: box.width, height: box.height, top: box.top, bottom: box.bottom, paused: v.paused };
    });
    return videos[mainVideo(boxes, innerHeight)];
  }

  /** Puts the badge on the corner of the video in use, or hides it when there is none in view. */
  function place(): void {
    current = pick() ?? (current?.isConnected === true ? current : undefined);
    const box = current?.getBoundingClientRect();
    if (current === undefined || box === undefined || !inView(box, innerHeight)) {
      if (host !== undefined) host.style.display = 'none';
      return;
    }
    const at = ensure();
    if (badge !== undefined) badge.textContent = label(current.playbackRate);
    at.style.left = `${Math.max(8, box.left + 8)}px`;
    at.style.top = `${Math.max(8, box.top + 8)}px`;
    at.style.display = 'block';
  }

  /** Shows the speed of the video in use: bright for a moment after a change, faint afterwards. */
  function show(changed: boolean): void {
    place();
    if (!changed || badge === undefined) return;
    badge.style.opacity = '1';
    clearTimeout(dim);
    dim = setTimeout(() => badge !== undefined && (badge.style.opacity = '0.8'), 1200);
  }

  const isVideo = (target: EventTarget | null): boolean => target instanceof HTMLVideoElement;
  // These events do not bubble; listening while they travel down catches every video.
  for (const type of ['play', 'playing', 'loadeddata'] as const) {
    document.addEventListener(type, (event) => { if (isVideo(event.target)) show(false); }, true);
  }
  document.addEventListener('ratechange', (event) => { if (isVideo(event.target)) show(true); }, true);
  for (const type of ['scroll', 'resize', 'fullscreenchange'] as const) {
    addEventListener(type, () => place(), { capture: true, passive: true });
  }
  // A video already there shows its speed at once.
  show(false);

  window.addEventListener(
    'keydown',
    (event) => {
      const direction = changeFor(event, event.target as HTMLElement | null, keys);
      if (direction === 0) return;
      const media = [...document.querySelectorAll<HTMLMediaElement>('video, audio')];
      // The step starts from the video in use, not from a hidden player with another speed.
      const first = pick() ?? media[0];
      if (first === undefined) return;
      const rate = nextRate(first.playbackRate, direction);
      // Setting the speed fires "ratechange", which is what updates the badge.
      for (const m of media) m.playbackRate = rate;
    },
    true,
  );
});
