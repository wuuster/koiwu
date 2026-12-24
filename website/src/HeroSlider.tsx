import { type ReactNode, lazy, useRef, useState } from 'react';
import { createStrictContext, useBoolean, useInterval, useMediaQuery } from '@koiwu/react-hooklink';
import { catalog, groups, hookCount, names } from './catalog';
import { Code } from './Code';
import { Copy, Icon } from './Controls';
import { LiveExample } from './LiveExample';
import { Link } from './router';
import type { Route } from './seo';
import { ADD_MCP, PACKAGE } from './seo';
import './hero-slider.css';

/** How long a slide stays before the next, in milliseconds. */
const SLIDE_MS = 7000;
/** How long a click anywhere in the banner holds it still. */
const CLICK_HOLD_MS = 5000;
const TICK_MS = 100;
/** Wide enough for the live windows. Below it the slides show their words only (see hero-slider.css). */
const WIDE = '(min-width: 1000px)';

interface SlideState {
  /** This slide is the one on screen. */
  active: boolean;
}

const [SlideProvider, useSlide] = createStrictContext<SlideState>('HeroSlide');
export { useSlide };

type Accent = 'violet' | 'teal' | 'blue' | 'amber';

/** The live parts of slides 2 to 5. They load in the browser, the first time their slide is shown. */
const previews = {
  ai: lazy(() => import('./heroPreviews').then((m) => ({ default: m.AIPreview }))),
  data: lazy(() => import('./heroPreviews').then((m) => ({ default: m.DataPreview }))),
  ui: lazy(() => import('./heroPreviews').then((m) => ({ default: m.UIPreview }))),
};

interface PackageSlide {
  id: 'core' | 'ai' | 'data' | 'ui';
  tab: string;
  accent: Accent;
  pill: string;
  pkg: string;
  title: ReactNode;
  lede: string;
  chips: string[];
  install?: string;
  cta: { label: string; to: Route | '#catalog' };
}

const packageSlides: PackageSlide[] = [
  {
    id: 'core',
    tab: 'Core',
    accent: 'violet',
    pill: 'Core',
    pkg: PACKAGE,
    title: <>Typed hooks for <em>every React app.</em></>,
    lede: 'State, saved state, timers, browser APIs, forms and accessibility for React 18 and 19, with no dependencies besides React. Safe to render on the server.',
    chips: ['Zero dependencies', 'SSR-safe', 'sideEffects: false', 'AGENTS.md inside'],
    install: `npm i ${PACKAGE}`,
    cta: { label: 'Browse hooks', to: '#catalog' },
  },
  {
    id: 'ai',
    tab: 'AI',
    accent: 'teal',
    pill: 'AI',
    pkg: '@koiwu/react-hooklink-ai',
    title: <>AI answers people <em>can follow and trust.</em></>,
    lede: 'Streamed text read aloud in whole sentences, tool calls that wait for a person to approve, and figures about your data calculated by the data engine, not the model. Bring your own model and SDK.',
    chips: ['useStreamAnnouncer', 'ToolCall', 'useDataAnswer', 'hooklink-mcp'],
    install: ADD_MCP,
    cta: { label: 'Read the AI guide', to: 'ai' },
  },
  {
    id: 'data',
    tab: 'Data',
    accent: 'blue',
    pill: 'Data',
    pkg: '@koiwu/react-hooklink-data',
    title: <>Open a 100 MB CSV. <em>The page keeps up.</em></>,
    lede: 'A Web Worker opens CSV, TSV, NDJSON and JSON files of 100 MB or more, so people can sort, filter, sum, edit and export them without freezing the page.',
    chips: ['Web Worker', 'Exact decimals', 'Undo and redo', 'Memory budget'],
    install: 'npm i @koiwu/react-hooklink-data',
    cta: { label: 'Live dashboard', to: 'dashboard' },
  },
  {
    id: 'ui',
    tab: 'UI',
    accent: 'amber',
    pill: 'UI',
    pkg: '@koiwu/react-hooklink-ui',
    title: <>Forms, tables, charts. <em>Built on real HTML.</em></>,
    lede: '24 accessible form components, a data table and eight charts that read big files through the data engine. One stylesheet you can override without !important.',
    chips: ['axe-tested in 3 browsers', 'Light and dark', 'Typed field names'],
    install: 'npm i @koiwu/react-hooklink-ui',
    cta: { label: 'Browse components', to: 'components' },
  },
];

const CLOCK = `import { useState } from 'react';
import { useBoolean, useInterval } from '${PACKAGE}';
export function Clock() {
  const running = useBoolean(true);
  const [seconds, setSeconds] = useState(0);
  useInterval(() => setSeconds((s) => s + 1), running.value ? 1000 : null);
  return <button onClick={running.toggle}>{seconds}s</button>;
}`;

