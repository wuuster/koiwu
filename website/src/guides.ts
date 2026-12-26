import type { ComponentName } from './components';
import { learn } from './learn';
import { version, releaseLine, packageVersions, toolVersions } from './versions';
import { newGuides, type NewGuideName } from './newGuides';
import { toolGuideNames, toolGuides, type ToolGuideName } from './toolGuides';
import { aiGuideNames, aiGuides, type AiGuideName } from './aiGuides';
/** The pages beside the hook pages: what 1.2 brought, and the two packages that arrived with it. */
export type GuideName = 'getting-started' | 'recipes' | 'compare' | 'benchmarks' | 'versions' | 'whats-new' | 'components' | 'data-table' | 'charts' | 'dashboard' | 'data-engine' | 'changelog' | NewGuideName | AiGuideName | ToolGuideName;

export const guideNames: GuideName[] = ['getting-started','recipes','compare','benchmarks','versions','whats-new', 'components', 'data-table', 'charts', 'dashboard', 'data-engine', 'changelog', 'debounce-search-input', 'validate-form-zod', 'open-large-csv', 'inspector', 'contribute', 'privacy', 'vs-react-hook-form', 'vs-tanstack-table', 'agent-evals', ...aiGuideNames, ...toolGuideNames];

/** The guides that open with live demos of the two packages, which are loaded on demand. */
export const demoGuides: GuideName[] = ['components', 'data-table', 'charts', 'dashboard', 'data-engine', 'agent-evals', 'ai'];
export const isGuideName = (value: string): value is GuideName => (guideNames as string[]).includes(value);

export type Block =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'links'; pages: Array<GuideName | ComponentName> }
  | { type: 'example'; name:string; code:string }
  | { type: 'command'; code:string }
  | { type: 'code'; code: string }
  | { type: 'copy'; title: string; value: string }
  | { type: 'table'; comparison?: boolean; head: string[]; rows: string[][] };

export interface Guide {
  /** The label in the sidebar and the heading of the page. */
  title: string;
  /** The small line above the heading. */
  category: string;
  /** What shows in search results: 100 to 160 characters. */
  description: string;
  /** The title in search results, before " | Hooklink". Together they stay under 70 characters. */
  does: string;
  lead: string;
  /** Which package the page is about, if one, for the install line. */
  package?: 'ui' | 'data';
  blocks: Block[];
}

