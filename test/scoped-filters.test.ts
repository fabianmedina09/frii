import { describe, expect, it } from 'vitest';
import { pickHidingRulesFor as pick } from '../scripts/lib/scoped-filters.mjs';

const pickHidingRulesFor = pick as (text: string, hosts: string[]) => string;

describe('pickHidingRulesFor', () => {
  it('keeps only plain hiding rules for the named hosts, narrowed to them', () => {
    const text = [
      '! comment',
      'medium.com##.prompt',
      'codeburst.io,medium.com##[class][style="bottom: 0px;"]',
      'blog.medium.com,other.com##.x',
      'other.com##.y',
      'notmedium.com##.z',
      '~medium.com##.w',
      '##.generic',
      'medium.com##+js(aeld, scroll)',
      'medium.com#@#.allowed',
      'medium.com#?#.procedural:has-text(a)',
      '||medium.com/ads^',
    ].join('\n');
    expect(pickHidingRulesFor(text, ['medium.com']).split('\n')).toEqual([
      'medium.com##.prompt',
      'medium.com##[class][style="bottom: 0px;"]',
      'blog.medium.com##.x',
    ]);
  });
});
