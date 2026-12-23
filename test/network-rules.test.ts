import { describe, expect, it } from 'vitest';
import { toShippedRules as convert } from '../scripts/lib/network-rules.mjs';

type Rule = { id: number; action: object; condition: { resourceTypes?: string[] }; priority?: number };
const toShippedRules = convert as (rules: object[]) => { rules: Rule[]; blockRules: number; dropped: Record<string, number> };

const block = (condition: object, extra: object = {}) => ({ action: { type: 'block' }, condition, ...extra });

describe('toShippedRules', () => {
  it('keeps block and allow rules and numbers them from 1', () => {
    const { rules } = toShippedRules([
      block({ urlFilter: '||ads.example^' }, { priority: 10 }),
      { action: { type: 'allow' }, condition: { urlFilter: '||ok.example^' } },
    ]);
    expect(rules.map((r) => r.id)).toEqual([1, 2]);
    expect(rules[0]).toEqual({ id: 1, action: { type: 'block' }, condition: { urlFilter: '||ads.example^' }, priority: 10 });
  });

  it('drops anything that would change a request or a response', () => {
    const { rules, dropped } = toShippedRules([
      { action: { type: 'redirect', redirect: { url: 'https://evil.example/' } }, condition: { urlFilter: 'x' } },
      { action: { type: 'modifyHeaders', responseHeaders: [] }, condition: { urlFilter: 'x' } },
      block({ regexFilter: 'a+' }),
      block({ urlFilter: 'x' }, { _error: ['bad'] }),
      block({ urlFilter: 'x', unknownKey: 1 }),
    ]);
    expect(rules).toEqual([]);
    expect(dropped).toMatchObject({ action: 2, regex: 1, error: 1, condition: 1 });
  });

  it('puts block rules first and says how many there are', () => {
    const { rules, blockRules } = toShippedRules([
      { action: { type: 'allow' }, condition: { urlFilter: 'a' } },
      block({ urlFilter: 'b' }),
    ]);
    expect(rules.map((r) => r.action)).toEqual([{ type: 'block' }, { type: 'allow' }]);
    expect(blockRules).toBe(1);
  });

  it('never blocks a whole page and strips the converter popup marker', () => {
    const { rules, dropped } = toShippedRules([
      block({ urlFilter: 'a', resourceTypes: ['main_frame'] }),
      block({ urlFilter: 'b', resourceTypes: ['main_frame', 'script', 'popup'] }),
      block({ urlFilter: 'c', resourceTypes: ['popup'] }),
    ]);
    expect(rules.map((r) => r.condition.resourceTypes)).toEqual([['script']]);
    expect(dropped.blocksPages).toBe(1);
  });

  it('copies only the action type, never extra action fields', () => {
    const { rules } = toShippedRules([{ action: { type: 'block', redirect: { url: 'x' } }, condition: { urlFilter: 'a' } }]);
    expect(rules[0]?.action).toEqual({ type: 'block' });
  });
});
