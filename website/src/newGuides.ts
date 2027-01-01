import tableBytes from '../.generated/table-bytes.json';
import { version } from './library';
import type { Guide } from './guides';

const debounce = `import { useState } from 'react';
import { useDebounce } from '@koiwu/react-hooklink';

const cities = ['Accra', 'Boston', 'Cairo', 'Denver', 'Lagos', 'Lima'];

export function CitySearch() {
  const [text, setText] = useState('');
  const query = useDebounce(text, 300);
  const found = cities.filter((city) => city.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <label>
        Search cities
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <ul>
        {found.map((city) => (
          <li key={city}>{city}</li>
        ))}
      </ul>
    </>
  );
}`;

const zodForm = `import { useForm } from '@koiwu/react-hooklink';
import { z } from 'zod';

const schema = z.object({
  email: z.email('Enter an email address'),
  name: z.string().min(2, 'Use at least 2 characters'),
});

export function SignUp() {
  const form = useForm({
    initialValues: { email: '', name: '' },
    schema,
    onSubmit: (values) => console.log(values),
  });

  return (
    <form {...form.formProps}>
      <label>
        Name
        <input {...form.field('name')} />
      </label>
      <p {...form.errorProps('name')}>{form.errors.name}</p>
      <label>
        Email
        <input type="email" {...form.field('email')} />
      </label>
      <p {...form.errorProps('email')}>{form.errors.email}</p>
      <button type="submit">Sign up</button>
    </form>
  );
}`;

/** The line that points a coding agent at the docs inside the packages. Those ship from 1.3. */
const [major = 0, minor = 0] = version.split('.').map(Number);
export const agentLine = major > 1 || minor >= 3
  ? 'This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).'
  : '';

export type NewGuideName = 'privacy' | 'debounce-search-input' | 'validate-form-zod' | 'open-large-csv' | 'inspector' | 'contribute' | 'vs-react-hook-form' | 'vs-tanstack-table' | 'agent-evals';

