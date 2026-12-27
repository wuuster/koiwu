// The little Markdown an answer from the docs assistant uses. The website draws an answer from this, and the server checks
// an answer with it, so that what is checked is exactly what is shown.

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'strong'; content: Inline[] }
  | { type: 'link'; url: string; content: Inline[] };
export type Block =
  | { type: 'code'; lang: string; text: string }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'paragraph'; content: Inline[] };

export function parseInline(text: string): Inline[] {
  return text
    .split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\))/g)
    .map((part, i): Inline => {
      if (i % 2 === 0) return { type: 'text', text: part };
      if (part.startsWith('`')) return { type: 'code', text: part.slice(1, -1) };
      if (part.startsWith('**')) return { type: 'strong', content: parseInline(part.slice(2, -2)) };
      const [, label = '', url = ''] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part) ?? [];
      return { type: 'link', url, content: parseInline(label) };
    })
    .filter((one) => one.type !== 'text' || one.text);
}

/** Paragraphs, lists and fenced code. Anything else, HTML included, stays the text it is. */
export function parseAnswer(text: string): Block[] {
  // Only a fence at the start of a line opens or closes code. An answer still arriving may have one that is not closed yet.
  return text.split(/^```/m).flatMap((piece, i): Block[] => {
    if (i % 2) return [{ type: 'code', lang: /^[^\n]*/.exec(piece)![0].trim().toLowerCase(), text: piece.replace(/^[^\n]*\n?/, '').trimEnd() }];
    return piece.split(/\n{2,}/).filter((block) => block.trim()).map((block): Block => {
      const lines = block.trim().split('\n');
      const bullets = lines.every((line) => /^\s*[-*] /.test(line));
      if (bullets || lines.every((line) => /^\s*\d+[.)] /.test(line))) return { type: 'list', ordered: !bullets, items: lines.map((line) => parseInline(line.replace(/^\s*(?:[-*]|\d+[.)]) /, ''))) };
      return { type: 'paragraph', content: parseInline(block.trim().replace(/^#{1,6} /, '')) };
    });
  });
}
