import { useState } from 'react';
import { useRovingTabIndex } from '@koiwu/react-hooklink';
import { Snippet } from './Code';
import { Mark } from './Directory';
import { Inline } from './Inline';
import type { Client } from './mcpClients';

export default function ClientSetup({ clients }: { clients: Client[] }) {
  const { activeIndex, getContainerProps, getItemProps, setActiveIndex } = useRovingTabIndex<HTMLDivElement>();
  const [mode, setMode] = useState<'Local' | 'Hosted'>('Local');
  const client = clients[activeIndex];
  const setup = client[mode];

  return <div className="setup-picker">
    <div role="tablist" aria-label="Coding assistant" {...getContainerProps()}>
      {clients.map(({ name, logo }, i) =>
        <button key={name} type="button" role="tab" id={'client-' + i} aria-selected={i === activeIndex}
          aria-controls="client-panel" {...getItemProps(i)} onClick={() => setActiveIndex(i)}>
          <Mark logo={logo} />{name}
        </button>)}
    </div>
    <div role="tabpanel" id="client-panel" aria-labelledby={'client-' + activeIndex}>
      <div role="group" aria-label="MCP server">
        {(['Local', 'Hosted'] as const).map(option =>
          <button type="button" key={option} aria-pressed={option === mode} onClick={() => setMode(option)}>{option}</button>)}
      </div>
      <p><Inline text={setup.instruction} /></p>
      {setup.format === 'json' && <p>Keep existing servers. Add only the <code>hooklink</code> entry if <code>mcpServers</code> already exists.</p>}
      <Snippet key={client.name + mode} label={client.name + ' ' + mode + ' setup'} code={setup.value} />
    </div>
  </div>;
}
