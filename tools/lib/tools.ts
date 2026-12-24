// The tools of Frii Tools that run inside pages. All are on until the person switches them off.
export const TOOLS = ['speed'] as const;
export type Tool = (typeof TOOLS)[number];

export const TOOLS_KEY = 'tools';
/** Access a page tool needs; given at install, and the person can take it back in the browser. */
export const PAGE_ORIGINS = ['http://*/*', 'https://*/*'];

/** Keeps only known tool names, once each. Stored data is not trusted blindly. */
export function cleanTools(value: unknown): Tool[] {
  if (!Array.isArray(value)) return [];
  return TOOLS.filter((name) => value.includes(name));
}

export interface PageScript {
  id: string;
  js: string[];
  matches: string[];
  allFrames: boolean;
  runAt: 'document_idle';
  persistAcrossSessions: boolean;
}

/** The page scripts to keep registered for the chosen tools; none without access to pages. */
export function scriptsFor(tools: Tool[], hasAccess: boolean): PageScript[] {
  if (!hasAccess) return [];
  return tools.map((name) => ({
    id: `frii-tools-${name}`,
    js: [`${name}.js`],
    matches: PAGE_ORIGINS,
    allFrames: true,
    runAt: 'document_idle',
    persistAcrossSessions: true,
  }));
}

export const SCRIPT_IDS = TOOLS.map((name) => `frii-tools-${name}`);
