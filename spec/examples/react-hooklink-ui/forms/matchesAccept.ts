import { matchesAccept } from '@koiwu/react-hooklink-ui/forms';

// The test FileDrop applies to its `accept` list.
export const images = (files: File[]) => files.filter((file) => matchesAccept(file, 'image/*'));
