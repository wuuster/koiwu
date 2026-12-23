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

export async function* askModel(request: ModelRequest): AsyncGenerator<ModelEvent> {
  const sentences = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the answer. `);
  for (const word of sentences.join('').split(/(?<= )/)) {
    if (request.signal?.aborted) return;
    await new Promise((done) => setTimeout(done, 30));
    yield { type: 'text', text: word };
  }
}
