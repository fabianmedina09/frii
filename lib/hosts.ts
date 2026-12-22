import sources from '../sources.json';

/** Match patterns for every site Frii acts on (registrable domains of sources.json hosts). */
export const HOST_PATTERNS: string[] = [
  ...new Set(sources.hosts.map((h) => h.split('.').slice(-2).join('.'))),
].map((d) => `*://*.${d}/*`);
