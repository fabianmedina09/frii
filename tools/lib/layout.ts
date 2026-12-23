// How the popup of Frii Tools is arranged: the order of its sections, which are hidden and
// which are folded. Pure functions; the popup stores the result.
export const SECTIONS = ['color', 'speed', 'tech'] as const;
export type Section = (typeof SECTIONS)[number];
export const LAYOUT_KEY = 'layout';

export interface Layout {
  order: Section[];
  hidden: Section[];
  collapsed: Section[];
}

const known = (value: unknown): Section[] => (Array.isArray(value) ? [...new Set(value)].filter((s): s is Section => SECTIONS.includes(s as Section)) : []);

/** A complete layout from whatever was stored: every section once, unknown names dropped. */
export function cleanLayout(value: unknown): Layout {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const order = known(v.order);
  return { order: [...order, ...SECTIONS.filter((s) => !order.includes(s))], hidden: known(v.hidden), collapsed: known(v.collapsed) };
}

/** Puts a section right before another, or last when no other is given. */
export function moveBefore(layout: Layout, moved: Section, target: Section | null): Layout {
  if (moved === target) return layout;
  const order = layout.order.filter((s) => s !== moved);
  const at = target === null ? -1 : order.indexOf(target);
  if (at === -1) order.push(moved);
  else order.splice(at, 0, moved);
  return { ...layout, order };
}

/** Adds the item when absent, removes it when present. */
export const toggled = (list: Section[], item: Section): Section[] => (list.includes(item) ? list.filter((s) => s !== item) : [...list, item]);

/** The sections to show, in order. */
export const shown = (layout: Layout): Section[] => layout.order.filter((s) => !layout.hidden.includes(s));
