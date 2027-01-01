const endpoint = 'https://hooklink.org/mcp';
const args = ['-y', '@koiwu/react-hooklink-ai'];
const command = 'npx ' + args.join(' ');
const json = (hooklink: object) => JSON.stringify({ mcpServers: { hooklink } }, null, 2);
const stdio = { command: 'npx', args };
const http = { url: endpoint };
const project = json({ ...stdio, args: [...args, '--root', '/absolute/path/to/project'] });
const rootNote = ' Replace `/absolute/path/to/project` with your project folder. On Windows, use forward slashes in the path.';

export interface Setup {
  instruction: string;
  value: string;
  format: 'sh' | 'json' | 'text';
}
export interface Client {
  name: string;
  logo: string;
  Local: Setup;
  Hosted: Setup;
}

function cli(name: string, logo: string, local: string, hosted: string): Client {
  return { name, logo,
    Local: { instruction: 'Run in your project folder.', value: local, format: 'sh' },
    Hosted: { instruction: 'Run in your project folder.', value: hosted, format: 'sh' },
  };
}

function editor(name: string, logo: string, instruction: string, local: string, hosted: object): Client {
  return { name, logo,
    Local: { instruction: instruction + (local === project ? rootNote : ''), value: local, format: 'json' },
    Hosted: { instruction, value: json(hosted), format: 'json' },
  };
}

export const clients: Client[] = [
  cli('Claude Code', 'claudecode.svg', 'claude mcp add hooklink -- ' + command,
    'claude mcp add --transport http hooklink ' + endpoint),
  editor('Cursor', 'cursor.svg', 'Edit `.cursor/mcp.json` in your project.', json(stdio), http),
  cli('Codex CLI', 'codex-color.svg', 'codex mcp add hooklink -- ' + command,
    'codex mcp add hooklink --url ' + endpoint),
  editor('VS Code', 'vscode.svg', 'For Copilot, edit `.mcp.json` at the workspace root. If workspace setup is unavailable, use Copilot Global in the MCP server settings.',
    json({ type: 'stdio', ...stdio }), { type: 'http', ...http }),
  {
    name: 'Claude Desktop', logo: 'claude-color.svg',
    Local: { instruction: 'Edit `claude_desktop_config.json` and restart Claude Desktop after saving.' + rootNote, value: project, format: 'json' },
    Hosted: { instruction: 'In Connectors, add a custom connector named Hooklink and paste this URL. Your workspace may require admin approval.', value: endpoint, format: 'text' },
  },
  cli('Gemini CLI', 'geminicli-color.svg', 'gemini mcp add hooklink ' + command,
    'gemini mcp add hooklink ' + endpoint + ' --transport http'),
  editor('Cline', 'cline.svg', 'In the Cline panel, open MCP Servers → Configure → Configure MCP Servers.',
    project, { type: 'streamableHttp', ...http }),
  editor('Windsurf', 'windsurf.svg', 'In Cascade’s MCP menu, choose Open MCP config file to edit `mcp_config.json`.',
    project, { serverUrl: endpoint }),
];
