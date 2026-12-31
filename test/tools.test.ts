import { beforeEach, describe, expect, it, vi } from 'vitest';

const local = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((k) => k in data).map((k) => [k, data[k]])),
    remove: async (key: string) => void delete data[key],
    set: async (items: Record<string, unknown>) => void Object.assign(data, items),
  };
});
vi.mock('wxt/browser', () => ({ browser: { storage: { local } } }));

import { addToHistory, cleanHistory, formats, hexToRgb, inkFor, normalizeHex, rgbToHsl } from '../tools/lib/color';
import {
  DEFAULT_STYLES, MAX_STYLES, cleanStyles, wears, keptLogo, standInLogo, MAX_ANNOUNCED, isPublicHost, askAgain, bestLogos, knownLogo, logoKey, manifestLogos, noLogo, DEFAULT_CONFIG, MAX_GROUPS, MAX_OWN_ICON, MAX_ICON_BYTES, MAX_LINKS, SKY_PATH, WEATHER_MAX_AGE, bonjourrLinks, brokenLine, cleanConfig, cleanGroups, cleanIcon, cleanIcons, cleanLinks, cleanPlace, clockText, dateText, exportData, forecastUrl,
  freshWeather, geocodeUrl, greetingKey, greetingText, iconPages, importData, linkFrom, mergeConfig, mergeGroups, moveLink, parsePlace, placeInZone, parseWeather, siteIconPath, siteIconUrl, siteOf, skyFor, weatherKeyFor, weatherText, zoneCity,
  findLink, titleName,
} from '../tools/lib/newtab';
import { ACCOUNT_LINKS, cleanAccount, forAccount, initialOf, profileFrom, signInUrl, type Account } from '../tools/lib/account';
import { NASA, commonsUrl, keptPhoto, parseCommons, photoOf, photoUrl } from '../tools/lib/photos';
import { getAccount, getActive, getColors, getConfig, getGroups, getNewTab, getSpeedKeys, getTools, moveOldLinks, rememberColor, setAccount, setActive, setConfig, setGroups, setNewTab, setSpeedKeys, setTool } from '../tools/lib/settings';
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

const A = { name: 'A', url: 'https://a.co/' };
const B = { name: 'B', url: 'https://b.co/' };
const C = { name: 'C', url: 'https://c.co/' };

