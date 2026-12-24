/** Shapes the title and description of every page, so no page needs its own wording for search. */

const TITLE_MAX = 59;
const [DESC_MIN, DESC_MAX] = [120, 160];
/** Words a shortened phrase must not end on. */
const DANGLING = /(^|\s+)(a|an|the|and|or|with|for|of|to|in|on|from|by|as|your|its|one|that|without|over|into|held|knows|shows|what|see|at|after)$/i;
/** Where a phrase can be cut and still read well. */
const CLAUSES = [', ', ': ', ' with ', ' and ', ' for ', ' without ', ' from ', ' that ', ' over ', ' into ', ' held ', ' around ', ' at ', ' after ', ' a person '];

/** "<Name>: <what it does> | Hooklink <Package>", shortening only what it does. */
export function pageTitle(name: string, does: string, pack: string) {
  const end = ` | Hooklink ${pack}`;
  const room = TITLE_MAX - end.length - name.length - 2;
  // A question already says what the page does.
  if (name.endsWith('?')) return `${name}${end}`;
  let what = does;
  // Whole clauses go first, then single words.
  while (what.length > room) {
    const clause = Math.max(...CLAUSES.map((mark) => what.lastIndexOf(mark)));
    if (clause < 8) break;
    what = what.slice(0, clause);
  }
  while (what.length > room && what.includes(' ')) what = what.slice(0, what.lastIndexOf(' '));
  while (DANGLING.test(what)) what = what.replace(DANGLING, '');
  // Half of a second clause reads worse than none.
  if (what !== does && what.includes(', and ')) what = what.slice(0, what.indexOf(', and '));
  what = what.replace(/[,:;]$/, '');
  return what.length <= room && what ? `${name}: ${what}${end}` : `${name}${end}`;
}

export interface Facts {
  /** What the page is about, as a word in a sentence. */
  noun: 'hook' | 'component' | 'helper' | 'guide';
  /** The page is about typed code, so TypeScript may be named. */
  typescript: boolean;
  /** The page itself documents keyboard, focus or screen reader behaviour. */
  accessibility: boolean;
}

export const documentsAccessibility = (text: string) => /screen reader|keyboard|accessib|\baria-|announce|focus/i.test(text);

const sentences = (text: string) => text.split(/(?<=\.)\s+(?=[A-Za-z])/);

/** Adds what a description leaves out, within the length search results show. */
export function pageDescription(text: string, { noun, typescript, accessibility }: Facts) {
  let base = text;
  // Where the text already says "typed", say what it is typed with.
  if (typescript && !/TypeScript/.test(base)) {
    const react = /React/.test(base) ? '' : 'React ';
    const named = base
      .replace(/\b([Aa]) (tiny |small )?typed (React )?(\w+ )?(hook|helper)\b/, (_, a, size = '', r = '', extra = '', kind) => `${a} ${size}TypeScript ${r || react}${extra}${kind}`)
      .replace(/\b([Ff])ully typed\b/, '$1ully typed in TypeScript')
      .replace(/\bTyped(,| React hook)/, (_, next) => (next === ',' ? 'TypeScript types,' : 'TypeScript React hook'));
    if (named.length <= DESC_MAX) base = named;
  }

  const react = !/React/.test(base);
  const ts = typescript && !/TypeScript/.test(base);
  const a11y = accessibility && !/accessib|screen reader|keyboard|focus/i.test(base);
  const language =
    react && ts ? [noun === 'guide' ? 'For React and TypeScript.' : `A React ${noun} typed for TypeScript.`, 'For React and TypeScript.']
    : react ? [noun === 'guide' ? 'For React apps.' : `A ${noun} for React.`, 'For React.']
    : ts ? ['Typed for TypeScript.', 'In TypeScript.']
    : [];
  const access = a11y ? ' With accessibility notes.' : '';
  const endings = [...language.map((words) => words + access), ...language];
  if (!language.length && access) endings.push(access.trim());

  // The same text without its stock phrases, for when there is no room otherwise.
  const lean = base.replace(/,? with (a )?live (demo|example)( and (an )?API( reference)?)?/, '').replace(/ and (an )?API reference/, '');

  for (const [ending, text] of endings.flatMap((words) => [[words, base], [words, lean]] as const)) {
    const parts = sentences(text);
    // Make room by dropping closing sentences, as long as the result is still long enough.
    while (parts.length) {
      const joined = `${parts.join(' ')} ${ending}`;
      if (joined.length <= DESC_MAX) {
        if (joined.length >= DESC_MIN && (!react || /React/.test(joined))) return joined;
        break;
      }
      parts.pop();
    }
  }
  // No room for a closing sentence: name React at the start, where the text opens with the page's own name.
  if (react && /^([a-z]+[A-Z]|[A-Z][a-z]+[A-Z])\w*[ (]/.test(base)) {
    for (const opening of ts ? ['In React and TypeScript, ', 'In React, '] : ['In React, ']) {
      const parts = sentences(base);
      while (parts.length) {
        const joined = opening + parts.join(' ');
        if (joined.length <= DESC_MAX) {
          if (joined.length >= DESC_MIN) return joined;
          break;
        }
        parts.pop();
      }
    }
  }
  return base;
}
