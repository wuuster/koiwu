// Read from the installed package, so signatures and descriptions cannot drift
// from the version the examples run on.
import readme from '../../node_modules/@koiwu/react-hooklink/README.md?raw';
import types from '../../node_modules/@koiwu/react-hooklink/dist/index.d.ts?raw';
import manifest from '../../node_modules/@koiwu/react-hooklink/package.json?raw';

export const version = (JSON.parse(manifest) as { version: string }).version;

interface Declaration {
  doc: string;
  code: string;
}

/** Splits the type file into top-level declarations, each with its doc comment. */
function parse(source: string) {
  const found = new Map<string, Declaration[]>();
  let doc: string[] = [];
  let code: string[] = [];
  let depth = 0;
  let name = '';

  for (const line of source.split('\n')) {
    if (!code.length) {
      const start = /^(?:declare (?:function|class|const)|interface|type) (\w+)/.exec(line);
      if (!start) {
        // Keep the comment only while it runs straight into a declaration.
        if (line.startsWith('/**')) doc = [line];
        else if (line.startsWith(' *')) doc.push(line);
        else doc = [];
        continue;
      }
      name = start[1]!;
    }

    code.push(line);
    for (const char of line.replace(/\/\*\*.*?\*\/|^\s*\*.*$/g, '')) {
      if ('{(['.includes(char)) depth++;
      else if ('})]'.includes(char)) depth--;
    }

    if (depth === 0 && /[;}]$/.test(line)) {
      const tidy = code.join('\n').replace(/^declare /, '').replaceAll('react.', '');
      found.set(name, [...(found.get(name) ?? []), { doc: doc.join('\n'), code: tidy }]);
      doc = [];
      code = [];
    }
  }

  return found;
}

const declarations = parse(types);

/** The declaration of an export, one line per overload. */
export function signatureOf(name: string): string {
  return (declarations.get(name) ?? []).map((d) => d.code).join('\n');
}

/** The named types a signature mentions, and the ones those mention. */
export function typesFor(name: string): string {
  const seen = new Set([name]);
  const blocks: string[] = [];

  const visit = (code: string) => {
    for (const [word] of code.matchAll(/\b[A-Z]\w+\b/g)) {
      const used = declarations.get(word);
      if (!used || seen.has(word)) continue;
      seen.add(word);
      blocks.push(used.map((d) => [d.doc, d.code].filter(Boolean).join('\n')).join('\n'));
      for (const d of used) visit(d.code);
    }
  };
  visit(signatureOf(name));

  return blocks.join('\n\n');
}

const sectionOf = (name: string) =>
  new RegExp(`\\n### ${name}\\n([\\s\\S]*?)(?=\\n##|$)`).exec(readme)?.[1] ?? '';

/** The example in the README section for an export. */
export function exampleOf(name: string): string {
  return /```\w*\n([\s\S]*?)```/.exec(sectionOf(name))?.[1]?.trim() ?? '';
}

const paragraphsOf = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, '')
    .split('\n\n')
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

const groupOf = (title: string) =>
  new RegExp(`\\n## ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(readme)?.[1] ?? '';

/** The README heading an export is listed under. */
function headingOf(name: string): string {
  const at = readme.indexOf(`\n### ${name}\n`);
  return [...readme.slice(0, at).matchAll(/\n## (.+)/g)].at(-1)?.[1] ?? '';
}

/** What the README says about a whole group before it gets to the first hook. */
export const introOf = (group: string) => paragraphsOf(groupOf(group).split('\n### ')[0]!);

const groupsWithNotes = ['Accessibility'];

/** What the README says about a whole group after its last example, if anything. */
export function noteOf(group: string) {
  // Only these groups close with a note of their own. In the others, what follows the last example belongs to the last hook.
  if (!groupsWithNotes.includes(group)) return [];
  const section = groupOf(group);
  const lastFence = section.lastIndexOf('```');
  return lastFence < 0 ? [] : paragraphsOf(section.slice(lastFence + 3));
}

/**
 * The paragraphs of the README section for an export, without its example. A group's closing
 * note comes straight after the last export's example, so it is left out here and shown on its own.
 */
export function descriptionOf(name: string): string[] {
  const note = noteOf(headingOf(name));
  return paragraphsOf(sectionOf(name)).filter((paragraph) => !note.includes(paragraph));
}
