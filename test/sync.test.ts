import { beforeEach, describe, expect, it, vi } from 'vitest';

type Data = Record<string, unknown>;
const LIMIT = 8192;
const world = vi.hoisted(() => ({ here: {} as Record<string, unknown>, cloud: {} as Record<string, unknown>, full: false, listeners: { installed: [] as (() => void)[], startup: [] as (() => void)[], changed: [] as ((changes: Record<string, unknown>, area: string) => void)[] } }));
vi.mock('wxt/browser', () => {
  const area = (name: 'here' | 'cloud') => ({
    get: async (keys: string | string[] | null) => structuredClone(keys === null ? world[name] : Object.fromEntries([keys].flat().filter((k) => k in world[name]).map((k) => [k, world[name][k]]))),
    set: async (items: Data) => {
      if (name === 'cloud' && (world.full || Object.entries(items).some(([k, v]) => k.length + Buffer.byteLength(JSON.stringify(v)) > LIMIT))) throw new Error('quota');
      Object.assign(world[name], structuredClone(items));
      const changes = Object.fromEntries(Object.entries(structuredClone(items)).map(([k, newValue]) => [k, { newValue }]));
      for (const tell of world.listeners.changed) tell(changes, name === 'here' ? 'local' : 'sync');
    },
    remove: async (keys: string | string[]) => void [keys].flat().forEach((k) => delete world[name][k]),
  });
  return {
    browser: {
      storage: { local: area('here'), sync: area('cloud'), onChanged: { addListener: (f: never) => world.listeners.changed.push(f) } },
      runtime: { onInstalled: { addListener: (f: never) => world.listeners.installed.push(f) }, onStartup: { addListener: (f: never) => world.listeners.startup.push(f) } },
    },
  };
});

import { PIECE, STATE_KEY, decide, getSync, keepInSync, pack, reconcile, setSync, stable, unpack } from '../common/sync';

const list = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
const merges = { sites: (a: unknown, b: unknown) => [...new Set([...list(a), ...list(b)])], lang: null };
const keys = Object.keys(merges);
/** Runs as one computer or another: they share only the cloud. */
const on = async (computer: Data, change: Data = {}): Promise<void> => {
  world.here = computer;
  Object.assign(computer, change);
  await reconcile(merges, keys, Object.keys(change));
};

beforeEach(() => {
  Object.assign(world, { here: {}, cloud: {}, full: false, listeners: { installed: [], startup: [], changed: [] } });
});

describe('the shared copy', () => {
  it('writes a value in pieces that fit, and reads it back only when all of them are there', () => {
    const value = { b: `${'ñ🙂"<'.repeat(PIECE)}`, a: 1 };
    const items = pack('groups', { by: 'one', first: true, value }, 'r1');
    expect(Object.keys(items).length).toBeGreaterThan(3);
    expect(Math.max(...Object.entries(items).map(([k, v]) => k.length + Buffer.byteLength(JSON.stringify(v))))).toBeLessThan(LIMIT);
    expect(unpack('groups', items)).toEqual({ by: 'one', first: true, value });
    const { 'groups#1': _gone, ...some } = items;
    expect(unpack('groups', some)).toBeNull();
    expect(unpack('groups', { ...items, 'groups#1': { rev: 'older', s: 'x' } })).toBeNull();
    expect(unpack('groups', {})).toBeUndefined();
    expect([unpack('k', { k: 5 }), unpack('k', { k: { by: 'x', n: 1, s: '{' } })]).toEqual([null, null]);
  });
  it('compares values whatever the order of their fields', () => {
    expect(stable({ a: 1, b: { d: [2, 1], c: 3 } })).toBe(stable({ b: { c: 3, d: [2, 1] }, a: 1 }));
    expect(stable([1, 2])).not.toBe(stable([2, 1]));
    expect(stable(undefined)).toBe('');
  });
  it('decides who wins', () => {
    const base = { local: 'x', shared: { by: 'other', first: false, value: 'y' }, me: 'me', known: true, pending: false };
    expect(decide(base)).toBe('replace');
    expect(decide({ ...base, pending: true })).toBe('push');
    expect(decide({ ...base, known: false })).toBe('merge');
    expect(decide({ ...base, shared: { by: 'other', first: true, value: 'y' } })).toBe('merge');
    expect(decide({ ...base, shared: { by: 'me', first: false, value: 'y' } })).toBe('push');
    expect(decide({ ...base, shared: { by: 'other', first: false, value: 'x' }, pending: true })).toBe('none');
    expect(decide({ ...base, shared: null })).toBe('none');
    expect(decide({ ...base, shared: undefined })).toBe('push');
    expect(decide({ ...base, shared: undefined, local: undefined })).toBe('none');
    expect(decide({ ...base, local: undefined, known: false })).toBe('replace');
  });
});

