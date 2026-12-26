/** Shows text with `code` spans, **bold** and [links](url), as written in the README. */
export function Inline({ text }: { text: string }) {
  let bold = false;

  return text
    .split(/(`[^`]+`|\*\*|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g)
    .map((part, i) => {
      if (part === '**') {
        bold = !bold;
        return null;
      }
      const link = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(part);
      if (link) return <a key={i} href={link[2]}>{link[1]}</a>;
      const content = part.startsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : part;
      return bold && part ? <strong key={i}>{content}</strong> : content;
    });
}
