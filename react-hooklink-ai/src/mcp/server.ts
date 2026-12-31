// The Model Context Protocol over stdio, for a server that only offers tools: newline-delimited JSON-RPC 2.0.
// Written out here so the package needs no dependency.
import type { loadPages } from './docs';
import { callTool, TOOLS } from './tools';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

interface Message {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const failure = (id: Message['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

const INSTRUCTIONS =
  'Docs for the installed Hooklink version. Before reading files in node_modules: find_hook for what does a job, get_signature for exact props and options, ' +
  'get_page for usage, search_docs for how pieces fit, check_snippet for known traps. Skip what you already know.';

/** The reply to one line, or null when none is due, as for a notification. */
export function handle(line: string, root: string, version: string, load?: typeof loadPages): object | null {
  let message: Message;
  try {
    message = JSON.parse(line) as Message;
  } catch {
    return failure(null, -32700, 'Parse error');
  }
  if (typeof message !== 'object' || message === null || Array.isArray(message)) return failure(null, -32600, 'Invalid request');
  const { id, method } = message;
  // A client's own reply to the server: nothing is due.
  if (method === undefined && ('result' in message || 'error' in message)) return null;
  const goodId = id === undefined || id === null || typeof id === 'string' || typeof id === 'number';
  if (message.jsonrpc !== '2.0' || typeof method !== 'string' || !goodId) return failure(goodId ? id : null, -32600, 'Invalid request');
  // A well-formed request without an id is a notification.
  if (id === undefined) return null;
  // What a caller sends is not trusted to have the shape the protocol gives it.
  const params: Record<string, unknown> = typeof message.params === 'object' && message.params !== null ? message.params : {};
  const reply = (result: object) => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize': {
      const asked = params['protocolVersion'];
      return reply({
        protocolVersion: typeof asked === 'string' && VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'hooklink', version },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const args = (params['arguments'] ?? {}) as Record<string, unknown>;
      try {
        const { text, isError } = callTool(root, typeof params['name'] === 'string' ? params['name'] : '', args, load);
        return reply({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) });
      } catch (error) {
        return reply({ content: [{ type: 'text', text: `The tool failed: ${(error as Error).message}` }], isError: true });
      }
    }
    default:
      return failure(id, -32601, `Method not found: ${method}`);
  }
}
