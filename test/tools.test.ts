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

import { addToHistory, cleanHistory, formats, hexToRgb, inkFor, normalizeHex, rgbToHsl } from '../tools/lib/color';
import { getColors, getTools, rememberColor, setTool } from '../tools/lib/settings';
import { changeFor, directionFor, inView, isTyping, label, mainVideo, nextRate } from '../tools/lib/speed';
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
  it('takes the video being watched, not a small or hidden player', () => {
    const big = { width: 1280, height: 720, top: 80, bottom: 800, paused: false };
    const preview = { width: 0, height: 0, top: 0, bottom: 0, paused: true };
    const thumb = { width: 120, height: 68, top: 100, bottom: 168, paused: false };
    expect(mainVideo([preview, thumb, big], 900)).toBe(2);
    expect(mainVideo([preview, thumb], 900)).toBe(-1);
    expect(mainVideo([], 900)).toBe(-1);
    // Out of view it does not count; of two in view, the one playing wins over a larger paused one.
    expect(inView({ ...big, top: -900, bottom: -180 }, 900)).toBe(false);
    expect(mainVideo([{ ...big, paused: true }, { width: 800, height: 450, top: 0, bottom: 450, paused: false }], 900)).toBe(1);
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
    expect(await getTools()).toEqual(['speed']);
    await setTool('speed', false);
    expect(await getTools()).toEqual([]);
    await setTool('speed', true);
    expect(await getTools()).toEqual(['speed']);
    await setTool('speed', false);
    expect(await getTools()).toEqual([]);
  });
});

describe('colour', () => {
  it('reads hex in either length and case', () => {
    expect(normalizeHex('#3FE3B4')).toBe('#3fe3b4');
    expect(normalizeHex(' #0af ')).toBe('#00aaff');
    expect(normalizeHex('3fe3b4')).toBe('');
    expect(normalizeHex('#12345g')).toBe('');
    expect(normalizeHex(7)).toBe('');
  });
  it('writes a colour the three usual ways', () => {
    expect(formats('#ff0000')).toEqual({ hex: '#ff0000', rgb: 'rgb(255, 0, 0)', hsl: 'hsl(0, 100%, 50%)' });
    expect(formats('#0A9D97')).toEqual({ hex: '#0a9d97', rgb: 'rgb(10, 157, 151)', hsl: 'hsl(178, 88%, 33%)' });
    expect(formats('nope').hex).toBe('#000000');
  });
  it('converts greys and each primary', () => {
    expect(hexToRgb('#808080')).toEqual([128, 128, 128]);
    expect(rgbToHsl([128, 128, 128])).toEqual([0, 0, 50]);
    expect(rgbToHsl([0, 255, 0])).toEqual([120, 100, 50]);
    expect(rgbToHsl([0, 0, 255])).toEqual([240, 100, 50]);
    expect(rgbToHsl([255, 0, 255])).toEqual([300, 100, 50]);
  });
  it('keeps the newest colours first, once each, up to sixteen', () => {
    expect(addToHistory(['#111111', '#222222'], '#222222')).toEqual(['#222222', '#111111']);
    const many = Array.from({ length: 20 }, (_, i) => `#0000${String(i).padStart(2, '0')}`);
    expect(cleanHistory(many)).toHaveLength(16);
    expect(cleanHistory(['#fff', 'red', 3])).toEqual(['#ffffff']);
    expect(cleanHistory('x')).toEqual([]);
  });
  it('picks readable ink for a swatch', () => {
    expect(inkFor('#ffffff')).toBe('#000000');
    expect(inkFor('#0c2a33')).toBe('#ffffff');
  });
  it('remembers picked colours', async () => {
    expect(await getColors()).toEqual([]);
    await rememberColor('#3FE3B4');
    expect(await rememberColor('#000')).toEqual(['#000000', '#3fe3b4']);
  });
});
