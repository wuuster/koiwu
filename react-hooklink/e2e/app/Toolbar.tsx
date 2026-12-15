import { useRovingTabIndex } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

export function Toolbar() {
  const bar = useRovingTabIndex<HTMLDivElement>();
  const menu = useRovingTabIndex<HTMLDivElement>({ orientation: 'vertical' });
  const strict = useRovingTabIndex<HTMLDivElement>({ skipDisabled: true });
  const rtl = useRovingTabIndex<HTMLDivElement>();

  return (
    <main>
      <Styles />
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
    </main>
  );
}
