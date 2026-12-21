import { createStrictContext } from '@koiwu/react-hooklink';

/** Lets a demo's card remount the demo. */
export const [RestartProvider, useRestart] = createStrictContext<() => void>('Restart');
