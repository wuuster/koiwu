import { describe, expect, it } from 'vitest';
import { FONTS, MAX_LINK, PREVIEW_POLICY, TOKENS, cleanTheme, cleanValue, contrast, contrastChecks, decodeShare, encodeShare, fitsLink, previewDocument, themeCss } from './theme';

describe('what a theme may set', () => {
  it('accepts colors, sizes, fonts and times in range, and normalizes them', () => {
    expect(cleanValue('--hl-color-accent', ' #6D28D9 ')).toBe('#6d28d9');
    expect(cleanValue('--hl-radius', '0.25rem')).toBe('0.25rem');
    expect(cleanValue('--hl-border-width', '2px')).toBe('2px');
    expect(cleanValue('--hl-duration', '0ms')).toBe('0ms');
    expect(cleanValue('--hl-line-height', '1.6')).toBe('1.6');
    expect(cleanValue('--hl-font', 'serif')).toBe('serif');
  });
  it('refuses anything that is not exactly a value of its kind', () => {
    const bad: Array<[string, unknown]> = [
      ['--hl-color-accent', 'red'],
      ['--hl-color-accent', '#fff'],
      ['--hl-color-accent', 'url(https://x.test/a.png)'],
      ['--hl-color-accent', '#123456; background: url(x)'],
      ['--hl-radius', '2rem'],
      ['--hl-radius', '1'],
      ['--hl-radius', '1px'],
      ['--hl-target', '1rem'], // under 24px: not allowed
      ['--hl-font', 'Comic Sans'],
      ['--hl-font', 'system-ui; x'],
      ['--hl-line-height', '1.5rem'],
      ['--hl-line-height', '9'],
      ['--hl-duration', '2s'],
      ['--unknown', '#000000'],
      ['--hl-color-text', 5],
      ['--hl-color-text', '#' + '0'.repeat(80)],
      ['constructor', '#000000'],
    ];
    for (const [name, value] of bad) expect(cleanValue(name, value), `${name}: ${String(value)}`).toBeNull();
  });
  it('keeps what is allowed from an object and drops the rest', () => {
    expect(cleanTheme({ '--hl-color-accent': '#112233', '--hl-radius': 'huge', '--x': '1' })).toEqual({ '--hl-color-accent': '#112233' });
    expect(cleanTheme(null)).toEqual({});
    expect(cleanTheme([1])).toEqual({});
    expect(cleanTheme('x')).toEqual({});
  });
  it('writes a style sheet from a theme, with the font as its stack', () => {
    expect(themeCss({ '--hl-font': 'mono', '--hl-radius': '0rem' })).toBe(`:root {\n  --hl-font: ${FONTS['mono']};\n  --hl-radius: 0rem;\n}\n`);
    expect(themeCss({})).toBe('');
    expect(TOKENS.every((t) => t.name.startsWith('--hl-'))).toBe(true);
  });
});

describe('share links', () => {
  it('round-trip a theme, its raw CSS, and the dark choice', () => {
    const shared = { theme: { '--hl-color-accent': '#6d28d9', '--hl-radius': '0.25rem' }, css: '[data-hl="field"] { gap: 2px }', dark: true };
    expect(decodeShare(encodeShare(shared))).toEqual(shared);
    expect(decodeShare(encodeShare({ theme: {}, css: '', dark: false }))).toEqual({ theme: {}, css: '', dark: false });
  });
  it('carries text that is not ASCII', () => {
    const shared = { theme: {}, css: '/* ünïcode — ✓ */', dark: false };
    expect(decodeShare(encodeShare(shared))?.css).toBe(shared.css);
  });
  it('refuses a link that is not one of ours, and cleans one that is half bad', () => {
    for (const text of ['', 'not base64!', 'e30', btoa('[]'), btoa('{"v":2}'), btoa('{"v":1')]) expect(decodeShare(text)).toBeNull();
    expect(decodeShare('A'.repeat(9000))).toBeNull();
    const hostile = btoa(JSON.stringify({ v: 1, t: { '--hl-color-accent': 'url(//evil.test)', '--hl-radius': '0.5rem', '--evil': '1' }, c: 'x'.repeat(5000) })).replace(/=/g, '');
    const decoded = decodeShare(hostile)!;
    expect(decoded.theme).toEqual({ '--hl-radius': '0.5rem' });
    expect(decoded.css.length).toBe(4000);
    expect(decodeShare(btoa(JSON.stringify({ v: 1, t: 5, c: 5 })).replace(/=/g, ''))).toEqual({ theme: {}, css: '', dark: false });
  });
  it('refuses invalid UTF-8', () => {
    expect(decodeShare(btoa(String.fromCharCode(0xff, 0xfe)).replace(/=/g, ''))).toBeNull();
  });
});

