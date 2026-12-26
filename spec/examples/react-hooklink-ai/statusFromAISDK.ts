import { statusFromAISDK } from '@koiwu/react-hooklink-ai';

// useChat().status is 'submitted', 'streaming', 'ready' or 'error'.
export const streamStatus = statusFromAISDK('streaming');
