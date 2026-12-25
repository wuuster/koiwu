import { useExpand } from './ExampleTools';
import { type ReactNode, useState } from 'react';
import { Code } from './Code';
import { DemoToolbar } from './DemoToolbar';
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
        <DemoToolbar name={name} single sample={samples[name]} editable code={code}
          onCode={set} restart={restart} expand={expand.button} />
        <div className="stage" hidden={code}><div className="demo">{children}</div></div>
        {code && <Code numbered code={samples[name]!} />}
      </article>
    </>
  );
}
