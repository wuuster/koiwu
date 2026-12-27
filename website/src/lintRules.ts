/** Each lint rule with a wrong and a right example. Both are run through the plugin by scripts/lint-examples.mjs. */
export interface LintRule {
  name: string;
  /** Its level in the recommended preset. */
  level: 'error' | 'warning';
  catches: string;
  why: string;
  wrong: string;
  right: string;
}

export const lintRules: LintRule[] = [
  {
    name: 'decimal-without-scale', level: 'error',
    catches: 'A decimal column that doesn’t say how many decimal places it has',
    why: 'The engine then guesses from the first rows. Later values with more places are left out of sums, so a total can be wrong without any error.',
    wrong: `useDataSource(files, { columns: { amount: 'decimal' } });`,
    right: `useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });`,
  },
  {
    name: 'sum-as-number', level: 'error',
    catches: 'An exact sum turned into a JavaScript number, which rounds it',
    why: 'Sums and means come back as text, because a JavaScript number can’t hold every decimal exactly. Show the text as it is.',
    wrong: `const total = Number(stats.sum);`,
    right: `const total = stats.sum;`,
  },
  {
    name: 'no-browser-only-in-ssr', level: 'error',
    catches: 'A hook in a React Server Component',
    why: 'Hooks run only in client components, so the page fails when it renders. Move the hook into a file that starts with `\'use client\'`.',
    wrong: `// app/orders/page.tsx
export default function Page() {
  const width = useWindowSize().width;
  return <p>{width}</p>;
}`,
    right: `// app/orders/width.tsx
'use client';

export function Width() {
  const width = useWindowSize().width;
  return <p>{width}</p>;
}`,
  },
  {
    name: 'no-web-only-in-native', level: 'error',
    catches: 'A web-only export in React Native code',
    why: 'A file counts as React Native code when it imports `react-native` or has a name such as `Theme.ios.tsx`. There is no `localStorage` there, for example.',
    wrong: `import { View } from 'react-native';
import { useLocalStorage } from '@koiwu/react-hooklink';`,
    right: `import { View } from 'react-native';
import { useDebounce } from '@koiwu/react-hooklink';`,
  },
  {
    name: 'state-switch-options', level: 'error',
    catches: 'A `StateSwitch` with fewer than 2 or more than 7 options',
    why: 'It throws an error when it renders. For more than 7 choices, use `Select` or `RadioGroup`.',
    wrong: `<StateSwitch label="Heating" options={[{ value: 'on', label: 'On' }]} />`,
    right: `<StateSwitch label="Heating" options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />`,
  },
  {
    name: 'inspector-in-production', level: 'warning',
    catches: 'The inspector turned on outside development',
    why: 'The inspector copies the values your hooks hold, including cookies and saved data. Turn it on only in development.',
    wrong: `inspector.enable();`,
    right: `if (import.meta.env.DEV) inspector.enable();`,
  },
  {
    name: 'no-deep-import', level: 'warning',
    catches: 'An import from a file that isn’t public',
    why: 'Files inside `dist/` can move or disappear in any release.',
    wrong: `import { useDataView } from '@koiwu/react-hooklink-data/dist/react.js';`,
    right: `import { useDataView } from '@koiwu/react-hooklink-data/react';`,
  },
  {
    name: 'missing-stylesheet', level: 'warning',
    catches: 'A component used without its stylesheet',
    why: 'The component works but has no styles. If your app imports the stylesheet at its root, list it in the settings, as shown below.',
    wrong: `import { TextField } from '@koiwu/react-hooklink-ui/forms';`,
    right: `import { TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';`,
  },
  {
    name: 'native-needs-changes', level: 'warning',
    catches: 'An export that needs a change to work in React Native',
    why: 'The message says what to change. Once you have done it, turn the rule off for that line.',
    wrong: `import { View } from 'react-native';
import { useWindowSize } from '@koiwu/react-hooklink';`,
    right: `import { View, useWindowDimensions } from 'react-native';`,
  },
  {
    name: 'prefer-use-debounce', level: 'warning',
    catches: 'A debounce written by hand',
    why: 'An effect that sets state after a timeout, and clears it on the next change, is what `useDebounce` does.',
    wrong: `useEffect(() => {
  const id = setTimeout(() => setQuery(text), 300);
  return () => clearTimeout(id);
}, [text]);`,
    right: `const query = useDebounce(text, 300);`,
  },
  {
    name: 'prefer-built-in-hook', level: 'warning',
    catches: 'A timer, event listener, media query or saved state written by hand',
    why: 'Hooklink has a tested hook for each: `useInterval`, `useEventListener`, `useMediaQuery` and `useLocalStorage`.',
    wrong: `useEffect(() => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}, []);`,
    right: `useInterval(tick, 1000);`,
  },
  {
    name: 'no-deprecated', level: 'warning',
    catches: 'An export that will be removed in a later major version',
    why: 'The message says what to use instead. Nothing in this release is deprecated, so the names here are made up.',
    wrong: `import { useOldHook } from '@koiwu/react-hooklink';`,
    right: `import { useNewHook } from '@koiwu/react-hooklink';`,
  },
  {
    name: 'stream-live-region', level: 'warning',
    catches: 'Streamed text shown inside a live region',
    why: '`useStreamAnnouncer` already tells screen readers each finished sentence. Inside a live region, the same text is read twice.',
    wrong: `useStreamAnnouncer(text, { status });
return <p aria-live="polite">{text}</p>;`,
    right: `useStreamAnnouncer(text, { status });
return <p>{text}</p>;`,
  },
];
