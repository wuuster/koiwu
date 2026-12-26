import { Fragment, type ReactNode } from 'react';
import { isHookName } from './catalog';
import { Code } from './Code';
import { isComponentName } from './components';
import { isGuideName } from './guides';
import { Link } from './router';
import { SITE_URL } from './seo';

/** The words of a model are never trusted: a link is made only when it leads to a page of this site. */
function siteLink(url: string) {
  if (!url.startsWith(SITE_URL)) return undefined;
  const name = url.slice(SITE_URL.length).replace(/#.*$/, '').replace(/\/$/, '');
  return isHookName(name) || isGuideName(name) || isComponentName(name) ? name : undefined;
}

function inline(text: string, onLeave: () => void): ReactNode[] {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\))/g).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}>{inline(part.slice(2, -2), onLeave)}</strong>;
    const [, label = '', url = ''] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part) ?? [];
    const to = siteLink(url);
    const words = <Fragment key={i}>{inline(label, onLeave)}</Fragment>;
    return to ? <Link key={i} to={to} onClick={onLeave}>{words}</Link> : words;
  });
}

/**
 * The little Markdown an answer uses: paragraphs, lists, bold, code and links to this site. Anything else, HTML
 * included, is shown as the text it is. `onLeave` runs when someone follows a link.
 */
export function AnswerText({ text, onLeave }: { text: string; onLeave: () => void }) {
  // Every other piece is what stood between two fences. An answer still arriving may have one that is not closed yet.
  return text.split(/^```/m).map((piece, i) => {
    if (i % 2) return <Code key={i} code={piece.replace(/^[^\n]*\n?/, '').trimEnd()} />;
    return piece.split(/\n{2,}/).filter((block) => block.trim()).map((block, j) => {
      const lines = block.trim().split('\n');
      const key = `${i}-${j}`;
      const bullets = lines.every((line) => /^\s*[-*] /.test(line));
      if (bullets || lines.every((line) => /^\s*\d+[.)] /.test(line))) {
        const List = bullets ? 'ul' : 'ol';
        return <List key={key}>{lines.map((line, k) => <li key={k}>{inline(line.replace(/^\s*(?:[-*]|\d+[.)]) /, ''), onLeave)}</li>)}</List>;
      }
      return <p key={key}>{inline(block.trim().replace(/^#{1,6} /, ''), onLeave)}</p>;
    });
  });
}

/** An answer as it is read out: links by their words, and no code, which is there to read on the page. */
export const spoken = (text: string) =>
  text
    .replace(/```[^\n]*\n[\s\S]*?(?:```|$)/g, 'There is a code example.\n')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[-*] /gm, '')
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
