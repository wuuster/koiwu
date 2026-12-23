import { type ReactNode, lazy, useEffect, useId, useRef, useState } from 'react';
import {
  createStrictContext,
  useAnnouncer,
  useBoolean,
  useEventListener,
  useInterval,
  useMediaQuery,
  useRovingTabIndex,
} from '@koiwu/react-hooklink';
import { catalog, groups, hookCount, names } from './catalog';
import { Code } from './Code';
import { Copy, Icon } from './Controls';
import { LiveExample } from './LiveExample';
import { Link } from './router';
import type { Route } from './seo';
import { PACKAGE } from './seo';
import './hero-slider.css';

/** How long a slide stays before the next, in milliseconds. */
export const SLIDE_MS = 7000;
const TICK_MS = 100;
/** How long after the last scroll the slides stay still. */
const SCROLL_HOLD_MS = 600;
/** Wide enough for the live windows. Below it the slides show their words only (see hero-slider.css). */
const WIDE = '(min-width: 1000px)';

/**
 * Who owns the controls on the first slide. With `true` the slider's bar is the only set: the proof line
 * on slide 1 hides its own Pause and Next, and moves on only while its slide is on screen. Set it to
 * `false` to bring the proof line's own buttons back as well.
 */
export const SLIDER_OWNS_CONTROLS = true;

interface SlideState {
  /** This slide is the one on screen. */
  active: boolean;
  /** The person chose this slide (a tab, Next), rather than the timer moving to it. */
  chosen: boolean;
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
  badge?: string;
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
    install: `npm install ${PACKAGE}`,
    cta: { label: 'Browse hooks', to: '#catalog' },
  },
  {
    id: 'ai',
    tab: 'AI',
    accent: 'teal',
    pill: 'AI',
    pkg: '@koiwu/react-hooklink-ai',
    badge: 'Coming in 1.5',
    title: <>AI answers people <em>can follow and trust.</em></>,
    lede: 'Streamed text read aloud in whole sentences, tool calls that wait for a person to approve, and figures about your data that the model cannot get wrong. Bring your own model and SDK.',
    chips: ['useStreamAnnouncer', 'ToolCall', 'useDataAnswer', 'hooklink-mcp'],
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
    install: 'npm install @koiwu/react-hooklink-data',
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
    install: 'npm install @koiwu/react-hooklink-ui',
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
        {counts.map(({ group, count }) => <li key={group}><b>{count}</b>{group}</li>)}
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
    <div className="slide-pkg">
      <div className="slide-copy">
        <p className="slide-pill"><i aria-hidden="true" /><b>{slide.pill}</b><code>{slide.pkg}</code>{slide.badge && <span className="slide-badge">{slide.badge}</span>}</p>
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
  );
}

/**
 * The home page's banner: five slides, the current hero first, then Core, AI, Data and UI.
 *
 * It moves on every {@link SLIDE_MS} ms and has no pause button. It holds still only while a mouse is over
 * it, while a finger (or a mouse button) is pressed on it, and while the page or anything in it scrolls; the
 * timer then picks up where it stopped. With reduced motion the slides change without a fade. The tabs
 * follow the ARIA tabs pattern: one Tab stop, arrows and Home/End move between them. A move nobody asked
 * for is not read out; Next says where it went.
 */
export function HeroSlider({ first }: { first: ReactNode }) {
  const slides = [{ tab: 'Hooklink', accent: 'violet' as Accent }, ...packageSlides];
  const count = slides.length;
  const id = useId();

  const hovered = useBoolean(false);
  const pressed = useBoolean(false);
  const announce = useAnnouncer();
  const roving = useRovingTabIndex<HTMLDivElement>();
  const wide = useMediaQuery(WIDE);

  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState(false);
  const [seen, setSeen] = useState<number[]>([0]);

  // A press ends wherever the finger or button is lifted, even off the banner.
  useEventListener('pointerup', pressed.setFalse);
  useEventListener('pointercancel', pressed.setFalse);
  // Scrolls are noted, not stored in state, so scrolling does not draw the slides again. Capture also
  // sees scrolls inside the banner, such as the data table's.
  const lastScroll = useRef(-Infinity);
  useEventListener('scroll', () => { lastScroll.current = Date.now(); }, undefined, { capture: true, passive: true });

  // The timer keeps its place through a hold, so the bar picks up where it stopped. It is drawn
  // straight onto the active tab's bar, so the slides do not draw again on every tick.
  const elapsed = useRef(0);
  const fill = useRef<HTMLSpanElement>(null);
  const paint = () => fill.current?.style.setProperty('--progress', String(Math.min(1, elapsed.current / SLIDE_MS)));

  const go = (next: number, byPerson: boolean) => {
    const target = (next + count) % count;
    elapsed.current = 0;
    setIndex(target);
    setChosen(byPerson);
    setSeen((all) => (all.includes(target) ? all : [...all, target]));
    return target;
  };

  useInterval(() => {
    if (Date.now() - lastScroll.current < SCROLL_HOLD_MS) return;
    elapsed.current += TICK_MS;
    if (elapsed.current >= SLIDE_MS) go(index + 1, false);
    else paint();
  }, hovered.value || pressed.value ? null : TICK_MS);

  // The tab that Tab lands on is the slide on screen.
  const { setActiveIndex } = roving;
  useEffect(() => {
    setActiveIndex(index);
    paint();
  }, [index, setActiveIndex]);

  const next = () => {
    const target = go(index + 1, true);
    announce(`Slide ${target + 1} of ${count}: ${slides[target]!.tab}`);
  };

  return (
    <section
      className="hero-slider"
      aria-roledescription="carousel"
      aria-label="Hooklink packages"
      data-accent={slides[index]!.accent}
      onPointerEnter={(event) => event.pointerType === 'mouse' && hovered.setTrue()}
      onPointerLeave={hovered.setFalse}
      onPointerDown={pressed.setTrue}
    >
      <div className="slides">
        {slides.map((slide, i) => (
          <div
            key={slide.tab}
            id={`${id}-panel-${i}`}
            className="slide"
            role="tabpanel"
            aria-roledescription="slide"
            aria-labelledby={`${id}-tab-${i}`}
            data-active={i === index || undefined}
            data-accent={slide.accent}
            inert={i !== index}
          >
            <SlideProvider value={{ active: i === index, chosen: chosen && i === index }}>
              {i === 0 ? first : <PackageSlideView slide={slide as PackageSlide} mounted={wide && seen.includes(i)} />}
            </SlideProvider>
          </div>
        ))}
      </div>

      <div className="slider-bar">
        <div className="slider-tabs" role="tablist" aria-label="Slides" {...roving.getContainerProps()}>
          {slides.map((slide, i) => {
            const item = roving.getItemProps(i);
            return (
              <button
                key={slide.tab}
                type="button"
                role="tab"
                id={`${id}-tab-${i}`}
                aria-controls={`${id}-panel-${i}`}
                aria-selected={i === index}
                data-accent={slide.accent}
                {...item}
                onFocus={() => {
                  item.onFocus();
                  if (i !== index) go(i, true);
                }}
                onClick={() => go(i, true)}
              >
                <span className="slider-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                {slide.tab}
                <span className="slider-track" aria-hidden="true">
                  <span ref={i === index ? fill : undefined} className="slider-fill" />
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="slider-button" onClick={next} aria-label="Next slide" title="Next">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>
        </button>
      </div>
    </section>
  );
}
