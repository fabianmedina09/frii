// Keeps the person's choices equal between their computers, for Frii and Frii Tools.
//
// The settings live in the browser (storage.local), as always, and everything reads them there.
// This file mirrors the chosen keys in storage.sync, which the browser itself carries to the
// person's other computers through the account they signed in to the browser with. There is no
// sign-in, server or permission of our own; without browser sync, nothing leaves the computer.
import { browser } from 'wxt/browser';

export const SYNC_KEY = 'sync';
export const STATE_KEY = 'syncState';
/** storage.sync takes 8 KB per item; a longer value goes in pieces. Counts the worst case, three bytes a letter. */
export const PIECE = 2400;

/** On until the person switches it off. */
export async function getSync(): Promise<boolean> {
  return (await browser.storage.local.get(SYNC_KEY))[SYNC_KEY] !== false;
}
export async function setSync(on: boolean): Promise<void> {
  await browser.storage.local.set({ [SYNC_KEY]: on });
}

/** The same text for the same value, whatever the order its fields were written in. */
export function stable(value: unknown): string {
  return (
    JSON.stringify(value, (_key, v: unknown) =>
      typeof v === 'object' && v !== null && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
    ) ?? ''
  );
}

export interface Shared {
  /** The computer that wrote it: a random mark, not tied to anything. */
  by: string;
  /** Written without having seen a copy from another computer. */
  first: boolean;
  value: unknown;
}

function pieces(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    let end = Math.min(i + PIECE, text.length);
    // Never between the two halves of an emoji.
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end--;
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}

/** What goes to storage.sync for a key: its head, and the rest of the pieces as "key#1", "key#2"… */
export function pack(key: string, shared: Shared, rev: string): Record<string, unknown> {
  const parts = pieces(stable(shared.value));
  return Object.fromEntries(parts.map((s, i) => (i === 0 ? [key, { by: shared.by, first: shared.first, rev, n: parts.length, s }] : [`${key}#${i}`, { rev, s }])));
}

/** The value behind a key: undefined when there is none, null while its pieces are still arriving. */
export function unpack(key: string, items: Record<string, unknown>): Shared | null | undefined {
  const head = items[key] as { by?: unknown; first?: unknown; rev?: unknown; n?: unknown; s?: unknown } | undefined;
  if (head === undefined) return undefined;
  if (typeof head?.by !== 'string' || typeof head.s !== 'string' || typeof head.n !== 'number') return null;
  let text = head.s;
  for (let i = 1; i < head.n; i++) {
    const part = items[`${key}#${i}`] as { rev?: unknown; s?: unknown } | undefined;
    if (part?.rev !== head.rev || typeof part?.s !== 'string') return null;
    text += part.s;
  }
  try {
    return { by: head.by, first: head.first === true, value: JSON.parse(text) };
  } catch {
    return null;
  }
}

export type Step = 'none' | 'push' | 'replace' | 'merge';
export interface Situation {
  local: unknown;
  shared: Shared | null | undefined;
  me: string;
  /** This computer already sent or received this key. */
  known: boolean;
  /** A change made here that could not be sent. */
  pending: boolean;
}
/** What to do with a key when both sides are compared. The last change wins, except the first time two computers meet. */
export function decide({ local, shared, me, known, pending }: Situation): Step {
  if (shared === null) return 'none';
  if (shared === undefined) return local === undefined ? 'none' : 'push';
  if (local === undefined) return 'replace';
  if (stable(local) === stable(shared.value)) return 'none';
  if (pending || shared.by === me) return 'push';
  return known && !shared.first ? 'replace' : 'merge';
}

/** Joins what two computers had before they met: (shared, local) -> both. Null when the shared one simply wins. */
export type Merge = ((shared: unknown, local: unknown) => unknown) | null;

interface State {
  me: string;
  known: string[];
  pending: string[];
}
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
async function getState(): Promise<State> {
  const raw = (await browser.storage.local.get(STATE_KEY))[STATE_KEY] as Partial<Record<keyof State, unknown>> | undefined;
  return { me: typeof raw?.me === 'string' ? raw.me : crypto.randomUUID().slice(0, 8), known: strings(raw?.known), pending: strings(raw?.pending) };
}

async function push(state: State, key: string, value: unknown, items: Record<string, unknown>): Promise<void> {
  const packed = pack(key, { by: state.me, first: !state.known.includes(key), value }, crypto.randomUUID().slice(0, 8));
  state.pending = state.pending.filter((k) => k !== key);
  try {
    await browser.storage.sync.set(packed);
    const left = Object.keys(items).filter((k) => k.startsWith(`${key}#`) && !(k in packed));
    if (left.length !== 0) await browser.storage.sync.remove(left);
    if (!state.known.includes(key)) state.known.push(key);
  } catch {
    state.pending.push(key); // too much at once, or no room: tried again when the browser starts
  }
}

/** What this file itself just wrote here, so its own echo is not taken for a change of the person. */
const written = new Map<string, string>();

/** Brings some keys to the same value here and in the shared copy. `mine` are keys just changed here. */
export async function reconcile(merges: Record<string, Merge>, keys: string[], mine: string[] = []): Promise<void> {
  if (!(await getSync())) return;
  const state = await getState();
  const before = stable(state);
  const items = await browser.storage.sync.get(null);
  const stored = await browser.storage.local.get(keys);
  for (const key of keys) {
    const local = stored[key];
    const shared = unpack(key, items);
    const step = decide({ local, shared, me: state.me, known: state.known.includes(key), pending: mine.includes(key) || state.pending.includes(key) });
    if (step === 'push') await push(state, key, local, items);
    if (step === 'replace' || step === 'merge') {
      const theirs = (shared as Shared).value;
      const next = step === 'merge' ? (merges[key]?.(theirs, local) ?? theirs) : theirs;
      if (!state.known.includes(key)) state.known.push(key);
      written.set(key, stable(next));
      await browser.storage.local.set({ [key]: next });
      if (stable(next) !== stable(theirs)) await push(state, key, next, items);
    }
    if (step === 'none' && shared != null && !state.known.includes(key)) state.known.push(key);
  }
  if (stable(state) !== before || state.known.length === 0) await browser.storage.local.set({ [STATE_KEY]: state });
}

/** Called once by each background: listens to both sides and keeps the keys equal, one job at a time. */
export function keepInSync(merges: Record<string, Merge>, prepare: () => Promise<void> = async () => {}): void {
  const keys = Object.keys(merges);
  let queue: Promise<unknown> = Promise.resolve();
  const next = (job: () => Promise<unknown>): void => {
    queue = queue.then(job).catch(() => {});
  };
  const all = (): void => next(async () => {
    await prepare();
    await reconcile(merges, keys);
  });
  browser.runtime.onInstalled.addListener(all);
  browser.runtime.onStartup.addListener(all);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      if (SYNC_KEY in changes) all();
      const mine = keys.filter((key) => {
        const change = changes[key];
        if (change === undefined) return false;
        const echo = written.get(key) === stable(change.newValue);
        written.delete(key);
        return !echo;
      });
      if (mine.length !== 0) next(() => reconcile(merges, mine, mine));
    }
    if (area === 'sync') {
      const names = new Set(Object.keys(changes).map((name) => name.split('#')[0]));
      const theirs = keys.filter((key) => names.has(key));
      if (theirs.length !== 0) next(() => reconcile(merges, theirs));
    }
  });
}
