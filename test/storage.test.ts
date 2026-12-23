import { beforeEach, describe, expect, it, vi } from 'vitest';

const areas = vi.hoisted(() => {
  const make = () => {
    const data: Record<string, unknown> = {};
    return {
      data,
      get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
      set: async (items: Record<string, unknown>) => void Object.assign(data, items),
    };
  };
  return { local: make(), session: make() };
});
vi.mock('wxt/browser', () => ({ browser: { storage: areas } }));

import { getLists, getPausedSites, isEnabled, setEnabled, setList, setSitePaused } from '../lib/settings';
import { getTabCount, getTotal, isHiddenMessage, record } from '../lib/stats';

beforeEach(() => {
  for (const area of [areas.local, areas.session]) for (const k of Object.keys(area.data)) delete area.data[k];
});

describe('settings', () => {
  it('is on by default and remembers a pause', async () => {
    expect(await isEnabled()).toBe(true);
    await setEnabled(false);
    expect(await isEnabled()).toBe(false);
  });
  it('pauses and resumes single sites', async () => {
    await setSitePaused('example.com', true);
    await setSitePaused('ok.org', true);
    await setSitePaused('example.com', true);
    expect(await getPausedSites()).toEqual(['ok.org', 'example.com']);
    await setSitePaused('ok.org', false);
    expect(await getPausedSites()).toEqual(['example.com']);
  });
  it('has no optional list on until one is chosen', async () => {
    expect(await getLists()).toEqual([]);
    await setList('annoyances', true);
    await setList('cookies', true);
    expect(await getLists()).toEqual(['cookies', 'annoyances']);
    await setList('annoyances', false);
    expect(await getLists()).toEqual(['cookies']);
  });
  it('ignores stored sites that are not host names', async () => {
    areas.local.data.pausedSites = ['example.com', '<all_urls>', 7];
    expect(await getPausedSites()).toEqual(['example.com']);
  });
});

describe('counts', () => {
  it('adds per tab and in total, and starts a tab over on a new page', async () => {
    await record(1, { type: 'frii:hidden', delta: 2, fresh: true });
    await record(1, { type: 'frii:hidden', delta: 3, fresh: false });
    await record(2, { type: 'frii:hidden', delta: 1, fresh: true });
    expect(await getTabCount(1)).toBe(5);
    expect(await getTotal()).toBe(6);
    await record(1, { type: 'frii:hidden', delta: 0, fresh: true });
    expect(await getTabCount(1)).toBe(0);
    expect(await getTotal()).toBe(6);
  });
  it('reads damaged stored numbers as zero', async () => {
    areas.local.data.hiddenTotal = 'many';
    expect(await getTotal()).toBe(0);
  });
  it('accepts only well-formed reports within the cap', () => {
    expect(isHiddenMessage({ type: 'frii:hidden', delta: 3, fresh: false })).toBe(true);
    expect(isHiddenMessage({ type: 'frii:hidden', delta: 201, fresh: false })).toBe(false);
    expect(isHiddenMessage({ type: 'frii:hidden', delta: -1, fresh: false })).toBe(false);
    expect(isHiddenMessage({ type: 'frii:hidden', delta: 1.5, fresh: false })).toBe(false);
    expect(isHiddenMessage({ type: 'other', delta: 1, fresh: false })).toBe(false);
    expect(isHiddenMessage(null)).toBe(false);
  });
});
