// One warning and no errors: an interval written by hand, which useInterval does.
import { useEffect } from 'react';

export function useClock(tick: () => void): void {
  useEffect(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tick]);
}
