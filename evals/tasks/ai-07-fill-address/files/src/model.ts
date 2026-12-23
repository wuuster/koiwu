// The app's assistant. This stand-in answers from a script, so it needs no key and no network.

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: object;
}

export type ModelEvent = { type: 'text'; text: string } | { type: 'tool-call'; id: string; name: string; input: unknown };

export interface ModelRequest {
  prompt: string;
  /** Things the assistant may ask the app to do. It calls one by name, with input that fits its schema. */
  tools?: ToolDefinition[];
  signal?: AbortSignal;
}

/** Given a message and a tool that takes `{ name?: string; street?: string; city?: string }`, the model calls it with what it read. */
export async function* askModel(request: ModelRequest): AsyncGenerator<ModelEvent> {
  yield { type: 'text', text: 'Here is what I found.' };
  const tool = request.tools?.[0];
  if (tool) yield { type: 'tool-call', id: '1', name: tool.name, input: { name: 'Ana Ruiz', street: '4 Harbour Lane', city: 'Oslo' } };
}
