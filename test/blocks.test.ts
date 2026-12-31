import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const local = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  return { data, get: async (key: string | string[]) => Object.fromEntries([key].flat().filter((k) => k in data).map((k) => [k, data[k]])), set: async (items: Record<string, unknown>) => void Object.assign(data, items) };
});
vi.mock('wxt/browser', () => ({ browser: { storage: { local } } }));

import { MAX_BLOCKS, MAX_CODE, MAX_MEMORY, PLACES, blockGuide, blockIdeas, blockPage, cleanMemory, codeMark, cleanBlock, cleanBlocks, codeSize, mergeBlocks, readBlock, writeBlock, type Block } from '../tools/lib/blocks';
import { DEFAULT_CONFIG, exportData, importData } from '../tools/lib/newtab';
import { getBlocks, getGroups, getMemory, setBlocks, setMemory } from '../tools/lib/settings';

const block = (over: Partial<Block> = {}): Block => ({ name: 'Bike', on: true, place: 'bottom', width: 260, height: 180, click: false, code: '<b>hi</b>', ...over });
beforeEach(() => {
  for (const k of Object.keys(local.data)) delete local.data[k];
});

describe('blocks', () => {
  it('keeps only what a block can be, and never cuts its code', () => {
    for (const bad of [null, 'x', {}, { code: 5 }, { code: '  ' }]) expect(cleanBlock(bad)).toBeNull();
    expect(cleanBlock({ code: 'x', place: 'moon', width: 9999, height: '1', name: 4, click: 'yes' })).toEqual(block({ code: 'x', name: '', place: 'bottom-right', width: 1200, height: 40 }));
    expect(cleanBlocks('x')).toEqual([]);
    expect(cleanBlocks(Array.from({ length: MAX_BLOCKS + 1 }, () => block()))).toHaveLength(MAX_BLOCKS);
    const big = block({ code: 'x'.repeat(MAX_CODE - 5) });
    expect(cleanBlocks([big, block({ code: '123456' }), block({ code: '12345' })]).map((b) => b.code.length)).toEqual([MAX_CODE - 5, 5]);
  });
  it('is written as text and read back, with or without its header', () => {
    const one = block({ click: true, place: 'top-left', name: 'A -- B' });
    expect(readBlock(writeBlock(one))).toEqual({ code: one.code, header: { name: 'A - B', place: 'top-left', width: 260, height: 180, click: true } });
    expect(readBlock(' <i>x</i> ')).toEqual({ code: '<i>x</i>', header: null });
    expect(readBlock('```html\n<i>x</i>\n```')).toEqual({ code: '<i>x</i>', header: null });
    expect(readBlock('Here:\n```html\n<!-- frii-block\nheight: 90px\ncolor: red\n-->\n<i>x</i>\n```\nEnjoy').header).toEqual({ height: 90 });
    // A script with ``` inside is not taken for a chat's answer.
    expect(readBlock('<pre>\n```\na\n```\n</pre>').code).toBe('<pre>\n```\na\n```\n</pre>');
    expect(readBlock('<!-- frii-block\nname: Empty\n-->')).toEqual({ code: '', header: { name: 'Empty' } });
  });
  it('joins the blocks of two computers without repeating one', () => {
    const other = block({ code: '<i>2</i>' });
    expect(mergeBlocks([block({ on: false })], [block(), other])).toEqual([block({ on: false }), other]);
    expect(mergeBlocks(undefined, [other])).toEqual([other]);
  });
  it('becomes a page with the colour of the text, and only a colour', () => {
    expect(blockPage('<b>1</b>', '#3fe3b4')).toContain('--ink:#3fe3b4}');
    expect(blockPage('<b>1</b>', '</style><script>')).toContain('--ink:#fff}');
  });
  it('gets its language and what it saved, which cannot close its script', () => {
    const page = blockPage('<b>1</b>', '#fff', 'es', '</script><b>');
    expect(page).toContain('<html lang="es">');
    expect(page).toContain('saved:"\\u003c/script>\\u003cb>"');
    expect(blockPage('x', '#fff', '"><x')).toContain('<html lang="en">');
  });
  it('remembers a short text for each block there is, and only for them', async () => {
    const [one, two] = [block(), block({ code: '<i>2</i>' })];
    expect(codeMark(one.code)).not.toBe(codeMark(two.code));
    await setMemory({ [codeMark(one.code)]: 'a', [codeMark(two.code)]: 'x'.repeat(MAX_MEMORY + 1), gone: 'b' }, [one, two]);
    expect(await getMemory([one, two])).toEqual({ [codeMark(one.code)]: 'a' });
    expect([cleanMemory(null, [one]), cleanMemory({ [codeMark(one.code)]: 5 }, [one]), await getMemory([two])]).toEqual([{}, {}, {}]);
  });
  it('goes in the JSON of the page, and an older text leaves the blocks alone', async () => {
    const text = JSON.stringify(exportData(DEFAULT_CONFIG, [], [block()]));
    expect(importData(text)?.blocks).toEqual([block()]);
    expect('blocks' in (importData(JSON.stringify(exportData(DEFAULT_CONFIG, []))) ?? {})).toBe(false);
    expect(importData(JSON.stringify({ frii: 'newtab', blocks: [block(), {}] }))).toEqual({ config: null, groups: null, links: null, blocks: [block()], dropped: 1 });
    expect(await getBlocks()).toEqual([]);
    expect(await setBlocks([block()])).toEqual(await getBlocks());
  });
  it('ships examples that are blocks themselves, and a guide that names every place', () => {
    for (const file of readdirSync('tools/blocks')) {
      const { code, header } = readBlock(readFileSync(`tools/blocks/${file}`, 'utf8'));
      expect([file, typeof header?.name, PLACES.includes(header?.place as Block['place'])]).toEqual([file, 'string', true]);
      expect(codeSize([block({ code })])).toBeLessThan(MAX_CODE / 2);
      expect(code).toContain('prefers-reduced-motion');
    }
    expect(blockIdeas('es')).toHaveLength(blockIdeas('en').length);
    for (const lang of ['es', 'en']) for (const word of [...PLACES, 'frii-block', 'frii.save', String(MAX_CODE)]) expect(blockGuide(lang)).toContain(word);
  });
});
it('shows the usual groups until something is saved, without storing them', async () => {
  const usual = [{ name: 'Personal', links: [] }, { name: 'Work', links: [] }];
  expect(await getGroups(usual)).toEqual(usual);
  expect(local.data).toEqual({});
  local.data.groups = [{ name: 'Mine', links: [] }];
  expect(await getGroups(usual)).toEqual([{ name: 'Mine', links: [] }]);
});
