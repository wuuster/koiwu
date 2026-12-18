import formsCss from '@koiwu/react-hooklink-ui/forms.css?raw';
import tableCss from '@koiwu/react-hooklink-ui/table.css?raw';
import chartsCss from '@koiwu/react-hooklink-ui/charts.css?raw';
import { useForm } from '@koiwu/react-hooklink';
import { Checkbox, Pagination, ProgressBar, Select, StateSwitch, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import { useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FONTS, MAX_CSS, TOKENS, cleanValue, contrastChecks, decodeShare, encodeShare, fitsLink, previewDocument, themeCss, type Theme } from './theme';

const LIGHT: Theme = {
  '--hl-color-text': '#1a1d21',
  '--hl-color-muted': '#4a5260',
  '--hl-color-surface': '#ffffff',
  '--hl-color-surface-muted': '#eef1f5',
  '--hl-color-border': '#6a7280',
  '--hl-color-accent': '#1d4ed8',
  '--hl-color-on-accent': '#ffffff',
  '--hl-color-danger': '#b42318',
  '--hl-color-focus': '#1d4ed8',
};
const DARK: Theme = {
  '--hl-color-text': '#e8eaed',
  '--hl-color-muted': '#aab2bf',
  '--hl-color-surface': '#14181f',
  '--hl-color-surface-muted': '#232a35',
  '--hl-color-border': '#8a93a1',
  '--hl-color-accent': '#8ab4ff',
  '--hl-color-on-accent': '#0b1220',
  '--hl-color-danger': '#ff9b92',
  '--hl-color-focus': '#8ab4ff',
};
const DEFAULT_SIZES: Record<string, string> = {
  '--hl-font': 'system',
  '--hl-font-size': '1rem',
  '--hl-line-height': '1.5',
  '--hl-radius': '0.5rem',
  '--hl-space': '0.375rem',
  '--hl-gap': '1rem',
  '--hl-control-height': '2.75rem',
  '--hl-target': '1.5rem',
  '--hl-border-width': '1px',
  '--hl-duration': '150ms',
};

/** The components as the library renders them, drawn once to markup for the frame. */
function Sample() {
  const form = useForm({ initialValues: {}, onSubmit: () => {} });
  return (
    <>
      <form aria-label="Sample" onSubmit={(event) => event.preventDefault()}>
        <TextField label="Name" hint="As on your card" required defaultValue="Ada Lovelace" />
        <TextField label="Email" type="email" defaultValue="ada@" error="Enter a complete email address" />
        <Select label="City" defaultValue="rom" options={[{ value: 'par', label: 'Paris' }, { value: 'rom', label: 'Rome' }]} />
        <Checkbox label="Send me the receipt" defaultChecked />
        <StateSwitch label="Alerts" name="alerts" defaultValue="auto" options={[{ value: 'off', label: 'Off' }, { value: 'auto', label: 'Auto' }, { value: 'on', label: 'On' }]} />
        <ProgressBar label="Uploading" value={60} max={100} />
        <SubmitButton form={form}>Save</SubmitButton>
      </form>
      <Pagination page={2} pageCount={9} onPageChange={() => {}} />
    </>
  );
}

const sample = renderToStaticMarkup(<Sample />);
const sheets = `@layer hooklink;\n${formsCss}\n${tableCss}\n${chartsCss}`;

export function Studio() {
  const initial = useMemo(() => (location.hash.startsWith('#theme=') ? decodeShare(location.hash.slice('#theme='.length)) : null), []);
  const [theme, setTheme] = useState<Theme>(initial?.theme ?? {});
  const [dark, setDark] = useState(initial?.dark ?? false);
  const [css, setCss] = useState(initial?.css ?? '');
  const [applied, setApplied] = useState(false);
  const [copied, setCopied] = useState('');
  const badLink = location.hash.startsWith('#theme=') && !initial;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(''), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const base = dark ? DARK : LIGHT;
  const value = (name: string) => theme[name] ?? base[name] ?? DEFAULT_SIZES[name] ?? '';
  const set = (name: string, text: string) => {
    const clean = cleanValue(name, text);
    if (clean !== null) setTheme((t) => ({ ...t, [name]: clean }));
  };
  const clear = (name: string) => setTheme(({ [name]: _gone, ...rest }) => rest);
  const effective: Theme = { ...base, ...theme };
  const checks = contrastChecks(effective);
  const srcDoc = useMemo(() => previewDocument({ sheets, theme, css: applied ? css : '', dark, body: sample, rtl: document.documentElement.dir === 'rtl' }), [theme, css, applied, dark]);
  const output = themeCss(theme) || '/* Nothing changed: the defaults are in use. */\n';
  const linkFits = fitsLink({ theme, css, dark });
  const link = () => `${location.origin}${location.pathname}#theme=${encodeShare({ theme, css, dark })}`;
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(`${what} copied`);
    } catch {
      setCopied(`Could not copy ${what.toLowerCase()}: select the text and copy it`);
    }
  };

  return (
    <div className="studio">
      <h1>Theme studio</h1>
      <p>Change the variables, see the components, then copy the CSS. The preview is a frame that cannot run scripts, reach this page or load anything from the internet.</p>
      {badLink && <p role="alert">That link was not made by this page, so it was ignored.</p>}
      {initial && css && !applied && (
        <section aria-labelledby="link-css">
          <h2 id="link-css">This link includes CSS</h2>
          <p>It is shown here as text, and is not used until you choose to.</p>
          <pre dir="ltr" tabIndex={0}>{css}</pre>
          <button type="button" onClick={() => setApplied(true)}>Apply this CSS to the preview</button>
        </section>
      )}
      <div className="studio-grid">
        <form className="controls" aria-label="Theme" onSubmit={(event) => event.preventDefault()}>
          <label>
            <input type="checkbox" checked={dark} onChange={(event) => setDark(event.target.checked)} /> Preview the dark scheme
          </label>
          {TOKENS.map((token) => {
            const id = `t${token.name}`;
            const changed = token.name in theme;
            return (
              <div key={token.name} className="row" data-changed={changed ? '' : undefined}>
                <label htmlFor={id}>{token.label}</label>
                {token.kind === 'color' && <input id={id} type="color" value={value(token.name)} onChange={(event) => set(token.name, event.target.value)} />}
                {token.kind === 'font' && (
                  <select id={id} value={value(token.name)} onChange={(event) => set(token.name, event.target.value)}>
                    {Object.keys(FONTS).map((key) => (
                      <option key={key} value={key}>
                        {key}
                      </option>
                    ))}
                  </select>
                )}
                {(token.kind === 'length' || token.kind === 'number' || token.kind === 'time') && (
                  <>
                    <input
                      id={id}
                      type="range"
                      min={token.min}
                      max={token.max}
                      step={token.kind === 'time' ? 50 : token.unit === 'px' ? 1 : 0.0625}
                      value={parseFloat(value(token.name))}
                      aria-valuetext={value(token.name)}
                      onChange={(event) => set(token.name, token.kind === 'number' ? event.target.value : `${event.target.value}${token.unit}`)}
                    />
                    <output htmlFor={id}>{value(token.name)}</output>
                  </>
                )}
                <button type="button" disabled={!changed} onClick={() => clear(token.name)} aria-label={`Reset ${token.label}`}>
                  Reset
                </button>
              </div>
            );
          })}
          <button type="button" onClick={() => (setTheme({}), setCss(''), setApplied(false))}>
            Reset everything
          </button>
        </form>
        <div className="side">
          <iframe title="Preview of the components" sandbox="" srcDoc={srcDoc} />
          <section aria-labelledby="contrast">
            <h2 id="contrast">Contrast</h2>
            <ul className="checks">
              {checks.map((check) => (
                <li key={check.label} data-pass={check.pass}>
                  <span aria-hidden="true">{check.pass ? '✓' : '✕'}</span> {check.label}: {check.ratio}:1 {check.pass ? `(needs ${check.needed}:1)` : `is below the ${check.needed}:1 this pair needs`}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <section aria-labelledby="output">
        <h2 id="output">Your CSS</h2>
        <pre dir="ltr" tabIndex={0}>{output}</pre>
        <div className="actions">
          <button type="button" onClick={() => copy('CSS', output)}>Copy CSS</button>
          <button type="button" onClick={() => copy('Link', link())} disabled={!linkFits} aria-describedby={linkFits ? undefined : 'link-long'}>
            Copy share link
          </button>
        </div>
        {!linkFits && (
          <p id="link-long">This is too long to share as a link, because of the extra CSS. Shorten it, or copy the CSS and send that.</p>
        )}
        <p role="status">{copied}</p>
        <label className="css-box">
          Extra CSS (optional, up to {MAX_CSS} characters). It is used only in the preview, after you press Apply, and goes into a share link.
          <textarea value={css} maxLength={MAX_CSS} rows={5} onChange={(event) => (setCss(event.target.value), setApplied(false))} spellCheck={false} />
        </label>
        <button type="button" onClick={() => setApplied(true)} disabled={!css}>
          Apply extra CSS to the preview
        </button>
      </section>
      <p className="note">Your settings stay in this page: nothing here is sent anywhere, and this page has no analytics.</p>
    </div>
  );
}
