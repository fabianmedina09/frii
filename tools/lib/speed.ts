// Playback speed with the keyboard: S slows the media on the page down, D speeds it up.
// Pure functions; the page script in entrypoints/speed.ts wires them to the keys.

export const STEP = 0.1;
export const MIN_RATE = 0.1;
export const MAX_RATE = 16; // browsers refuse to play faster

export interface SpeedKeys {
  slower: string;
  faster: string;
}
export const KEYS_KEY = 'speedKeys';
export const DEFAULT_KEYS: SpeedKeys = { slower: 's', faster: 'd' };

/** The key a press stands for when it can be a shortcut: one visible character, in lower case; '' otherwise. */
export function keyFrom(key: string): string {
  return [...key].length === 1 && key.trim() !== '' ? key.toLowerCase() : '';
}

/** The chosen keys, or the usual ones when what is stored is not two different keys. */
export function cleanKeys(value: unknown): SpeedKeys {
  const raw = value as { slower?: unknown; faster?: unknown } | null;
  const slower = typeof raw?.slower === 'string' ? keyFrom(raw.slower) : '';
  const faster = typeof raw?.faster === 'string' ? keyFrom(raw.faster) : '';
  return slower === '' || faster === '' || slower === faster ? { ...DEFAULT_KEYS } : { slower, faster };
}

/** -1 for the key that slows down, 1 for the one that speeds up, 0 for any other. */
export function directionFor(key: string, keys: SpeedKeys = DEFAULT_KEYS): -1 | 0 | 1 {
  const k = key.toLowerCase();
  return k === keys.slower ? -1 : k === keys.faster ? 1 : 0;
}

/** The next speed one step away, kept inside what browsers accept and free of rounding noise. */
export function nextRate(rate: number, direction: -1 | 1): number {
  const from = Number.isFinite(rate) && rate > 0 ? rate : 1;
  const next = Math.round((from + direction * STEP) * 100) / 100;
  return Math.min(MAX_RATE, Math.max(MIN_RATE, next));
}

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat?: boolean;
}

export interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

/** True when the person is writing: the keys then belong to the text, not to the video. */
export function isTyping(target: TargetLike | null): boolean {
  if (target === null) return false;
  const tag = (target.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true;
}

/** The change a key press asks for, or 0 when it is not for the speed control. */
export function changeFor(event: KeyLike, target: TargetLike | null, keys: SpeedKeys = DEFAULT_KEYS): -1 | 0 | 1 {
  if (event.ctrlKey || event.metaKey || event.altKey || isTyping(target)) return 0;
  return directionFor(event.key, keys);
}

export interface BoxLike {
  width: number;
  height: number;
  top: number;
  bottom: number;
}

/** True for a video big enough to be the one being watched and at least partly in view. */
export function inView(box: BoxLike, viewHeight: number): boolean {
  return box.width >= 160 && box.height >= 90 && box.bottom > 0 && box.top < viewHeight;
}

export interface Candidate extends BoxLike {
  paused: boolean;
}

/** Which of a page's videos is the one in use: in view, playing before paused, the largest first; -1 for none. */
export function mainVideo(videos: Candidate[], viewHeight: number): number {
  let best = -1;
  let bestScore = 0;
  videos.forEach((v, i) => {
    if (!inView(v, viewHeight)) return;
    const score = v.width * v.height * (v.paused ? 1 : 4);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** How a speed is shown: "1.5×". */
export const label = (rate: number): string => `${Number(rate.toFixed(2))}×`;

/** A speed typed by hand, kept inside what browsers accept; 0 when it is not a number. */
export function clampRate(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_RATE, Math.max(MIN_RATE, Math.round(n * 100) / 100));
}

/** Runs inside the page: the speed of its first video (or audio), or null when it has none. Self-contained. */
export function readRate(): number | null {
  const media = document.querySelector<HTMLMediaElement>('video') ?? document.querySelector<HTMLMediaElement>('audio');
  return media === null ? null : media.playbackRate;
}

/** Runs inside the page: sets the speed of every video and audio; null when there is none. Self-contained. */
export function applyRate(rate: number): number | null {
  const media = [...document.querySelectorAll<HTMLMediaElement>('video, audio')];
  if (media.length === 0) return null;
  for (const m of media) m.playbackRate = rate;
  return rate;
}
