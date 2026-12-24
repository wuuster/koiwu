import { Copy } from './Controls';

export function Snippet({ code, label }: { code: string; label: string }) {
  return (
    <div className={'snippet' + (code.trimEnd().includes('\n') ? '' : ' one-line')} role="group" aria-label={label}>
      <Code code={code} />
      <Copy label="Copy" value={code} description={`Copy ${label.toLowerCase()}`} />
    </div>
  );
}

const tokens =
  /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|'[^'\n]*'|\b(?:import|from|const|return|function|export|default|declare|true|false|interface|type|readonly|extends|async|await)\b|\b(?:use|create)[A-Z]\w*)/g;

function kind(part: string) {
  if (part.startsWith("'")) return 'str';
  if (part.startsWith('/')) return 'comment';
  return /^(use|create)[A-Z]/.test(part) ? 'fn' : 'keyword';
}

function highlight(code: string) {
  return code.split(tokens).map((part, i) =>
    i % 2 ? <span key={i} className={kind(part)}>{part}</span> : part
  );
}

export function Code({ code, numbered = false }: { code: string; numbered?: boolean }) {
  return (
    <pre tabIndex={0} className={numbered ? 'numbered' : undefined}>
      <code>{numbered ? code.trimEnd().split('\n').map((line, i) =>
        <span className="line" key={i}>{highlight(line)}{'\n'}</span>
      ) : highlight(code)}</code>
    </pre>
  );
}
