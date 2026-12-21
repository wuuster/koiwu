import { Edit, useExpand } from './ExampleTools';
import { type ReactNode, useState } from 'react';
import { Code } from './Code';
import { Copy, Icon } from './Controls';
import { useRestart } from './restart';
import { samples } from './samples';

export function Card({ name, hint, children }: { name: string; hint: string; children: ReactNode }) {
  const [code, set] = useState(false);
  const expand = useExpand();
  const restart = useRestart();

  return (
    <>
      <p className="hint">{hint}</p>
      <article {...expand.props} aria-label={name} id="demo" data-demo={name}>
        <div className="toolbar">
          <button aria-pressed={!code} onClick={() => set(false)}><i />Live demo</button>
          <button aria-pressed={code} onClick={() => set(true)}><Icon id="code" />Code</button>
          <Edit name={name} code={samples[name]!} />
          {code ? (
            <Copy label="Copy" value={samples[name]!} />
          ) : (
            <button className="reset" title="Remount demo" aria-label="Restart demo" onClick={restart}>
              <Icon id="reset" />
            </button>
          )}
          {expand.button}
        </div>
        <div className="stage" hidden={code}><div className="demo">{children}</div></div>
        {code && <Code numbered code={samples[name]!} />}
      </article>
    </>
  );
}