/** The code above, running. It ticks only while its slide is on screen. */
function Clock() {
  const { active } = useSlide();
  const running = useBoolean(true);
  const [seconds, setSeconds] = useState(0);
  useInterval(() => setSeconds((s) => s + 1), active && running.value ? 1000 : null);
  return (
    <button type="button" className="slide-clock" onClick={running.toggle} aria-pressed={!running.value}>
      {seconds}s · {running.value ? 'Pause the clock' : 'Start the clock'}
    </button>
  );
}

/** Slide 2's window: real code, the same code running, and the core package's hooks counted by group. */
function CorePreview() {
  const counts = groups.map((group) => ({ group, count: names.filter((name) => catalog[name].group === group && name !== 'FormPathError').length }));
  return (
    <div className="slide-window">
      <p className="slide-window-bar"><span aria-hidden="true"><i /><i /><i /></span>Clock.tsx<b>TypeScript</b></p>
      <div className="slide-code"><Code code={CLOCK} /></div>
      <div className="slide-live"><span>Live:</span><Clock /></div>
      <p className="slide-count">{hookCount} hooks and helpers</p>
      <ul className="slide-groups">
        {counts.map(({ group, count }) => <li key={group}>{group}<b>{count}</b></li>)}
      </ul>
    </div>
  );
}

function Preview({ id }: { id: PackageSlide['id'] }) {
  if (id === 'core') return <CorePreview />;
  const Live = previews[id];
  return <LiveExample><Live /></LiveExample>;
}

function PackageSlideView({ slide, mounted }: { slide: PackageSlide; mounted: boolean }) {
  return (
    <>
      {/* The first slide's pill, in the same place on every slide. */}
      <p className="eyebrow"><i />{slide.pill} · {slide.pkg}</p>
      <div className="slide-pkg">
      <div className="slide-copy">
        <h2>{slide.title}</h2>
        <p className="slide-lede">{slide.lede}</p>
        <ul className="slide-chips">{slide.chips.map((chip) => <li key={chip}>{chip}</li>)}</ul>
        <div className="slide-actions">
          {slide.install && <Copy label={`$ ${slide.install}`} value={slide.install} />}
          {slide.cta.to === '#catalog'
            ? <a className="cta" href="#catalog">{slide.cta.label}<Icon id="arrow" /></a>
            : <Link className="cta" to={slide.cta.to}>{slide.cta.label}<Icon id="arrow" /></Link>}
        </div>
      </div>
      <div className="slide-preview">{mounted && <Preview id={slide.id} />}</div>
      </div>
    </>
  );
}

/**
 * The home page's banner: five slides, the current hero first, then Core, AI, Data and UI. It moves on
 * every {@link SLIDE_MS} ms; a dot jumps to its slide, and any click holds it for a few seconds. Every slide is the same height.
 */
export function HeroSlider({ first }: { first: ReactNode }) {
  const slides = [{ tab: 'Hooklink', accent: 'violet' as Accent }, ...packageSlides];
  const wide = useMediaQuery(WIDE);
  const [{ index, seen }, setShown] = useState({ index: 0, seen: [0] });

  const show = (next: number) => setShown((now) => ({ index: next, seen: now.seen.includes(next) ? now.seen : [...now.seen, next] }));

  // Counted in ticks so that a click can hold the banner and then carry on where it was.
  const left = useRef(SLIDE_MS);
  const heldUntil = useRef(0);
  const jump = (next: number) => { left.current = SLIDE_MS; show(next); };
  useInterval(() => {
    if (Date.now() < heldUntil.current) return;
    left.current -= TICK_MS;
    if (left.current <= 0) jump((index + 1) % slides.length);
  }, TICK_MS);

  return (
    <section className="hero-slider" aria-roledescription="carousel" aria-label="Hooklink packages" onClickCapture={() => { heldUntil.current = Date.now() + CLICK_HOLD_MS; }}>
      <div className="slides">
        {slides.map((slide, i) => (
          <div
            key={slide.tab}
            className="slide"
            role="group"
            aria-roledescription="slide"
            aria-label={slide.tab}
            data-active={i === index || undefined}
            data-accent={slide.accent}
            inert={i !== index}
          >
            <SlideProvider value={{ active: i === index }}>
              {i === 0 ? first : <PackageSlideView slide={slide as PackageSlide} mounted={wide && seen.includes(i)} />}
            </SlideProvider>
          </div>
        ))}
      </div>
      <div className="slide-dots">
        {slides.map((slide, i) => (
          <button key={slide.tab} type="button" data-accent={slide.accent} aria-label={`Show slide ${i + 1}: ${slide.tab}`} aria-current={i === index || undefined} onClick={() => jump(i)} />
        ))}
      </div>
    </section>
  );
}