export const newGuides: Record<NewGuideName, Guide> = {
  'agent-evals': {
    title: 'Hooklink 1.7 eval results', category: 'Evals', does: 'Claude Code results',
    description: 'Explore download size, lines of code, cost, time and accuracy for a Hooklink app. Compare Claude Code on 18 smaller tasks with other React libraries.',
    lead: 'Claude Code built an app that passed all 45 checks. In a separate test of 18 React tasks, Hooklink with the docs server and the other libraries both passed all 54 attempts. Hooklink with the server cost 27% less per pass.',
    blocks: [
      { type: 'h', text: 'Which libraries did we compare?' },
      { type: 'p', text: 'For the separate 18-task comparison, Claude could choose from these installed packages.' },
      { type: 'table', head: ['Job', 'Packages available'], rows: [
        ['Hooks', 'usehooks-ts 3.1.1'],
        ['Forms', 'react-hook-form 7.94.0, @hookform/resolvers 7.1.1, zod 4.6.7'],
        ['UI components', 'radix-ui 1.10.1'],
        ['Tables and CSV', '@tanstack/react-table 9.3.8, papaparse 5.7.2, decimal.js 10.6.0'],
        ['Charts', 'recharts 3.11.3'],
        ['File uploads', 'react-dropzone 20.2.3'],
      ] },
      { type: 'p', text: 'Both sides used React. The comparison also included @types/papaparse 5.5.3 for TypeScript.' },
      { type: 'h', text: 'What did the comparison find?' },
      { type: 'table', head: ['Setup', 'Passed', 'Cost per pass', 'Median time', 'Lines written'], rows: [
        ['Hooklink 1.7', '52/54', '$0.141', '23.8s', '31'],
        ['Hooklink with docs server', '54/54', '$0.130', '22.9s', '31'],
        ['Other libraries', '54/54', '$0.176', '25.3s', '78'],
      ] },
      { type: 'p', text: 'Compared with the other libraries, estimated cost per pass fell 27% with the docs server (95% range 17–35%) and 20% without it (3–33%).' },
      { type: 'p', text: 'For the 34 attempts where we kept passing code from all three setups, Claude wrote about 60% fewer lines with Hooklink. With the docs server, source code averaged 1.12 kB per task versus 2.75 kB with the other libraries. The app bundle above was measured separately.'},
      { type: 'p', text: 'Both failures without the docs server came from the same formatting issue. The task required keeping 5.5 as typed, but the field displayed 5.50.' },
      { type: 'h', text: 'How we checked the results' },
      { type: 'p', text: 'All three setups got the same 18 prompts, taken from Hooklink’s public development exercises with library names removed, three times each. Before the paid runs, a correct answer for every task passed on both the Hooklink and the other-library checks.' },
      { type: 'p', text: 'During the runs we found checks that failed working answers built with other libraries: background workers, menu timing, a custom dropdown and a chart that sizes itself. We fixed them, reran four tasks on every setup and re-graded the saved apps.' },
      { type: 'p', text: 'One of those reruns also replaced a real TypeScript failure in each Hooklink setup. Counting the first attempts instead, Hooklink passed 51 of 54 and 53 of 54 with the docs server.' },
      { type: 'p', text: 'We tested one model (Claude Sonnet 5.6) on public tasks using a preview that predates the latest search and API reference changes.' },
      { type: 'h', text: 'How we measured the app' },
      { type: 'p', text: 'We measured one Claude Code build with the Hooklink preview. We have no equivalent app build with the other libraries. Bundle size includes all gzipped JavaScript and CSS. We counted nonblank TypeScript, TSX and CSS lines. Time covers the agent’s work, and accuracy counts automated checks passed.' },
      { type: 'h', text: '1.6 vs 1.7' },
      { type: 'p', text: 'In a separate, completed comparison, cost per pass fell 15.3%. Both versions passed all 54 attempts. There was no clear change in speed.' },
      { type: 'p', text: 'On December 30, 2026, Claude Code (Sonnet 5.6) tried each of 18 public React tasks three times per version. Both setups pointed to the installed docs. Each pass required correct imports, strict TypeScript and working behavior. These runs predate the latest 1.7 optimizations and include no held-out tasks.' },
      { type: 'p', text: 'Cost is estimated at API rates. The average fell from $0.143 to $0.121 per pass. The 95% confidence interval for savings was 6.8% to 22.8%. Average time went from 22.80 to 22.53 seconds. A separate run with the docs server (MCP) passed 54 of 54 at $0.122 per pass, with no clear extra savings.' },
      { type: 'p', text: '[Earlier 1.3 results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md) · [Test harness](https://github.com/wuuster/koiwu/tree/master/evals)' },
    ],
  },
  'debounce-search-input': {
    title: 'Debounce a search input in React', category: 'How to', does: 'useDebounce example',
    description: 'Debounce a search input in React and TypeScript: show each keystroke at once, filter after typing stops, with no timer or effect to write yourself.',
    lead: 'Keep the input immediate and delay only the work that follows it.',
    blocks: [
      { type: 'example', name: 'CitySearch', code: debounce },
      { type: 'p', text: 'Type `de` quickly. The input shows both letters immediately. After 300 ms without another keystroke, the list narrows to Denver. Keep `text` on the input and use the delayed `query` only for filtering.' },
      { type: 'p', text: 'For a remote search, debounce the query and cancel the previous fetch when it changes. Debouncing alone cannot prevent a slower response from replacing newer results. Use `useValidation` for a field check such as username availability.' },
      { type: 'links', pages: ['recipes', 'compare'] },
    ],
  },
  'validate-form-zod': {
    title: 'Validate a React form with Zod', category: 'How to', does: 'useForm and a schema',
    description: 'Validate a React form with a Zod schema in TypeScript: typed field names, accessible error messages and focus on the first invalid field, with useForm.',
    lead: 'Pass a Zod 4 schema directly to `useForm`. The same schema checks each field and determines the values your submit handler receives.',
    blocks: [
      { type: 'command', code: 'npm install @koiwu/react-hooklink zod' },
      { type: 'code', code: zodForm },
      { type: 'p', text: 'Submit with a one-letter name and an empty email. Correct the name and submit again. Focus should move to the email field. The successful example logs the values locally. Replace that callback with your save request and validate again on the server.' },
      { type: 'p', text: 'Spread `form.formProps` on the form. `form.field` ties each input to its message with `aria-describedby`, and a submit that fails focuses the first invalid field. `onSubmit` receives the schema output type.' },
      { type: 'links', pages: ['vs-react-hook-form', 'recipes'] },
    ],
  },
  'open-large-csv': {
    title: 'Open a large CSV in the browser', category: 'How to', does: 'preview a file locally',
    description: 'Pick a CSV, read the first ten rows in React and learn how to sort, filter and sum decimal columns in a Web Worker.',
    lead: 'Preview the first ten rows while a Web Worker reads the file. The browser keeps the file on this device and React only needs the rows on screen.',
    blocks: [
      { type: 'command', code: 'npm install @koiwu/react-hooklink-data' },
      { type: 'h', text: 'Start with a preview' },
      { type: 'p', text: 'Save this component as `CsvPreview.tsx` and render `<CsvPreview />`. Pick a CSV with a header row. A five-column file should show five values per line, even if the file has a million rows.' },
      { type: 'code', code: `import { useState } from 'react';
import { useDataSource, useDataView } from '@koiwu/react-hooklink-data/react';

export function CsvPreview() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files);
  const view = useDataView(data, {}, { offset: 0, limit: 10 });
  return <>
    <label>CSV file <input type="file" accept=".csv"
      onChange={e => setFiles(Array.from(e.target.files ?? []))} /></label>
    <p role="status">{data.snapshot.status} · {view.total} rows</p>
    {data.snapshot.error && <p role="alert">{data.snapshot.error.message}</p>}
    <p>{view.columns.join(' · ')}</p>
    <ol>{view.rows.map(row => <li key={row.id}>{row.cells.join(' · ')}</li>)}</ol>
  </>;
}` },
      { type: 'h', text: 'Sort prices as numbers' },
      { type: 'p', text: 'Columns start as text. That keeps `00123` intact but puts `10` before `2`. For a CSV with an `amount` column in dollars and cents, replace the two hook calls with these.' },
      { type: 'code', code: `const data = useDataSource(files, {
  columns: { amount: { type: 'decimal', scale: 2 } },
});
const view = useDataView(data, {
  sort: [{ column: 'amount', direction: 'desc' }],
}, { offset: 0, limit: 10 });` },
      { type: 'p', text: 'The worker sorts the entire result before returning ten rows. Add filters to the same query to narrow the result. Give that query to `useDataSummary` to total all matching amounts, including rows outside the preview.' },
      { type: 'p', text: 'Decimal sums are exact up to 38 digits. Choose the scale from the file format. Without it, the engine infers 2 to 20 places from early rows. Later values with too many places count as invalid and drop out of the sum. Check the invalid and missing counts before reporting a total.' },
      { type: 'h', text: 'Working with 100 MB or more' },
      { type: 'p', text: 'File size alone cannot predict memory use. Start with a small window and test on the slowest device you support. Benchmarks times a generated CSV. Use Data engine to try your own file, or Data table for ready-made filters and paging.' },
      { type: 'links', pages: ['useDataView', 'useDataSummary', 'data-engine', 'data-table', 'benchmarks'] },
    ],
  },
  'vs-react-hook-form': {
    title: 'Hooklink forms or React Hook Form?', category: 'Comparison', does: 'choose a form library',
    description: 'Compare field bindings, validation, error messages, field arrays and focus in Hooklink and React Hook Form, with the same email form in both.',
    lead: 'Start with Hooklink for a new form that needs schema validation, linked errors and focus management. React Hook Form is a good fit when you already have registered inputs or components built around Controller.',
    blocks: [
      { type: 'h', text: 'What you wire up' },
      { type: 'table', comparison: true, head: ['Feature', 'Hooklink useForm', 'React Hook Form v7'], rows: [
        ['Native inputs', '`form.field` supplies controlled input props.', '`register` connects an uncontrolled input by default.'],
        ['Custom controls', 'Use field bindings or pass the form and field name to Hooklink UI.', 'Use `Controller` or `useController` for controlled components.'],
        ['Schema validation', 'Pass a Standard Schema such as Zod directly.', 'Use a resolver such as `zodResolver`.'],
        ['Error messages', '`errorProps` links the message to its field.', 'Render `formState.errors` and supply the matching IDs and ARIA attributes.'],
        ['Invalid submit', 'Focus moves to the first invalid field.', 'Registered fields with refs support automatic focus.'],
        ['Repeated fields', '`useFieldArray` keeps stable keys as rows move.', '`useFieldArray` gives each entry an ID for its React key.'],
        ['Subscriptions', '`useField` and `useFormState` isolate field and status updates.', '`useWatch` and `useFormState` subscribe to selected changes.'],
      ] },
      { type: 'h', text: 'The same email field in both' },
      { type: 'p', text: 'Submit each form empty and check where focus lands. Both examples use a required field so you can compare the wiring without installing a schema library.' },
      { type: 'h', text: 'Hooklink' },
      { type: 'code', code: `import { useForm } from '@koiwu/react-hooklink';

export function Signup({ save }: { save: (email: string) => void }) {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: value => String(value).trim() ? undefined : 'Enter an email' } },
    onSubmit: values => save(values.email),
  });
  return <form {...form.formProps}>
    <label>Email <input type="email" {...form.field('email')} /></label>
    <p {...form.errorProps('email')}>{form.errors.email}</p>
    <button>Join</button>
  </form>;
}` },
      { type: 'h', text: 'React Hook Form' },
      { type: 'code', code: `import { useForm } from 'react-hook-form';

export function Signup({ save }: { save: (email: string) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<{ email: string }>();
  return <form noValidate onSubmit={handleSubmit(values => save(values.email))}>
    <label>Email <input type="email" {...register('email', {
      validate: value => !!value.trim() || 'Enter an email',
    })} aria-invalid={!!errors.email} aria-describedby="email-error" /></label>
    <p id="email-error" role="alert">{errors.email?.message}</p>
    <button>Join</button>
  </form>;
}` },
      { type: 'h', text: 'Where each pays off' },
      { type: 'p', text: 'Hooklink saves repeated work on a long form with a schema and an error under every input. The tradeoff is adopting its field bindings. Keep [React Hook Form](https://react-hook-form.com/docs/useform) when your design system already handles errors and focus through its adapters.' },
      { type: 'p', text: 'For a migration, try one complete form first. Test a failed submit, a server error and a reset before moving shared fields. The Zod guide shows how to check the email format as well.' },
      { type: 'links', pages: ['validate-form-zod', 'components', 'compare'] },
    ],
  },
  'vs-tanstack-table': {
    title: 'Hooklink DataTable or TanStack Table?', category: 'Comparison', does: 'choose a table for React',
    description: 'Compare Hooklink DataTable with TanStack Table v9 for local CSV files, editing, virtualization, accessibility and server-side data.',
    lead: 'Choose Hooklink to turn a local file into a searchable, editable React table. TanStack Table v9 gives you the logic and state to build your own table, down to the markup of each cell.',
    blocks: [
      { type: 'h', text: 'What comes with the table' },
      { type: 'table', comparison: true, head: ['Feature', 'Hooklink DataTable', 'TanStack Table v9'], rows: [
        ['First render', 'A native table with editable CSS.', 'You supply elements, controls and styles.'],
        ['Sort and filter', 'Multi-column sort, search and filters suited to the column type.', 'Sorting, global and column filters, faceting.'],
        ['Large results', 'Page through rows or scroll a window of visible rows.', 'Pagination built in. Pair with TanStack Virtual for windowing.'],
        ['Columns', 'Show, hide, resize and pin.', 'Visibility, ordering, sizing and pinning.'],
        ['Selection', 'Select a page or every match, with exceptions.', 'Row selection and pinning, plus cell selection.'],
        ['Editing and export', 'Typed edits, undo, redo and export to a new file.', 'Build editing and export around your data store.'],
        ['Grouped rows', 'Use data hooks for summaries alongside the table.', 'Group, aggregate and expand rows inside the table.'],
        ['Processing', 'A Web Worker reads local files. Supply a custom data source for remote results.', 'Client row models or manual sorting, filtering and pagination.'],
        ['Platforms', 'React 18 and 19 on the web. No React Native table.', 'Framework-independent core with adapters including React, Vue and Solid.'],
      ] },
      { type: 'h', text: 'When Hooklink saves work' },
      { type: 'p', text: 'An analyst opens a 100 MB orders file, filters by city and corrects a price. Hooklink keeps the original intact. The worker sorts and filters the file, while React draws a window of rows. Export writes a separate file with the edits.' },
      { type: 'p', text: 'For money, declare `amount` as `{ type: "decimal", scale: 2 }`. The engine compares decimal values and sums up to 38 digits exactly. Keep the result as text. A `number` column uses floating point.' },
      { type: 'p', text: 'Hooklink supplies `aria-rowcount` and `aria-rowindex` for rows outside the visible window. With `editable`, the table becomes a grid with one tab stop and arrow navigation. With a headless table you design and test that keyboard behavior yourself.' },
      { type: 'h', text: 'When to keep TanStack' },
      { type: 'p', text: 'Keep [TanStack Table](https://tanstack.com/table/latest/docs/overview) when you need expandable groups, a custom layout or shared logic across frameworks. If your server already pages and sorts, its `manualPagination`, `manualSorting` and `manualFiltering` options let you keep that contract.' },
      { type: 'p', text: 'Hooklink can also read remote results. Pass a `create` function to `useDataSource` that returns your own `DataSource`. You implement the query and row window against your API. For an existing server-backed grid, weigh that work before switching.' },
      { type: 'h', text: 'The same orders in React' },
      { type: 'p', text: 'Take two columns, `city` and `amount`. This TanStack v9 component starts with parsed rows. You decide where to put the headers, buttons and cells.' },
      { type: 'code', code: `import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';

type Order = { city: string; amount: string };
const features = tableFeatures({});
const column = createColumnHelper<typeof features, Order>();
const columns = column.columns([
  column.accessor('city', { header: 'City' }),
  column.accessor('amount', { header: 'Amount' }),
]);

export function Orders({ data }: { data: Order[] }) {
  const table = useTable({ features, columns, data });
  return <table aria-label="Orders">
    <thead><tr><th scope="col">City</th><th scope="col">Amount</th></tr></thead>
    <tbody>{table.getRowModel().rows.map(row =>
      <tr key={row.id}>{row.getAllCells().map(cell =>
        <td key={cell.id}><table.FlexRender cell={cell} /></td>
      )}</tr>
    )}</tbody>
  </table>;
}` },
      { type: 'p', text: 'With Hooklink, pass the original CSV files instead. The header row supplies the columns. Keep file selection in the parent and let the table handle sorting, filters and edits.' },
      { type: 'command', code: 'npm install @koiwu/react-hooklink @koiwu/react-hooklink-ui @koiwu/react-hooklink-data' },
      { type: 'code', code: `import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function Orders({ files }: { files: File[] }) {
  const data = useDataSource(files, {
    columns: { amount: { type: 'decimal', scale: 2 } },
  });
  return <DataTable data={data} label="Orders" editable />;
}` },
      { type: 'h', text: 'What to measure' },
      { type: 'p', text: `The Hooklink table example costs ${tableBytes.toLocaleString('en-US')} bytes in this site’s production test build, including the worker and both stylesheets. Each file is gzipped separately at level 9, with React excluded. A headless library alone covers a different set of features.` },
      { type: 'p', text: 'Compare the production builds of the screens you would ship. Include the worker and styles for Hooklink, and your parser, controls and virtualization for TanStack. Time opening and sorting the same file separately from download size.' },
      { type: 'links', pages: ['data-table', 'open-large-csv', 'benchmarks'] },
    ],
  },
  inspector: {
    title: 'Inspect hook values in development', category: 'Experimental', does: 'watch state in the console',
    description: 'Enable the Hooklink inspector before React renders, follow a labeled hook in the browser console and clear the recorded values.',
    lead: 'If two menus share a page, which one just changed? Give each hook a label and watch its value in the browser console. The inspector is an opt-in API with no separate panel.',
    blocks: [
      { type: 'h', text: 'Watch a menu open and close' },
      { type: 'p', text: 'In a Vite app, try this in `main.tsx` with a root element named `root`. Enable reporting before the first render. Open the browser console and click Menu twice.' },
      { type: 'code', code: `import { createRoot } from 'react-dom/client';
import { inspector, useBoolean } from '@koiwu/react-hooklink';

function Menu() {
  const open = useBoolean(false, { label: 'account menu' });
  return <>
    <button aria-expanded={open.value} onClick={open.toggle}>Menu</button>
    {open.value && <p>Account settings</p>}
  </>;
}

if (import.meta.env.DEV) {
  inspector.enable();
  const unsubscribe = inspector.subscribe(() => {
    console.table(inspector.entries().filter(entry => entry.label === 'account menu'));
  });
  import.meta.hot?.dispose(() => {
    unsubscribe();
    inspector.disable();
  });
}

createRoot(document.getElementById('root')!).render(<Menu />);` },
      { type: 'h', text: 'Read the result' },
      { type: 'p', text: 'Look for `useBoolean` with the label `account menu`. Its value goes from `false` to `true` and back. The ID stays the same until the hook remounts. Entries appear after React runs effects, so a read immediately after `render` can be empty.' },
      { type: 'table', comparison: true, head: ['InspectEntry', 'Type', 'Meaning'], rows: [
        ['id', 'number', 'Identifies this instance of a hook.'],
        ['hook', 'string', 'The hook or factory name.'],
        ['label', 'string | undefined', 'Your label, a key or a name when available.'],
        ['value', 'unknown', 'A snapshot copy. Editing it cannot update the hook.'],
      ] },
      { type: 'h', text: 'Which hooks report' },
      { type: 'list', items: [
        '**State** — `useBoolean`, `useArray`, `useObjectState`, `useResettableState`, `useDerivedState`, `useStateRef`, `useStateMachine` and `useGlobalState`.',
        '**Requests and forms** — `useAsync`, `useAsyncReducer` and `useForm`.',
        '**Stored values** — `useLocalStorage`, `useSessionStorage`, `usePersistedState`, `useCookie` and `useURLState`.',
        '**Factories** — `createReducerHook`, `createStrictContext` and `createSelectableContext`.',
      ] },
      { type: 'h', text: 'Stop collecting values' },
      { type: 'p', text: 'Call the function returned by `subscribe` to stop listening. Call `inspector.disable()` to stop reporting and clear all entries. The example does both on hot replacement. Reload after removing the debugging code.' },
      { type: 'p', text: 'Filtering console output still leaves other values in the inspector, including cookies and saved form data. Use test data and keep snapshots out of shared logs. Since 1.5, `enable()` does nothing when `NODE_ENV` is `production`. This experimental API can change in any release.' },
    ],
  },
  privacy: {
    title: 'Privacy policy', category: 'About', does: 'what is collected and why',
    description: 'What the Hooklink website, the docs assistant, the docs server at hooklink.org, the Claude Code plugin and the npm packages collect, and who receives it.',
    lead: 'Hooklink collects very little. There are no accounts and no ads, and nothing you send is sold.',
    blocks: [
      { type: 'p', text: 'This policy covers the Hooklink packages, this website and its docs assistant, the docs server at `hooklink.org/mcp` and the Hooklink plugin for Claude Code. Koiwu Beyan runs all of them. Last changed January 1, 2027.' },
      { type: 'h', text: 'The npm packages' },
      { type: 'p', text: 'They collect nothing and send nothing to us. Files you open with the data engine stay in the browser. The MCP server you run on your own computer makes no network requests.' },
      { type: 'h', text: 'The docs server and the Claude Code plugin' },
      { type: 'p', text: 'The plugin connects your coding agent to `hooklink.org/mcp`. You can also connect other tools to that address.' },
      { type: 'table', head: ['What the server gets', 'What happens to it'], rows: [
        ['Search words and page names', 'Used to find the answer, then dropped. Not saved.'],
        ['Code your agent sends to `check_snippet`', 'Checked in memory, then dropped. Not saved.'],
        ['Package versions in the address', 'Used to choose which docs to answer from. Not logged, unless the web server itself has a fault.'],
        ['Your IP address', 'Used for a moment to limit how fast one address can ask. Requests aren’t logged, whether they work or are refused. If the web server itself has a fault, such as a full disk, its error log can record the IP address and the address asked for.'],
        ['The name of your coding agent and the tool it used, such as Claude Code and `get_page`', 'Added to a daily total, so we can see which agents use the docs. What it asked, your code and your IP address are not saved with it.'],
        ['A visit to any `hooklink.org` address except `/mcp`, `/ask` and `/ask/feedback`', 'Sent on to this website. The server’s log records the visit: its IP address, time, address and browser.'],
      ] },
      { type: 'p', text: 'These logs are deleted automatically within 12 months.' },
      { type: 'p', text: 'The server needs no account, and doesn’t ask who you are. It doesn’t use what you send to train AI models. If your code must not leave your computer, use the local server instead.' },
      { type: 'links', pages: ['mcp-server', 'hosted-mcp'] },
      { type: 'h', text: 'The docs assistant' },
      { type: 'p', text: 'The Ask button on this website sends your question to `hooklink.org/ask`, where an AI model made by Anthropic answers it from these docs. Please don’t include private information.' },
      { type: 'table', head: ['What it gets', 'What happens to it'], rows: [
        ['Your question and its answer', 'Sent to Anthropic to write the answer, and saved so we can see what the docs are missing. Email addresses, long numbers and what looks like a key are taken out before it is saved, but this can miss some.'],
        ['The conversation so far', 'The last two questions and answers are sent again with a new question, so it can follow on. A random number, made for each conversation, is saved to keep its questions together.'],
        ['The page you asked from, and whether you said it helped', 'Saved with the question, along with the time, the docs pages the answer used and what it cost.'],
        ['Your IP address and browser type', 'The address is used for a moment to limit how fast one address can ask. The browser type is used to guess whether a bot asked, and only the guess is saved. Neither is saved with the question. Requests to `/ask` and `/ask/feedback` aren’t logged, whether they work or are refused. If the web server itself has a fault, such as a full disk, its error log can record the IP address.'],
      ] },
      { type: 'p', text: 'Saved questions are deleted before they are 90 days old. Backups can hold them for up to 14 more days, and are then deleted too. Anthropic [normally deletes](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) what it is sent within 30 days, with a few exceptions it lists.' },
      { type: 'h', text: 'This website' },
      { type: 'list', items: [
        '**Visits.** Google Analytics counts page views and a few actions, such as copying code, trying a demo, opening npm or GitHub, sharing a page or saying whether a page helped, and which page they were on. It sets cookies. Ad features are off. It doesn’t load if your browser sends Do Not Track or Global Privacy Control.',
        '**Our own count.** hooklink.org also counts page views and visitors, for every browser. Yours saves the date of its last visit and sends that date with the name of the page. We save only daily totals for each page. There is no ID or cookie, and we don’t save your IP address.',
        '**Your settings.** The theme and text size you choose are saved in your own browser and aren’t sent anywhere.',
        '**Code you edit.** Examples run in your browser. If you open one in StackBlitz, its code is sent to StackBlitz.',
        '**Hosting.** GitHub Pages serves this site and may log visitors’ IP addresses for security.',
      ] },
      { type: 'h', text: 'Who else receives data' },
      { type: 'table', head: ['Company', 'What it does'], rows: [
        ['[Anthropic](https://www.anthropic.com/legal/commercial-terms)', 'Writes the docs assistant’s answers, only if you ask it something.'],
        ['[Google](https://policies.google.com/privacy)', 'Counts visits to this website.'],
        ['[GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)', 'Hosts this website, the source code and the issues.'],
        ['IONOS', 'Rents us the server that runs `hooklink.org`.'],
        ['StackBlitz', 'Runs an example, only if you choose to open it there.'],
      ] },
      { type: 'p', text: 'Your coding agent is a separate product. What you type into it is covered by its maker’s own policy.' },
      { type: 'h', text: 'Your choices' },
      { type: 'list', items: [
        'Turn on Global Privacy Control or Do Not Track in your browser to stop Google Analytics here. Our own count, which has no ID, still includes the visit. Clearing this site’s data in your browser removes the saved date.',
        'Use the local MCP server to keep every lookup on your computer.',
        'Ask what we hold about you, or ask us to delete it. There are no accounts, so we can only find a question you asked the docs assistant by its words and the day you asked it.',
      ] },
      { type: 'h', text: 'Changes and questions' },
      { type: 'p', text: 'If this policy changes, this page is updated first, with a new date at the top. For questions, use the Email link under “Meet the creator” on the [home page](https://hooklink.github.io/#about).' },
    ],
  },
  contribute: {
    title: 'Contribute to Hooklink', category: 'Community', does: 'issues, fixes and ideas',
    description: 'How to report a bug, fix a docs page or suggest a hook for Hooklink, how to set up the repository, and where the project is going next.',
    lead: 'Bug reports, docs fixes and ideas are welcome.',
    blocks: [
      { type: 'list', items: [
        '[Report a bug](https://github.com/wuuster/koiwu/issues/new?template=bug.yml)',
        '[Fix or flag a docs page](https://github.com/wuuster/koiwu/issues/new?template=docs.yml)',
        '[Suggest a feature](https://github.com/wuuster/koiwu/issues/new?template=feature.yml)',
        '[Read the contributing guide](https://github.com/wuuster/koiwu/blob/master/CONTRIBUTING.md) for setup, tests and how the docs are built',
      ] },
      { type: 'h', text: 'What is next' },
      { type: 'p', text: '1.3 puts docs for coding agents inside each package. 1.5 serves them over MCP and adds a package for apps that use AI models. 1.6 adds tools that set up a project and check its code. Ideas for the AI pieces are especially welcome: open a feature request. 1.7 adds shorter API references and faster search in large files.' },
    ],
  },
};
