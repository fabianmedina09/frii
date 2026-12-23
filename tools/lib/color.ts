// Colour picking: the formats a picked colour is offered in, and the short list of recent ones.
// Pure functions; the popup wires them to the browser's own eyedropper.

export interface Formats {
  hex: string;
  rgb: string;
  hsl: string;
}

/** "#rrggbb" in lower case, or "" when the text is not a colour in hex. */
export function normalizeHex(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : '';
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(normalizeHex(hex).slice(1) || '000000', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Hue in degrees, saturation and lightness in percent, as whole numbers. */
export function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [Math.round(((h * 60) + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
}

/** The same colour written the three usual ways. */
export function formats(hex: string): Formats {
  const clean = normalizeHex(hex) || '#000000';
  const rgb = hexToRgb(clean);
  const [h, s, l] = rgbToHsl(rgb);
  return { hex: clean, rgb: `rgb(${rgb.join(', ')})`, hsl: `hsl(${h}, ${s}%, ${l}%)` };
}

export const HISTORY_KEY = 'colors';
export const MAX_HISTORY = 16;

/** Keeps only well-formed colours, once each, newest first. Stored data is not trusted blindly. */
export function cleanHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(normalizeHex).filter((c) => c !== ''))].slice(0, MAX_HISTORY);
}

/** Puts a colour at the front of the recent ones. */
export function addToHistory(history: string[], hex: string): string[] {
  return cleanHistory([hex, ...history]);
}

/** Takes one colour out of the saved ones. */
export function removeFromHistory(history: string[], hex: string): string[] {
  const gone = normalizeHex(hex);
  return cleanHistory(history).filter((c) => c !== gone);
}

/** Black or white, whichever reads better on the colour. */
export function inkFor(hex: string): '#000000' | '#ffffff' {
  const [r, g, b] = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000000' : '#ffffff';
}
