// One-click links that add the hosted Hooklink MCP server to an editor. The README of @koiwu/react-hooklink-ai shows
// them, and a test checks that they match these, so they can't drift apart.
//
// - Cursor: cursor://anysphere.cursor-deeplink/mcp/install?name=<name>&config=<base64 of the server, without the
//   name>, and the same through https://cursor.com/en/install-mcp for pages where a cursor:// link won't open.
// - VS Code: vscode:mcp/install?<the server as JSON, with its name, URL-encoded>, opened through
//   https://insiders.vscode.dev/redirect, which hands it to the installed VS Code.
import { HOSTED_URL } from './init.js';

const base64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64');

export function cursorLink(name, server, { web = false } = {}) {
  const query = `name=${encodeURIComponent(name)}&config=${encodeURIComponent(base64(server))}`;
  return web ? `https://cursor.com/en/install-mcp?${query}` : `cursor://anysphere.cursor-deeplink/mcp/install?${query}`;
}

export function vscodeLink(name, server, { insiders = false } = {}) {
  const scheme = insiders ? 'vscode-insiders' : 'vscode';
  const link = `${scheme}:mcp/install?${encodeURIComponent(JSON.stringify({ name, ...server }))}`;
  return `https://insiders.vscode.dev/redirect?url=${encodeURIComponent(link)}`;
}

/** The links for the hosted server. */
export const hostedLinks = () => ({
  cursor: cursorLink('hooklink', { url: HOSTED_URL }, { web: true }),
  vscode: vscodeLink('hooklink', { type: 'http', url: HOSTED_URL }),
});
