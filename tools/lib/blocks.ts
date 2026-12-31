// Blocks: small pieces of HTML, CSS and JavaScript the person adds to the new tab page.
// Each one runs in a page of its own with no access to the extension, the shortcuts or the
// browser (see "sandbox" in wxt.config.ts). Here is only what a block is and how it is written.

export const BLOCKS_KEY = 'blocks';
export const MAX_BLOCKS = 6;
/** For the code of all the blocks together: what the shared copy of the browser has room for. */
export const MAX_CODE = 30_000;
export const PLACES = ['bottom', 'top', 'bottom-left', 'bottom-right', 'top-left', 'top-right', 'full'] as const;
export type BlockPlace = (typeof PLACES)[number];
/** Smallest, largest and first value, in pixels. */
export const BLOCK_SIZES = { width: [40, 1200, 260], height: [40, 800, 180] } as const;

export interface Block {
  name: string;
  on: boolean;
  place: BlockPlace;
  /** Not used by the strips (top, bottom) nor by the whole page. */
  width: number;
  /** Not used by the whole page. */
  height: number;
  /** Takes clicks; if not, they go through to what is behind. */
  click: boolean;
  code: string;
}

const pixels = (value: unknown, [min, max, usual]: readonly [number, number, number]): number => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number.parseFloat(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n))) : usual;
};
export function cleanBlock(value: unknown): Block | null {
  const raw = value as Partial<Record<keyof Block, unknown>> | null;
  if (typeof raw?.code !== 'string' || raw.code.trim() === '') return null;
  return {
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : '',
    on: raw.on !== false,
    place: PLACES.includes(raw.place as BlockPlace) ? (raw.place as BlockPlace) : 'bottom-right',
    width: pixels(raw.width, BLOCK_SIZES.width),
    height: pixels(raw.height, BLOCK_SIZES.height),
    click: raw.click === true,
    code: raw.code,
  };
}
export const codeSize = (blocks: Block[]): number => blocks.reduce((sum, block) => sum + block.code.length, 0);
/** Well-formed blocks while there is room. Code is never cut: half a script does not run. */
export function cleanBlocks(value: unknown): Block[] {
  const out: Block[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const block = cleanBlock(item);
    if (block !== null && out.length < MAX_BLOCKS && codeSize(out) + block.code.length <= MAX_CODE) out.push(block);
  }
  return out;
}
/** What two computers had before they met: the shared blocks, plus those only this one had. */
export function mergeBlocks(shared: unknown, local: unknown): Block[] {
  const ours = cleanBlocks(shared);
  return cleanBlocks([...ours, ...cleanBlocks(local).filter((mine) => !ours.some(({ code }) => code === mine.code))]);
}

// ── A block as text ─────────────────────────────────────────────────────────
// An .html file whose first comment says where it goes. It is copied, pasted and shared like that.
const HEADER = /^\s*<!--\s*frii-block\b([\s\S]*?)-->\s*/;

