import { describe, expect, it } from 'vitest';
import { blocker, compareVersions, sourceBlocker, storeStatus } from '../scripts/lib/release.mjs';

describe('release', () => {
  it('orders versions by number, not by text', () => {
    expect([compareVersions('0.0.10', '0.0.9'), compareVersions('1.0', '1.0.0'), compareVersions('0.9.9', '1.0')]).toEqual([1, 0, -1]);
  });
  it('reads the store answer, also when it is empty', () => {
    const at = (state: string, crxVersion: string) => ({ state, distributionChannels: [{ crxVersion, deployPercentage: 100 }] });
    expect(storeStatus({ publishedItemRevisionStatus: at('PUBLISHED', '0.0.1'), submittedItemRevisionStatus: at('PENDING_REVIEW', '0.0.2') })).toEqual({ published: { state: 'PUBLISHED', version: '0.0.1' }, submitted: { state: 'PENDING_REVIEW', version: '0.0.2' } });
    expect(storeStatus({ submittedItemRevisionStatus: {} })).toEqual({ published: null, submitted: { state: 'UNKNOWN', version: null } });
    expect(storeStatus(null)).toEqual({ published: null, submitted: null });
  });
  it('sends only a newer version, and never over one in review', () => {
    const published = { state: 'PUBLISHED', version: '0.0.1' };
    expect(blocker('0.0.2', { published, submitted: null })).toBe('');
    expect(blocker('0.0.2', { published, submitted: { state: 'REJECTED', version: '0.0.2' } })).toBe('');
    expect(blocker('0.0.1', { published, submitted: null })).toContain('already published');
    expect(blocker('0.0.3', { published, submitted: { state: 'PENDING_REVIEW', version: null } })).toContain('still in review');
    expect(blocker('0.0.1', { published: null, submitted: null })).toBe('');
  });
  it('sends only what the repository shows', () => {
    expect(sourceBlocker({ dirty: false, head: 'a', main: 'a' })).toBe('');
    expect(sourceBlocker({ dirty: true, head: 'a', main: 'a' })).toContain('without a commit');
    expect(sourceBlocker({ dirty: false, head: 'b', main: 'a' })).toContain('latest main');
  });
});
