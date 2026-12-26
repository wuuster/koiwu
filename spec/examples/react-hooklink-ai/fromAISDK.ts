import { fromAISDK, type AISDKMessage } from '@koiwu/react-hooklink-ai';

// useChat().messages from the AI SDK, as MessageList takes them.
export const toMessages = (messages: readonly AISDKMessage[]) => fromAISDK(messages);
