/**
 * The theme studio's rules, apart from its screen so they can be tested: which variables a theme may set, what a value
 * must look like, how a theme travels in a link, and the page the preview frame is given.
 *
 * Nothing here runs a visitor's text as code. A link carries values from an allow list, each checked against a pattern, and
 * raw CSS, which is shown as text and applied only when the visitor chooses to.
 */

export type TokenKind = 'color' | 'length' | 'number' | 'time' | 'font';

export interface Token {
  name: string;
  label: string;
  kind: TokenKind;
  /** For lengths, numbers and times: the smallest and largest value allowed, in `unit`. */
  min?: number;
  max?: number;
  unit?: string;
}

export const FONTS: Record<string, string> = {
  system: 'system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  rounded: 'ui-rounded, "Hiragino Maru Gothic ProN", system-ui, sans-serif',
};

/** Every variable the studio can set. Anything else in a link is ignored. */
export const TOKENS: Token[] = [
  { name: '--hl-color-text', label: 'Text', kind: 'color' },
  { name: '--hl-color-muted', label: 'Secondary text', kind: 'color' },
  { name: '--hl-color-surface', label: 'Surface', kind: 'color' },
  { name: '--hl-color-surface-muted', label: 'Input background', kind: 'color' },
  { name: '--hl-color-border', label: 'Control border', kind: 'color' },
  { name: '--hl-color-accent', label: 'Accent', kind: 'color' },
  { name: '--hl-color-on-accent', label: 'Text on accent', kind: 'color' },
  { name: '--hl-color-danger', label: 'Error', kind: 'color' },
  { name: '--hl-color-focus', label: 'Focus ring', kind: 'color' },
  { name: '--hl-font', label: 'Font', kind: 'font' },
  { name: '--hl-font-size', label: 'Text size', kind: 'length', min: 0.875, max: 1.5, unit: 'rem' },
  { name: '--hl-line-height', label: 'Line height', kind: 'number', min: 1.2, max: 2 },
  { name: '--hl-radius', label: 'Corner radius', kind: 'length', min: 0, max: 1.5, unit: 'rem' },
  { name: '--hl-space', label: 'Space inside a field', kind: 'length', min: 0.125, max: 1, unit: 'rem' },
  { name: '--hl-gap', label: 'Space between fields', kind: 'length', min: 0.5, max: 2, unit: 'rem' },
  { name: '--hl-control-height', label: 'Control height', kind: 'length', min: 2.5, max: 4, unit: 'rem' },
  // Never below 24 CSS pixels (WCAG 2.5.8).
  { name: '--hl-target', label: 'Check box size', kind: 'length', min: 1.5, max: 2.5, unit: 'rem' },
  { name: '--hl-border-width', label: 'Border width', kind: 'length', min: 1, max: 4, unit: 'px' },
  { name: '--hl-duration', label: 'Transition time', kind: 'time', min: 0, max: 600, unit: 'ms' },
];

const byName = new Map(TOKENS.map((token) => [token.name, token]));
const COLOR = /^#[0-9a-f]{6}$/;
const NUMBER = /^\d{1,2}(\.\d{1,3})?$/;

/** The value as it will be stored if it is allowed, or null. Colors are lower-case `#rrggbb`; sizes carry their unit. */
export function cleanValue(name: string, value: unknown): string | null {
  const token = byName.get(name);
  if (!token || typeof value !== 'string' || value.length > 64) return null;
  const text = value.trim();
  if (token.kind === 'color') {
    const lower = text.toLowerCase();
    return COLOR.test(lower) ? lower : null;
  }
  if (token.kind === 'font') return Object.prototype.hasOwnProperty.call(FONTS, text) ? text : null;
  const match = /^(\d{1,3}(?:\.\d{1,3})?)([a-z]*)$/.exec(text);
  if (!match || (match[2] !== '' && match[2] !== token.unit) || (match[2] === '' && token.kind !== 'number')) return null;
  const n = Number(match[1]);
  if (token.kind === 'number' && !NUMBER.test(match[1]!)) return null;
  if (n < token.min! || n > token.max!) return null;
  return token.kind === 'number' ? String(n) : `${n}${token.unit}`;
}

export type Theme = Record<string, string>;

/** Keeps the entries of an object that are allowed, and drops the rest. */
export function cleanTheme(input: unknown): Theme {
  const out: Theme = {};
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return out;
  for (const [name, value] of Object.entries(input)) {
    const clean = cleanValue(name, value);
    if (clean !== null) out[name] = clean;
  }
  return out;
}

