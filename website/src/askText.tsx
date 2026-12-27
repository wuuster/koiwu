import { Fragment, type ReactNode } from 'react';
import { type Inline, parseAnswer } from './askMarkdown';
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

/** Draws the parts of a line. `onLeave` runs when someone follows a link. */
const drawn = (parts: Inline[], onLeave: () => void): ReactNode[] =>
  parts.map((part, i) => {
    if (part.type === 'text') return part.text;
    if (part.type === 'code') return <code key={i}>{part.text}</code>;
    if (part.type === 'strong') return <strong key={i}>{drawn(part.content, onLeave)}</strong>;
    const to = siteLink(part.url);
    const words = drawn(part.content, onLeave);
    return to ? <Link key={i} to={to} onClick={onLeave}>{words}</Link> : <Fragment key={i}>{words}</Fragment>;
  });

/**
 * An answer, from the same `parseAnswer` that the server checks it with. HTML is shown as the text it is. `onLeave` runs
 * when someone follows a link.
 */
export const AnswerText = ({ text, onLeave }: { text: string; onLeave: () => void }) =>
  parseAnswer(text).map((block, i) => {
    if (block.type === 'code') return <Code key={i} code={block.text} />;
    if (block.type === 'paragraph') return <p key={i}>{drawn(block.content, onLeave)}</p>;
    const List = block.ordered ? 'ol' : 'ul';
    return <List key={i}>{block.items.map((item, j) => <li key={j}>{drawn(item, onLeave)}</li>)}</List>;
  });

const words = (parts: Inline[]): string => parts.map((part) => ('content' in part ? words(part.content) : part.text)).join('');

/** An answer as it is read out: links by their words, and no code, which is there to read on the page. */
export const spoken = (text: string) =>
  parseAnswer(text)
    .map((block) => (block.type === 'code' ? 'There is a code example.' : block.type === 'list' ? block.items.map(words).join('\n') : words(block.content)))
    .join('\n')
    .replace(/\s+/g, ' ')
    .trim();