describe('two computers', () => {
  it('a new one starts with what the other saved last', async () => {
    const home: Data = {};
    const work: Data = {};
    await on(home, { sites: ['a', 'b'], lang: 'es' });
    await on(work);
    expect([work.sites, work.lang]).toEqual([['a', 'b'], 'es']);
  });
  it('the last change wins, also when something is removed', async () => {
    const home: Data = {};
    const work: Data = {};
    await on(home, { sites: ['a', 'b'] });
    await on(work);
    await on(work, { sites: ['b'] });
    await on(home);
    expect(home.sites).toEqual(['b']);
    await on(home, { sites: ['b', 'c'] });
    await on(work);
    expect(work.sites).toEqual(['b', 'c']);
  });
  it('when both already had their own, nothing is lost the first time', async () => {
    const home: Data = {};
    const work: Data = { sites: ['w'], lang: 'en' };
    await on(home, { sites: ['h'], lang: 'es' });
    await on(work);
    expect([work.sites, work.lang]).toEqual([['h', 'w'], 'es']);
    await on(home);
    expect(home.sites).toEqual(['h', 'w']);
    await on(home, { sites: ['h'] });
    await on(work);
    expect(work.sites).toEqual(['h']);
  });
  it('keeps a change that could not be sent and sends it later', async () => {
    const home: Data = {};
    const work: Data = {};
    await on(home, { sites: ['a'] });
    await on(work);
    world.full = true;
    await on(work, { sites: ['a', 'new'] });
    world.full = false;
    await on(work);
    await on(home);
    expect(home.sites).toEqual(['a', 'new']);
  });
  it('clears the pieces left over when a value gets shorter', async () => {
    const home: Data = {};
    await on(home, { sites: ['x'.repeat(PIECE * 3)] });
    expect(Object.keys(world.cloud).filter((k) => k.startsWith('sites#')).length).toBeGreaterThan(1);
    await on(home, { sites: ['short'] });
    expect(Object.keys(world.cloud)).toEqual(['sites']);
  });
  it('switched off, it neither sends nor receives', async () => {
    const home: Data = {};
    const work: Data = { sync: false, sites: ['w'] };
    await on(home, { sites: ['h'] });
    const before = structuredClone(world.cloud);
    await on(work, { sites: ['w', 'x'] });
    expect(work.sites).toEqual(['w', 'x']);
    expect(world.cloud).toEqual(before);
    expect(await getSync()).toBe(false);
    await setSync(true);
    expect(await getSync()).toBe(true);
  });
});

describe('the background', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  it('sends what changes here and brings what changes elsewhere, without going round in circles', async () => {
    const prepare = vi.fn(async () => {});
    keepInSync(merges, prepare);
    const { browser } = await import('wxt/browser');
    world.listeners.installed.forEach((f) => f());
    await browser.storage.local.set({ sites: ['a'], other: 1 });
    await settle();
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(unpack('sites', world.cloud)?.value).toEqual(['a']);
    expect(Object.keys(world.cloud)).toEqual(['sites']);
    await browser.storage.sync.set(pack('sites', { by: 'other', first: false, value: ['b'] }, 'r9'));
    await settle();
    expect(world.here.sites).toEqual(['b']);
    expect(unpack('sites', world.cloud)?.by).toBe('other');
    expect(world.here[STATE_KEY]).toMatchObject({ known: ['sites'], pending: [] });
  });
  it('does not take what it just received for a change made here', async () => {
    keepInSync(merges);
    const { browser } = await import('wxt/browser');
    world.here = { lang: 'es', [STATE_KEY]: { me: 'me', known: ['lang'], pending: [] } };
    // Two changes from another computer, the second one while the first is being written here.
    const theirs = (value: string) => pack('lang', { by: 'other', first: false, value }, value);
    let second = true;
    world.listeners.changed.unshift((changes, area) => {
      if (area !== 'local' || !('lang' in changes) || !second) return;
      second = false;
      Object.assign(world.cloud, theirs('pt'));
    });
    await browser.storage.sync.set(theirs('en'));
    await settle();
    expect(unpack('lang', world.cloud)).toMatchObject({ by: 'other', value: 'pt' });
    // A real change here is still sent.
    await browser.storage.local.set({ lang: 'fr' });
    await settle();
    expect(unpack('lang', world.cloud)).toMatchObject({ by: 'me', value: 'fr' });
  });
});
