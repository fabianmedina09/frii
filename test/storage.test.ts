import { beforeEach, describe, expect, it, vi } from 'vitest';

const areas = vi.hoisted(() => {
  const make = () => {
    const data: Record<string, unknown> = {};
    return {
      data,
      get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((k) => k in data).map((k) => [k, data[k]])),
      set: async (items: Record<string, unknown>) => void Object.assign(data, items),
    };
  };
  return { local: make(), session: make() };
});
const dnr = vi.hoisted(() => ({ matched: [] as { rule: { ruleId: number; rulesetId: string }; tabId: number; timeStamp: number }[], fail: false }));
vi.mock('wxt/browser', () => ({
  browser: {
    storage: areas,
    runtime: { getURL: (path: string) => path },
    declarativeNetRequest: {
      getMatchedRules: async () => {
        if (dnr.fail) throw new Error('quota');
        return { rulesMatchedInfo: dnr.matched };
      },
    },
  },
}));
vi.stubGlobal('fetch', async () => ({ json: async () => ({ blockRules: 100 }) }));

import { getLists, getPausedSites, isEnabled, setEnabled, setList, setSitePaused } from '../lib/settings';
import { addToDay, cleanDaily, cleanPeriod, countSize, countText, dayKey, getCount, getPeriod, getTabCount, getTotal, isHiddenMessage, record, refreshBlocked, resetCounts, setPeriod, sumLast } from '../lib/stats';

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
  it('has every optional list on until one is switched off', async () => {
    expect(await getLists()).toEqual(['cookies', 'annoyances']);
    await setList('cookies', false);
    expect(await getLists()).toEqual(['annoyances']);
    await setList('annoyances', false);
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
  it('keeps a count per day for the last weeks only', () => {
    const today = new Date(2026, 11, 23);
    expect(dayKey(today)).toBe('2026-12-23');
    const daily = addToDay({ '2026-12-22': 4, '2026-10-01': 9, '2027-01-01': 1 }, today, 3);
    expect(daily).toEqual({ '2026-12-22': 4, '2026-12-23': 3 });
    expect(addToDay(daily, today, 2)['2026-12-23']).toBe(5);
  });
  it('adds up a week or a month, today included', () => {
    const today = new Date(2026, 11, 23);
    const daily = { '2026-12-23': 1, '2026-12-17': 10, '2026-12-16': 100, '2026-11-24': 1000, '2026-11-23': 10000 };
    expect(sumLast(daily, today, 7)).toBe(11);
    expect(sumLast(daily, today, 30)).toBe(1111);
  });
  it('reads damaged stored days as nothing', () => {
    expect(cleanDaily({ '2026-12-23': 2.9, bad: 3, '2026-12-22': 'x', '2026-12-21': -1 })).toEqual({ '2026-12-23': 2 });
    expect(cleanDaily([1])).toEqual({});
    expect(cleanPeriod('month')).toBe('month');
    expect(cleanPeriod('year')).toBe('week');
    expect([countText(999, 'es'), countText(48213, 'en'), countText(999999, 'en')]).toEqual(['999', '48,213', '999,999']);
    expect(countText(1234567, 'en')).toBe('1.2M');
    expect(countText(1234567, 'es').length).toBeLessThanOrEqual(6);
    expect([countSize('1,217'), countSize('48.213'), countSize('999.999')]).toEqual(['', 'long', 'longer']);
  });
  it('shows the chosen period and starts over on request', async () => {
    await record(1, { type: 'frii:hidden', delta: 4, fresh: true });
    expect([await getCount('week'), await getCount('month'), await getCount('all')]).toEqual([4, 4, 4]);
    areas.local.data.hiddenTotal = 500;
    expect([await getCount('week'), await getCount('all')]).toEqual([4, 500]);
    expect(await getPeriod()).toBe('week');
    await setPeriod('all');
    expect(await getPeriod()).toBe('all');
    await resetCounts();
    expect([await getCount('month'), await getTotal()]).toEqual([0, 0]);
  });
  it('brings the totals up to now with one read, and counts the tab', async () => {
    const hit = (tabId: number, timeStamp: number, ruleId = 1) => ({ rule: { ruleId, rulesetId: 'network' }, tabId, timeStamp });
    dnr.matched = [hit(7, 1000), hit(7, 2000), hit(8, 2500), hit(7, 3000, 5000)];
    expect(await refreshBlocked(7, 5000)).toBe(2);
    expect([await getTotal(), await getCount('week')]).toEqual([3, 3]);
    dnr.matched.push(hit(7, 6000));
    expect(await refreshBlocked(7, 7000)).toBe(3);
    expect(await getTotal()).toBe(4);
    dnr.fail = true;
    expect(await refreshBlocked(7, 8000)).toBe(3);
    expect(await refreshBlocked(9, 8000)).toBe(0);
    expect(await getTotal()).toBe(4);
    dnr.fail = false;
  });
});
