import type { ReactNode } from 'react';
import { Copy, Icon } from './Controls';
import { Edit } from './ExampleTools';

interface ToolbarProps {
  name: string;
  headingId?: string;
  single: boolean;
  sample?: string | undefined;
  editable: boolean;
  code: boolean;
  onCode: (show: boolean) => void;
  restart: () => void;
  expand: ReactNode;
}

export function DemoToolbar({ name, headingId, single, sample, editable, code, onCode, restart, expand }: ToolbarProps) {
  return (
    <div className="lab-head" data-demo-toolbar="">
      {headingId && <h3 id={headingId} className={single ? 'sr' : undefined}>{name}</h3>}
      <div className="lab-tools" role="group" aria-label={name + ': view'}>
        <button aria-pressed={!code} onClick={() => onCode(false)}><i />{single ? 'Live demo' : 'Live'}</button>
        {sample && <button aria-pressed={code} onClick={() => onCode(true)}><Icon id="code" />Code</button>}
      </div>
      {sample && editable && <Edit name={name} code={sample} />}
      {code && sample ? <Copy label="Copy" value={sample} /> : (
        <button className="reset" aria-label={headingId ? 'Restart ' + name : 'Restart demo'} title="Restart this demo" onClick={restart}>
          <Icon id="reset" />
        </button>
      )}
      {expand}
    </div>
  );
}
