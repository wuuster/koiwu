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

export type NewGuideName = 'debounce-search-input' | 'validate-form-zod' | 'open-large-csv' | 'inspector' | 'contribute' | 'vs-react-hook-form' | 'vs-tanstack-table' | 'agent-evals';

export const newGuides: Record<NewGuideName, Guide> = {
  'agent-evals': {
    title: 'What the docs changed for coding agents', category: 'Evals', does: '1.3 evals',
    description: 'How Claude Code did on 24 Hooklink tasks with and without the docs inside the packages: pass rate, cost per task, and what the pointer line changed.',
    lead: 'With one pointer line in your app’s `AGENTS.md`, Claude Code finished the same tasks for 12 to 15% less per task. The bundled docs alone made no clear difference, and the pass rate did not change.',
    blocks: [
      { type: 'h', text: 'How the evals ran' },
      { type: 'p', text: 'Before 1.3 was released, Claude Code (Sonnet) worked on 24 tasks in a small React app. Each task ran 5 times in each of three arms: Baseline, with 1.2.1 and no docs for agents; Bundled, with 1.3 and its `AGENTS.md` and `docs/`; and Pointer, with 1.3 plus the line from Getting started in the app’s own `AGENTS.md`. That is 360 runs, on Dec 21, 2026, and none was left out.' },
      { type: 'p', text: 'The tasks were written before the docs. Six were held out: nobody looked at them while the docs were written, and they ran once at the end. The agent had no web access, so it could only read what was installed.' },
      { type: 'p', text: 'A run passes when strict types, hidden tests and an import check all pass. The import check makes sure the code uses the Hooklink API the task is about, so a hand-rolled answer that happens to pass the tests still fails.' },
      { type: 'h', text: 'What the numbers say' },
      { type: 'table', head: ['', 'Baseline', 'Bundled', 'Pointer'], rows: [
        ['Pass rate, 18 development tasks', '100%', '100%', '100%'],
        ['Pass rate, 6 held-out tasks', '86.7%', '83.3%', '83.3%'],
        ['Cost per task, development', '–', '−2.4% (−10.2% to +5.1%), within noise', '−12.1% (−19.3% to −4.2%)'],
        ['Cost per task, held out', '–', '−3.9% (−17.4% to +11.5%), within noise', '−15.0% (−23.4% to −5.0%)'],
        ['Runs that read a docs page, development / held out', '0% / 0%', '33% / 23%', '47% / 60%'],
      ] },
      { type: 'p', text: 'Cost per task is each task’s average cost with the docs divided by its average without, combined across tasks as a geometric mean, so every task counts the same. The range is a 95% interval from resampling the tasks and their runs. Turns and time were within noise for every arm.' },
      { type: 'list', items: [
        'The pass rate did not move. Claude already solves every development task without the docs, so there was no room to gain.',
        'The pointer line is what helps. Told where the docs are, Claude opens them more often and reaches a working answer with less work.',
        'The largest savings are where the traps are: the exact decimal total, the photo upload with limits, the paid-orders total and the country combobox.',
        'One held-out task, checking a username against a server, failed in 4 of 5 Baseline runs and all 10 docs runs. The code passed the types and tests every time but did not use `useValidation`, though `AGENTS.md` lists it. Fixing that is part of the 1.4 work, with new held-out tasks.',
      ] },
      { type: 'h', text: 'What was not measured' },
      { type: 'list', items: [
        'Only Claude Code with one model. Codex CLI was set up but never produced a valid run, so it has no results here, and other agents and models were not tested.',
        'Only these 24 tasks, written by the same person who wrote the docs. The held-out tasks are the check on that.',
        'The raw run records are kept private. The per-task summary on this page and in the repository is what was published.',
      ] },
      { type: 'h', text: 'Where Hooklink is headed' },
      { type: 'p', text: 'Planned, not shipped, and plans can change. 1.4 adds a local MCP server, in `@koiwu/react-hooklink-ai`, with its own eval arm, and three AI pieces: `useDataAnswer`, where a model writes the query and the data engine computes the exact answer; `useStreamAnnouncer`, so screen readers hear sentences rather than every token; and `ToolCall`, an approval step that can’t be skipped by accident. It also lists the docs in the MCP registry and Context7, links a Markdown copy of every page, and puts examples in the type declarations. 1.5 looks at a hosted MCP server, a command-line tool for docs and search, and streaming and chat pieces with an adapter for the Vercel AI SDK. Each release reruns these evals.' },
      { type: 'p', text: '[The full 1.3 results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md) and [the eval harness](https://github.com/wuuster/koiwu/tree/master/evals) are in the repository.' },
      { type: 'links', pages: ['getting-started', 'contribute'] },
    ],
  },
  'debounce-search-input': {
    title: 'Debounce a search input in React', category: 'How to', does: 'useDebounce example',
    description: 'Debounce a search input in React and TypeScript: show each keystroke at once, filter after typing stops, with no timer or effect to write yourself.',
    lead: 'Keep the input immediate and delay only the work that follows it.',
    blocks: [
      { type: 'example', name: 'CitySearch', code: debounce },
      { type: 'p', text: 'The input holds `text`, so it never lags. The list reads `query`, which changes 300 ms after the last keystroke. Pass a primitive or memoized value: a new object on every render never settles.' },
      { type: 'p', text: 'To check what is typed against a server, use useValidation instead: it also aborts the old request and never shows an old answer.' },
      { type: 'links', pages: ['recipes', 'compare'] },
    ],
  },
  'validate-form-zod': {
    title: 'Validate a React form with Zod', category: 'How to', does: 'useForm and a schema',
    description: 'Validate a React form with a Zod schema in TypeScript: typed field names, accessible error messages and focus on the first invalid field, with useForm.',
    lead: 'Give useForm a schema. It accepts anything that follows Standard Schema, so Zod needs no adapter.',
    blocks: [
      { type: 'command', code: 'npm install @koiwu/react-hooklink zod' },
      { type: 'code', code: zodForm },
      { type: 'p', text: 'Spread `form.formProps` on the form. `form.field` ties each input to its message with `aria-describedby`, and a submit that fails focuses the first invalid field. `onSubmit` receives the schema output type.' },
      { type: 'links', pages: ['vs-react-hook-form', 'recipes'] },
    ],
  },
  'open-large-csv': {
    title: 'Open a large CSV in the browser', category: 'How to', does: 'without a server',
    description: 'Open, sort, filter and sum a large CSV file in the browser with a Web Worker and exact decimal totals. The file is never uploaded to a server.',
    lead: 'The data package reads the file in a Web Worker, so the page stays responsive and the data stays on the device.',
    blocks: [
      { type: 'command', code: 'npm install @koiwu/react-hooklink-data @koiwu/react-hooklink' },
      { type: 'list', items: [
        'Rows are read in a worker; the page asks only for the rows it shows.',
        'Decimal columns are summed exactly, not as floating point.',
        'Try it with your own file on the data engine page, which also has the code.',
      ] },
      { type: 'links', pages: ['data-engine', 'data-table', 'benchmarks'] },
    ],
  },
  'vs-react-hook-form': {
    title: 'Hooklink forms or React Hook Form?', category: 'Comparison', does: 'which to use',
    description: 'When to use Hooklink useForm and when React Hook Form is the better choice for a React and TypeScript form: maturity, inputs, schemas and size.',
    lead: 'React Hook Form is mature, widely used and has a large ecosystem. If it already serves your app, keep it.',
    blocks: [
      { type: 'h', text: 'Choose React Hook Form when' },
      { type: 'list', items: [
        'You want a long track record, many examples and answers, and integrations from UI libraries.',
        'You prefer uncontrolled inputs registered on the DOM as the default.',
        'Your project already depends on it: switching forms libraries rarely pays for itself.',
      ] },
      { type: 'h', text: 'Consider useForm when' },
      { type: 'list', items: [
        'You already use Hooklink hooks and want forms from the same package.',
        'You want to pass a Standard Schema, such as Zod, straight to the hook.',
        'You want error messages tied to inputs and focus on the first invalid field without wiring it yourself.',
      ] },
      { type: 'links', pages: ['validate-form-zod', 'compare'] },
    ],
  },
  'vs-tanstack-table': {
    title: 'Hooklink DataTable or TanStack Table?', category: 'Comparison', does: 'which to use',
    description: 'When to use the Hooklink DataTable and when TanStack Table is the better choice: a ready-made accessible table, or full control of the markup.',
    lead: 'TanStack Table is a mature headless table library: it manages the logic and you write every element.',
    blocks: [
      { type: 'h', text: 'Choose TanStack Table when' },
      { type: 'list', items: [
        'You need your own markup and design from the ground up.',
        'You need features such as grouping or expanding rows that a ready-made table may not offer.',
        'You use it across more than one framework.',
      ] },
      { type: 'h', text: 'Consider the Hooklink DataTable when' },
      { type: 'list', items: [
        'You want a working table with plain CSS you can edit.',
        'The data is a large local file that should be read and sorted in a Web Worker.',
        'Totals must be exact decimals.',
      ] },
      { type: 'links', pages: ['data-table', 'open-large-csv'] },
    ],
  },
  inspector: {
    title: 'Developer tools: the inspector', category: 'Experimental', does: 'see what your hooks hold',
    description: 'The experimental Hooklink inspector lists what your hooks hold while you develop: hook, label and a copy of the value. Off until you enable it.',
    lead: 'Hooks that hold a value can report it. Nothing is collected until something calls `inspector.enable()`.',
    blocks: [
      { type: 'p', text: '`inspector.entries()` lists each one’s `hook`, `label` and `value`. It only reports: values are copies, so nothing done to them reaches your app.' },
      { type: 'p', text: 'While it is on, those copies hold whatever your hooks do, cookies and saved data included, so call `enable()` only in development.' },
      { type: 'code', code: `import { useBoolean } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean(false, { label: 'menu open' });

  return <button onClick={open.toggle}>{open.value ? 'Close' : 'Menu'}</button>;
}` },
      { type: 'p', text: '`inspector` and `InspectEntry` may change in any release.' },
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
      { type: 'p', text: '1.3 puts docs for coding agents inside each package. 1.4 and 1.5 look at serving those docs to agents over MCP. Plans can change.' },
    ],
  },
};
