// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MAX_LOGO_BYTES, logoFile, logoProblem } from '../scripts/lib/logos.mjs';
import { slimTechnologies } from '../scripts/lib/slim-technologies.mjs';
import { byCategory, collectGlobals, collectHeaders, collectPage, detect, domQueries, jsChains, parsePattern, versionFrom, type Db, type Signals, FIRST_SHOWN, cleanLogos, flat, logoPath, tileHue } from '../tools/lib/tech';

const slim = slimTechnologies as unknown as (t: object, c: object) => Db;

const source = {
  React: {
    cats: [12],
    website: 'https://react.dev',
    description: 'dropped',
    icon: 'React.svg',
    js: { 'React.version': '^([\\d.]+)$\\;version:\\1', ReactOnRails: '' },
    scriptSrc: ['react[.-]([\\d.]+)\\.js\\;version:\\1'],
    dom: { '#react-root': { exists: '' } },
    headers: { 'x-react': '' },
  },
  WordPress: {
    cats: [1],
    website: 'https://wordpress.org',
    implies: ['PHP\\;confidence:90'],
    meta: { generator: '^WordPress(?: ([\\d.]+))?\\;version:\\1' },
    dom: ["link[href*='/wp-content/']"],
  },
  PHP: { cats: [27], website: 'https://php.net', headers: { 'x-powered-by': 'php' } },
  WooCommerce: { cats: [6], website: 'https://woocommerce.com', requires: 'WordPress', cookies: { woocommerce_cart_hash: '' } },
  Shopify: { cats: [6], website: 'https://shopify.com', url: '\\.myshopify\\.com', dom: { 'a[data-shop]': { attributes: { 'data-shop': '^shop-(\\d)\\;version:\\1' }, text: 'Powered by' } } },
  Nginx: { cats: [22], website: 'https://nginx.org', headers: { server: 'nginx' } },
  Broken: { cats: [1], website: 'ftp://x', scriptSrc: '([unclosed' },
};
const categories = { 1: { name: 'CMS' }, 6: { name: 'Ecommerce' }, 12: { name: 'JavaScript frameworks' }, 22: { name: 'Web servers' }, 27: { name: 'Programming languages' } };
const db = slim(source, categories);
const none: Signals = { url: 'https://example.org/', scripts: [], meta: {}, cookies: [], dom: {}, js: {} };

describe('slimTechnologies', () => {
  it('keeps what a page shows and drops the rest', () => {
    expect(db.technologies.React).toEqual({
      c: [12],
      w: 'https://react.dev',
      s: ['react[.-]([\\d.]+)\\.js\\;version:\\1'],
      j: { 'React.version': ['^([\\d.]+)$\\;version:\\1'], ReactOnRails: [''] },
      d: { '#react-root': { exists: true } },
      h: { 'x-react': [''] },
    });
    expect(db.technologies.Nginx).toEqual({ c: [22], w: 'https://nginx.org', h: { server: ['nginx'] } });
    expect(db.technologies.React).not.toHaveProperty('description');
  });
  it('keeps a technology without signals only when another implies it', () => {
    const lone = slim({ A: { cats: [1], implies: 'B', url: 'a' }, B: { cats: [1], website: 'https://b.example' }, C: { cats: [1] } }, categories);
    expect(lone.technologies.B).toEqual({ c: [1], w: 'https://b.example' });
    expect(lone.technologies.C).toBeUndefined();
    expect(db.technologies.WordPress?.i).toEqual(['PHP']);
  });
  it('accepts selectors as a list or as a table, and only web addresses', () => {
    expect(db.technologies.WordPress?.d).toEqual({ "link[href*='/wp-content/']": { exists: true } });
    expect(db.technologies.Shopify?.d).toEqual({ 'a[data-shop]': { text: 'Powered by', attributes: { 'data-shop': ['^shop-(\\d)\\;version:\\1'] } } });
    expect(db.technologies.Broken?.w).toBeUndefined();
    expect(db.categories).toMatchObject({ 1: 'CMS' });
  });
});

