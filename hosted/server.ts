// The process behind https://hooklink.org/mcp. nginx is in front of it, so it listens on this machine only.
import { fileURLToPath } from 'node:url';
import { createMcpServer } from '../react-hooklink-ai/src/mcp/http';
import { versionedLoader } from '../react-hooklink-ai/src/mcp/versions';
import { sayRelease } from './release';

declare const VERSION: string;

const port = Number(process.env['PORT'] ?? 4310);
// docs/<package>/<version>/ holds each released version build.mjs fetched; an address such as /mcp?core=1.5.0 picks one.
const docs = fileURLToPath(new URL('./docs', import.meta.url));
sayRelease(createMcpServer(docs, VERSION, versionedLoader(docs)), import.meta.url).listen(port, '127.0.0.1', () => {
  console.log(`hooklink mcp ${VERSION} on 127.0.0.1:${port}`);
});