/** Reads a pasted text: the code, and what its header says, if it has one. Takes off the ``` a chat puts around. */
export function readBlock(text: string): { code: string; header: Partial<Block> | null } {
  const fenced = /```[a-z]*[^\S\n]*\n([\s\S]*?)\n?```/i.exec(text);
  const body = fenced !== null && (/^\s*```/.test(text) || HEADER.test(fenced[1] as string)) ? (fenced[1] as string) : text;
  const found = HEADER.exec(body);
  if (found === null) return { code: body.trim(), header: null };
  const said: Record<string, string> = {};
  for (const line of (found[1] as string).split('\n')) {
    const pair = /^\s*([a-z]+)\s*:\s*(.+?)\s*$/i.exec(line);
    if (pair !== null) said[(pair[1] as string).toLowerCase()] = pair[2] as string;
  }
  const code = body.slice(found[0].length).trim();
  const whole = cleanBlock({ ...said, click: /^(yes|true|s[ií])$/i.test(said.click ?? ''), code: code || ' .' }) as Block;
  const header: Partial<Block> = {};
  for (const key of ['name', 'place', 'width', 'height', 'click'] as const) if (key in said) Object.assign(header, { [key]: whole[key] });
  return { code, header };
}
export const writeBlock = ({ name, place, width, height, click, code }: Block): string =>
  // A name cannot close the comment it is written in.
  `<!-- frii-block\nname: ${name.replace(/--+/g, '-')}\nplace: ${place}\nwidth: ${width}\nheight: ${height}\nclick: ${click ? 'yes' : 'no'}\n-->\n${code}\n`;

// ── What a block remembers ──────────────────────────────────────────────────
// A short text of its own, kept in this computer. Each block gets only its own: they are told
// apart by their code, so another one with the same name reads nothing.
export const MEMORY_KEY = 'blockMemory';
export const MAX_MEMORY = 500;
export type Memory = Record<string, string>;

/** A short mark for a code (FNV-1a, with its length). */
export function codeMark(code: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) hash = Math.imul(hash ^ code.charCodeAt(i), 0x01000193) >>> 0;
  return `${hash.toString(36)}-${code.length.toString(36)}`;
}
/** Only the texts of the blocks there are: what a removed one kept goes with it. */
export function cleanMemory(value: unknown, blocks: Block[]): Memory {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const out: Memory = {};
  for (const mark of blocks.map(({ code }) => codeMark(code))) {
    const text = Object.hasOwn(raw, mark) ? raw[mark] : undefined;
    if (typeof text === 'string' && text.length <= MAX_MEMORY) out[mark] = text;
  }
  return out;
}

/** The whole document a block becomes. `ink` is the colour of the page's text; `lang` and `saved` reach the block in `frii`. */
export const blockPage = (code: string, ink: string, lang = 'en', saved = ''): string =>
  `<!doctype html><html lang="${lang === 'es' ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><style>:root{--ink:${/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,/%]+\))$/i.test(ink) ? ink : '#fff'}}html,body{margin:0;height:100%;overflow:hidden;background:transparent;color:var(--ink);font-family:system-ui,sans-serif}</style><script>const frii={lang:document.documentElement.lang,saved:${JSON.stringify(saved).replace(/</g, '\\u003c')},onchange:null,save(text){this.saved=String(text).slice(0,${MAX_MEMORY});parent.postMessage({friiSave:this.saved},'*')}};addEventListener('message',(e)=>{if(e.source===parent&&typeof e.data?.friiSaved==='string'){frii.saved=e.data.friiSaved;frii.onchange?.()}})</script></head><body>${code}</body></html>`;

/** Requests to start from, copied together with the guide. */
export const blockIdeas = (lang: string): string[] =>
  lang === 'es'
    ? [
        'Un personaje original que se mueva libremente por toda la página: camina, salta y de vez en cuando se detiene a saludar.',
        'Una lista de tres hábitos para hoy (leer, moverme, dormir temprano) que marco con un clic. Se reinicia cada día y recuerda mi racha.',
        'Una cuenta regresiva para mi viaje del 15 de marzo, en la esquina, con un avión que avanza a medida que se acerca la fecha.',
      ]
    : [
        'An original character that moves freely over the whole page: it walks, jumps and now and then stops to wave.',
        'A list of three habits for today (read, move, sleep early) that I tick with a click. It starts over every day and remembers my streak.',
        'A countdown to my trip on March 15, in the corner, with a plane that moves forward as the date gets closer.',
      ];

/** What to hand to an assistant so it writes a block ready to paste. The request goes at the end. */
export const blockGuide = (lang: string): string =>
  lang === 'es'
    ? `Escribe un bloque para la nueva pestaña de Frii Tools. Responde solo con el código, en un único bloque de texto.

Formato: un HTML que empieza con este comentario y sigue con el contenido (<style>, etiquetas y <script>), sin <html> ni <body>:
<!-- frii-block
name: Nombre corto
place: ${PLACES.join(' | ')}
width: 260
height: 180
click: no
-->

Reglas:
- "bottom" y "top" son franjas de todo el ancho y solo usan height. "full" ocupa toda la página, detrás del reloj. Las demás son esquinas.
- width va de 40 a 1200 y height de 40 a 800, en píxeles.
- click: yes solo si hay algo para pulsar. Con "no", los clics pasan a lo que está detrás.
- El fondo es transparente. El color del texto de la página está en var(--ink).
- Todo va dentro: sin librerías, sin <script src>, sin fetch y sin localStorage. No funcionan los enlaces ni los iframes.
- Para recordar algo: frii.save(texto) guarda hasta ${MAX_MEMORY} caracteres en este equipo y frii.saved los trae al abrir (vacío la primera vez). frii.onchange se llama si cambian en otra pestaña.
- frii.lang es el idioma de la página, "es" o "en".
- Imágenes, GIF, audio y tipografías: con una dirección https o como data:. Los dibujos, mejor en SVG.
- Máximo ${MAX_CODE} caracteres.
- Anima con CSS o requestAnimationFrame, y respeta prefers-reduced-motion.

Lo que quiero: `
    : `Write a block for the new tab page of Frii Tools. Answer with the code only, in a single code block.

Format: HTML that starts with this comment and goes on with the content (<style>, tags and <script>), without <html> or <body>:
<!-- frii-block
name: Short name
place: ${PLACES.join(' | ')}
width: 260
height: 180
click: no
-->

Rules:
- "bottom" and "top" are full-width strips and only use height. "full" takes the whole page, behind the clock. The others are corners.
- width goes from 40 to 1200 and height from 40 to 800, in pixels.
- click: yes only if there is something to press. With "no", clicks go through to what is behind.
- The background is transparent. The colour of the page's text is in var(--ink).
- Everything goes inside: no libraries, no <script src>, no fetch and no localStorage. Links and iframes do not work.
- To remember something: frii.save(text) keeps up to ${MAX_MEMORY} characters in this computer and frii.saved brings them on opening (empty the first time). frii.onchange is called if they change in another tab.
- frii.lang is the language of the page, "es" or "en".
- Pictures, GIFs, audio and fonts: from an https address or as data:. Drawings are better as SVG.
- At most ${MAX_CODE} characters.
- Animate with CSS or requestAnimationFrame, and respect prefers-reduced-motion.

What I want: `;
