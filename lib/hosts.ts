import sources from '../sources.json';

/** Match patterns for every site Frii acts on (registrable domains of sources.json hosts). */
const DOMAINS = [...new Set(sources.hosts.map((h) => h.split('.').slice(-2).join('.')))];

export const HOST_PATTERNS: string[] = DOMAINS.map((d) => `*://*.${d}/*`);

/** True for a web address on a site Frii acts on. */
export function isCovered(address: string): boolean {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  return DOMAINS.some((d) => url.hostname === d || url.hostname.endsWith(`.${d}`));
}
