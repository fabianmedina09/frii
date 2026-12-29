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
import {
  DEFAULT_CONFIG, MAX_ICON_BYTES, MAX_LINKS, SKY_PATH, WEATHER_MAX_AGE, addLink, bonjourrLinks, cleanConfig, cleanIcons, cleanLinks, cleanPlace, clockText, dateText, exportData, forecastUrl,
  freshWeather, geocodeUrl, greetingKey, greetingText, iconPages, importData, linkFrom, parsePlace, placeInZone, parseWeather, photoUrl, removeLink, siteIconPath, siteIconUrl, siteOf, skyFor, weatherKeyFor, weatherText, zoneCity,
} from '../tools/lib/newtab';
import { getColors, getConfig, getLinks, getNewTab, getSpeedKeys, getTools, rememberColor, setConfig, setLinks, setNewTab, setSpeedKeys, setTool } from '../tools/lib/settings';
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
  it('keeps the choices, with the usual value where one is missing or wrong', async () => {
    expect(cleanConfig(null)).toEqual(DEFAULT_CONFIG);
    const place = { name: 'Lisboa', lat: 38.72, lon: -9.13 };
    expect(cleanConfig({ show: { clock: false, other: true, date: 'no' }, name: '  Ana  ', unit: 'f', place, background: 'daily' })).toEqual({
      show: { ...DEFAULT_CONFIG.show, clock: false },
      name: 'Ana',
      unit: 'f',
      place,
      background: 'daily',
    });
    expect(cleanConfig({ unit: 'k', background: 'https://x', place: { name: 'X', lat: 200, lon: 0 }, name: 5 })).toEqual(DEFAULT_CONFIG);
    expect([cleanPlace(null), cleanPlace({ name: ' ', lat: 1, lon: 1 }), cleanPlace({ name: 'X', lat: 1, lon: 'a' })]).toEqual([null, null, null]);
    expect(greetingText('Buenos días', '')).toBe('Buenos días');
    expect(greetingText('Buenos días', 'Ana')).toBe('Buenos días, Ana');
    expect(await getConfig()).toEqual(DEFAULT_CONFIG);
    expect((await setConfig({ ...DEFAULT_CONFIG, name: 'Ana', unit: 'f' })).name).toBe('Ana');
    expect((await getConfig()).unit).toBe('f');
    await setConfig(DEFAULT_CONFIG);
  });
  it('saves everything to a file and reads it back, and takes the shortcuts of a Bonjourr file', () => {
    const links = [{ name: 'A', url: 'https://a.co/' }];
    const config = { ...DEFAULT_CONFIG, name: 'Ana' };
    const file = JSON.stringify(exportData(config, links));
    expect(importData(file)).toEqual({ config, links });
    const bonjourr = { about: { version: '22.3.0' }, linksb: { order: 1, title: 'B', url: 'https://b.co' }, linksa: { order: 0, title: '', url: 'a.co' }, linksf: { order: 2, folder: true, title: 'F', url: 'x' }, links9: { title: 'no address' }, other: { url: 'https://c.co', title: 'C' } };
    expect(bonjourrLinks(bonjourr)).toEqual([{ name: 'a.co', url: 'https://a.co/' }, { name: 'B', url: 'https://b.co/' }]);
    expect(importData(JSON.stringify(bonjourr))).toEqual({ config: null, links: [{ name: 'a.co', url: 'https://a.co/' }, { name: 'B', url: 'https://b.co/' }] });
    for (const bad of ['', 'not json', '[]', '5', 'null', '{}', '{"about":{}}']) expect(importData(bad)).toBeNull();
  });
  it('asks the weather service for a city and reads its answer', () => {
    const place = { name: 'Lisboa', lat: 38.72, lon: -9.13 };
    expect(geocodeUrl(' São Paulo ', 'es')).toBe('https://geocoding-api.open-meteo.com/v1/search?name=S%C3%A3o%20Paulo&count=1&language=es&format=json');
    expect(forecastUrl(place, 'c')).toBe('https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.13&current=temperature_2m,weather_code&temperature_unit=celsius');
    expect(forecastUrl(place, 'f')).toContain('temperature_unit=fahrenheit');
    expect(parsePlace({ results: [{ name: 'Lisboa', latitude: 38.72, longitude: -9.13 }] })).toEqual(place);
    expect([parsePlace({}), parsePlace(null), parsePlace({ results: [{ name: 'X' }] })]).toEqual([null, null, null]);
    expect(parseWeather({ current: { temperature_2m: 17.6, weather_code: 61 } })).toEqual({ temp: 17.6, code: 61 });
    expect([parseWeather(null), parseWeather({ current: { temperature_2m: 'hot', weather_code: 1 } }), parseWeather({ current: { temperature_2m: 20, weather_code: 400 } })]).toEqual([null, null, null]);
    expect([0, 1, 2, 3, 45, 48, 51, 63, 71, 77, 80, 85, 95, 99].map(skyFor)).toEqual(['clear', 'clear', 'cloudy', 'cloudy', 'fog', 'fog', 'rain', 'rain', 'snow', 'snow', 'rain', 'snow', 'storm', 'storm']);
    expect(weatherText({ temp: 17.6, code: 61 }, place)).toBe('18° · Lisboa');
    for (const sky of ['clear', 'cloudy', 'fog', 'rain', 'snow', 'storm'] as const) expect(SKY_PATH[sky]).toMatch(/^M[\d\sa-zA-Z.,-]+$/);
    expect(iconPages('https://open.spotify.com/intl-es')).toEqual(['https://open.spotify.com/intl-es', 'https://open.spotify.com/intl-es/', 'https://open.spotify.com/']);
    expect(iconPages('https://a.co/x/?y=1')).toEqual(['https://a.co/x/?y=1', 'https://a.co/x/', 'https://a.co/x', 'https://a.co/']);
    expect(iconPages('https://gmail.com/')).toEqual(['https://gmail.com/']);
    expect(iconPages('not an address')).toEqual([]);
    expect([siteOf('https://open.spotify.com/intl-es'), siteOf('nope')]).toEqual(['https://open.spotify.com', '']);
    expect(siteIconUrl('https://a.co')).toBe('https://a.co/favicon.ico');
    const mine = [{ name: 'A', url: 'https://a.co/x' }, { name: 'B', url: 'https://b.co/' }];
    const png = 'data:image/png;base64,AAAA';
    expect(cleanIcons({ 'https://a.co': png, 'https://b.co': '', 'https://gone.co': png }, mine)).toEqual({ 'https://a.co': png, 'https://b.co': '' });
    expect(cleanIcons({ 'https://a.co': 'javascript:alert(1)', 'https://b.co': 'data:text/html;base64,AAAA' }, mine)).toEqual({});
    expect(cleanIcons({ 'https://a.co': `data:image/png;base64,${'A'.repeat(MAX_ICON_BYTES * 2)}`, 'https://b.co': 7 }, mine)).toEqual({});
    expect(cleanIcons(null, mine)).toEqual({});
    expect(siteIconPath('https://a.co/x?y=1&z', 64)).toBe('/_favicon/?pageUrl=https%3A%2F%2Fa.co%2Fx%3Fy%3D1%26z&size=64');
    const now = 1_000_000_000;
    const kept = { temp: 20, code: 0, at: now - 60_000, key: weatherKeyFor(place, 'c') };
    expect(freshWeather(kept, place, 'c', now)).toEqual({ temp: 20, code: 0 });
    expect(freshWeather(kept, place, 'f', now)).toBeNull();
    expect(freshWeather({ ...kept, at: now - WEATHER_MAX_AGE - 1 }, place, 'c', now)).toBeNull();
    expect(freshWeather({ ...kept, at: now + 5 }, place, 'c', now)).toBeNull();
    expect(freshWeather(undefined, place, 'c', now)).toBeNull();
  });
  it('starts with the photo of the day and no city decided, and respects removing either', () => {
    expect(cleanConfig(null).background).toBe('daily');
    expect('place' in cleanConfig({ name: 'Ana' })).toBe(false);
    expect(cleanConfig({ background: 'none', place: null })).toEqual({ ...DEFAULT_CONFIG, background: 'none', place: null });
  });
  it('finds a first city from the time zone, never a namesake elsewhere', () => {
    expect(['America/Bogota', 'America/Argentina/Buenos_Aires', 'Asia/Calcutta', 'UTC', 'Etc/GMT+5'].map(zoneCity)).toEqual(['Bogota', 'Buenos Aires', 'Kolkata', '', '']);
    const abroad = { name: 'Bogota', latitude: 40.88, longitude: -74.03, timezone: 'America/New_York' };
    const home = { name: 'Bogotá', latitude: 4.61, longitude: -74.08, timezone: 'America/Bogota' };
    expect(placeInZone({ results: [null, abroad, home] }, 'America/Bogota')).toEqual({ name: 'Bogotá', lat: 4.61, lon: -74.08 });
    expect(placeInZone({ results: [{ ...home, timezone: 'Asia/Kolkata' }] }, 'Asia/Calcutta')).not.toBeNull();
    expect([placeInZone({ results: [abroad, { ...home, timezone: 'nowhere' }] }, 'America/Bogota'), placeInZone({}, 'America/Bogota'), placeInZone(null, 'UTC')]).toEqual([null, null, null]);
    expect(geocodeUrl('Bogota', 'es', 10)).toContain('count=10');
  });
  it('shows the same photo all day', () => {
    expect(photoUrl(new Date(2026, 11, 24, 9))).toBe('https://picsum.photos/seed/frii-2026-12-24/1920/1080');
    expect(photoUrl(new Date(2026, 11, 24, 23))).toBe(photoUrl(new Date(2026, 11, 24, 1)));
    expect(photoUrl(new Date(2027, 0, 5))).toContain('frii-2027-01-05');
  });
});
