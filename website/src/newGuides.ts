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
  ? 'This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui` or `@koiwu/react-hooklink-data`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).'
  : '';

export type NewGuideName = 'debounce-search-input' | 'validate-form-zod' | 'open-large-csv' | 'inspector' | 'contribute' | 'vs-react-hook-form' | 'vs-tanstack-table';

export const newGuides: Record<NewGuideName, Guide> = {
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
