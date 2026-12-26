import { WorkerTerminatedError } from '@koiwu/react-hooklink-data/engine';

// Thrown by a source that runs in a worker; this entry exports it so server code can name it too.
export const isWorkerLoss = (error: unknown) => error instanceof WorkerTerminatedError;
