import { WorkerSource, createWorkerTransport } from '@koiwu/react-hooklink-data';

// The transport createDataSource uses. Pass it, or one of your own, to WorkerSource. Browser only.
export const open = (files: File[]) => new WorkerSource(files, {}, createWorkerTransport);
