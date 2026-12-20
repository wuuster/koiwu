import { useBoolean, useMediaQuery } from '@koiwu/react-hooklink';

const links = (
  <>
    <a href="/">Home</a>
    <a href="/pricing">Pricing</a>
    <a href="/docs">Docs</a>
  </>
);

export function Nav() {
  const wide = useMediaQuery('(min-width: 768px)', false);
  const open = useBoolean();
  if (wide) return <nav>{links}</nav>;
  return (
    <nav>
      <button aria-expanded={open.value} onClick={open.toggle}>
        Menu
      </button>
      {open.value && links}
    </nav>
  );
}
