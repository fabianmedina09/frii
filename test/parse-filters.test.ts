import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ArglistParser } from '../vendor/ublock/src/js/arglist-parser.js';
import {
  appliesToAny,
  hostMatches,
  isSafeSelector,
  mergeParsed,
  parseDomains,
  parseFilterList,
  parseScriptletArgs,
  restrictToCosmetic,
} from '../scripts/lib/parse-filters.mjs';
import sources from '../sources.json';

const deps = { ArglistParser };
const hosts = sources.hosts;

describe('hostMatches', () => {
  it('matches the host itself and its subdomains only', () => {
    expect(hostMatches('youtube.com', 'youtube.com')).toBe(true);
    expect(hostMatches('youtube.com', 'www.youtube.com')).toBe(true);
    expect(hostMatches('www.youtube.com', 'm.youtube.com')).toBe(false);
    expect(hostMatches('youtube.com', 'notyoutube.com')).toBe(false);
  });
  it('matches entity patterns by name, not by lookalike', () => {
    expect(hostMatches('youtube.*', 'www.youtube.com')).toBe(true);
    expect(hostMatches('youtubedownloader.*', 'www.youtube.com')).toBe(false);
  });
});

describe('parseDomains / appliesToAny', () => {
  it('honours negated hostnames', () => {
    const d = parseDomains('youtube.com,~music.youtube.com')!;
    expect(appliesToAny(d, ['music.youtube.com'])).toBe(false);
    expect(appliesToAny(d, ['www.youtube.com'])).toBe(true);
  });
  it('leaves generic filters out', () => {
    expect(appliesToAny(parseDomains('')!, hosts)).toBe(false);
  });
  it('rejects regex hostnames', () => {
    expect(parseDomains('/^www\\.you/')).toBeNull();
  });
});

describe('parseScriptletArgs', () => {
  it('splits on commas, strips quotes and unescapes commas', () => {
    expect(parseScriptletArgs(`trusted-rpfr, '"adSlots"', '"no_ads"', player?`, ArglistParser)).toEqual([
      'trusted-rpfr',
      '"adSlots"',
      '"no_ads"',
      'player?',
    ]);
    expect(parseScriptletArgs('x, /a\\,b/, , last', ArglistParser)).toEqual(['x', '/a,b/', '', 'last']);
  });
});

describe('parseFilterList', () => {
  it('keeps only filters for covered hosts', () => {
    const text = [
      '! comment',
      'www.youtube.com##+js(set, ytInitialPlayerResponse.adPlacements, undefined)',
      'example.com##+js(set, foo, 1)',
      'youtubedownloader.*##+js(nowoif)',
      '##+js(generic)',
      'www.youtube.com##.ad-slot',
      'www.youtube.com##.x:has-text(Sponsored)',
      '||youtube.com/pagead/$xhr',
    ].join('\n');
    const out = parseFilterList(text, hosts, deps);
    expect(out.scriptlets.map((s) => s.name)).toEqual(['set']);
    expect(out.selectors.map((s) => s.selector)).toEqual(['.ad-slot']);
    expect(out.skipped.procedural).toBe(1);
  });

  it('applies exception filters as extra excluded hosts', () => {
    const text = [
      'youtube.com##+js(json-prune, adPlacements)',
      'music.youtube.com#@#+js(json-prune, adPlacements)',
    ].join('\n');
    const { scriptlets } = mergeParsed([parseFilterList(text, hosts, deps)]);
    expect(scriptlets).toHaveLength(1);
    expect(scriptlets[0].exclude).toEqual(['music.youtube.com']);
  });

  it('parses the real excerpt without losing scriptlets', () => {
    const text = readFileSync('test/fixtures/youtube-filters.txt', 'utf8');
    const { scriptlets } = mergeParsed([parseFilterList(text, hosts, deps)]);
    expect(scriptlets.length).toBeGreaterThan(20);
    expect(scriptlets.every((s) => s.name !== '' && s.include.length > 0)).toBe(true);
  });
});

describe('isSafeSelector', () => {
  it('accepts ordinary selectors, including braces inside quoted strings', () => {
    expect(isSafeSelector('#toast:has(> #text-container > yt-formatted-string#text)')).toBe(true);
    expect(isSafeSelector('a[href*="{x}"]')).toBe(true);
  });
  it('rejects selectors that try to close the rule or smuggle another one', () => {
    for (const bad of [
      '.a{} body{display:none} .b',
      '.a } * { background: url(https://example.com/x)',
      '.a /* comment',
      '@import url(https://example.com/x.css); .a',
      '.a\\',
      '.a[title="unclosed',
      '.a:has(.b',
    ]) {
      expect(isSafeSelector(bad), bad).toBe(false);
    }
  });
  it('keeps unsafe selectors out of the parsed output', () => {
    const out = parseFilterList('www.youtube.com##.a{} body{display:none} .b', hosts, deps);
    expect(out.selectors).toEqual([]);
    expect(out.skipped.unsafeSelector).toBe(1);
  });
});

describe('restrictToCosmetic', () => {
  it('lets a cosmetic-only source add hiding rules but never scriptlets or their exceptions', () => {
    const trusted = parseFilterList('youtube.com##+js(json-prune, adPlacements)', hosts, deps);
    const untrusted = restrictToCosmetic(
      parseFilterList(
        [
          'youtube.com##+js(trusted-replace-node-text, script, a, b)',
          'youtube.com#@#+js(json-prune, adPlacements)',
          'youtube.com##.ad-card',
        ].join('\n'),
        hosts,
        deps,
      ),
    );
    const merged = mergeParsed([trusted, untrusted]);
    expect(merged.scriptlets.map((s) => s.name)).toEqual(['json-prune']);
    expect(merged.scriptlets[0].exclude).toEqual([]);
    expect(merged.selectors.map((s) => s.selector)).toEqual(['.ad-card']);
    expect(merged.skipped.untrustedScriptlet).toBe(2);
  });
});
