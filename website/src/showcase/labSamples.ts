import * as core from '@koiwu/react-hooklink';
import * as dataEngine from '@koiwu/react-hooklink-data';
import * as dataReact from '@koiwu/react-hooklink-data/react';
import * as ai from '@koiwu/react-hooklink-ai';
import * as aiData from '@koiwu/react-hooklink-ai/data';
import * as charts from '@koiwu/react-hooklink-ui/charts';
import * as forms from '@koiwu/react-hooklink-ui/forms';
import * as table from '@koiwu/react-hooklink-ui/table';

/** What each package exports at run time, then the types a sample may name (they are erased, so they are listed). */
const packages: Array<{ from: string; values: string[]; types: string[] }> = [
  { from: '@koiwu/react-hooklink', values: Object.keys(core), types: ['Form'] },
  { from: '@koiwu/react-hooklink-ui/forms', values: Object.keys(forms), types: ['ComboboxOption', 'StepItem'] },
  { from: '@koiwu/react-hooklink-ui/table', values: Object.keys(table), types: ['ColumnConfig', 'ColumnState'] },
  { from: '@koiwu/react-hooklink-ui/charts', values: Object.keys(charts), types: [] },
  {
    from: '@koiwu/react-hooklink-data/react',
    values: Object.keys(dataReact),
    types: ['UseDataSource', 'UseDataViewState', 'DataRow', 'Filter', 'Patch', 'Query', 'SortSpec', 'ChartSpec'],
  },
  { from: '@koiwu/react-hooklink-data', values: Object.keys(dataEngine), types: ['Column', 'ColumnSpec', 'ColumnType', 'DataSource'] },
  { from: '@koiwu/react-hooklink-ai', values: Object.keys(ai), types: ['AISDKMessage', 'Message', 'MessageToolCall', 'StreamStatus', 'SuggestionRequest', 'ToolCallData'] },
  { from: '@koiwu/react-hooklink-ai/data', values: Object.keys(aiData), types: ['DataAnswerRequest'] },
];
const reactNames = ['CSSProperties', 'Fragment', 'memo', 'useCallback', 'useEffect', 'useId', 'useMemo', 'useRef', 'useState', 'FormEvent', 'ReactNode'];
const reactTypes = new Set(['CSSProperties', 'FormEvent', 'ReactNode']);

/** Turns the `// #region name` blocks of the lab files into samples, each with the imports it needs. */
export function buildLabSamples(files: string[]) {
  const blocks: Record<string, string[]> = {};
  for (const file of files) {
    for (const [, names, body] of file.matchAll(/\/\/ #region (.+)\n([\s\S]*?)\n\/\/ #endregion/g)) {
      // A block may belong to several samples, named on one line.
      for (const name of names!.split(' ')) (blocks[name] ??= []).push(body!.trim());
    }
  }

  const samples: Record<string, string> = {};
  for (const [name, parts] of Object.entries(blocks)) {
    const code = parts.join('\n\n').replace(/^function (\w+)\(/m, 'export function $1(');
    // A label like "Message" or a scripted reply mentioning useDebounce is not an import.
    const identifiers = code.replace(/>[A-Za-z ]+</g, '><').replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*/g, '');
    const used = (names: string[]) => names.filter((n) => new RegExp(`\\b${n}\\b`).test(identifiers));
    const taken = new Set<string>();
    const lines: string[] = [];

    const react = used(reactNames);
    if (react.length) lines.push(`import { ${react.map((n) => (reactTypes.has(n) ? `type ${n}` : n)).join(', ')} } from 'react';`);

    for (const pkg of packages) {
      const found = [
        ...used(pkg.values).filter((n) => !taken.has(n)),
        ...used(pkg.types)
          .filter((n) => !taken.has(n))
          .map((n) => `type ${n}`),
      ];
      found.forEach((n) => taken.add(n.replace('type ', '')));
      if (found.length) lines.push(`import { ${found.join(', ')} } from '${pkg.from}';`);
    }
    samples[name] = `${lines.join('\n')}\n\n${code}\n`;
  }
  return samples;
}