describe('contrast', () => {
  it('matches the known ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBe(1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 1);
  });
  it('reports each pair against the bar the library holds its own colors to', () => {
    const checks = contrastChecks({ '--hl-color-text': '#1a1d21', '--hl-color-surface': '#ffffff', '--hl-color-accent': '#aaaaaa', '--hl-color-on-accent': '#ffffff' });
    expect(checks.map((c) => [c.label, c.pass])).toEqual([['Text on surface', true], ['Text on accent', false], ['Accent on surface', false]]);
    expect(contrastChecks({})).toEqual([]);
  });
});

describe('the preview frame', () => {
  const doc = previewDocument({ sheets: 'a{}', theme: { '--hl-radius': '0rem' }, css: 'x{}</style><script>alert(1)</script>', dark: true, body: '<p>hi</p>' });
  it('blocks every load and every script, and is given no way to run one', () => {
    expect(doc).toContain(`content="${PREVIEW_POLICY}"`);
    expect(PREVIEW_POLICY).toContain("default-src 'none'");
    expect(PREVIEW_POLICY).not.toContain('script-src');
    expect(PREVIEW_POLICY).not.toMatch(/https?:|\*/);
  });
  it('takes the page\'s direction', () => {
    expect(previewDocument({ sheets: '', theme: {}, css: '', dark: false, body: '', rtl: true })).toContain('dir="rtl"');
    expect(doc).toContain('dir="ltr"');
  });
  it('cannot be closed early by a style sheet', () => {
    const style = doc.slice(doc.indexOf('<style>'));
    expect(style.match(/<\/style>/g)).toHaveLength(4);
    expect(doc).toContain('data-hl-theme="dark"');
    expect(doc).toContain('[data-hl-theme="dark"] {\n  --hl-radius: 0rem;');
  });
});

describe('a style sheet that hides a closing tag inside another', () => {
  const doc = (css: string) => previewDocument({ sheets: '', theme: {}, css, dark: false, body: '' });
  it('cannot rebuild the tag or a comment opener', () => {
    const out = doc('</sty</stylele><<!--!-- <!<!---- @media (width < 600px) { a { color: red } }');
    expect(out.match(/<\/style/gi)).toHaveLength(4);
    expect(out).not.toContain('<!--');
  });
  it('leaves a less-than sign that starts neither alone', () => {
    expect(doc('@media (width < 600px) { a { color: red } }')).toContain('(width < 600px)');
  });
});

describe('review findings', () => {
  it('HL-94: a pair that is a hair under the bar fails, even though it would round up to it', () => {
    const check = contrastChecks({ '--hl-color-text': '#767776', '--hl-color-surface': '#ffffff' })[0]!;
    expect(contrast('#767776', '#ffffff')).toBeLessThan(4.5); // 4.496
    expect(check.pass).toBe(false);
    expect(check.ratio).toBe(4.49); // shown rounded down, so a failing ratio is never shown as the bar
    expect(contrastChecks({ '--hl-color-text': '#767676', '--hl-color-surface': '#ffffff' })[0]).toMatchObject({ pass: true, ratio: 4.54 });
  });

  it('HL-95: a link too long for the decoder is known before it is offered', () => {
    const css = 'é'.repeat(4000);
    const encoded = encodeShare({ theme: {}, css, dark: false });
    expect(encoded.length).toBeGreaterThan(MAX_LINK);
    expect(decodeShare(encoded)).toBeNull(); // so the page must not offer it
    expect(fitsLink({ theme: {}, css, dark: false })).toBe(false);
    const small = { theme: {}, css: 'é'.repeat(500), dark: true };
    expect(fitsLink(small)).toBe(true);
    expect(decodeShare(encodeShare(small))).toEqual({ theme: {}, css: small.css, dark: true });
  });
});
