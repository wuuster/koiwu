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

/** Asked to email someone, with a `send_email` tool, the model calls it with `{ to: string[]; subject: string; body: string }`. */
export async function* askModel(request: ModelRequest): AsyncGenerator<ModelEvent> {
  yield { type: 'text', text: 'I drafted that email.' };
  if (request.tools?.some((tool) => tool.name === 'send_email')) {
    yield { type: 'tool-call', id: '1', name: 'send_email', input: { to: ['ana@example.com', 'ben@example.com'], subject: 'Friday plan', body: 'See you at 10.' } };
  }
}
