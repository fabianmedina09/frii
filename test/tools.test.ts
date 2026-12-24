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
import { MAX_LINKS, addLink, cleanLinks, clockText, dateText, greetingKey, linkFrom, removeLink } from '../tools/lib/newtab';
import { getColors, getLinks, getNewTab, getSpeedKeys, getTools, rememberColor, setLinks, setNewTab, setSpeedKeys, setTool } from '../tools/lib/settings';
import { DEFAULT_KEYS, changeFor, cleanKeys, directionFor, inView, isTyping, keyFrom, label, mainVideo, nextRate } from '../tools/lib/speed';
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
  it('lets the person choose two other keys', async () => {
    expect(keyFrom('F')).toBe('f');
    expect(['Enter', ' ', 'ArrowUp', '', 'ab'].map(keyFrom)).toEqual(['', '', '', '', '']);
    expect(cleanKeys({ slower: 'A', faster: 'z' })).toEqual({ slower: 'a', faster: 'z' });
    for (const bad of [null, 'sd', {}, { slower: 'a' }, { slower: 'a', faster: 'a' }, { slower: 'Enter', faster: 'd' }, { slower: 1, faster: 'd' }]) expect(cleanKeys(bad)).toEqual(DEFAULT_KEYS);
    const keys = { slower: 'a', faster: 'z' };
    expect([directionFor('a', keys), directionFor('Z', keys), directionFor('s', keys)]).toEqual([-1, 1, 0]);
    expect(changeFor({ key: 'z', ctrlKey: false, metaKey: false, altKey: false }, null, keys)).toBe(1);
    expect(changeFor({ key: 'd', ctrlKey: false, metaKey: false, altKey: false }, null, keys)).toBe(0);
    expect(await getSpeedKeys()).toEqual(DEFAULT_KEYS);
    expect(await setSpeedKeys({ slower: 'Q', faster: 'w' })).toEqual({ slower: 'q', faster: 'w' });
    expect(await getSpeedKeys()).toEqual({ slower: 'q', faster: 'w' });
    await setSpeedKeys(DEFAULT_KEYS);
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

describe('new tab page', () => {
  it('greets by the hour', () => {
    expect([4, 5, 11, 12, 18, 19, 23].map(greetingKey)).toEqual(['greetEvening', 'greetMorning', 'greetMorning', 'greetAfternoon', 'greetAfternoon', 'greetEvening', 'greetEvening']);
  });
  it('writes the time and the date in the chosen language', () => {
    const date = new Date(2026, 11, 24, 9, 5);
    expect(clockText(date, 'es')).toBe('9:05');
    expect(dateText(date, 'es')).toBe('jueves, 24 de diciembre');
    expect(dateText(date, 'en')).toBe('Thursday, December 24');
  });
  it('makes a shortcut from what was typed, and refuses what is not a web page', () => {
    expect(linkFrom(' Docs ', 'example.org/docs')).toEqual({ name: 'Docs', url: 'https://example.org/docs' });
    expect(linkFrom('', 'http://www.example.org')).toEqual({ name: 'example.org', url: 'http://www.example.org/' });
    for (const bad of ['', '   ', 'not an address', 'javascript:alert(1)', 'chrome://settings', 'file:///etc/hosts', 'localhost']) expect(linkFrom('x', bad)).toBeNull();
    expect(linkFrom('n'.repeat(60), 'a.co')?.name).toHaveLength(40);
  });
  it('keeps only well-formed shortcuts, up to the limit', () => {
    expect(cleanLinks('x')).toEqual([]);
    expect(cleanLinks([{ name: 'A', url: 'https://a.co/' }, { name: 'B', url: 'javascript:1' }, null, { name: 1, url: 'https://b.co' }])).toEqual([{ name: 'A', url: 'https://a.co/' }]);
    const many = Array.from({ length: MAX_LINKS + 3 }, (_, i) => ({ name: `n${i}`, url: `https://s${i}.example.org/` }));
    expect(cleanLinks(many)).toHaveLength(MAX_LINKS);
    const two = addLink([{ name: 'A', url: 'https://a.co/' }], { name: 'B', url: 'https://b.co/' });
    expect(two.map((l) => l.name)).toEqual(['A', 'B']);
    expect(removeLink(two, 0)).toEqual([{ name: 'B', url: 'https://b.co/' }]);
  });
  it('is off until chosen, and remembers the shortcuts', async () => {
    expect(await getNewTab()).toBe(false);
    await setNewTab(true);
    expect(await getNewTab()).toBe(true);
    await setNewTab(false);
    expect(await getLinks()).toEqual([]);
    expect(await setLinks([{ name: 'A', url: 'https://a.co/' }, { name: 'B', url: 'ftp://b.co' }])).toEqual([{ name: 'A', url: 'https://a.co/' }]);
    expect(await getLinks()).toEqual([{ name: 'A', url: 'https://a.co/' }]);
  });
});
