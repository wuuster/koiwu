import { useTheme } from './useTheme';

export function ThemeLabel() {
  const { theme, setTheme } = useTheme();
  return (
    <>
      <p>Theme: {theme}</p>
      <button onClick={() => setTheme('dark')}>Use dark</button>
    </>
  );
}
