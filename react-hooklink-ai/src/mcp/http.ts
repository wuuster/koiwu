// The same server over MCP's Streamable HTTP transport, for hooklink.org/mcp. It keeps no session and
// opens no stream: every POST is answered on its own with JSON. Not part of the npm package.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { loadPages } from './docs';
import { handle } from './server';

export const LIMIT = 64 * 1024;

const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
  'cache-control': 'no-store',
};

function send(res: ServerResponse, status: number, body?: object, extra: Record<string, string> = {}) {
  res.writeHead(status, { ...HEADERS, ...(body ? { 'content-type': 'application/json' } : {}), ...extra });
  res.end(body ? JSON.stringify(body) : undefined);
}

/** The body, or null when it is over the limit. The rest of a long one is read and dropped. */
function read(req: IncomingMessage): Promise<string | null> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (part: Buffer) => {
      size += part.length;
      if (size <= LIMIT) parts.push(part);
    });
    req.on('end', () => done(size > LIMIT ? null : Buffer.concat(parts).toString('utf8')));
    req.on('error', fail);
  });
}

/** `root` is a folder whose node_modules holds the released Hooklink packages. */
export function createMcpServer(root: string, version: string): Server {
  // Read once, on first use: the hosted docs only change with a deploy, which restarts the server. The
  // local server reads on each request, so that it follows an upgrade.
  let pages: ReturnType<typeof loadPages> | undefined;
  return createServer((req, res) => {
    void (async () => {
      const path = (req.url ?? '').split('?')[0];
      if (path !== '/mcp') return send(res, 404);
      if (req.method === 'OPTIONS') return send(res, 204);
      if (req.method !== 'POST') return send(res, 405, undefined, { allow: 'POST, OPTIONS' });
      const body = await read(req);
      if (body === null) return send(res, 413);
      const reply = handle(body, root, version, () => (pages ??= loadPages(root)));
      return reply ? send(res, 200, reply) : send(res, 202);
    })().catch(() => {
      if (!res.headersSent) send(res, 500);
    });
  });
}
