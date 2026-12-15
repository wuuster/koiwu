import { useState } from 'react';
import { useRovingTabIndex } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

export function Toolbar() {
  const bar = useRovingTabIndex<HTMLDivElement>();
  const menu = useRovingTabIndex<HTMLDivElement>({ orientation: 'vertical' });
  const strict = useRovingTabIndex<HTMLDivElement>({ skipDisabled: true });
  const rtl = useRovingTabIndex<HTMLDivElement>();
  const narrow = useRovingTabIndex<HTMLDivElement>();
  const panel = useRovingTabIndex<HTMLDivElement>();
  const fields = useRovingTabIndex<HTMLDivElement>();
  // The indices can be anything, and can change while the page is open.
  const [offset, setOffset] = useState(0);

  return (
    <main>
      <Styles />
      {/* On a narrow window a style rule hides the first item of the last group. */}
      <style>{'@media (max-width: 480px) { #n-one { display: none } }'}</style>
      <h1>Toolbar</h1>
      <button id="before">Before</button>

      <div role="toolbar" aria-label="Formatting" {...bar.getContainerProps()}>
        <button id="bold" {...bar.getItemProps(0)}>
          Bold
        </button>
        <button id="italic" {...bar.getItemProps(1)}>
          Italic
        </button>
        <button id="underline" disabled {...bar.getItemProps(2)}>
          Underline
        </button>
        <button id="strike" {...bar.getItemProps(3)}>
          Strike
        </button>
        <input id="size" aria-label="Size" {...bar.getItemProps(4)} />
      </div>

      <button id="between">Between</button>

      <div role="menu" aria-label="Actions" {...menu.getContainerProps()}>
        <button role="menuitem" id="cut" {...menu.getItemProps(0)}>
          Cut
        </button>
        <button role="menuitem" id="paste" aria-disabled="true" {...menu.getItemProps(1)}>
          Paste
        </button>
        <button role="menuitem" id="delete" {...menu.getItemProps(2)}>
          Delete
        </button>
      </div>

      <div role="toolbar" aria-label="Strict" {...strict.getContainerProps()}>
        <button id="s-one" aria-disabled="true" {...strict.getItemProps(0)}>
          One
        </button>
        <button id="s-two" {...strict.getItemProps(1)}>
          Two
        </button>
        <button id="s-three" {...strict.getItemProps(2)}>
          Three
        </button>
      </div>

      <div role="toolbar" aria-label="Right to left" dir="rtl" id="rtl" {...rtl.getContainerProps()}>
        <button id="r-one" {...rtl.getItemProps(0)}>
          One
        </button>
        <button id="r-two" {...rtl.getItemProps(1)}>
          Two
        </button>
        <button id="r-three" {...rtl.getItemProps(2)}>
          Three
        </button>
      </div>

      <button id="after">After</button>

      <div role="toolbar" aria-label="Narrow" {...narrow.getContainerProps()}>
        <button id="n-one" {...narrow.getItemProps(offset)}>
          One
        </button>
        <button id="n-two" {...narrow.getItemProps(offset + 1)}>
          Two
        </button>
        <button id="n-three" {...narrow.getItemProps(offset + 2)}>
          Three
        </button>
      </div>
      <button id="renumber" onClick={() => setOffset(offset + 3)}>
        Renumber
      </button>
      {/* A script hides an item, as a page's own code might, with no render of ours. */}
      <button id="hide-first" onClick={() => document.getElementById('n-one')?.classList.add('gone')}>
        Hide first
      </button>
      <style>{'.gone { display: none }'}</style>

      {/* A group that starts out in something hidden, with its first item disabled. */}
      {/* A script reveals it, and nothing inside the group changes. */}
      <button id="reveal" onClick={() => document.getElementById('panel')?.removeAttribute('hidden')}>
        Reveal
      </button>
      <div id="panel" hidden>
        <div role="toolbar" aria-label="Panel" {...panel.getContainerProps()}>
          <button id="p-one" disabled {...panel.getItemProps(0)}>
            One
          </button>
          <button id="p-two" {...panel.getItemProps(1)}>
            Two
          </button>
        </div>
      </div>

      {/* A disabled fieldset disables everything inside it. A script enables it. */}
      <button id="enable" onClick={() => document.getElementById('fields')?.removeAttribute('disabled')}>
        Enable
      </button>
      <fieldset id="fields" disabled>
        <legend>Fields</legend>
        <div role="toolbar" aria-label="Fields" {...fields.getContainerProps()}>
          <button id="f-one" disabled {...fields.getItemProps(0)}>
            One
          </button>
          <button id="f-two" {...fields.getItemProps(1)}>
            Two
          </button>
        </div>
      </fieldset>
    </main>
  );
}
