import { agentLine } from './newGuides';
import { version, releaseLine, packageVersions } from './versions';
import type { Guide } from './guides';

const starter = `import { useBoolean } from '@koiwu/react-hooklink';

export default function Details() {
  const { value: open, toggle } = useBoolean();
  return (
    <>
      <button aria-expanded={open} onClick={toggle}>
        {open ? 'Hide details' : 'Show details'}
      </button>
      {open && <p>Built with Hooklink ${version}</p>}
    </>
  );
}`;
const filter = `import { useState } from 'react';
import { useDebounce, useBoolean } from '@koiwu/react-hooklink';

export default function Directory() {
  const [text, setText] = useState('');
  const query = useDebounce(text, 300);
  const { value: active, toggle } = useBoolean();
  const people = ['Kai', 'Ana', 'Rosa', 'Alex'];
  const matches = people.filter(name =>
    (!active || name !== 'Alex') &&
    name.toLowerCase().includes(query.toLowerCase())
  );
  return <>
    <input type="search" aria-label="Filter names"
      value={text} onChange={e => setText(e.target.value)} />
    <button aria-pressed={active} onClick={toggle}>Active only</button>
    <p aria-live="polite">{matches.join(', ') || 'No matches'}</p>
  </>;
}`;
const save = `import { useForm, useWatch, useAutoSave } from '@koiwu/react-hooklink';

export default function Preferences() {
  const form = useForm({ initialValues: { city: 'Oakland' } });
  const city = useWatch(form, 'city');
  const { status, flush } = useAutoSave(city, async (value, signal) => {
    // Simulate a request. Replace with your API call and pass signal.
    await new Promise(resolve => setTimeout(resolve, 500));
    if (signal.aborted) return;
    console.log('Saved city', value);
  }, { delay: 700 });
  return <>
    <label>City <input {...form.field('city')} /></label>
    <button onClick={() => void flush()}>Save now</button>
    <p role="status">{status}</p>
  </>;
}`;
const menu = `import { useBoolean, useClickOutside, useKeyStroke } from '@koiwu/react-hooklink';

export default function Filters() {
  const open = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(open.setFalse);
  useKeyStroke('esc', open.setFalse);
  return <div ref={ref}>
    <button aria-expanded={open.value} onClick={open.toggle}>Filters</button>
    {open.value && <label><input type="checkbox" /> In stock</label>}
  </div>;
}`;