describe('patterns', () => {
  it('reads the regex and its version tag, and survives a bad regex', () => {
    expect(parsePattern('a(\\d)\\;version:\\1\\;confidence:50')?.version).toBe('\\1');
    expect(parsePattern('([unclosed')).toBeNull();
  });
  it('fills a version template', () => {
    const match = /v(\d+)(?:-(\w+))?/.exec('v18') as RegExpExecArray;
    expect(versionFrom('\\1', match)).toBe('18');
    expect(versionFrom('\\2?beta:stable', match)).toBe('stable');
    expect(versionFrom('', match)).toBe('');
    expect(versionFrom('<b>\\1</b>', match)).toBe('');
  });
});

describe('detect', () => {
  it('finds nothing in an empty page', () => {
    expect(detect(db, none)).toEqual([]);
  });
  it('reads what serves the page from the headers of its answer', async () => {
    expect(detect(db, { ...none, headers: { server: 'nginx/1.27.0', 'x-powered-by': 'PHP/8.3' } }).map((f) => f.name)).toEqual(['Nginx', 'PHP']);
    expect(detect(db, { ...none, headers: { server: 'cloudflare' } })).toEqual([]);
    // A header that only has to be there counts with any value; names are compared in lower case.
    expect(detect(db, { ...none, headers: { 'x-react': '' } }).map((f) => f.name)).toEqual(['React']);
    const asked: unknown[] = [];
    vi.stubGlobal('fetch', (url: string, init: unknown) => {
      asked.push(url, init);
      return Promise.resolve({ headers: new Headers({ Server: 'nginx', 'X-Long': 'v'.repeat(900) }) });
    });
    const headers = await collectHeaders();
    expect(headers.server).toBe('nginx');
    expect(headers['x-long']).toHaveLength(500);
    expect(asked).toEqual([location.href, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' }]);
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    expect(await collectHeaders()).toEqual({});
    vi.unstubAllGlobals();
  });
  it('reads versions from scripts and from globals', () => {
    expect(detect(db, { ...none, scripts: ['/static/react-18.2.0.js'] })).toEqual([
      { name: 'React', version: '18.2.0', website: 'https://react.dev', categories: ['JavaScript frameworks'] },
    ]);
    expect(detect(db, { ...none, js: { 'React.version': '19.0.0' } })[0]?.version).toBe('19.0.0');
    expect(detect(db, { ...none, js: { ReactOnRails: '' } })[0]).toMatchObject({ name: 'React', version: '' });
  });
  it('adds what a technology implies', () => {
    const found = detect(db, { ...none, meta: { generator: ['WordPress 6.5'] } });
    expect(found.map((f) => `${f.name} ${f.version}`.trim())).toEqual(['PHP', 'WordPress 6.5']);
  });
  it('counts a dependent technology only next to the one it needs', () => {
    expect(detect(db, { ...none, cookies: ['woocommerce_cart_hash'] })).toEqual([]);
    const found = detect(db, { ...none, cookies: ['WooCommerce_Cart_Hash'], dom: { "link[href*='/wp-content/']": [{ text: '', attributes: {} }] } });
    expect(found.map((f) => f.name)).toEqual(['PHP', 'WooCommerce', 'WordPress']);
  });
  it('matches the address, element text and attributes', () => {
    expect(detect(db, { ...none, url: 'https://tienda.myshopify.com/' })[0]?.name).toBe('Shopify');
    expect(detect(db, { ...none, dom: { 'a[data-shop]': [{ text: 'Powered by Shopify', attributes: {} }] } })[0]?.name).toBe('Shopify');
    expect(detect(db, { ...none, dom: { 'a[data-shop]': [{ text: '', attributes: { 'data-shop': 'shop-2' } }] } })[0]?.version).toBe('2');
    expect(detect(db, { ...none, dom: { 'a[data-shop]': [{ text: 'other', attributes: { 'data-shop': 'x' } }] } })).toEqual([]);
  });
  it('ignores a fingerprint whose regex is not valid', () => {
    expect(detect(db, { ...none, scripts: ['([unclosed'] })).toEqual([]);
  });
  it('groups results by their first category', () => {
    const found = detect(db, { ...none, meta: { generator: ['WordPress'] }, js: { ReactOnRails: '' } });
    expect(byCategory(found).map(([c, items]) => [c, items.map((i) => i.name)])).toEqual([
      ['CMS', ['WordPress']],
      ['JavaScript frameworks', ['React']],
      ['Programming languages', ['PHP']],
    ]);
  });
});

describe('what is asked of the page', () => {
  it('lists selectors with their attributes, and global names', () => {
    expect(domQueries(db)).toEqual({ '#react-root': [], "link[href*='/wp-content/']": [], 'a[data-shop]': ['data-shop'] });
    expect(jsChains(db)).toEqual(['React.version', 'ReactOnRails']);
  });
  it('reads scripts, meta tags, cookie names and matching elements', () => {
    document.head.innerHTML = '<meta name="Generator" content="WordPress 6.5"><meta property="og:type" content="website"><script src="/a/react-18.2.0.js"></script>';
    document.body.innerHTML = '<div id="react-root"></div><a data-shop="shop-2">Powered by Shopify</a>';
    document.cookie = 'session=secret';
    const page = collectPage({ ...domQueries(db), 'div::bad(': [] });
    expect(page.scripts).toEqual(['/a/react-18.2.0.js']);
    expect(page.meta).toEqual({ generator: ['WordPress 6.5'], 'og:type': ['website'] });
    expect(page.cookies).toEqual(['session']);
    expect(JSON.stringify(page)).not.toContain('secret');
    expect(page.dom).toEqual({ '#react-root': [{ text: '', attributes: {} }], 'a[data-shop]': [{ text: 'Powered by Shopify', attributes: { 'data-shop': 'shop-2' } }] });
    expect(detect(db, { ...page, js: {} }).map((f) => f.name)).toEqual(['PHP', 'React', 'Shopify', 'WordPress']);
  });
  it('reads global names without failing on getters that throw', () => {
    const scope = window as unknown as Record<string, unknown>;
    scope.React = { version: '19.0.0' };
    scope.ReactOnRails = {};
    Object.defineProperty(scope, 'Trap', { get: () => { throw new Error('no'); }, configurable: true });
    expect(collectGlobals(['React.version', 'ReactOnRails', 'Missing.deep.name', 'Trap.x'])).toEqual({ 'React.version': '19.0.0', ReactOnRails: '' });
  });
});

describe('the compact list', () => {
  it('lists each technology once, in category order', () => {
    const a = { name: 'A', version: '', website: '', categories: ['X', 'Y'] };
    const b = { name: 'B', version: '1', website: '', categories: ['Y'] };
    expect(flat([['X', [a]], ['Y', [a, b]]]).map((f) => f.name)).toEqual(['A', 'B']);
    expect(FIRST_SHOWN).toBeGreaterThan(3);
  });
  it('gives a name the same colour every time', () => {
    expect(tileHue('React')).toBe(tileHue('React'));
    expect(tileHue('React')).not.toBe(tileHue('Vue.js'));
    expect(tileHue('Next.js')).toBeGreaterThanOrEqual(0);
    expect(tileHue('Next.js')).toBeLessThan(360);
  });
});

describe('logos', () => {
  it('names the files plainly and refuses what is not a small, inert image', () => {
    expect(logoFile('Google Analytics.svg')).toBe('google-analytics.svg');
    expect(logoFile('shadcn-ui.SVG')).toBe('shadcn-ui.svg');
    const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
    expect(logoProblem('React.svg', bytes('<svg><path d="M0 0"/></svg>'))).toBe('');
    expect(logoProblem('Koa.png', new Uint8Array(900))).toBe('');
    expect(logoProblem('a.svg', bytes('<svg><script>1</script></svg>'))).not.toBe('');
    expect(logoProblem('a.svg', bytes('<svg onload="x()"></svg>'))).not.toBe('');
    expect(logoProblem('a.svg', new Uint8Array(MAX_LOGO_BYTES + 1))).not.toBe('');
    expect(logoProblem('a.svg', new Uint8Array(0))).not.toBe('');
    expect(logoProblem('a.gif', new Uint8Array(10))).not.toBe('');
  });
  it('finds the logo of a technology, and nothing for the rest', () => {
    const logos = cleanLogos({ React: 'react.svg', Bad: '../x.svg', Worse: 5, constructor: 'c.png' });
    expect(logos).toEqual({ React: 'react.svg', constructor: 'c.png' });
    expect(logoPath(logos, 'React')).toBe('/generated/logos/react.svg');
    expect(logoPath(logos, 'Vue.js')).toBe('');
    expect(logoPath({}, 'toString')).toBe('');
    expect(cleanLogos(null)).toEqual({});
    expect(cleanLogos('x')).toEqual({});
  });
});
