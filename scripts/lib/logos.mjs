// The logos Frii Tools ships for the most common technologies: which files are accepted and
// how they are named inside the package.

/** The largest logo accepted, in bytes: the whole set must stay small. */
export const MAX_LOGO_BYTES = 8000;

/** The file name a logo gets in the package: lower case, plain characters, its own extension. */
export function logoFile(icon) {
  const dot = icon.lastIndexOf('.');
  const ext = icon.slice(dot + 1).toLowerCase();
  const base = icon
    .slice(0, dot)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base}.${ext}`;
}

/** Why a logo is refused, or '' when it can ship: a small SVG or PNG with nothing that runs. */
export function logoProblem(icon, bytes) {
  const ext = icon.slice(icon.lastIndexOf('.') + 1).toLowerCase();
  if (ext !== 'svg' && ext !== 'png') return 'not an SVG or a PNG';
  if (bytes.length === 0) return 'empty';
  if (bytes.length > MAX_LOGO_BYTES) return `larger than ${MAX_LOGO_BYTES} bytes`;
  if (ext === 'svg' && /<script|<foreignObject|\son[a-z]+\s*=/i.test(Buffer.from(bytes).toString('utf8'))) return 'has script or foreign content';
  return '';
}