export const learn = {
  'getting-started': {
    title: 'Getting started', category: 'Quick start', does: 'your first React hook',
    description: 'Install Hooklink in an existing React 18 or 19 project. Run your first TypeScript example, then choose the right package for forms, tables or charts.',
    lead: 'Start with one toggle in a React 18 or 19 app. Try the example here before adding it to your project.',
    blocks: [
      {type:'h',text:'1. Install the core package'},
      {type:'command',code:`npm install @koiwu/react-hooklink@${version}`},
      {type:'h',text:'2. Add a toggle'},
      {type:'p',text:'Save this as `Details.tsx` and render `<Details />` in your app. In Next.js and other React Server Components projects, add `"use client"` above the imports.'},
      {type:'example',name:'Details',code:starter},
      {type:'h',text:'With a coding agent'},
      {type:'p',text:'One command points your agent at the docs for your installed version, connects the MCP server and turns on the lint rules. It shows every change first and asks before it writes.'},
      {type:'command',code:'npx @koiwu/hooklink-init'},
      {type:'links',pages:['hooklink-init','hooklink-check']},
      ...(agentLine ? [{type:'h' as const,text:'Or set up your agent by hand'},{type:'p' as const,text:'Add this line to your app’s `AGENTS.md` or `CLAUDE.md`, so the agent reads the docs that match your installed version.'},{type:'copy' as const,title:'AGENTS.md or CLAUDE.md',value:agentLine}] : []),
      {type:'p',text:'To let the agent look things up as it works, choose one MCP server. The first command reads the versions installed in your project, and needs the AI package. The second connects to the hosted docs. Both register the same server name.'},
      {type:'code',code:'claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp\nclaude mcp add --transport http hooklink https://hooklink.org/mcp'},
      {type:'links',pages:['mcp-server','hosted-mcp']},
      {type:'h',text:'Using an AI model in your app'},
      {type:'p',text:'If your app streams answers, runs tools a model asks for or answers questions about data, add the AI package.'},
      {type:'command',code:'npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink'},
      {type:'links',pages:['ai','MessageList','ToolCall','useDataAnswer']},
      {type:'h',text:'3. Choose the next step'},
      {type:'p',text:'Use Core for your own markup. Add UI to use ready-made controls. Add Data to query files locally, with or without UI. Add AI for features that use a model.'},
      {type:'links',pages:['recipes','compare','components','data-table','charts','data-engine','nextjs']},
    ],
  },
  recipes: {
    title:'Recipes',category:'Patterns',does:'combine React hooks in TypeScript',
    description:'Combine Hooklink hooks for a filtered directory, a settings form with automatic and manual saves, and a disclosure that closes on Escape or an outside click.',
    lead:'Three editable examples for common interactions. Each one uses the core package alone.',
    blocks:[
      {type:'h',text:'Filter a directory'},
      {type:'p',text:'Update the text immediately and debounce only the filter. Type “a”, then toggle Active only to hide Alex.'},
      {type:'example',name:'Directory',code:filter},
      {type:'h',text:'Save one setting'},
      {type:'p',text:'Watch the city field and send only its value. This example simulates saving in memory. A manual flush still runs with automatic saves disabled.'},
      {type:'example',name:'Preferences',code:save},
      {type:'h',text:'Dismiss a filter panel'},
      {type:'p',text:'Keep the trigger and panel inside the same outside-click boundary. Press Escape to close the panel.'},
      {type:'example',name:'Filters',code:menu},
    ],
  },
  compare: {
    title:'Choosing a hook', category:'Reference', does:'compare React patterns',
    description:'Compare debounce and throttle, form subscriptions, context helpers, storage choices and focus management. Pick a Hooklink API for the behavior you need.',
    lead:'Start with the behavior you need. Follow a hook name to test it with a live example.',
    blocks:[
      {type:'table',head:['When you need to…','Choose','The difference'],rows:[
        ['Wait for typing to stop','useDebounce','Only the settled value moves forward. Useful for search.'],
        ['Sample continuous motion','useThrottle','Get periodic updates while scroll or pointer events keep arriving.'],
        ['Display a form value','useWatch','Subscribe to a value without binding an input.'],
        ['Bind an input and its error','useField','Read one field and get the props that connect it to a control.'],
        ['Detect unsaved edits','useDirtyState','Compare against a saved baseline. This does not send changes.'],
        ['Schedule a save','useAutoSave','Provide your own save function and use flush for an explicit save.'],
        ['Keep a setting across visits','useLocalStorage','Persists locally until removed. Avoid storing sensitive values.'],
        ['Keep a setting in one tab','useSessionStorage','The session lasts across reloads within the tab.'],
        ['Catch a missing provider','createStrictContext','Report a configuration error when the provider is absent.'],
        ['Subscribe to part of a shared value','createSelectableContext','Select a stable slice so unrelated context updates can skip the consumer.'],
        ['Keep Tab inside a custom modal','useFocusTrap','Contain keyboard focus. Prefer a native modal dialog when practical.'],
        ['Return focus to the opener','useRestoreFocus','Restore focus when the panel closes. Pair with containment for custom modals.'],
      ]},
      {type:'links',pages:['recipes','benchmarks']},
    ],
  },
  benchmarks: {
    title:'Benchmarks',category:'Performance',does:'bundle sizes and browser tests',
    description:'See the measured gzip size of every Hooklink core and AI export, compare React render counts and time a local CSV import and sort in your browser.',
    lead:'Measure rendering and file processing on this device. Compare those results with build-time bundle sizes.',
    blocks:[
      {type:'h',text:'How to read the results'},
      {type:'list',items:[
        '**Renders** — Change one field and watch which components update. A lower count matters most when the skipped work is expensive.',
        '**CSV** — Run the same row count a few times on the same device. Compare the middle result. Opening includes worker startup, while sorting also fetches the first 50 rows.',
        '**Download size** — Measure your own production bundle after adding a feature. Two imports can share helpers, so adding their individual sizes overstates the cost.',
      ]},
      {type:'links',pages:['open-large-csv','data-engine','compare']},
    ],
  },
  versions: {
    title:'Versions & migration',category:'Releases',does:`upgrade Hooklink to ${releaseLine}`,
    description:`Download versioned Hooklink API documentation and follow the upgrade path to ${releaseLine}. See what changed for existing code.`,
    lead:`The live examples use core ${version}, UI ${packageVersions.ui}, Data ${packageVersions.data} and AI ${packageVersions.ai}. Download a versioned README to check the API your project uses.`,
    blocks:[
      {type:'h',text:'Upgrade your packages'},
      {type:'command',code:`npm install @koiwu/react-hooklink@${version}`},
      {type:'list',items:['Keep your current named imports. Core 1.1 added accessibility hooks and 1.2 added form hooks. Both support React 18 and 19.',
        'If you tested an early form preview, remove the `draft` option. Released `useForm` holds values in memory. Choose the fields and storage destination yourself if using `useAutoSave`.',
        `UI ${packageVersions.ui}, Data ${packageVersions.data} and AI ${packageVersions.ai} are optional. Update the ones you use together with core.`,
        '**From 1.5 to 1.6:** no hook, component or engine API changes. The setup, check and lint tools are separate packages, so nothing new is added to your app.',
        '**From 1.3 to 1.5:** `inspector.enable()` does nothing in a production build, and Data fixes two cases where a decimal scale was taken from a file.',
        `To add AI features, install \`@koiwu/react-hooklink-ai\`. It needs core 1.5 or later.`]},
      {type:'links',pages:['whats-new','changelog','stability']},
    ],
  },
} satisfies Record<string,Guide>;
