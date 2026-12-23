// Lists the person can switch on, beyond ads and trackers. Each is a ruleset of its own
// and a table of hiding rules, both off until chosen.
export const OPTIONAL_LISTS = ['cookies', 'annoyances'] as const;
export type OptionalList = (typeof OPTIONAL_LISTS)[number];

/** The ruleset every installation runs. */
export const BASE_RULESET = 'network';

/** Keeps only known list names, once each. Stored data is not trusted blindly. */
export function cleanLists(value: unknown): OptionalList[] {
  if (!Array.isArray(value)) return [];
  return OPTIONAL_LISTS.filter((name) => value.includes(name));
}

/** Which rulesets to turn on and off for the current settings. */
export function rulesetPlan(enabled: boolean, lists: OptionalList[]): { enableRulesetIds: string[]; disableRulesetIds: string[] } {
  const all = [BASE_RULESET, ...OPTIONAL_LISTS];
  const on = enabled ? [BASE_RULESET, ...lists] : [];
  return { enableRulesetIds: on, disableRulesetIds: all.filter((id) => !on.includes(id)) };
}

/** Files that hold the hiding rules in force: the base one and one per chosen list. */
export const cosmeticFiles = (lists: OptionalList[]): string[] => ['cosmetic', ...lists.map((name) => `cosmetic-${name}`)];

/** Highest id of a blocking rule in each ruleset, read from the build's counts. */
export function blockLimits(meta: unknown): Map<string, number> {
  const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const m = (typeof meta === 'object' && meta !== null ? meta : {}) as { blockRules?: unknown; optional?: Record<string, { blockRules?: unknown }> };
  const limits = new Map([[BASE_RULESET, count(m.blockRules)]]);
  for (const name of OPTIONAL_LISTS) limits.set(name, count(m.optional?.[name]?.blockRules));
  return limits;
}
