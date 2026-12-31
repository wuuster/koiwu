import { type ReactNode, lazy, useEffect, useRef, useState } from 'react';
import { createStrictContext, useBoolean, useInterval, useMediaQuery } from '@koiwu/react-hooklink';
import { Code } from './Code';
import { Copy, Icon } from './Controls';
import { LiveExample } from './LiveExample';
import { Link } from './router';
import type { Route } from './seo';
import { PACKAGE } from './seo';
import './hero-slider.css';

/** How long a slide stays before the next, in milliseconds. */
const SLIDE_MS = 7000;
// Give readers time to compare all three measurements on the overview.
const OVERVIEW_MS = 14000;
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

type Accent = 'violet' | 'pink' | 'teal' | 'blue' | 'amber';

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
  tagline: string;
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
    accent: 'pink',
    pill: 'Core',
    tagline: 'React Hooks',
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
    tagline: 'AI Experiences',
    title: <>AI answers people <em>can follow and trust.</em></>,
    lede: 'Streamed text read aloud in whole sentences, tool calls that wait for a person to approve, and figures about your data calculated by the data engine, not the model. Bring your own model and SDK.',
    chips: ['useStreamAnnouncer', 'ToolCall', 'useDataAnswer', 'hooklink-mcp'],
    install: 'npm i @koiwu/react-hooklink-ai',
    cta: { label: 'Read the AI guide', to: 'ai' },
  },
  {
    id: 'data',
    tab: 'Data',
    accent: 'blue',
    pill: 'Data',
    tagline: 'Precise Data',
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
    tagline: 'Accessible Components',
    title: <>Forms, tables, charts. <em>Built on real HTML.</em></>,
    lede: '24 accessible form components, a data table and eight charts that read big files through the data engine. One stylesheet you can override without !important.',
    chips: ['axe-tested in 3 browsers', 'Light and dark', 'Typed field names'],
    install: 'npm i @koiwu/react-hooklink-ui',
    cta: { label: 'Browse components', to: 'components' },
  },
];

/**
 * The line at the top of the windows on slides 2 to 5. They follow one order through a kitchen: it runs late (Core),
 * the customer is texted (AI), it is on its way (Data), and she signs up for a weekly plan (UI). Only the status changes.
 */
export function OrderLine({ status }: { status: string }) {
  return (
    <div className="slide-order">
      <p>Order #5000 · Maya<small>2 miso bowls</small></p>
      <span>{status}</span>
    </div>
  );
}

const TIMER = `const [left, setLeft] = useState(4);
const cooking = useBoolean(true);
useInterval(
  () => setLeft((s) => s - 1),
  cooking.value ? 1000 : null,
);`;

