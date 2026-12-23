import { beforeEach, describe, expect, it, vi } from 'vitest';

const local = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: Record<string, unknown>) => void Object.assign(data, items),
  };
});
vi.mock('wxt/browser', () => ({ browser: { storage: { local } } }));

import { getTools, setTool } from '../tools/lib/settings';
import { changeFor, directionFor, isTyping, label, nextRate } from '../tools/lib/speed';
import { cleanTools, scriptsFor } from '../tools/lib/tools';

beforeEach(() => {
  for (const k of Object.keys(local.data)) delete local.data[k];
});

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe('speed keys', () => {
  it('S slows down and D speeds up, in either case', () => {
    expect(directionFor('s')).toBe(-1);
    expect(directionFor('D')).toBe(1);
    expect(directionFor('a')).toBe(0);
  });
  it('moves one step without rounding noise', () => {
    expect(nextRate(1, 1)).toBe(1.1);
    expect(nextRate(1.1, 1)).toBe(1.2);
    expect(nextRate(0.3, -1)).toBe(0.2);
  });
  it('stays inside what browsers can play', () => {
    expect(nextRate(0.1, -1)).toBe(0.1);
    expect(nextRate(16, 1)).toBe(16);
    expect(nextRate(Number.NaN, 1)).toBe(1.1);
  });
  it('leaves the keys alone while the person writes', () => {
    expect(isTyping({ tagName: 'input' })).toBe(true);
    expect(isTyping({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTyping({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTyping({ tagName: 'DIV' })).toBe(false);
    expect(isTyping(null)).toBe(false);
    expect(changeFor(key('d'), { tagName: 'INPUT' })).toBe(0);
  });
  it('ignores shortcuts that use a modifier', () => {
    expect(changeFor(key('s', { metaKey: true }), null)).toBe(0);
    expect(changeFor(key('s', { ctrlKey: true }), null)).toBe(0);
    expect(changeFor(key('d', { altKey: true }), null)).toBe(0);
    expect(changeFor(key('d'), { tagName: 'BODY' })).toBe(1);
  });
  it('shows the speed briefly', () => {
    expect(label(1)).toBe('1×');
    expect(label(1.5)).toBe('1.5×');
  });
});

describe('tools', () => {
  it('keeps only known tools', () => {
    expect(cleanTools(['speed', 'speed', 'other', 1])).toEqual(['speed']);
    expect(cleanTools('speed')).toEqual([]);
  });
  it('registers nothing until a tool is chosen and access is given', () => {
    expect(scriptsFor([], true)).toEqual([]);
    expect(scriptsFor(['speed'], false)).toEqual([]);
    expect(scriptsFor(['speed'], true)).toMatchObject([{ id: 'frii-tools-speed', js: ['speed.js'], allFrames: true }]);
  });
  it('remembers which tools are on', async () => {
    expect(await getTools()).toEqual([]);
    await setTool('speed', true);
    expect(await getTools()).toEqual(['speed']);
    await setTool('speed', false);
    expect(await getTools()).toEqual([]);
  });
});
