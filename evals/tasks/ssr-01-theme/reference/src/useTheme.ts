import { useLocalStorage, useMediaQuery } from '@koiwu/react-hooklink';

type Theme = 'light' | 'dark';

export function useTheme(): { theme: Theme; setTheme: (theme: Theme) => void } {
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)', false);
  const [chosen, setTheme] = useLocalStorage<Theme | null>('theme', null);
  return { theme: chosen ?? (systemDark ? 'dark' : 'light'), setTheme };
}
