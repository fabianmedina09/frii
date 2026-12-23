// Runs the packaged scriptlet calls that apply to the current hostname.
// Scriptlet code is uBlock Origin's (GPL-3.0), bundled from vendor/ at build time.
import { hostMatches } from '../scripts/lib/parse-filters.mjs';

export interface ScriptletCall {
  name: string;
  args: string[];
  include: string[];
  exclude: string[];
}

export interface RegisteredScriptlet {
  name: string;
  aliases?: string[];
  world?: string;
  fn: (...args: string[]) => unknown;
}

export function buildIndex(registered: RegisteredScriptlet[]): Map<string, RegisteredScriptlet> {
  const index = new Map<string, RegisteredScriptlet>();
  for (const s of registered) {
    // Internal helpers are registered as "*.fn" and are not callable from filters.
    if (!s.name.endsWith('.js')) continue;
    for (const n of [s.name, ...(s.aliases ?? [])]) {
      index.set(n, s);
      index.set(n.replace(/\.js$/, ''), s);
    }
  }
  return index;
}

export function appliesTo(entry: { include: string[]; exclude: string[] }, host: string): boolean {
  return (
    entry.include.some((p) => hostMatches(p, host)) &&
    !entry.exclude.some((p) => hostMatches(p, host))
  );
}

export function runScriptlets(
  calls: ScriptletCall[],
  registered: RegisteredScriptlet[],
  host: string,
): { ran: number; unknown: string[]; failed: string[] } {
  const index = buildIndex(registered);
  const unknown: string[] = [];
  const failed: string[] = [];
  let ran = 0;
  for (const call of calls) {
    if (!appliesTo(call, host)) continue;
    const scriptlet = index.get(call.name);
    if (scriptlet === undefined) {
      unknown.push(call.name);
      continue;
    }
    try {
      scriptlet.fn(...call.args);
      ran++;
    } catch {
      failed.push(call.name);
    }
  }
  return { ran, unknown, failed };
}
