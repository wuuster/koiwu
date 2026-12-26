import { MAX_PINNED } from '@koiwu/react-hooklink-ui/table';

// The most columns that can be pinned.
export const pinned = (keys: string[]) => keys.slice(0, MAX_PINNED);
