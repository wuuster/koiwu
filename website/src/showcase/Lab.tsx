import { Edit, useExpand } from '../ExampleTools';
import { type ReactNode, useId, useState } from 'react';
import type { UseDataSource } from '@koiwu/react-hooklink-data/react';
import { Code } from '../Code';
import { Copy, Icon } from '../Controls';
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
      <div className="lab-head">
        <h3 id={headingId} className={single ? 'sr' : undefined}>{title}</h3>
        <div className="lab-tools" role="group" aria-label={`${title}: view`}>
          <button aria-pressed={!code} onClick={() => setCode(false)}><i />{single ? 'Live demo' : 'Live'}</button>
          {sample && <button aria-pressed={code} onClick={() => setCode(true)}><Icon id="code" />Code</button>}
        </div>
        {sample && id.startsWith('c-') && <Edit name={title} code={sample} />}
        {code && sample ? (
          <Copy label="Copy" value={sample} />
        ) : (
          <button className="reset" aria-label={`Restart ${title}`} title="Restart this demo" onClick={() => setRun((n) => n + 1)}>
            <Icon id="reset" />
          </button>
        )}
        {expand.button}
      </div>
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
