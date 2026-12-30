import { describe, expect, it } from 'vitest';
import { isCovered } from '../lib/hosts';

describe('isCovered', () => {
  it('accepts covered sites and their subdomains', () => {
    expect(isCovered('https://www.youtube.com/watch?v=1')).toBe(true);
    expect(isCovered('https://music.youtube.com/')).toBe(true);
    expect(isCovered('https://jkanime.net/')).toBe(true);
  });
  it('rejects other sites, lookalikes and non-web addresses', () => {
    expect(isCovered('https://example.com/')).toBe(false);
    expect(isCovered('https://youtube.com.example.com/')).toBe(false);
    expect(isCovered('https://notyoutube.com/')).toBe(false);
    expect(isCovered('chrome-extension://abc/popup.html')).toBe(false);
    expect(isCovered('not an address')).toBe(false);
  });
});