export const guides: Record<GuideName, Guide> = {
  ...learn,
  ...newGuides,
  ...aiGuides,
  ...toolGuides,
  'whats-new': {
    title: `What's new in ${releaseLine}`,
    category: 'Release',
    does: 'set up, check and lint your code',
    description:
      'Hooklink 1.6 adds one command to set up your coding agent, one to check your code, and 13 lint rules. No hook, component or engine API changes.',
    lead: '1.6 adds tools that help people and coding agents use Hooklink correctly. One command sets up a project, one checks it, and 13 lint rules catch mistakes as they are written. The hooks, components and data engine keep their APIs.',
    blocks: [
      { type: 'h', text: 'Set up a project' },
      { type: 'command', code: 'npx @koiwu/hooklink-init' },
      { type: 'p', text: 'This points your coding agents at the Hooklink docs and connects the MCP server for Claude Code, VS Code and Cursor, plus Codex if your project has a `.codex/` folder. If the project uses ESLint, it turns on the lint rules too. It shows every change first and asks before it writes.' },
      { type: 'links', pages: ['hooklink-init', 'getting-started'] },
      { type: 'h', text: 'Check your code' },
      { type: 'command', code: 'npx @koiwu/hooklink-check' },
      { type: 'p', text: 'It runs the Hooklink lint rules and your own type check, and says pass or fail. Add `--url` with a page of your running app to test its accessibility too. A step that can’t run fails the check, so a pass means every step that applied was checked.' },
      { type: 'p', text: 'It uses the ESLint, TypeScript, Playwright and axe-core your project already has, and adds none of them.' },
      { type: 'links', pages: ['hooklink-check', 'github-action'] },
      { type: 'h', text: 'Lint rules' },
      { type: 'p', text: '`@koiwu/eslint-plugin-hooklink` has 13 rules for mistakes that compile and look right, such as a decimal column with no scale, or an exact sum turned into a JavaScript number. In the `recommended` preset, only code that gives wrong results or crashes is an error.' },
      { type: 'links', pages: ['lint-rules'] },
      { type: 'h', text: 'Also in this release' },
      { type: 'list', items: [
        '**Bundle size.** `hooklink-size` shows what each Hooklink import adds to your app. Imports from core are compared with their size budget. The other packages have no budgets.',
        '**Pull requests.** One GitHub Action runs the check without permission to write. A second keeps one comment with the report, and runs none of the pull request’s code.',
        '**A spec for tools.** Each of the four library packages has a `docs/spec.json` with the signature of every export. Hooks, components and functions also have an example, notes for reviewers, known traps, where sensitive data goes, and what they do on a server and in React Native.',
        '**A stability promise.** What won’t break in 1.x is written down.',
        '**A Claude Code plugin.** It adds the hosted MCP server and two skills.',
        '**Versioned answers.** The hosted MCP server can answer from the versions your project has, such as `https://hooklink.org/mcp?core=1.5.0`.',
      ] },
      { type: 'links', pages: ['bundle-size', 'spec-file', 'stability', 'claude-code-plugin', 'hosted-mcp'] },
      { type: 'h', text: 'Ask the docs' },
      { type: 'p', text: 'The Ask button at the top of this site answers questions from these pages and links the ones it used. The answers are written by AI and can be wrong. Questions are saved for 90 days to improve the docs, and the [privacy policy](https://hooklink.github.io/privacy/) says how.' },
      { type: 'h', text: 'New guides' },
      { type: 'p', text: 'There are guides for using Hooklink with Next.js and for what works in React Native today. React Native isn’t officially supported yet.' },
      { type: 'links', pages: ['nextjs', 'react-native', 'reviewing'] },
      { type: 'h', text: 'Upgrading from 1.5' },
      { type: 'p', text: 'No hook, component or engine API changes. Update the packages you use, and add the new tools if you want them.' },
      { type: 'links', pages: ['versions', 'changelog'] },
      { type: 'h', text: 'The library packages' },
      {
        type: 'table',
        head: ['Package', 'Version', 'What it is for'],
        rows: [
          ['`@koiwu/react-hooklink`', version, 'Hooks, including `useForm` and the other form hooks.'],
          ['`@koiwu/react-hooklink-ui`', packageVersions.ui, 'Accessible form components, a data table, and charts.'],
          ['`@koiwu/react-hooklink-data`', packageVersions.data, 'An engine that opens CSV, TSV, NDJSON and JSON files of 100 MB or more in a Web Worker.'],
          ['`@koiwu/react-hooklink-ai`', packageVersions.ai, 'Streamed answers, chat, tool approvals, questions about data and form suggestions.'],
        ],
      },
      { type: 'h', text: 'The project tools' },
      {
        type: 'table',
        head: ['Package', 'Version', 'What it is for'],
        rows: [
          ['`@koiwu/hooklink-init`', toolVersions.init, 'Sets up a project and its coding agents.'],
          ['`@koiwu/hooklink-check`', toolVersions.check, 'Checks code, accessibility and bundle size.'],
          ['`@koiwu/eslint-plugin-hooklink`', toolVersions.eslint, 'The lint rules, for your editor and CI.'],
        ],
      },
      { type: 'h', text: 'Documentation in node_modules' },
      { type: 'p', text: 'Each of the four library packages includes `AGENTS.md`, a `docs/index.md` and API guides. The three project tools have a README instead. Type declarations link to the matching guides. These files add nothing to your application bundle.' },
      { type: 'p', text: 'See Getting started for the line to add to your app’s `AGENTS.md` or `CLAUDE.md`. Install only the packages your app uses.' },
      { type: 'links', pages: ['getting-started', 'versions'] },
      { type: 'h', text: 'Install for your use case' },
      { type: 'p', text: 'For hooks and custom form markup in a React 18 or 19 project, install core.' },
      { type: 'code', code: 'npm install @koiwu/react-hooklink' },
      { type: 'p', text: 'For prebuilt fields, add UI and import the forms stylesheet once in your app.' },
      { type: 'code', code: "npm install @koiwu/react-hooklink-ui" },
      { type: 'code', code: "import { Combobox } from '@koiwu/react-hooklink-ui/forms';\nimport '@koiwu/react-hooklink-ui/forms.css';" },
      { type: 'p', text: 'For tables and charts, add `@koiwu/react-hooklink-data` alongside core and UI. The chart and table guides show the imports for each. For AI features, add `@koiwu/react-hooklink-ai`.' },
      { type: 'h', text: 'Accessibility testing' },
      {
        type: 'p',
        text: 'The components are checked with axe (including colour contrast and target size) in Chromium, Firefox and WebKit, in light and dark, and with automated keyboard tests. That is not a claim of conformance: automated checks find only some problems, and the page they sit in decides the rest.',
      },
      { type: 'p', text: 'The AI pieces have automated tests, and their scrolling is tested in three browser engines.' },
      { type: 'h', text: 'Where to go next' },
      { type: 'links', pages: ['ai', 'components', 'data-table', 'charts', 'dashboard', 'data-engine', 'changelog'] },
    ],
  },
  components: {
    title: 'Form components',
    category: 'UI package',
    package: 'ui',
    does: '24 accessible inputs for forms',
    description:
      'Accessible React form components for the Hooklink form hooks: text, number, date, select, combobox, switch, slider, file drop and more, with one stylesheet.',
    lead: 'Plain HTML elements, one stylesheet you can override, and no dependencies besides React and the hooks package.',
    blocks: [
      {
        type: 'list',
        items: [
          'The right elements. Labels are `<label>`, groups are `<fieldset>`, a switch is an `<input role="switch">`, and a multi-state switch is a set of radio buttons. Names, descriptions and errors are tied to the control by `id`.',
          'Styled by a stylesheet you can change. Every part has a `data-hl-part` attribute, every state a `data-*` attribute, and every colour and size is a CSS variable. The stylesheet is in `@layer hooklink` with zero specificity, so your own CSS wins without `!important`.',
          'Works with or without a form. Pass `form` and `name` and the component reads, writes and validates that field. Leave them out and it is an ordinary controlled or uncontrolled input.',
          'Safe to render on the server. Nothing touches `window` during render, and no component sets an inline `style`, so a strict Content-Security-Policy is fine.',
        ],
      },
      { type: 'h', text: 'A sign-up form' },
      {
        type: 'code',
        code: `import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function SignUp() {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: (values) => console.log(values),
  });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" required />
      <SubmitButton form={form}>Sign up</SubmitButton>
    </form>
  );
}`,
      },
      {
        type: 'p',
        text: '`name` is checked against your form\'s values by TypeScript: `name="emial"` is a compile error, and nested paths such as `"address.street"` and `"items.0.sku"` work.',
      },
      { type: 'h', text: 'What is in the box' },
      {
        type: 'table',
        head: ['Kind', 'Components'],
        rows: [
          ['Text and numbers', '`TextField`, `PasswordField`, `TextArea`, `SearchField`, `NumberField`, `CurrencyField`, `DateField`'],
          ['Choices', '`Select`, `Combobox`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `StateSwitch` (2 to 7 states), `Slider`'],
          ['Files', '`FileDrop`, with a button beside the drop area'],
          ['Form chrome', '`SubmitButton`, `ErrorSummary`, `Field`'],
          ['Display and navigation', '`Steps`, `ProgressBar`, `Pagination`, `Skeleton`, `Tooltip`'],
        ],
      },
      { type: 'p', text: '`CurrencyField` holds the amount as a decimal string, never a floating-point number, and `DateField` holds the browser\'s own date text, not a `Date`, so a date is never shifted by a time zone.' },
      { type: 'h', text: 'Accessibility' },
      {
        type: 'p',
        text: 'Built toward WCAG 2.2 AA and tested with axe in three browser engines, in light and dark. Right-to-left pages, forced colours and reduced motion are handled in the stylesheet. One known difference is left as the browser has it: in a right-to-left page, Chromium and Firefox turn the Left and Right arrow keys round on a `Slider` and WebKit does not.',
      },
    ],
  },

  'data-table': {
    title: 'Data table',
    category: 'UI package',
    package: 'ui',
    does: 'a React table for large files',
    description:
      'DataTable shows CSV, JSON and NDJSON files in React, with sorting, filtering, search, pinned columns, editing with undo and export, all in a worker.',
    lead: 'Explore large files in a React table. Sort, filter, search and edit rows in a Web Worker, then export the result without changing the original file.',
    blocks: [
      {
        type: 'code',
        code: `import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function Orders({ files }: { files: File[] }) {
  const data = useDataSource(files);
  return <DataTable data={data} label="Orders" />;
}`,
      },
      { type: 'p', text: 'It is a plain `<table>` with `aria-rowcount` and `aria-rowindex`, so the whole file is described to a screen reader even though only a page of it is drawn. Pass `editable` and it becomes a grid with one tab stop and the arrow keys.' },
      { type: 'h', text: 'What it does' },
      {
        type: 'list',
        items: [
          'Pages, or scrolling through every row. The scroll bar is scaled above about 250,000 rows so it stays inside what browsers allow.',
          'Sorts by several columns, filters by column in the way its type allows, and searches.',
          'Shows, hides, resizes and pins columns.',
          'Chooses rows: a page, or everything a filter matches, kept as "all except these".',
          'Edits cells with checks for the column\'s type and your own rules, with undo and redo. The file is never changed.',
          'Copies and exports the rows a question matches.',
          'Has states for no file, reading, no rows, no matches, records left out and errors. Changes are announced once, after they settle.',
        ],
      },
      { type: 'h', text: 'Filters outside the table' },
      { type: 'p', text: '`DataFilters` shows the same filters somewhere else on the page. Give it and the table the same `useDataViewState` and they share one question.' },
      { type: 'p', text: 'It needs `@koiwu/react-hooklink-data`, as a separate import, so a site that only uses forms does not carry the table.' },
    ],
  },

  charts: {
    title: 'Charts',
    category: 'UI package',
    package: 'ui',
    does: 'accessible charts for big data',
    description:
      'Bar, donut, line, area, histogram, scatter and candlestick charts for React, drawn in SVG from reduced data, linked to a table, each with a table view.',
    lead: 'Eight charts, a stat card, and a shared view that links them to the table. Drawn as SVG from numbers the worker has already reduced, so a chart of a 100 MB file is as light as a chart of a small one.',
    blocks: [
      {
        type: 'code',
        code: `import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { BarChart, Histogram, LineChart, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';

export function Sales({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 }, day: 'date' } });
  const state = useDataViewState({ pageSize: 25 });
  return (
    <>
      <StatCard data={data} state={state} column="amount" title="Revenue" />
      <BarChart data={data} state={state} label="Revenue by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />
      <LineChart data={data} state={state} label="Revenue by day" x="day" y="amount" />
      <Histogram data={data} state={state} label="Order sizes" column="amount" />
      <DataTable data={data} state={state} label="Orders" />
    </>
  );
}`,
      },
      {
        type: 'table',
        head: ['Chart', 'For', 'Choosing filters by'],
        rows: [
          ['`BarChart`', 'one bar per value of a column: a count, sum, mean, minimum or maximum; grouped or stacked', 'the value'],
          ['`DonutChart`', 'shares of a whole; the smallest are put together as "Other"', 'the value'],
          ['`LineChart`, `AreaChart`', 'one to eight series over a date, time or number', 'a range of x'],
          ['`Histogram`', 'how many rows fall in each bin', 'a bin, or a range of values'],
          ['`ScatterChart`', 'one dot per row, up to a limit', 'a range of x'],
          ['`CandlestickChart`', 'open, high, low, close and volume per minute, hour, day, week, month or year, in a time zone you name', 'a range of time'],
          ['`Sparkline`, `StatCard`', 'a small trend; one summary value', 'display only'],
        ],
      },
      { type: 'h', text: 'Linked views' },
      { type: 'p', text: 'Give charts and the table the same `useDataViewState`. Choosing something in a chart adds a filter to that state, and every other chart and the table follow. A chart applies every filter except the ones on the column it lets you choose, so a bar chart filtered to one city still shows all the cities and you can change your mind.' },
      { type: 'h', text: 'Big data is reduced without losing the extremes' },
      { type: 'p', text: 'A line over a million rows is cut into slices along x. Each keeps its first and last point and its lowest and highest value, so a spike is never averaged away, and a slice with no value is a gap, not a zero. A scatter past its limit shows an even sample that keeps the extremes of both axes, and says how many points it shows.' },
      { type: 'h', text: 'Accessible by default' },
      {
        type: 'list',
        items: [
          'Every chart has "View as table", a real `<table>` with the same numbers.',
          'Points can be reached with the arrow keys, Home, End and Page Up and Down, and are read aloud.',
          'A range is chosen by clicking its two ends, or by typing them in the "From" and "To" fields under the chart.',
          'The eight series colours, `--hl-chart-1` to `--hl-chart-8`, are checked for colour-blind readers on light and dark surfaces. Marks also differ in outline and a legend names every series, so colour is never the only cue.',
        ],
      },
      { type: 'p', text: 'What the charts do not do: no second value axis (draw two charts), no zoom by drag (choose a range instead), no animation, no live data feed, and no more than eight series in one chart.' },
    ],
  },

  dashboard: {
    title: 'Dashboard',
    category: 'Live demo',
    package: 'ui',
    does: 'linked charts and a filterable table',
    description:
      'A live dashboard from the Hooklink UI and data packages: stat cards, charts and a table linked together, on a built-in sample or on your own CSV file.',
    lead: 'Stat cards, charts and a table that narrow together, on a sample you can grow to 500,000 rows or on a file of your own.',
    blocks: [
      { type: 'h', text: 'How it is put together' },
      {
        type: 'list',
        items: [
          'One `useDataSource` opens the file in a Web Worker. Nothing is uploaded, and the page stays responsive while it is read.',
          'One `useDataViewState` holds the sort, filters, search and page. It is passed to every chart and to the table, so a click on a bar becomes a filter that every other part reads.',
          'The worker sends totals, bins and a window of rows to React. A larger file can still take longer to scan or sort, even when the screen shows the same number of rows.',
          'The live demo looks for suitable columns in your file. The example below expects `city`, `amount` and `date`. Change those keys and the decimal scale to match your CSV.',
        ],
      },
      { type: 'h', text: 'Using it in your own app' },
      {
        type: 'code',
        code: `import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';

export function Report({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 }, date: 'date' } });
  const state = useDataViewState();
  return (
    <>
      <BarChart data={data} state={state} label="Amount by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />
      <DataTable data={data} state={state} label="Orders" />
    </>
  );
}`,
      },
    ],
  },

  'data-engine': {
    title: 'Data engine',
    category: 'Data package',
    package: 'data',
    does: 'open 100 MB files in the browser',
    description:
      'Read CSV, TSV, NDJSON and JSON files in the browser with a Web Worker. Explore local sorting, filtering, aggregation, editing and export with React hooks.',
    lead: 'It reads a file in pieces in a Web Worker, and React hooks give you one page of rows at a time. It sits under the table and charts, and is useful without them.',
    blocks: [
      {
        type: 'list',
        items: [
          'The default `memoryBudget` is 256 MB for indexes, columns and edits. This budget applies to working memory, so it is different from the file size. If a query raises `MemoryBudgetError`, request fewer columns or simplify the query.',
          'Big files stay on disk. The worker keeps only where each record starts, decodes the rows you ask for, and builds a typed column only when a sort, filter or sum needs one.',
          'Use `number` for floating-point measurements. A `decimal` column sorts, filters and sums exactly, up to 38 digits, so `9007199254740993.0001` stays `9007199254740993.0001`.',
          'Your file is never changed. Edits are an overlay with undo and redo, and export writes a new file, streamed.',
          'Check the issues in `data.snapshot` before trusting a result. A file can open successfully even when malformed records were skipped.',
          'No dependencies. React is an optional peer (18 or 19); the engine does not use it.',
        ],
      },
      { type: 'h', text: 'A file in a table' },
      {
        type: 'code',
        code: `import { useState } from 'react';
import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export function FileTable() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files);
  const state = useDataViewState({ pageSize: 50 });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });
  const { status, progress } = data.snapshot;

  return (
    <>
      <input type="file" multiple aria-label="Choose files" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
      {status === 'opening' && <p role="status">Reading {Math.round(progress * 100)}%</p>}
      <table>
        <caption>First 50 rows</caption>
        <thead><tr>{view.columns.map(key => <th key={key} scope="col">{key}</th>)}</tr></thead>
        <tbody>{view.rows.map(row => <tr key={row.id}>
          {row.cells.map((value, i) => <td key={view.columns[i]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </>
  );
}`,
      },
      { type: 'h', text: 'Files and column types' },
      { type: 'p', text: 'CSV with quotes and embedded newlines, TSV, NDJSON and JSON arrays of objects. Several files can be separate sources or joined. Columns can be `text`, `number`, `integer`, `decimal`, `boolean` or `date`; a date alone is never shifted by a time zone. Records that cannot be read are left out and counted.' },
      { type: 'h', text: 'Measured speed' },
      { type: 'p', text: 'On one laptop (Apple M4), in headless Chromium, Firefox and WebKit, for a 100 MB CSV of 872,000 rows with twelve columns. The slowest of the three is shown.' },
      {
        type: 'table',
        head: ['What', 'Time'],
        rows: [
          ['First rows on screen', '24 ms'],
          ['Whole file indexed', '0.3 s'],
          ['Change page', '1 ms'],
          ['Sort 872,000 rows by a number', '0.8 s'],
          ['Sort by a text column, locale order', '2.2 s'],
          ['Filter by a range', '13 ms'],
          ['Exact sum of a decimal column', '1.0 s'],
          ['Cancel a running request', '13 ms'],
          ['10,000 edits in one call', '88 ms'],
        ],
      },
      { type: 'p', text: 'Not measured yet: real desktop Safari (WebKit here is Playwright\'s build), phones, and slower laptops. Do not read these numbers as a promise for those.' },
      { type: 'h', text: 'Entry points' },
      {
        type: 'table',
        head: ['Import', 'What it holds'],
        rows: [
          ['`@koiwu/react-hooklink-data`', '`createDataSource`, which starts the worker, plus the types and errors. About 2.8 KB gzipped.'],
          ['`@koiwu/react-hooklink-data/react`', 'The hooks: `useDataSource`, `useDataView`, `useDataSummary`, `useDataHistory` and `useDataViewState`.'],
          ['`@koiwu/react-hooklink-data/engine`', 'The same engine in the calling thread, for tests, Node scripts and small data.'],
        ],
      },
    ],
  },

  changelog: {
    title: 'Changelog',
    category: 'Release',
    does: 'every release since the first',
    description:
      'The release history of Hooklink, from the first hooks to the setup and checking tools in 1.6: what each version added, changed and fixed.',
    lead: 'Every release of the core package since the first, newest first, with the packages that joined it in 1.2.',
    blocks: [],
  },
};
