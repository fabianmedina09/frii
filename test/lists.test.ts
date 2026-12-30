import { describe, expect, it } from 'vitest';
import { selectorsForAll, type CosmeticIndex } from '../lib/cosmetic';
import { blockLimits, cleanLists, cosmeticFiles, rulesetPlan } from '../lib/lists';

describe('cleanLists', () => {
  it('keeps known names once, in a fixed order', () => {
    expect(cleanLists(['annoyances', 'cookies', 'cookies', 'network', 3])).toEqual(['cookies', 'annoyances']);
    expect(cleanLists('cookies')).toEqual([]);
    expect(cleanLists(undefined)).toEqual([]);
  });
});

describe('rulesetPlan', () => {
  it('runs only ads and trackers by default', () => {
    expect(rulesetPlan(true, [])).toEqual({ enableRulesetIds: ['network'], disableRulesetIds: ['cookies', 'annoyances'] });
  });
  it('adds the chosen lists', () => {
    expect(rulesetPlan(true, ['cookies'])).toEqual({ enableRulesetIds: ['network', 'cookies'], disableRulesetIds: ['annoyances'] });
  });
  it('turns everything off when Frii is paused', () => {
    expect(rulesetPlan(false, ['cookies', 'annoyances'])).toEqual({
      enableRulesetIds: [],
      disableRulesetIds: ['network', 'cookies', 'annoyances'],
    });
  });
});

describe('cosmeticFiles', () => {
  it('names the base table and one per chosen list', () => {
    expect(cosmeticFiles([])).toEqual(['cosmetic']);
    expect(cosmeticFiles(['cookies', 'annoyances'])).toEqual(['cosmetic', 'cosmetic-cookies', 'cosmetic-annoyances']);
  });
});

describe('blockLimits', () => {
  it('reads the count of blocking rules of each ruleset', () => {
    const limits = blockLimits({ blockRules: 10, optional: { cookies: { blockRules: 4 }, annoyances: { blockRules: 'x' } } });
    expect([...limits]).toEqual([['network', 10], ['cookies', 4], ['annoyances', 0]]);
  });
  it('counts nothing when the build data is missing', () => {
    expect([...blockLimits(null).values()]).toEqual([0, 0, 0]);
  });
});

describe('selectorsForAll', () => {
  const index = (generic: [string, string[]][], except: [string, string[]][] = []): CosmeticIndex => ({
    generic: new Map(generic),
    high: [],
    specific: new Map(),
    except: new Map(except),
    noGeneric: new Set(),
  });
  it('joins the tables without repeating a selector', () => {
    const ads = index([['.ad', ['.ad']]]);
    const cookies = index([['.ad', ['.ad']], ['#cookie-bar', ['#cookie-bar']]]);
    expect(selectorsForAll([ads, cookies], 'example.com', ['.ad', '#cookie-bar'], false)).toEqual(['.ad', '#cookie-bar']);
  });
  it('applies each table\'s own exceptions', () => {
    const cookies = index([['#cookie-bar', ['#cookie-bar']]], [['example.com', ['#cookie-bar']]]);
    expect(selectorsForAll([cookies], 'example.com', ['#cookie-bar'], false)).toEqual([]);
    expect(selectorsForAll([cookies], 'other.org', ['#cookie-bar'], false)).toEqual(['#cookie-bar']);
  });
});