/** Seconds left when the slide opens: few enough that the order turns late before the banner moves on. */
const LEFT = 4;
const COOK_SECONDS = 600;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Slide 2's window: a kitchen timer's code, and the same code running. It ticks only while its slide is on screen. */
function CorePreview() {
  const { active } = useSlide();
  const [left, setLeft] = useState(LEFT);
  const cooking = useBoolean(true);
  useInterval(() => setLeft((s) => s - 1), active && cooking.value ? 1000 : null);
  // The story starts again each time the slide comes round.
  const { setTrue: cook } = cooking;
  useEffect(() => {
    if (!active) return;
    setLeft(LEFT);
    cook();
  }, [active, cook]);

  const late = left < 0;
  return (
    <div className="slide-window">
      <p className="slide-window-bar"><span aria-hidden="true"><i /><i /><i /></span>KitchenTimer.tsx<b>TypeScript</b></p>
      <OrderLine status={late ? 'Running late' : 'Cooking'} />
      <div className="slide-code"><Code code={TIMER} /></div>
      <div className="slide-timer" data-late={late || undefined}>
        <p>{late ? 'Over by' : 'Due in'}<b role="timer">{late && '+'}{clock(Math.abs(left))}</b></p>
        <button type="button" onClick={cooking.toggle}>{cooking.value ? 'Pause the timer' : 'Start the timer'}</button>
      </div>
      <progress className="slide-progress" aria-label="Cooking time used" max={COOK_SECONDS} value={Math.min(COOK_SECONDS, COOK_SECONDS - left)} />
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
      <p className="eyebrow"><i />Hooklink {slide.pill} · {slide.tagline}</p>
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
 * after 14 seconds on the overview and 7 seconds on each package. It holds still while a mouse is over it, while the keyboard is in it, for a few
 * seconds after any click, and for as long as Pause is on. The tabs, Previous and Next choose a slide.
 */
export function HeroSlider({ first }: { first: ReactNode }) {
  const slides = [{ tab: 'Overview', accent: 'violet' as Accent }, ...packageSlides];
  const wide = useMediaQuery(WIDE);
  const [{ index, seen }, setShown] = useState({ index: 0, seen: [0] });
  const paused = useBoolean(false);
  const hovered = useBoolean(false);
  const focused = useBoolean(false);

  const show = (next: number) => setShown((now) => ({ index: next, seen: now.seen.includes(next) ? now.seen : [...now.seen, next] }));

  // Someone who asks for less motion starts with the banner paused, and can still play it.
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { setTrue: pause } = paused;
  useEffect(() => {
    if (calm) pause();
  }, [calm, pause]);

  // Counted in ticks so that a hold can stop the banner and then carry on where it was.
  const left = useRef(OVERVIEW_MS);
  const heldUntil = useRef(0);
  // A deliberate package choice should stay visible until the visitor resumes playback.
  useEffect(() => {
    const select = (event: Event) => {
      const next = packageSlides.findIndex(slide => slide.tab === (event as CustomEvent).detail);
      if (next < 0) return;
      pause();
      left.current = SLIDE_MS;
      show(next + 1);
    };
    window.addEventListener('hooklink:show-package', select);
    return () => window.removeEventListener('hooklink:show-package', select);
  }, [pause]);

  const activeTab = slides[index]!.tab;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('hooklink:slide-changed', { detail: activeTab }));
  }, [activeTab]);

  const jump = (next: number) => {
    const target = (next + slides.length) % slides.length;
    left.current = target === 0 ? OVERVIEW_MS : SLIDE_MS;
    show(target);
  };
  useInterval(() => {
    // Never rotate the navigation away from someone browsing the sidebar.
    if (Date.now() < heldUntil.current || document.querySelector('#hooks:is(:hover, :focus-within, .open)')) return;
    left.current -= TICK_MS;
    if (left.current <= 0) jump(index + 1);
  }, paused.value || hovered.value || focused.value ? null : TICK_MS);

  return (
    <section
      className="hero-slider"
      aria-roledescription="carousel"
      aria-label="Hooklink packages"
      onClickCapture={() => { heldUntil.current = Date.now() + CLICK_HOLD_MS; }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') hovered.setTrue(); }}
      onPointerLeave={hovered.setFalse}
      // Focus inside a slide holds it, so it never slides away from under the focus. On the controls only the
      // keyboard does: a button keeps focus after a mouse click, which would hold the banner for good.
      onFocus={(e) => { if (e.target.matches(':focus-visible') || e.target.closest('.slides')) focused.setTrue(); else focused.setFalse(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) focused.setFalse(); }}
    >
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
      <div className="slide-controls" role="group" aria-label="Choose a slide">
        <div className="slide-tabs">
          {slides.map((slide, i) => (
            <button key={slide.tab} type="button" data-accent={slide.accent} aria-current={i === index || undefined} onClick={() => { pause(); jump(i); }}>{slide.tab}</button>
          ))}
        </div>
        <div className="slide-steps">
          <button type="button" className="slide-previous" aria-label="Previous slide" title="Previous" onClick={() => jump(index - 1)}><Icon id="arrow" /></button>
          <button
            type="button"
            aria-label={paused.value ? 'Start rotating slides' : 'Pause rotating slides'}
            title={paused.value ? 'Play' : 'Pause'}
            onClick={() => { heldUntil.current = 0; paused.toggle(); }}
          ><Icon id={paused.value ? 'play' : 'pause'} /></button>
          <button type="button" aria-label="Next slide" title="Next" onClick={() => jump(index + 1)}><Icon id="arrow" /></button>
        </div>
      </div>
    </section>
  );
}
