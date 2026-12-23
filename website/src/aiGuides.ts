import type { ComponentName } from './components';
import type { Guide } from './guides';

/** The AI package's guides: its overview, and the three ways it serves the docs to coding agents. Its pieces have component pages. */
export type AiGuideName = 'ai' | 'mcp-server' | 'hosted-mcp' | 'command-line';
export const aiGuideNames: AiGuideName[] = ['ai', 'mcp-server', 'hosted-mcp', 'command-line'];
/** The guides the AI tab lists under "Docs for agents". */
export const agentDocNames: AiGuideName[] = ['mcp-server', 'hosted-mcp', 'command-line'];

const soon = 'Coming in Hooklink 1.5. The AI package’s first version, 0.1.0, is in the repository and installs from npm once 1.5 is released.';

const answerRoute = `// app/api/answer/route.ts: streams plain text, for useTextStream, StreamingText and MessageList
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

export async function POST(request: Request) {
  const { question } = await request.json();
  const stream = client.messages.stream(
    { model: 'claude-opus-5-6', max_tokens: 64000, messages: [{ role: 'user', content: question }] },
    { signal: request.signal }, // Stop in the browser aborts the model call too
  );
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(controller) {
        stream.on('text', (delta) => controller.enqueue(encoder.encode(delta)));
        try {
          await stream.finalMessage();
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    }),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
}`;

const toolRoute = `// app/api/tool/route.ts: asks the model to call one Hooklink tool and returns its input, for useDataAnswer and useFormSuggestions
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

export async function POST(request: Request) {
  const { tool, prompt } = await request.json(); // tool: { name, description, inputSchema } from Hooklink
  const response = await client.messages.create(
    {
      model: 'claude-opus-5-6',
      max_tokens: 16000,
      tools: [{ name: tool.name, description: tool.description, input_schema: tool.inputSchema }],
      messages: [{ role: 'user', content: prompt + '\\n\\nAnswer by calling the ' + tool.name + ' tool.' }],
    },
    { signal: request.signal },
  );
  const call = response.stop_reason === 'tool_use'
    ? response.content.find((block) => block.type === 'tool_use' && block.name === tool.name)
    : undefined;
  // Hooklink checks this input against the columns or the fields before it uses it.
  return Response.json(call && call.type === 'tool_use' ? call.input : null);
}`;

const which = {
  type: 'table' as const,
  head: ['', 'Local server', 'Hosted server', 'Command line'],
  rows: [
    ['Answers from', 'the versions you installed', 'the released packages', 'the versions you installed'],
    ['Install', 'the AI package', 'nothing', 'the AI package'],
    ['Network', 'none', 'hooklink.org', 'none'],
    ['Best for', 'everyday coding', 'trying it, or no Node', 'scripts and CI'],
  ],
};

const chat: ComponentName[] = ['MessageList', 'useTextStream', 'StreamingText', 'useStickToBottom', 'fromAISDK', 'useStreamAnnouncer'];
const tools: ComponentName[] = ['ToolCall', 'useDataAnswer', 'useFormSuggestions'];

