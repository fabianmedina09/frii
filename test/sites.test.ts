import { describe, expect, it } from 'vitest';
import { cleanSites, excludePatterns, isPaused, pauseRules, siteOf } from '../lib/sites';

describe('siteOf', () => {
  it('names a web page by its host without www', () => {
    expect(siteOf('https://www.Example.com/a?b=1')).toBe('example.com');
    expect(siteOf('http://news.example.com/')).toBe('news.example.com');
  });
  it('gives nothing for pages Frii does not act on', () => {
    expect(siteOf('chrome://extensions')).toBe('');
    expect(siteOf('chrome-extension://abc/popup.html')).toBe('');
    expect(siteOf('not an address')).toBe('');
    expect(siteOf('')).toBe('');
  });
});

describe('cleanSites', () => {
  it('keeps well-formed hosts once and drops the rest', () => {
    expect(cleanSites(['example.com', 'example.com', 'a b', '*://evil/*', 5, '', 'ok.org'])).toEqual(['example.com', 'ok.org']);
    expect(cleanSites('example.com')).toEqual([]);
    expect(cleanSites(undefined)).toEqual([]);
  });
});

describe('isPaused', () => {
  it('covers the site and its subdomains, not lookalikes', () => {
    expect(isPaused(['example.com'], 'example.com')).toBe(true);
    expect(isPaused(['example.com'], 'WWW.example.com')).toBe(true);
    expect(isPaused(['example.com'], 'notexample.com')).toBe(false);
    expect(isPaused(['example.com'], 'example.com.evil.org')).toBe(false);
    expect(isPaused([], 'example.com')).toBe(false);
  });
});

describe('what a pause turns into', () => {
  it('excludes the sites from the scripts', () => {
    expect(excludePatterns(['example.com'])).toEqual(['*://*.example.com/*']);
  });
  it('adds one allow-all rule above every list rule, or none', () => {
    expect(pauseRules([])).toEqual([]);
    const [rule] = pauseRules(['a.com', 'b.org']) as { priority: number; action: object; condition: object }[];
    expect(rule?.action).toEqual({ type: 'allowAllRequests' });
    expect(rule?.condition).toEqual({ requestDomains: ['a.com', 'b.org'], resourceTypes: ['main_frame', 'sub_frame'] });
    expect(rule?.priority).toBeGreaterThan(100000);
  });
});
