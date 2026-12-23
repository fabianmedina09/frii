// Per-site pause: the list of sites where Frii stands down, and what that means for
// each mechanism. Pure functions; storage lives in settings.ts.

const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** The name a site is paused under: its hostname in lower case, without "www.". */
export function siteOf(address: string): string {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return HOST_RE.test(host) ? host : '';
}

/** Keeps only well-formed host names, once each. Stored data is not trusted blindly. */
export function cleanSites(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === 'string' && HOST_RE.test(v)))].slice(0, 2000);
}

export function isPaused(sites: string[], hostname: string): boolean {
  const host = hostname.toLowerCase();
  return sites.some((s) => host === s || host.endsWith(`.${s}`));
}

/** Match patterns that keep Frii's scripts out of the paused sites. */
export const excludePatterns = (sites: string[]): string[] => sites.map((s) => `*://*.${s}/*`);

/** Above every rule built from the lists, so a paused site is left alone entirely. */
const PAUSE_PRIORITY = 1_000_000;

/** One network rule that lets every request of the paused sites' pages and frames through. */
export function pauseRules(sites: string[]): object[] {
  if (sites.length === 0) return [];
  return [
    {
      id: 1,
      priority: PAUSE_PRIORITY,
      action: { type: 'allowAllRequests' },
      condition: { requestDomains: sites, resourceTypes: ['main_frame', 'sub_frame'] },
    },
  ];
}
