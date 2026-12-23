import { describe, expect, it } from 'vitest';
import { hostForms, isCosmeticMessage, selectorsFor, toCss, type CosmeticIndex } from '../lib/cosmetic';
import { buildCosmeticIndex as build } from '../scripts/lib/cosmetic-index.mjs';

const buildCosmeticIndex = build as (input: object) => {
  index: { generic: Record<string, string[]>; high: string[]; specific: Record<string, string[]>; except: Record<string, string[]> };
  counts: { skipped: { procedural: number; unsafe: number } };
};

const index: CosmeticIndex = {
  generic: new Map([['.ad', ['.ad']], ['#banner', ['#banner', '#banner > a']]]),
  high: ['[href*="/afu.php"]'],
  specific: new Map([['example.com', ['.promo']], ['shop.*', ['.deal']]]),
  except: new Map([['news.example.com', ['.ad']]]),
};

describe('hostForms', () => {
  it('lists parent domains and entity forms', () => {
    expect(hostForms('www.shop.co.uk')).toEqual(
      expect.arrayContaining(['www.shop.co.uk', 'shop.co.uk', 'co.uk', 'uk', 'shop.*', 'www.shop.*']),
    );
  });
});

describe('selectorsFor', () => {
  it('gives site and always-on rules on the first request only', () => {
    expect(selectorsFor(index, 'www.example.com', [], true)).toEqual(['[href*="/afu.php"]', '.promo']);
    expect(selectorsFor(index, 'www.example.com', [], false)).toEqual([]);
  });
  it('gives generic rules only for keys the page uses', () => {
    expect(selectorsFor(index, 'other.org', ['.ad', '.unknown', '#banner'], false)).toEqual(['.ad', '#banner', '#banner > a']);
  });
  it('honours exceptions on a site and its subdomains only', () => {
    expect(selectorsFor(index, 'news.example.com', ['.ad'], false)).toEqual([]);
    expect(selectorsFor(index, 'example.com', ['.ad'], false)).toEqual(['.ad']);
  });
  it('matches entity rules', () => {
    expect(selectorsFor(index, 'shop.de', [], true)).toContain('.deal');
  });
  it('ignores keys that collide with built-in object properties', () => {
    expect(selectorsFor(index, 'other.org', ['constructor', '__proto__', 'toString'], false)).toEqual([]);
  });
});

describe('toCss', () => {
  it('writes one rule per selector', () => {
    expect(toCss(['.a', '#b'])).toBe('.a{display:none!important}\n#b{display:none!important}');
  });
});

describe('isCosmeticMessage', () => {
  it('accepts a well-formed request and rejects the rest', () => {
    expect(isCosmeticMessage({ type: 'frii:cosmetic', keys: ['.a'], first: true })).toBe(true);
    expect(isCosmeticMessage({ type: 'frii:cosmetic', keys: [1], first: true })).toBe(false);
    expect(isCosmeticMessage({ type: 'frii:cosmetic', keys: new Array(1001).fill('.a'), first: false })).toBe(false);
    expect(isCosmeticMessage({ type: 'frii:cosmetic', keys: ['x'.repeat(201)], first: false })).toBe(false);
    expect(isCosmeticMessage(null)).toBe(false);
  });
});

describe('buildCosmeticIndex', () => {
  it('sorts filters into the tables and drops procedural and unsafe ones', () => {
    const { index: built, counts } = buildCosmeticIndex({
      genericCosmeticFilters: [
        { key: '.ad', selector: '.ad' },
        { selector: '[href*="x"]' },
        { key: '.off', selector: '.off' },
        { key: '.bad', selector: '.bad{} body' },
      ],
      genericCosmeticExceptions: [{ key: '.off', selector: '.off' }],
      specificCosmetic: new Map<string, object>([
        ['.promo', { matches: ['example.com'] }],
        ['.ad', { key: '.ad', excludeMatches: ['news.example.com'] }],
        ['{"selector":"div","tasks":[]}', { matches: ['example.com'] }],
        ['a } body { display: none', { matches: ['example.com'] }],
      ]),
    });
    expect(built.generic).toEqual({ '.ad': ['.ad'] });
    expect(built.high).toEqual(['[href*="x"]']);
    expect(built.specific).toEqual({ 'example.com': ['.promo'] });
    expect(built.except).toEqual({ 'news.example.com': ['.ad'] });
    expect(counts.skipped).toEqual({ procedural: 1, unsafe: 2 });
  });
});
