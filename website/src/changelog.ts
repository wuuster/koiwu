/** Which packages are on npm. The site is published only once they are. */
export const published = { ui: true, data: true, ai: true };

export interface Release {
  version: string;
  /** Day of the release, when recorded. */
  date: string;
  headline: string;
  summary: string;
  sections: { heading: string; items: string[] }[];
}

/** The history of `@koiwu/react-hooklink`, newest first, written for people choosing a version to upgrade to. */
export const releases: Release[] = [
  {
    version: '1.7.0',
    date: '',
    headline: 'Shorter references for coding agents, and faster data search',
    summary: 'Every library package now has a short API reference for coding agents, the docs server answers in fewer words, and repeat searches in large files are much faster. Fixes in core, Data and UI.',
    sections: [
      {
        heading: 'Docs for people and coding agents',
        items: [
          'A new `docs/api.md` in each library package lists every export and its parameters.',
          'New recipes for browsing, payments and linked views, and shorter `AGENTS.md` files.',
          'The docs server finds exports by the words people use and can give one export’s full signature.',
          'Smaller installs: no source maps or changelog in the packages.',
        ],
      },
      {
        heading: 'Data 0.2.3',
        items: [
          'Repeat searches in large files are much faster. The first search is a little slower and uses more memory.',
          'Faster sorting of large files.',
          'Fixes for opening other files while work was under way, and for memory use after reopening.',
        ],
      },
      {
        heading: 'Core 1.7.0 and UI 0.2.3',
        items: [
          'With `validateOn: \'blur\'`, a press on a button no longer loses its click.',
          'Charts keep the largest groups, keep the data’s order and write large sums exactly.',
          'The file button is now named “Choose a file, <label>”.',
        ],
      },
    ],
  },
  {
    version: '1.6.0',
    date: '',
    headline: 'Tools that set up, check and lint Hooklink code',
    summary: 'Three new packages: one connects a project’s coding agents to Hooklink, one checks the code that uses it, and one holds the lint rules. Each of the four library packages now carries a machine-readable spec. No hook, component or engine API changes.',
    sections: [
      {
        heading: 'New: `@koiwu/hooklink-init` 0.1.0',
        items: [
          'Installs the packages, adds the pointer line to `AGENTS.md` and `CLAUDE.md`, connects the MCP server for Claude Code, VS Code and Cursor, and turns on the lint rules where the project uses ESLint.',
          'Adds a Cursor rule with the same line, unless you pass `--no-cursor`. Codex is set up when the project has a `.codex/` folder or you pass `--codex`.',
          'Shows every change first and asks before it writes. A second run on a project that is set up changes nothing.',
        ],
      },
      {
        heading: 'New: `@koiwu/hooklink-check` 0.1.0',
        items: [
          '`hooklink-check` runs the Hooklink lint rules and the project’s type check, and says pass or fail. With `--url`, it also tests a page of your running app for accessibility.',
          '`hooklink-size` shows what each Hooklink import adds to the app. Core’s hooks and helpers have a size budget, and it compares them with that. For the other packages it shows the measured size.',
          'Two GitHub Actions for pull requests. One runs the check, and so the pull request’s own code, with no permission to write. The other keeps one comment with the report, and runs none of that code.',
        ],
      },
      {
        heading: 'New: `@koiwu/eslint-plugin-hooklink` 0.1.0',
        items: [
          '13 rules for mistakes that compile and look right, such as a decimal column without a scale or a sum turned into a JavaScript number.',
          'Two presets: `recommended`, where only code that gives wrong results or crashes is an error, and `strict`, where every rule is.',
        ],
      },
      {
        heading: 'Changed in `@koiwu/react-hooklink` 1.6.0',
        items: [
          '`docs/spec.json` lists every export, types included, with its import path, signature and summary.',
          'Each hook, helper and other export you call also has a complete example, what a reviewer should check, its size budget, and what it does on a server and in React Native. Known traps, and where sensitive data goes, are marked where there are any. Each example is type-checked and loaded on a server.',
          'Types such as `HookOptions` and `StorageProvider` can be imported from the single-export paths that use them.',
          'A written stability promise for 1.x.',
        ],
      },
      {
        heading: 'Changed in `@koiwu/react-hooklink-ai` 0.1.1',
        items: [
          'The `hooklink` command also runs `init`, `check` and `size`.',
          '`check_snippet` names the lint rule behind each finding and says whether it is required or recommended.',
          '`check_snippet` also finds more: sums turned into numbers by arithmetic, `parseInt` or `Math`, and decimals without a scale in columns held in a variable. It reads only code, leaving out comments and strings, and understands development-only checks.',
          'The four MCP tools have titles, and are marked read-only for clients that ask before running a tool.',
          '`docs/spec.json`, as in core but without size budgets.',
        ],
      },
      {
        heading: 'Changed in UI 0.2.2 and Data 0.2.2',
        items: ['`docs/spec.json`, as in core but without size budgets. UI also lists each component’s role and keyboard behaviour. No code changes.'],
      },
      {
        heading: 'Claude Code plugin and hosted MCP server',
        items: [
          'A Claude Code plugin adds the hosted MCP server and two skills: one reads the installed docs before a Hooklink export is used, the other checks the change.',
          'The hosted server can answer from the versions a project has, named in its address, such as `https://hooklink.org/mcp?core=1.5.0`.',
        ],
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-25',
    headline: 'A package for AI features, and the docs over MCP',
    summary: 'A new package for streamed answers, chat, tool approvals, questions about your data and form suggestions, with no runtime dependencies. A local and a hosted MCP server and a command line serve the docs to coding agents. Core still has no dependencies.',
    sections: [
      {
        heading: 'New: `@koiwu/react-hooklink-ai` 0.1.0',
        items: [
          '`useTextStream`, `StreamingText`, `useStickToBottom` and `MessageList` for streamed answers, spoken to screen readers in sentences.',
          '`ToolCall` shows a model’s tool call and waits for the person’s approval.',
          '`fromAISDK` shows the messages of the AI SDK’s `useChat`, without depending on the SDK.',
          '`useDataAnswer`: the model writes a query and the data engine computes every figure.',
          '`useFormSuggestions`: values a model suggests, written only when accepted.',
          '`useStreamAnnouncer`, which the components above use.',
        ],
      },
      {
        heading: 'Docs for agents',
        items: [
          'A local MCP server, `hooklink-mcp`, and a `hooklink` command read the docs of the installed versions.',
          '`https://hooklink.org/mcp` serves the released docs with nothing to install.',
        ],
      },
      {
        heading: 'Changed in `@koiwu/react-hooklink` 1.5.0',
        items: [
          '`inspector.enable()` does nothing in a production build.',
          'Each hook’s doc comment carries an example.',
        ],
      },
      {
        heading: 'Fixed in `@koiwu/react-hooklink-data` 0.2.1',
        items: [
          'A value too long for any decimal no longer lowers the scale taken from the data.',
          'A column declared with a scale of 21 or more is no longer offered floating point instead.',
        ],
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-21',
    headline: 'Documentation for coding agents',
    summary: 'Core 1.3 and UI/Data 0.2 include documentation inside each package. No hook, component or engine API changes. Data 0.2 also carries a decimal-column fix.',
    sections: [{
      heading: 'Bundled documentation',
      items: [
        '`AGENTS.md` gives coding agents package choices, imports, common pitfalls and checks.',
        '`docs/index.md` points to API guides, recipes and testing advice. Type declarations link to the matching guides.',
        'Add the pointer from Getting started to your app’s `AGENTS.md` or `CLAUDE.md` so agents read the installed docs first.',
        'Documentation is not imported by the library and adds nothing to the application bundle.',
      ],
    }, {
      heading: 'Fixed in `@koiwu/react-hooklink-data` 0.2.0',
      items: [
        'A `decimal` column declared without a `scale` now takes it from the first rows (never fewer than 2, at most 20). Before, it was always 2, so files with more places came back with most values invalid and sums that left them out.',
      ],
    }],
  },
  {
    version: '1.2.0',
    date: '2026-12-19',
    headline: 'Forms, a data table, charts and a data engine',
    summary:
      'Hooklink 1.2 is one launch of three packages. The core package gains headless form hooks; two new packages bring form components, a table that opens very large files, and charts.',
    sections: [
      {
        heading: 'Form hooks in `@koiwu/react-hooklink` 1.2.0',
        items: [
          '`useForm` stores form state outside React. Read individual fields with `useField` to limit re-renders. Typed paths, a Standard Schema (Zod, Valibot, ArkType) or checks per field, `validateOn`, focus on the first invalid field, and resets.',
          '`useField`, `useFieldArray`, `useWatch` and `useFormState`: one field, a list whose items keep their keys and messages when reordered, and a value or the form-wide state to read.',
          '`useValidation`, `useDirtyState`, `useAutoSave` and `useMultiStepForm` work without a form.',
          '`FormPathError`: paths that are empty, too long or too deep, or that name `__proto__`, `constructor` or `prototype`, are refused instead of written.',
          'Nothing about a value or a message is ever sent to the inspector; only counts are.',
          'No existing hook changes. React 18 and 19.',
        ],
      },
      {
        heading: 'New: `@koiwu/react-hooklink-ui` 0.1.0',
        items: [
          '24 accessible form components, bound to a form or used on their own: text, password, number, currency and date fields, select, combobox, checkboxes, radios, switches, a slider, file drop, steps, progress, pagination, skeletons and tooltips.',
          '`DataTable`: pages or scrolling through large files, sorting, filtering, search, hidden, resized and pinned columns, chosen rows, editing with undo and redo, copy and export.',
          'Charts: bar, donut, line, area, histogram, scatter, candlestick, sparkline and a stat card, linked to the table and to each other.',
          'Styled by one stylesheet in `@layer hooklink` that your CSS overrides without `!important`.',
        ],
      },
      {
        heading: 'New: `@koiwu/react-hooklink-data` 0.1.0',
        items: [
          'Opens CSV, TSV, NDJSON and JSON files of 100 MB or more in a Web Worker, for the table and charts and for use on its own.',
          'Sorts, filters and sums exactly, including whole numbers and decimals up to 38 digits.',
          'Edits as an overlay with undo and redo; the file is never changed. Streams CSV or JSON export.',
          'One memory budget, with a clear error before anything is allocated when a request would pass it.',
        ],
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-15',
    headline: 'Eight accessibility hooks',
    summary: 'Hooks for the parts of an interface that keyboards and screen readers depend on. No existing hook changes.',
    sections: [
      {
        heading: 'Added',
        items: [
          '`useReducedMotion`: whether the user asked for less motion. It is `true` on the server, so a page starts calm.',
          '`useScrollLock`: stop the page scrolling behind a modal, without a sideways jump. Locks can overlap.',
          '`useRestoreFocus`: give focus back to where it was when something opened.',
          '`useFocusTrap`: keep Tab inside an element, with nested traps, radio groups and recovery when the focused element is removed.',
          '`useInert`: make everything outside an element unreachable, using the `inert` attribute, including what is added later.',
          '`useAnnouncer`: tell screen readers about a change, politely or assertively, with a `container` option for use inside a modal.',
          '`useRovingTabIndex`: one Tab stop for a group, with arrow keys, Home and End, and a choice about disabled items.',
          '`useFocusVisible`: whether the browser would show a focus indicator on an element.',
        ],
      },
      {
        heading: 'Good to know',
        items: [
          '`useFocusTrap` and `useRovingTabIndex` are larger than the 1,024 byte limit the other hooks keep to: each handles cases that a smaller version gets wrong.',
          'They add no ARIA of their own, so a custom modal is still yours to label. Prefer a native `<dialog>` where you can.',
        ],
      },
    ],
  },
  {
    version: '1.0.1',
    date: '2026-12-15',
    headline: 'Easier to find',
    summary: 'No code changes. The package page and the repository are easier to find and say who made it.',
    sections: [
      {
        heading: 'Changed',
        items: [
          'More keywords, and the live docs site as the package homepage.',
          'The README links to the live examples and names its author.',
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-15',
    headline: 'A stable API, and 15 more hooks',
    summary: 'From 1.0.0 a breaking change comes only with a new major version.',
    sections: [
      {
        heading: 'Added',
        items: [
          '`useClipboard`, `useDerivedState`, `useElementSize`, `useIdle`, `useIntersectionObserver`, `useOnlineStatus`, `usePageVisibility`, `usePersistedState`, `usePrevious`, `useResettableState`, `useSessionStorage`, `useStateMachine`, `useThrottle`, `useURLState` and `useWindowSize`.',
          'A written rule for what hooks return, and the docs site with a live demo for every hook.',
          'Experimental groundwork for developer tools: `inspector`, and a `label` option on hooks that hold a value.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          '`createSelectableContext`: a component no longer shows a value from a transition that has not finished.',
          '`useGlobalState` and `useLocalStorage`: a new key gets its own initial value, not the previous key\'s.',
          '`useLocalStorage`: a save from another tab is picked up after the browser refused to save, and a refused removal no longer brings the old value back.',
          '`useCookie`: no longer throws where cookies are blocked, and refuses a name, path, domain or `sameSite` that would add its own attributes.',
          '`useEventListener`: the `signal` option is no longer ignored.',
          '`useAsync`: going back to earlier dependencies no longer shows their old data while loading.',
        ],
      },
      {
        heading: 'Upgrading from 0.x',
        items: [
          'No existing hook changes what it takes or returns. `useCookie` now throws for a name, path, domain or `sameSite` that contains `;` or a control character, or a `maxAge` that cannot be written as whole seconds.',
          'Set the dependency to `^1.0.0`: a range such as `^0.2.0` never moves to 1.0.0 by itself. TypeScript users need TypeScript 5 or newer.',
        ],
      },
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-14',
    headline: 'Leaner bundles and checked releases',
    summary: 'No hook behaves differently.',
    sections: [
      {
        heading: 'Changed',
        items: [
          'Apps that do not use `useCookie`, `useGlobalState` or `useLocalStorage` no longer include leftover code from them.',
          'Every change is checked on React 18 and 19, with limits on test coverage and size.',
          'Releases are built on GitHub and go live only after a maintainer approves them on npm.',
        ],
      },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-14',
    headline: 'The first release',
    summary: '22 hooks and helpers for state, storage, timers, the browser, async work and context.',
    sections: [
      {
        heading: 'Included',
        items: [
          'State: `useBoolean`, `useObjectState`, `useArray`, `useStateRef`, `useGlobalState`.',
          'Saved state: `useLocalStorage`, `useCookie`.',
          'Timing and callbacks: `useDebounce`, `useTimeout`, `useInterval`, `useEventCallback`.',
          'Browser and DOM: `useElement`, `useEventListener`, `useClickOutside`, `useKeyStroke`, `useScroll`, `useMediaQuery`.',
          'Async and reducers: `useAsync`, `useAsyncReducer`, `createReducerHook`.',
          'Context: `createStrictContext`, `createSelectableContext`.',
        ],
      },
    ],
  },
];
