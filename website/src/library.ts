// Read from the installed package, so signatures and descriptions cannot drift
// from the version the examples run on.
import readme from '../../node_modules/@koiwu/react-hooklink/README.md?raw';
import signatures from '../.generated/signatures.json';
export { version } from './versions';

/** Every export of core and its types, as the package's docs/spec.json has them. */
const declarations = new Map(Object.entries(signatures));

/** The declaration of an export, one line per overload. */
export function signatureOf(name: string): string {
  const code = declarations.get(name);
  if (!code) throw new Error(`The package spec has no signature for ${name}.`);
  return code;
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
      blocks.push(used);
      visit(used);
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
