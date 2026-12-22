import { useBoolean, useClickOutside, useKeyStroke } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(open.setFalse);
  useKeyStroke('esc', open.setFalse);

  return (
    <div ref={ref}>
      <button aria-expanded={open.value} onClick={open.toggle}>
        Menu
      </button>
      {open.value && (
        <nav>
          <a href="/settings">Settings</a>
          <a href="/logout">Sign out</a>
        </nav>
      )}
    </div>
  );
}
