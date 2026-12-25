import { useExpand } from '../ExampleTools';
import { type ReactNode, useId, useState } from 'react';
import type { UseDataSource } from '@koiwu/react-hooklink-data/react';
import { Code } from '../Code';
import { DemoToolbar } from '../DemoToolbar';
import { useShowcase } from './Showcase';
import { samples } from './samples';

interface LabProps {
  /** The name of the sample, and the anchor of the card. */
  id: string;
  title: string;
  /** One or two sentences: what to try. */
  hint: ReactNode;
  /** Gives the live area the full width of the page. */
  wide?: boolean;
  /** The one demo of its page: the card looks like a hook page's, with no title of its own. */
  single?: boolean;
}

function Shell({ id, title, hint, wide, single, children }: LabProps & { children: ReactNode }) {
  const [code, setCode] = useState(false);
  const [run, setRun] = useState(0);
  const expand = useExpand();
  const headingId = useId();
  const sample = samples[id];

  return (
    <section {...expand.props} className={'lab' + (single ? ' single' : '')} id={id} aria-labelledby={headingId}>
      <DemoToolbar name={title} headingId={headingId} single={!!single} sample={sample}
        editable={id.startsWith('c-')} code={code} onCode={setCode}
        restart={() => setRun(n => n + 1)} expand={expand.button} />
      <p className="lab-hint">{hint}</p>
      <div className={'lab-live lib' + (wide ? ' wide' : '')} hidden={code}>
        <div key={run} className="lab-run">{children}</div>
      </div>
      {code && sample && <Code numbered code={sample} />}
    </section>
  );
}

/** A demo that does not need data: a form component, say. */
export function Lab({ children, ...props }: LabProps & { children: ReactNode }) {
  return <Shell {...props}>{children}</Shell>;
}

/** A demo of the table, a chart or a data hook: it is given the page's data source. */
export function DataLab({ children, ...props }: LabProps & { children: (data: UseDataSource) => ReactNode }) {
  const { data } = useShowcase();
  return <Shell {...props}>{children(data)}</Shell>;
}
