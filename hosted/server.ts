// The process behind https://hooklink.org/mcp. nginx is in front of it, so it listens on this machine only.
import { fileURLToPath } from 'node:url';
import { createMcpServer } from '../react-hooklink-ai/src/mcp/http';

declare const VERSION: string;

const port = Number(process.env['PORT'] ?? 4310);
createMcpServer(fileURLToPath(new URL('./docs', import.meta.url)), VERSION).listen(port, '127.0.0.1', () => {
  console.log(`hooklink mcp ${VERSION} on 127.0.0.1:${port}`);
});
