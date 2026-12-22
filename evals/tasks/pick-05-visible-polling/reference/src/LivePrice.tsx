import { useInterval, usePageVisibility } from '@koiwu/react-hooklink';

export function LivePrice({ load }: { load: () => void }) {
  useInterval(load, usePageVisibility() ? 5000 : null);
  return null;
}
