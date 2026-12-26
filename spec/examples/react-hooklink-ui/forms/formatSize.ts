import { formatSize } from '@koiwu/react-hooklink-ui/forms';

// 1536 bytes is "1.5 KB".
export const describeFile = (file: File) => `${file.name}, ${formatSize(file.size)}`;
