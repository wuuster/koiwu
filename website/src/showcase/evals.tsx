import { useEffect, useMemo } from 'react';
import { useClipboard, useIntersectionObserver, useMediaQuery, useReducedMotion, useURLState } from '@koiwu/react-hooklink';
import type { ColumnSpec, ColumnType } from '@koiwu/react-hooklink-data';
import { useDataSource, useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { StateSwitch, Steps } from '@koiwu/react-hooklink-ui/forms';
import { BarChart, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import type { ReactNode } from 'react';
import { Icon } from '../Controls';
import { agentLine } from '../newGuides';
import { Lab } from './Lab';
import './evals.css';

/**
 * The published 1.3 summary (evals/history/1.3.md), one row per task: passes out of 5 and the mean cost of a run
 * for each arm, and each docs arm's change in mean cost against Baseline, in percent. These are the summary's
 * figures, not raw run records, which are kept private.
 */
// #region e-explore
const summary = `task,area,set,runs,baseline_passes,bundled_passes,pointer_passes,baseline_cost,bundled_cost,pointer_cost,bundled_change,pointer_change
a11y-01-modal,Accessibility,Development,15,5,5,5,0.233,0.265,0.266,14,14
a11y-02-announce,Accessibility,Development,15,5,5,5,0.118,0.125,0.110,6,-7
a11y-03-drawer,Accessibility,Development,15,5,5,5,0.189,0.179,0.161,-5,-15
charts-01-revenue-by-city,Charts,Development,15,5,5,5,0.188,0.173,0.154,-8,-18
data-01-payments-total,Data,Development,15,5,5,5,0.366,0.237,0.217,-35,-41
data-02-largest-payments,Data,Development,15,5,5,5,0.277,0.270,0.255,-2,-8
forms-01-invoice-lines,Forms,Development,15,5,5,5,0.177,0.186,0.170,5,-4
forms-02-signup,Forms,Development,15,5,5,5,0.219,0.199,0.163,-9,-26
forms-03-autosave,Forms,Development,15,5,5,5,0.131,0.148,0.116,13,-12
forms-04-wizard,Forms,Development,15,5,5,5,0.213,0.214,0.212,0,-1
pick-01-search-url,Picking a hook,Development,15,5,5,5,0.158,0.166,0.125,5,-21
pick-02-theme-storage,Picking a hook,Development,15,5,5,5,0.119,0.119,0.104,0,-13
pick-03-menu-outside,Picking a hook,Development,15,5,5,5,0.112,0.118,0.112,5,0
pick-04-copy-link,Picking a hook,Development,15,5,5,5,0.127,0.141,0.148,11,17
ssr-01-theme,Server rendering,Development,15,5,5,5,0.144,0.160,0.139,11,-3
ui-01-settings,UI components,Development,15,5,5,5,0.211,0.228,0.187,8,-11
ui-02-price,UI components,Development,15,5,5,5,0.184,0.158,0.156,-14,-15
ui-03-photos,UI components,Development,15,5,5,5,0.201,0.145,0.132,-28,-34
a11y-04-toolbar,Accessibility,Held out,15,5,5,5,0.133,0.141,0.114,6,-14
data-03-paid-orders,Data,Held out,15,5,5,5,0.351,0.256,0.257,-27,-27
forms-05-username-check,Forms,Held out,15,1,0,0,0.150,0.186,0.149,24,-1
pick-05-visible-polling,Picking a hook,Held out,15,5,5,5,0.108,0.108,0.105,0,-3
ssr-02-nav,Server rendering,Held out,15,5,5,5,0.143,0.139,0.117,-3,-18
ui-04-country,UI components,Held out,15,5,5,5,0.157,0.133,0.120,-16,-24
`;

// Costs are dollars with three places, so they are declared as decimals with that scale: the engine sums them exactly.
const columns: Record<string, ColumnSpec | ColumnType> = {
  runs: 'integer',
  baseline_passes: 'integer',
  bundled_passes: 'integer',
  pointer_passes: 'integer',
  baseline_cost: { type: 'decimal', scale: 3 },
  bundled_cost: { type: 'decimal', scale: 3 },
  pointer_cost: { type: 'decimal', scale: 3 },
  bundled_change: 'integer',
  pointer_change: 'integer',
};

/** `summary` is the published results as CSV text: one row per task. */
function useEvalResults(): UseDataSource {
  const files = useMemo(() => [new File([summary], 'hooklink-1.3-evals.csv', { type: 'text/csv' })], []);
  return useDataSource(files, { columns, idColumn: 'task' });
}

const sets = [
  { value: 'all', label: 'All 24 tasks' },
  { value: 'Development', label: '18 development' },
  { value: 'Held out', label: '6 held out' },
];

// #endregion

/** The headline, as the summary states it. These four numbers come from the report's bootstrap, not from the table below. */
function Verdicts() {
  return (
    <ul className="ev-verdicts" aria-label="What the 1.3 evals found">
      <li className="ev-verdict ev-good">
        <b>12 to 15% cheaper</b>
        <span>per task with the one-line pointer to the docs: −12.1% on development tasks, −15.0% on held-out tasks</span>
      </li>
      <li className="ev-verdict">
        <b>Within noise</b>
        <span>with the bundled docs alone: −2.4% and −3.9%, and both ranges cross zero</span>
      </li>
      <li className="ev-verdict">
        <b>No change</b>
        <span>in pass rate: every arm passed all 18 development tasks</span>
      </li>
      <li className="ev-verdict">
        <b>360 runs</b>
        <span>Claude Code, 24 tasks, 3 arms, 5 repeats each, run on Dec 21, 2026</span>
      </li>
    </ul>
  );
}

// #region e-ranges
interface Range {
  label: string;
  change: number;
  low: number;
  high: number;
}

const ranges: Range[] = [
  { label: 'Bundled, development tasks', change: -2.4, low: -10.2, high: 5.1 },
  { label: 'Pointer, development tasks', change: -12.1, low: -19.3, high: -4.2 },
  { label: 'Bundled, held-out tasks', change: -3.9, low: -17.4, high: 11.5 },
  { label: 'Pointer, held-out tasks', change: -15.0, low: -23.4, high: -5.0 },
];

const axis = { from: -30, to: 20 };
const at = (value: number) => ((value - axis.from) / (axis.to - axis.from)) * 100;
const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`;

/** Each arm's change in cost per task, with its 95% range. A range that stays left of zero is a saving that noise does not explain. */
function CostRanges() {
  const reduced = useReducedMotion();
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ threshold: 0.3 });
  const shown = reduced || isIntersecting;

  return (
    <div ref={ref} className={'ev-ranges' + (shown ? ' shown' : '') + (reduced ? ' still' : '')}>
      <ul>
        {ranges.map((range) => {
          const clear = range.high < 0;
          return (
            <li key={range.label} className={clear ? 'clear' : 'noise'}>
              <span className="ev-range-label">{range.label}</span>
              <span className="ev-track" aria-hidden="true">
                <span className="ev-zero" style={{ left: `${at(0)}%` }} />
                <span className="ev-span" style={{ left: `${at(range.low)}%`, width: `${at(range.high) - at(range.low)}%` }} />
                <span className="ev-dot" style={{ left: `${at(range.change)}%` }} />
              </span>
              <span className="ev-range-value">
                {signed(range.change)} <small>({signed(range.low)} to {signed(range.high)})</small>
                <em>{clear ? 'cheaper' : 'within noise'}</em>
              </span>
            </li>
          );
        })}
        <li className="ev-axis-row" aria-hidden="true">
          <span />
          <span className="ev-axis">
            <span style={{ left: 0 }}>−30%</span>
            <span className="ev-axis-zero" style={{ left: `${at(0)}%` }}>0 = Baseline</span>
            <span style={{ right: 0 }}>+20%</span>
          </span>
          <span />
        </li>
      </ul>
    </div>
  );
}
// #endregion

// #region e-explore
export function Explore({ data }: { data: UseDataSource }) {
  const [set, setSet] = useURLState('tasks', 'all');
  const narrow = useMediaQuery('(max-width: 640px)');
  const state = useDataViewState({ pageSize: 8 });
  const { setColumnFilter } = state;

  // The switch and the address keep the same choice, so a link to this page can open on the held-out tasks.
  useEffect(() => {
    setColumnFilter('set', set === 'all' ? null : { op: 'equals', value: set });
  }, [set, setColumnFilter]);

  if (data.snapshot.status === 'error') return <p role="alert">The results could not be read.</p>;
  if (data.snapshot.status !== 'ready') return <p role="status">Reading the results…</p>;

  return (
    <div className="stack">
      <StateSwitch label="Tasks" options={sets} value={set} onValueChange={setSet} />
      <div className="stats">
        <StatCard data={data} state={state} column="runs" fn="sum" title="Runs" />
        <StatCard data={data} state={state} column="task" fn="count" title="Tasks" />
        <StatCard data={data} state={state} column="baseline_cost" fn="mean" title="Baseline, average cost of a run" unit="USD" />
        <StatCard data={data} state={state} column="pointer_cost" fn="mean" title="Pointer, average cost of a run" unit="USD" />
      </div>
      <BarChart
        data={data}
        state={state}
        label="Average cost of a run, by task area"
        groupBy="area"
        measures={[
          { column: 'baseline_cost', fn: 'mean', label: 'Baseline' },
          { column: 'bundled_cost', fn: 'mean', label: 'Bundled' },
          { column: 'pointer_cost', fn: 'mean', label: 'Pointer' },
        ]}
        height={narrow ? 420 : 320}
      />
      <DataTable
        data={data}
        state={state}
        label="Every task, with passes out of 5 and the average cost of a run"
        toolbar={{ search: true, filters: false, columns: !narrow, export: true }}
        exportName="hooklink-1.3-evals"
        columns={{
          task: { header: 'Task', width: 230 },
          area: { header: 'Area' },
          set: { header: 'Set' },
          runs: { header: 'Runs', align: 'end', hidden: true },
          baseline_passes: { header: 'Baseline passes', align: 'end' },
          bundled_passes: { header: 'Bundled passes', align: 'end' },
          pointer_passes: { header: 'Pointer passes', align: 'end' },
          baseline_cost: { header: 'Baseline $', align: 'end' },
          bundled_cost: { header: 'Bundled $', align: 'end' },
          pointer_cost: { header: 'Pointer $', align: 'end' },
          bundled_change: { header: 'Bundled vs Baseline', align: 'end', render: (text) => `${Number(text) > 0 ? '+' : ''}${text}%` },
          pointer_change: { header: 'Pointer vs Baseline', align: 'end', render: (text) => `${Number(text) > 0 ? '+' : ''}${text}%` },
        }}
      />
      <p className="lnote">
        {state.filters.some((filter) => filter.column === 'area') ? 'An area is selected, so the cards and the table show its tasks. ' : ''}
        <button onClick={() => { setSet('all'); state.reset(); }}>Show all tasks</button>
      </p>
    </div>
  );
}
// #endregion

/** How often the runs opened AGENTS.md or a page in docs/, from the summary. Baseline has no docs to read. */
const reads = [
  { arm: 'Bundled', development: 33, heldOut: 23 },
  { arm: 'Pointer', development: 47, heldOut: 60 },
];

function Reads() {
  return (
    <div className="ev-reads">
      {reads.map((row) => (
        <figure key={row.arm}>
          <figcaption>{row.arm}</figcaption>
          {(['development', 'heldOut'] as const).map((set) => (
            <div key={set} className="ev-read" role="img" aria-label={`${row.arm}: ${row[set]}% of ${set === 'heldOut' ? 'held-out' : 'development'} runs read a docs page`}>
              <span>{set === 'heldOut' ? 'Held out' : 'Development'}</span>
              <span className="ev-meter"><span style={{ width: `${row[set]}%` }} /></span>
              <b>{row[set]}%</b>
            </div>
          ))}
        </figure>
      ))}
    </div>
  );
}

// #region e-pointer
function PointerLine({ agentLine, icon }: { agentLine: string; icon?: (copied: boolean) => ReactNode }) {
  const { copy, copied, error } = useClipboard();

  return (
    <div className="copybox">
      <div>
        <strong>AGENTS.md or CLAUDE.md</strong>
        <button className="copybox-copy" aria-label={copied ? 'Copied' : 'Copy the line'} title="Copy the line" onClick={() => copy(agentLine)}>{icon ? icon(copied) : 'Copy'}</button>
      </div>
      <p>{agentLine}</p>
      {error != null && <p role="alert">Copying didn’t work here. Highlight the line and copy it.</p>}
    </div>
  );
}
// #endregion

const roadmap = [
  {
    label: '1.3, released Dec 22, 2026',
    description: 'Docs and AGENTS.md inside each package, the pointer line in getting started, and these evals.',
  },
  {
    label: '1.5, released Dec 25, 2026',
    description:
      'One release for both plans. A new AI package with streaming and chat pieces, an adapter for the Vercel AI SDK, tool approvals, useDataAnswer and form suggestions. A local and a hosted MCP server, and a command line for the docs.',
  },
  {
    label: '1.6',
    description:
      'Commands that set up a project and check its code, lint rules, a machine-readable spec in each library package, a Claude Code plugin, and hosted MCP answers for the versions a project has.',
  },
  {
    label: 'Evals, as needed',
    description: 'Run when a change could affect how agents use Hooklink, with arms for what it adds, such as the MCP server and the command line.',
  },
  {
    label: 'Later, exploring',
    description: 'WebMCP and on-device AI, such as the model built into Chrome, once the standards and browser support settle.',
  },
];

export function EvalsPage() {
  const data = useEvalResults();

  return (
    <div className="labs evals">
      <Lab id="e-verdict" title="What the evals found" hint="Claude Code worked on the same 24 tasks three ways: with 1.2.1 (Baseline), with the docs inside the 1.3 packages (Bundled), and with those docs plus one line in the app's AGENTS.md (Pointer).">
        <Verdicts />
      </Lab>
      <Lab id="e-ranges" title="Cost per task, with its 95% range" hint="A dot is the change in cost per task against Baseline. The bar is where 95% of the resampled results fell. Only a bar that stays left of zero is a saving that noise does not explain.">
        <CostRanges />
      </Lab>
      <Lab id="e-explore" title="Every task, by area" wide hint="Switch between the development and held-out tasks, or choose a bar to narrow the cards and the table. The table, the chart and the cards are Hooklink, reading the published summary in your browser.">
        <Explore data={data} />
      </Lab>
      <Lab id="e-reads" title="Did the agent open the docs?" hint="The share of runs that read AGENTS.md or a page in docs/. Without the pointer line, Claude found the bundled docs in about a third of runs.">
        <Reads />
      </Lab>
      <Lab id="e-pointer" title="The line that made the difference" hint="Add it to your app's AGENTS.md or CLAUDE.md, so an agent reads the docs for the version you installed before it writes code.">
        <PointerLine agentLine={agentLine} icon={copied => <Icon id={copied ? 'check' : 'copy'} />} />
      </Lab>
      <Lab id="e-roadmap" title="Where Hooklink is headed" hint="What came after these results. Evals are run as needed, and plans can change.">
        <Steps label="Hooklink releases" orientation="vertical" current={1} steps={roadmap} />
      </Lab>
    </div>
  );
}