/** The style sheet text for a theme. The font key becomes its stack; everything else is already a checked value. */
export function themeCss(theme: Theme, selector = ':root'): string {
  const lines = Object.entries(cleanTheme(theme)).map(([name, value]) => `  ${name}: ${name === '--hl-font' ? FONTS[value] : value};`);
  return lines.length ? `${selector} {\n${lines.join('\n')}\n}\n` : '';
}

export const MAX_CSS = 4000;
/** The longest text a share link may carry after `#theme=`: what the page offers is checked against it. */
export const MAX_LINK = 8000;

export interface Shared {
  theme: Theme;
  /** Raw CSS from a link. Show it as text; apply it only when the visitor says so. */
  css: string;
  dark: boolean;
}

const toBase64Url = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (text: string) => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

/** What goes after `#theme=` in a share link. */
export function encodeShare(shared: Shared): string {
  const payload: Record<string, unknown> = { v: 1, t: cleanTheme(shared.theme) };
  if (shared.css) payload['c'] = shared.css.slice(0, MAX_CSS);
  if (shared.dark) payload['d'] = 1;
  return toBase64Url(JSON.stringify(payload));
}

/** Whether the link for this would be one the page itself can read back: raw CSS that is not ASCII takes more room than it has characters. */
export function fitsLink(shared: Shared): boolean {
  const text = encodeShare(shared);
  return text.length <= MAX_LINK;
}

/** Reads a share link's text. Anything wrong with it gives null; what is allowed is kept and the rest is dropped. */
export function decodeShare(text: string): Shared | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_LINK || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const parsed: unknown = JSON.parse(fromBase64Url(text));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const p = parsed as Record<string, unknown>;
    if (p['v'] !== 1) return null;
    return { theme: cleanTheme(p['t']), css: typeof p['c'] === 'string' ? p['c'].slice(0, MAX_CSS) : '', dark: p['d'] === 1 };
  } catch {
    return null;
  }
}

// ---- contrast ----

const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** WCAG contrast ratio of two `#rrggbb` colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export interface Check {
  label: string;
  needed: number;
  ratio: number;
  pass: boolean;
}

/** The pairs the library's own defaults are held to: text 4.5:1, borders and the focus ring 3:1. */
export function contrastChecks(colors: Theme): Check[] {
  const pairs: Array<[string, string, string, number]> = [
    ['Text on surface', '--hl-color-text', '--hl-color-surface', 4.5],
    ['Secondary text on surface', '--hl-color-muted', '--hl-color-surface', 4.5],
    ['Text on input background', '--hl-color-text', '--hl-color-surface-muted', 4.5],
    ['Text on accent', '--hl-color-on-accent', '--hl-color-accent', 4.5],
    ['Accent on surface', '--hl-color-accent', '--hl-color-surface', 3],
    ['Error on surface', '--hl-color-danger', '--hl-color-surface', 4.5],
    ['Control border on surface', '--hl-color-border', '--hl-color-surface', 3],
    ['Focus ring on surface', '--hl-color-focus', '--hl-color-surface', 3],
  ];
  const out: Check[] = [];
  for (const [label, fg, bg, needed] of pairs) {
    const a = colors[fg];
    const b = colors[bg];
    if (!a || !b) continue;
    const raw = contrast(a, b);
    // The pass is decided on the real ratio. What is shown is rounded down, so a pair that fails is never shown as exactly the bar.
    out.push({ label, needed, ratio: Math.floor(raw * 100 + 1e-9) / 100, pass: raw >= needed });
  }
  return out;
}

// ---- the preview frame ----

/** Blocks every load and every script: the frame can draw with the style sheet it is given and nothing else. */
export const PREVIEW_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

/**
 * `</style` in a style sheet would end it early and let the rest be read as markup. Each `<` before `/` or `!` is written as a
 * CSS escape, so no closing tag or comment opener is left, and none can be rebuilt. Other uses, such as `(width < 600px)`, stay.
 */
const safeCss = (css: string) => css.replace(/<(?=[/!])/g, '\\3c ');

/** The page for the sandboxed frame: the library's style sheets, the theme, the raw CSS if applied, and the sample markup. */
export function previewDocument(options: { sheets: string; theme: Theme; css: string; dark: boolean; body: string; rtl?: boolean }): string {
  const { sheets, theme, css, dark, body, rtl = false } = options;
  return `<!doctype html><html lang="en" dir="${rtl ? 'rtl' : 'ltr'}" data-hl-theme="${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${safeCss(sheets)}</style><style>${safeCss(themeCss(theme, dark ? '[data-hl-theme="dark"]' : '[data-hl-theme="light"]'))}</style><style>${safeCss(css)}</style><style>body{margin:0;padding:1rem;background:var(--hl-color-surface);color:var(--hl-color-text);font-family:var(--hl-font)}</style></head><body>${body}</body></html>`;
}