export const aiGuides: Record<AiGuideName, Guide> = {
  ai: {
    title: 'AI pieces for React', category: 'AI package', does: 'accessible, exact, approved AI',
    description: 'React hooks and components for AI features: streamed chat that screen readers follow, tool calls a person approves, and exact answers about your data.',
    lead: 'Most AI interfaces are built fast and fail quietly. Screen readers hear nothing or every token, a model’s guess at a total is shown as fact, and a tool runs because a button was easy to press. `@koiwu/react-hooklink-ai` gives you the pieces that get those parts right, and leaves the model, the server and the look to you.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'h', text: 'Four promises' },
      { type: 'list', items: [
        '**Exact.** Questions about data are answered by the data engine. The model writes a query from column names and types; it never sees a row, and it never adds up a number. That is `useDataAnswer`.',
        '**Approved.** A tool call is shown with its real inputs and waits. Nothing runs until a person presses Approve, and the buttons name the action. That is `ToolCall`.',
        '**Heard.** Streamed answers are told to screen readers one sentence at a time, then that the answer finished: never token by token, and never silence. That is `useStreamAnnouncer`, inside `StreamingText` and `MessageList`.',
        '**Light.** No runtime dependencies, and core keeps none. Each piece is a few kilobytes gzipped, and you import only what you use. Benchmarks lists the size of each.',
      ] },
      { type: 'h', text: 'Chat and streaming' },
      { type: 'list', items: [
        '`MessageList`: the whole conversation, with tool approvals and scrolling that follows.',
        '`useTextStream`: a streamed answer read into state, with a Stop that keeps the text.',
        '`StreamingText`: the answer shown as it arrives, and told in sentences.',
        '`useStickToBottom`: follow new text until the reader scrolls up.',
        '`fromAISDK`: use all of this with the Vercel AI SDK’s `useChat`.',
        '`useStreamAnnouncer`: the announcer the others use, for your own markup.',
      ] },
      { type: 'links', pages: chat },
      { type: 'h', text: 'Tools, data and forms' },
      { type: 'list', items: [
        '`ToolCall`: approve or deny what a model wants to run.',
        '`useDataAnswer`: questions about a file, answered exactly by the data engine.',
        '`useFormSuggestions`: values a model suggests, written into the form only when accepted.',
      ] },
      { type: 'links', pages: tools },
      { type: 'h', text: 'Docs for agents' },
      { type: 'p', text: 'The same package serves Hooklink’s docs to coding agents: a local MCP server for the versions you installed, a hosted one at hooklink.org/mcp with nothing to install, and a command line for scripts.' },
      { type: 'links', pages: ['mcp-server', 'hosted-mcp', 'command-line'] },
      { type: 'h', text: 'Works with any model' },
      { type: 'p', text: 'Every piece takes text you already have, or a function you write that calls your model: the Anthropic SDK, the OpenAI SDK, a local model or your own server. With the Vercel AI SDK, `fromAISDK` turns `useChat` messages into what `MessageList` shows, without Hooklink depending on the SDK.' },
      { type: 'h', text: 'Install' },
      { type: 'command', code: 'npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink' },
      { type: 'p', text: 'Add `@koiwu/react-hooklink-data` for `useDataAnswer`, and import `@koiwu/react-hooklink-ai/styles.css` once for the components.' },
      { type: 'h', text: 'Connect your model' },
      { type: 'p', text: 'Two server routes cover every piece: one streams plain text, and one asks the model to call a Hooklink tool and returns its input. They use the Anthropic TypeScript SDK; any provider works the same way. Put your own sign-in and rate limit on them, because they spend your model budget.' },
      { type: 'code', code: answerRoute },
      { type: 'code', code: toolRoute },
      { type: 'h', text: 'What it does not do' },
      { type: 'list', items: [
        'It does not call a model, hold your API key, store a conversation or render Markdown on its own. Bring a renderer you trust for model text.',
        'The pieces have automated tests, and their scrolling is tested in three browser engines. A manual pass with VoiceOver and NVDA is planned before release.',
        'There are no eval results for the AI package yet. Evals are run as needed.',
      ] },
    ],
  },
  'mcp-server': {
    title: 'MCP server', category: 'Docs for agents', does: 'your installed docs for coding agents',
    description: 'A local MCP server that answers a coding agent from the docs of the Hooklink versions installed in your project, with no network requests.',
    lead: 'A local MCP server that answers a coding agent from the docs of the Hooklink versions in your `node_modules`, so the agent stops guessing at an API from an older version it was trained on.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp' },
      { type: 'p', text: 'For another client, run `npx @koiwu/react-hooklink-ai` over stdio in the project folder, or pass `--root <folder>`. The MCP registry listing starts it the same way.' },
      { type: 'h', text: 'Its tools' },
      { type: 'table', head: ['Tool', 'What it does'], rows: [
        ['`find_hook`', 'The hooks and components that fit a job, with an example.'],
        ['`get_page`', 'One docs page.'],
        ['`search_docs`', 'Lines of the docs holding every word of a query.'],
        ['`check_snippet`', 'Known traps in code: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number.'],
      ] },
      { type: 'p', text: 'An agent can ask `find_hook` for “debounce a search input” and get the hooks that fit, each with an example, from the version in your project.' },
      { type: 'h', text: 'Which one?' },
      which,
      { type: 'p', text: 'It reads only Hooklink’s docs; it is not a code search. Add the line from Getting started to your `AGENTS.md` as well.' },
      { type: 'links', pages: ['hosted-mcp', 'command-line', 'getting-started', 'agent-evals'] },
    ],
  },
  'hosted-mcp': {
    title: 'Hosted MCP server', category: 'Docs for agents', does: 'the docs over MCP, nothing to install',
    description: 'Connect a coding agent to the Hooklink docs at hooklink.org/mcp over MCP, with nothing to install and no key. It answers from the released packages.',
    lead: 'Connect a coding agent to `https://hooklink.org/mcp` and it answers from the docs of the released packages. It needs no key and keeps no session.',
    blocks: [
      { type: 'p', text: 'Live now. Until 1.5 is released it serves the 1.3 docs.' },
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add --transport http hooklink https://hooklink.org/mcp' },
      { type: 'p', text: 'Another client needs the address and the Streamable HTTP transport.' },
      { type: 'list', items: [
        'It has the four tools of the local server.',
        'It answers from released packages, not the versions in your project. For those, use the local server.',
        '`check_snippet` sends your code to the server. Use the local one if it must not leave your machine.',
      ] },
      { type: 'h', text: 'Which one?' },
      which,
      { type: 'links', pages: ['mcp-server', 'command-line'] },
    ],
  },
  'command-line': {
    title: 'Command line', category: 'Docs for agents', does: 'read and search the docs in a terminal',
    description: 'Read and search the docs of the installed Hooklink packages from a terminal or a CI job, with the hooklink command of the AI package.',
    lead: 'The MCP server’s lookups as a command, for scripts, CI jobs and agents that can run one. It reads the docs installed in your project.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'code', code: '# List the pages, print one, or search them\nnpx -p @koiwu/react-hooklink-ai hooklink docs\nnpx -p @koiwu/react-hooklink-ai hooklink docs useDebounce\nnpx -p @koiwu/react-hooklink-ai hooklink search scroll lock' },
      { type: 'list', items: [
        '`docs` lists the pages, `docs <name>` prints one, and `search <words>` prints the lines that hold every word.',
        '`--root <folder>` reads another project.',
        'Exit code 0 means found, 1 nothing found and 2 wrong usage, so a CI job can check for a page.',
        'Keep the `-p @koiwu/react-hooklink-ai`: `npx hooklink` alone could fetch an unrelated package where this one is not installed.',
      ] },
      { type: 'links', pages: ['mcp-server', 'hosted-mcp'] },
    ],
  },
};
