import { useEffect, useLayoutEffect } from 'react';

// Internal. React 18 warns about `useLayoutEffect` during server rendering.
export const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;
