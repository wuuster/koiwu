const reactNames = ['Component', 'memo', 'useCallback', 'useEffect', 'useId', 'useRef', 'useState', 'ReactNode'];
// Types are not in the library's runtime exports, so they are listed here.
const libraryTypes = ['StorageProvider', 'Form'];

/**
 * Turns the `// #region name` blocks in the demo files into code samples,
 * each with the imports it needs.
 */
export function buildSamples(files: string[], libraryNames: string[]) {
  const blocks: Record<string, string[]> = {};

  for (const file of files) {
    for (const [, names, body] of file.matchAll(/\/\/ #region (.+)\n([\s\S]*?)\n\/\/ #endregion/g)) {
      for (const name of names!.split(' ')) {
        (blocks[name] ??= []).push(body!.trim());
      }
    }
  }

  const samples: Record<string, string> = {};

  for (const [name, parts] of Object.entries(blocks)) {
    const code = parts
      .join('\n\n')
      // The card around each demo is page layout, not part of the example.
      .replace(/<Card [^\n]*>/g, '<>')
      .replace(/<\/Card>/g, '</>')
      .replace(/^function (\w+Demo)\(/m, 'export default function $1(');

    const used = (names: string[]) => names.filter((n) => new RegExp(`\\b${n}\\b`).test(code));
    const fromReact = used(reactNames).map((n) => (n === 'ReactNode' ? 'type ReactNode' : n));
    const imports = [
      ...(fromReact.length ? [`import { ${fromReact.join(', ')} } from 'react';`] : []),
      `import { ${[...used(libraryNames), ...used(libraryTypes).map((n) => `type ${n}`)].join(', ')} } from '@koiwu/react-hooklink';`,
    ];

    samples[name] = `${imports.join('\n')}\n\n${code}\n`;
  }

  return samples;
}
