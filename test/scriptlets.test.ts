// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ArglistParser } from '../vendor/ublock/src/js/arglist-parser.js';
import '../vendor/ublock/src/js/resources/scriptlets.js';
import { registeredScriptlets } from '../vendor/ublock/src/js/resources/base.js';
import { mergeParsed, parseFilterList } from '../scripts/lib/parse-filters.mjs';
import { buildIndex, runScriptlets, type RegisteredScriptlet } from '../lib/run-scriptlets';
import sources from '../sources.json';

const registered = registeredScriptlets as RegisteredScriptlet[];
const text = readFileSync('test/fixtures/youtube-filters.txt', 'utf8');
const { scriptlets } = mergeParsed([parseFilterList(text, sources.hosts, { ArglistParser })]);

describe('packaged scriptlets', () => {
  it('every scriptlet used by the filters exists in the pinned engine', () => {
    const index = buildIndex(registered);
    const missing = [...new Set(scriptlets.map((s) => s.name))].filter((n) => !index.has(n));
    expect(missing).toEqual([]);
  });

  it('runs on www.youtube.com and strips ad fields from player data', () => {
    const result = runScriptlets(scriptlets, registered, 'www.youtube.com');
    expect(result.unknown).toEqual([]);
    expect(result.failed).toEqual([]);
    expect(result.ran).toBeGreaterThan(10);

    // set-constant: the initial player response loses its ad fields.
    const w = window as unknown as Record<string, any>;
    w.ytInitialPlayerResponse = { adPlacements: [{}], playerAds: [{}], adSlots: [{}], videoDetails: { videoId: 'x' } };
    expect(w.ytInitialPlayerResponse.adPlacements).toBeUndefined();
    expect(w.ytInitialPlayerResponse.playerAds).toBeUndefined();
    expect(w.ytInitialPlayerResponse.adSlots).toBeUndefined();
    expect(w.ytInitialPlayerResponse.videoDetails.videoId).toBe('x');

    // json-prune: parsed player JSON loses its ad fields, the rest stays.
    const parsed = JSON.parse('{"playerResponse":{"adPlacements":[1],"playerAds":[1],"adSlots":[1]},"keep":1}');
    expect(parsed.keep).toBe(1);
    expect(parsed.playerResponse.adPlacements).toBeUndefined();
  });

  it('does nothing on a host that is not covered', () => {
    expect(runScriptlets(scriptlets, registered, 'example.com').ran).toBe(0);
  });
});