describe('groups of shortcuts', () => {
  it('keeps well-formed groups up to the limit, and always one', () => {
    for (const none of [null, 'x', [], [null, 5]]) expect(cleanGroups(none)).toEqual([{ name: '', links: [] }]);
    expect(cleanGroups([{ name: 'n'.repeat(30), links: [A, 'x'] }, { name: 7 }])).toEqual([{ name: 'n'.repeat(20), links: [A] }, { name: '', links: [] }]);
    expect(cleanGroups(Array.from({ length: MAX_GROUPS + 2 }, () => ({ name: 'g', links: [] })))).toHaveLength(MAX_GROUPS);
  });
  it('turns the list of an earlier version into the first group, once', async () => {
    delete local.data.groups;
    local.data.links = [A, B];
    expect(await getGroups()).toEqual([{ name: '', links: [A, B] }]);
    await moveOldLinks();
    expect(local.data.groups).toEqual([{ name: '', links: [A, B] }]);
    expect('links' in local.data).toBe(false);
    await moveOldLinks();
    local.data.links = [C];
    await moveOldLinks();
    expect(await getGroups()).toEqual([{ name: '', links: [A, B] }]);
    delete local.data.groups;
  });
  it('moves a shortcut inside its group or to another one with room', () => {
    const groups = [{ name: 'x', links: [A, B, C] }, { name: 'y', links: [] }];
    expect(moveLink(groups, { group: 0, index: 2 }, { group: 0, index: 0 })[0]?.links).toEqual([C, A, B]);
    expect(moveLink(groups, { group: 0, index: 0 }, { group: 0, index: 2 })[0]?.links).toEqual([B, C, A]);
    expect(moveLink(groups, { group: 0, index: 1 }, { group: 1 }).map((g) => g.links)).toEqual([[A, C], [B]]);
    const full = [{ name: 'x', links: [A] }, { name: 'y', links: Array.from({ length: MAX_LINKS }, () => B) }];
    expect(moveLink(full, { group: 0, index: 0 }, { group: 1 })).toBe(full);
    expect(moveLink(groups, { group: 0, index: 9 }, { group: 1 })).toBe(groups);
  });
  it('joins the groups of two computers without repeating a shortcut', () => {
    expect(mergeGroups([{ name: 'Home', links: [A] }], [{ name: 'Home', links: [A, B] }, { name: 'Work', links: [C] }, { name: 'Old', links: [A] }])).toEqual([{ name: 'Home', links: [A, B] }, { name: 'Work', links: [C] }]);
  });
  it('takes a logo of the person: a picture, an https address or an emoji', () => {
    const png = 'data:image/png;base64,AAAA';
    expect([png, ' https://a.co/l.png ', '🏠', '👩‍💻', 'Fm'].map(cleanIcon)).toEqual([png, 'https://a.co/l.png', '🏠', '👩‍💻', 'Fm']);
    for (const bad of [null, '', 'http://a.co/l.png', 'javascript:alert(1)', 'data:text/html;base64,AAAA', `data:image/png;base64,${'A'.repeat(MAX_OWN_ICON)}`, 'https://', 'three']) expect(cleanIcon(bad)).toBe('');
    expect(cleanLinks([{ ...A, icon: '🏠' }, { ...B, icon: 'javascript:1' }])).toEqual([{ ...A, icon: '🏠' }, B]);
    expect(cleanIcons({ 'https://a.co/l.png': png, 'https://a.co': png }, [{ ...A, icon: 'https://a.co/l.png' }])).toEqual({ 'https://a.co/l.png': png, 'https://a.co': png });
  });
  it('looks for the sharpest logo a site publishes', () => {
    const page = [{ href: '/16.png', sizes: '16x16' }, { href: '/touch.png', touch: true }, { href: '/144.png', sizes: '96x96 144x144' }, { href: '/f.ico' }, { href: 'http://x.co/a.png', sizes: '96x96' }, { href: 'https://', sizes: '96x96' }, { href: '/16.png', sizes: '16x16' }];
    expect(bestLogos(page, 'https://a.co/x/', 'https://a.co')).toEqual(['https://a.co/144.png', 'https://a.co/touch.png', 'https://a.co/16.png', 'https://a.co/f.ico']);
    expect(bestLogos([...page, { href: 'l.svg?v=1' }], 'https://a.co/x/', 'https://a.co')[0]).toBe('https://a.co/x/l.svg?v=1');
    expect(manifestLogos({ icons: [{ src: 'a.png', sizes: '192x192', type: 'image/png' }, { src: 'm.png', purpose: 'maskable' }, { src: 'b.png', purpose: 'any maskable' }, null, { src: 5 }] })).toEqual([{ href: 'a.png', touch: true, sizes: '192x192', type: 'image/png' }, { href: 'b.png', touch: true }]);
    expect([manifestLogos(null), manifestLogos({ icons: 'x' })]).toEqual([[], []]);
  });
  it('does not let a site send the page to the home network, or keep it busy', () => {
    const host = (url: string) => new URL(url).hostname;
    for (const inside of ['https://localhost', 'https://router', 'https://nas.local', 'https://x.home.arpa', 'https://127.0.0.1', 'https://2130706433', 'https://0x7f.1', 'https://10.0.0.1', 'https://172.20.1.1', 'https://192.168.1.1', 'https://169.254.169.254', 'https://100.64.0.1', 'https://0.0.0.0', 'https://[::1]', 'https://[::ffff:10.0.0.1]', 'https://nas.local.']) expect([inside, isPublicHost(host(inside))]).toEqual([inside, false]);
    for (const outside of ['https://a.co', 'https://8.8.8.8', 'https://172.15.0.1', 'https://local.example.org']) expect([outside, isPublicHost(host(outside))]).toEqual([outside, true]);
    expect(bestLogos([{ href: 'https://192.168.1.1/a.png' }, { href: 'https://cdn.co/b.png' }], 'https://a.co/', 'https://a.co')).toEqual(['https://cdn.co/b.png']);
    // The person's own server can still show its own logo.
    expect(bestLogos([{ href: '/a.png' }], 'https://192.168.1.5/', 'https://192.168.1.5')).toEqual(['https://192.168.1.5/a.png']);
    const start = performance.now();
    const many = Array.from({ length: 5000 }, (_, i) => ({ href: `/${i}.png`, sizes: '1'.repeat(100_000) }));
    expect(bestLogos(many, 'https://a.co/', 'https://a.co')).toHaveLength(MAX_ANNOUNCED);
    expect(performance.now() - start).toBeLessThan(500);
  });
  it('knows where the logo is for sites that hide it behind a sign-in', () => {
    expect(knownLogo('https://calendar.google.com/calendar/u/1/r')).toContain('calendar');
    expect(knownLogo('https://docs.google.com/spreadsheets/d/1')).toContain('sheets');
    expect(knownLogo('https://docs.google.com/document/d/1')).toContain('docs');
    expect(knownLogo('https://www.crunchyroll.com/es')).toContain('crunchyroll');
    expect([knownLogo('https://gmail.com.evil.co/'), knownLogo('https://a.co/')]).toEqual(['', '']);
    expect([logoKey(A), logoKey({ ...A, icon: 'https://a.co/l.png' }), logoKey({ ...A, icon: '🏠' })]).toEqual(['https://a.co', 'https://a.co/l.png', 'https://a.co']);
    expect([askAgain(noLogo(0), 0.5 * 36e5), askAgain(noLogo(0), 2 * 36e5), askAgain('data:x', 8 * 864e5)]).toEqual([false, true, false]);
    const small = standInLogo('data:image/png;base64,AAAA', 0);
    expect([askAgain(small, 0.5 * 864e5), askAgain(small, 2 * 864e5)]).toEqual([false, true]);
    expect([keptLogo(small), keptLogo(noLogo(0)), keptLogo('data:x')]).toEqual(['data:image/png;base64,AAAA', '', 'data:x']);
    expect(cleanIcons({ 'https://a.co': small }, [A])).toEqual({ 'https://a.co': small });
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
  });
  it('is off until chosen, and remembers the shortcuts', async () => {
    expect(await getNewTab()).toBe(false);
    await setNewTab(true);
    expect(await getNewTab()).toBe(true);
    await setNewTab(false);
    expect(await getGroups()).toEqual([{ name: '', links: [] }]);
    expect(await setGroups([{ name: ' Work ', links: [A, { name: 'B', url: 'ftp://b.co' }] }])).toEqual([{ name: 'Work', links: [A] }]);
    expect(await getGroups()).toEqual([{ name: 'Work', links: [A] }]);
    expect(await getActive()).toBe(0);
    await setActive(2);
    expect(await getActive()).toBe(2);
    await setActive(-1);
    expect(await getActive()).toBe(0);
  });
  it('keeps the choices, with the usual value where one is missing or wrong', async () => {
    expect(cleanConfig(null)).toEqual(DEFAULT_CONFIG);
    const place = { name: 'Lisboa', lat: 38.72, lon: -9.13 };
    expect(cleanConfig({ show: { clock: false, other: true, date: 'no' }, name: '  Ana  ', unit: 'f', place, background: 'daily' })).toEqual({
      ...DEFAULT_CONFIG,
      show: { ...DEFAULT_CONFIG.show, clock: false },
      name: 'Ana',
      unit: 'f',
      place,
    });
    expect(cleanConfig({ unit: 'k', background: 'https://x', place: { name: 'X', lat: 200, lon: 0 }, name: 5 })).toEqual(DEFAULT_CONFIG);
    expect(cleanConfig({ textColor: '#FFAA00', shadow: 'strong', shadowColor: '#112233', iconSize: 500, gap: -4 })).toEqual({ ...DEFAULT_CONFIG, textColor: '#ffaa00', shadow: 'strong', shadowColor: '#112233', iconSize: 80, gap: 0 });
    expect(cleanConfig({ textColor: 'red', shadow: 'huge', shadowColor: 'url(x)', iconSize: '60', gap: Number.NaN })).toEqual(DEFAULT_CONFIG);
    expect([cleanPlace(null), cleanPlace({ name: ' ', lat: 1, lon: 1 }), cleanPlace({ name: 'X', lat: 1, lon: 'a' })]).toEqual([null, null, null]);
    expect(greetingText('Buenos días', '')).toBe('Buenos días');
    expect(greetingText('Buenos días', 'Ana')).toBe('Buenos días, Ana');
    expect(await getConfig()).toEqual(DEFAULT_CONFIG);
    expect((await setConfig({ ...DEFAULT_CONFIG, name: 'Ana', unit: 'f' })).name).toBe('Ana');
    expect((await getConfig()).unit).toBe('f');
    await setConfig(DEFAULT_CONFIG);
  });
  it('joins the choices of two computers: a choice beats the usual value, whoever arrives first', () => {
    const place = { name: 'Bogotá', lat: 4.61, lon: -74.08 };
    const mine = { ...DEFAULT_CONFIG, name: 'Ana', iconSize: 64, show: { ...DEFAULT_CONFIG.show, date: false } };
    // A computer just installed sent its usual values first: the greeting is not lost.
    expect(mergeConfig({ ...DEFAULT_CONFIG, place }, mine)).toEqual({ ...mine, place });
    expect(mergeConfig(mine, { ...DEFAULT_CONFIG, place })).toEqual({ ...mine, place });
    // Between two choices, the shared one stays; a city removed on purpose stays removed.
    expect(mergeConfig({ ...mine, name: 'Eva', place: null }, { ...mine, place })).toEqual({ ...mine, name: 'Eva', place: null });
    expect(mergeConfig(undefined, mine)).toEqual(mine);
    // A name once written is not lost to an empty one, on either side; erased in one and never touched in the other, it stays erased.
    expect([mergeConfig({ name: '' }, mine).name, mergeConfig(mine, { name: '' }).name, mergeConfig({}, { name: '' }).name, 'name' in mergeConfig({}, {})]).toEqual(['Ana', 'Ana', '', false]);
  });
  it('saves everything to a file and reads it back, and takes the shortcuts of a Bonjourr file', () => {
    const groups = [{ name: 'Home', links: [A] }, { name: 'Work', links: [] }];
    const config = { ...DEFAULT_CONFIG, name: 'Ana' };
    const file = JSON.stringify(exportData(config, groups));
    expect(importData(file)).toEqual({ config, groups, links: null, dropped: 0 });
    // A file of the first version brings one list; a text without some part leaves that part alone.
    expect(importData(JSON.stringify({ frii: 'newtab', version: 1, config, links: [A, { name: 'x', url: '' }] }))).toEqual({ config, groups: null, links: [A], dropped: 1 });
    expect(importData(JSON.stringify({ frii: 'newtab', groups: [{ name: 'G', links: [A, { name: 'x', url: 'https://' }] }, null] }))).toEqual({ config: null, groups: [{ name: 'G', links: [A] }], links: null, dropped: 1 });
    expect(importData('{"frii":"newtab","config":{}}')).toEqual({ config: DEFAULT_CONFIG, groups: null, links: null, dropped: 0 });
    expect(importData('{"frii":"newtab"}')).toBeNull();
    expect([brokenLine('{}'), brokenLine('{\n  "a": 1\n  "b": 2\n}'), brokenLine('{\n"a": 1,\n')]).toEqual([0, 3, 3]);
    const bonjourr = { about: { version: '22.3.0' }, linksb: { order: 1, title: 'B', url: 'https://b.co' }, linksa: { order: 0, title: '', url: 'a.co' }, linksf: { order: 2, folder: true, title: 'F', url: 'x' }, links9: { title: 'no address' }, other: { url: 'https://c.co', title: 'C' } };
    expect(bonjourrLinks(bonjourr)).toEqual([{ name: 'a.co', url: 'https://a.co/' }, { name: 'B', url: 'https://b.co/' }]);
    expect(importData(JSON.stringify(bonjourr))).toEqual({ config: null, groups: null, dropped: 0, links: [{ name: 'a.co', url: 'https://a.co/' }, { name: 'B', url: 'https://b.co/' }] });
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
    expect(cleanIcons({ 'https://a.co': png, 'https://b.co': '', 'https://gone.co': png }, mine)).toEqual({ 'https://a.co': png });
    expect(cleanIcons({ 'https://a.co': 'none:5', 'https://b.co': 'none:x' }, mine)).toEqual({ 'https://a.co': 'none:5' });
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
  it('comes with four styles, which the JSON can change', () => {
    expect(cleanConfig({}).styles).toEqual(DEFAULT_STYLES);
    expect(DEFAULT_STYLES.map((s) => s.name)).toEqual(['Frii Tools', 'Frii', 'Rosé', 'Neutral']);
    expect(cleanStyles(DEFAULT_STYLES)).toEqual(DEFAULT_STYLES);
    expect(cleanStyles([])).toEqual([]);
    expect(cleanStyles([{ name: ' Mine ', textColor: '#ABCDEF', shadow: 'x', shadowColor: 'red' }, { name: '' }, null, 4])).toEqual([{ name: 'Mine', textColor: '#abcdef', shadow: 'soft', shadowColor: '#000000' }]);
    expect(cleanStyles(Array.from({ length: MAX_STYLES + 4 }, () => ({ name: 'x' })))).toHaveLength(MAX_STYLES);
    expect(DEFAULT_STYLES.map((s) => wears(DEFAULT_CONFIG, s))).toEqual([false, false, false, true]);
  });
  it('takes an icon for the tab, and only of the kinds allowed', () => {
    expect(['🚀', 'https://a.co/i.png', 'javascript:1', 5].map((tabIcon) => cleanConfig({ tabIcon }).tabIcon)).toEqual(['🚀', 'https://a.co/i.png', '', '']);
  });
  it('opens only pages of Google for the account, and shows an initial without a picture', () => {
    expect(ACCOUNT_LINKS.map(({ url }) => new URL(url).hostname)).toEqual(['accounts.google.com', 'accounts.google.com', 'myaccount.google.com']);
    expect([' ana', '🚀 x', ''].map(initialOf)).toEqual(['A', '🚀', '']);
    expect(cleanConfig({ avatar: 'https://a.co/me.png' }).avatar).toBe('https://a.co/me.png');
    expect(cleanConfig({ avatar: 'javascript:1' }).avatar).toBe('');
  });
  const ana = { name: 'Ana Ruiz', given: 'Ana', email: 'ana@example.com', picture: 'https://lh3.googleusercontent.com/a/x' };
  const answer = (claims: object): string => `https://x.chromiumapp.org/#id_token=h.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'me', nonce: 'n1', exp: 2000, name: 'Ana Ruiz', given_name: 'Ana', email: ana.email, picture: ana.picture, ...claims })).toString('base64url')}.s`;
  it('takes the name and the picture only from the answer it asked for', () => {
    const asked = new URL(signInUrl('me', 'https://x.chromiumapp.org/', 'n1'));
    expect([asked.hostname, asked.searchParams.get('scope'), asked.searchParams.get('nonce')]).toEqual(['accounts.google.com', 'openid email profile', 'n1']);
    const read = (claims: object, now = 1_000_000) => profileFrom(answer(claims), 'me', 'n1', now);
    expect(read({})).toEqual(ana);
    expect(read({ name: 'Zoë Ñu', given_name: undefined })?.given).toBe('Zoë Ñu');
    expect([read({ nonce: 'other' }), read({ aud: 'other' }), read({ iss: 'https://evil.example' }), read({}, 3_000_000), read({ email: 5 })]).toEqual([null, null, null, null, null]);
    expect([profileFrom('https://x.chromiumapp.org/#error=access_denied', 'me', 'n1', 0), profileFrom('', 'me', 'n1', 0)]).toEqual([null, null]);
  });
  it('opens the apps of Google with the account chosen, and nothing else', () => {
    const as = (opens: Account['opens']): Account => ({ profile: ana, opens });
    expect(forAccount('https://mail.google.com/mail/#inbox', as('2'))).toBe('https://mail.google.com/mail/?authuser=2#inbox');
    expect(forAccount('https://calendar.google.com/', as('linked'))).toBe('https://calendar.google.com/?authuser=ana%40example.com');
    for (const same of ['https://mail.google.com/mail/u/1/', 'https://drive.google.com/?authuser=3', 'https://example.org/', 'https://mail.google.com.evil.example/', 'http://mail.google.com/']) expect(forAccount(same, as('0'))).toBe(same);
    expect(forAccount('https://mail.google.com/', as('auto'))).toBe('https://mail.google.com/');
  });
  it('keeps the account clean and in this computer', async () => {
    expect(await getAccount()).toEqual({ profile: null, opens: 'auto' });
    await setAccount({ profile: { ...ana, picture: 'data:image/png;base64,AA' }, opens: 'linked' });
    expect(await getAccount()).toEqual({ profile: { ...ana, picture: '' }, opens: 'linked' });
    expect(cleanAccount({ profile: null, opens: 'linked' }).opens).toBe('auto');
    expect(cleanAccount({ opens: '12' }).opens).toBe('auto');
  });
  it('finds a page among the groups, and names it without its count of messages', () => {
    const groups = [{ name: 'a', links: [] }, { name: 'b', links: [{ name: 'X', url: 'https://x.co/' }, { name: 'Y', url: 'https://y.co/' }] }];
    expect([findLink(groups, 'https://y.co/'), findLink(groups, 'https://z.co/')]).toEqual([{ group: 1, index: 1 }, null]);
    expect(['(3) Inbox', '(99+) Chat', 'Plan (2)'].map(titleName)).toEqual(['Inbox', 'Chat', 'Plan (2)']);
  });
  it('shows the same photo all day', () => {
    expect(photoUrl(new Date(2026, 11, 24, 9))).toBe('https://picsum.photos/seed/frii-2026-12-24/1920/1080');
    expect(photoUrl(new Date(2026, 11, 24, 23))).toBe(photoUrl(new Date(2026, 11, 24, 1)));
    expect(photoUrl(new Date(2027, 0, 5))).toContain('frii-2027-01-05');
  });
  it('takes the photo from the site chosen, and from the usual one when it is unknown', () => {
    expect([cleanConfig({ photoFrom: 'space' }).photoFrom, cleanConfig({ photoFrom: 'x' }).photoFrom, mergeConfig({}, { photoFrom: 'earth' }).photoFrom]).toEqual(['space', 'picsum', 'earth']);
    const day = new Date(2026, 11, 30, 23);
    expect([photoOf('picsum', day), photoOf('commons', day)]).toEqual(Array(2).fill({ url: photoUrl(day), credit: '', link: '' }));
    for (const from of ['earth', 'space'] as const) {
      const shown = NASA[from].map((_, i) => photoOf(from, new Date(2026, 11, 1 + i)));
      expect(new Set(shown.map((p) => p.url)).size).toBe(NASA[from].length);
      expect(shown.every((p) => /^https:\/\/images-assets\.nasa\.gov\/image\/([\w-]+)\/\1~large\.jpg$/.test(p.url) && p.credit === 'NASA')).toBe(true);
    }
  });
  it('reads the picture of Commons with its author and licence, and keeps it for the day', () => {
    const day = new Date(2026, 11, 30);
    expect(commonsUrl(day)).toContain('titles=Template%3APotd%2F2026-12-30');
    const info = { mime: 'image/jpeg', thumburl: 'https://thumb.wikimedia.org/a.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.jpg', extmetadata: { Artist: { value: '<a href="//x">Ana  Paz</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } };
    const answer = (...infos: unknown[]) => ({ query: { pages: infos.map((i) => ({ imageinfo: [i] })) } });
    const photo = { url: info.thumburl, credit: 'Ana Paz · CC BY-SA 4.0 · Wikimedia Commons', link: info.descriptionurl };
    expect(parseCommons(answer({ ...info, mime: 'video/webm' }, info))).toEqual(photo);
    expect(parseCommons(answer({ ...info, extmetadata: undefined }))?.credit).toBe('Wikimedia Commons');
    for (const bad of [null, {}, { query: { pages: [null, {}] } }, answer({ ...info, thumburl: 'https://wikimedia.org.evil.co/a.jpg' }), answer({ ...info, descriptionurl: 'javascript:1' })]) expect(parseCommons(bad)).toBeNull();
    expect(keptPhoto({ ...photo, day: '2026-12-30' }, day)).toEqual(photo);
    for (const old of [undefined, { ...photo, day: '2026-12-29' }, { ...photo, day: '2026-12-30', url: 'x' }]) expect(keptPhoto(old, day)).toBeNull();
  });
});
