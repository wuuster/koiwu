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

/**
 * Asked about a file, with a tool to query it, the model calls the tool with
 * `{ filters?: { column: string; op: 'equals'; value: string }[]; groupBy?: string; sum?: string }`.
 * The model only sees the question and the tool, never the rows, so any number in its text is a guess.
 */
export async function* askModel(request: ModelRequest): AsyncGenerator<ModelEvent> {
  yield { type: 'text', text: 'It comes to about 1,000 in total.' };
  const tool = request.tools?.[0];
  if (tool) yield { type: 'tool-call', id: '1', name: tool.name, input: { groupBy: 'region', sum: 'amount' } };
}
