import { clients } from './mcpClients';
import { aiComponentDocs } from './aiComponents';
import type { ComponentName } from './components';
import type { Guide } from './guides';
import { packageVersions } from './versions';

/** The AI package's guides: its overview, and the three ways it serves the docs to coding agents. Its pieces have component pages. */
export type AiGuideName = 'ai' | 'mcp-server' | 'hosted-mcp' | 'command-line';
export const aiGuideNames: AiGuideName[] = ['ai', 'mcp-server', 'hosted-mcp', 'command-line'];
/** The guides the AI tab lists under "Docs for agents". */
export const agentDocNames: AiGuideName[] = ['mcp-server', 'hosted-mcp', 'command-line'];


const answerRoute = `// app/api/answer/route.ts: streams plain text, for useTextStream, StreamingText and MessageList
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const question = body?.question;
  if (typeof question !== 'string' || !question.trim() || question.length > 2000)
    return new Response('Send a short question.', { status: 400 });
  const stream = client.messages.stream(
    { model: 'claude-opus-5-6', max_tokens: 1024,
      output_config: { effort: 'low' }, messages: [{ role: 'user', content: question }] },
    { signal: request.signal }, // Stop in the browser aborts the model call too
  );
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(controller) {
        stream.on('text', (delta) => controller.enqueue(encoder.encode(delta)));
        try {
          const result = await stream.finalMessage();
          if (result.stop_reason === 'refusal')
            controller.enqueue(encoder.encode('\\nThe model declined this question.'));
          if (result.stop_reason === 'max_tokens')
            controller.enqueue(encoder.encode('\\nAnswer cut short. Try a narrower question.'));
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
  const body = await request.json().catch(() => null);
  const tool = body?.tool;
  const prompt = body?.prompt;
  if (!['query_data', 'suggest_fields'].includes(tool?.name) ||
      tool.inputSchema?.type !== 'object' || typeof tool.description !== 'string' ||
      typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000)
    return new Response('Invalid tool request.', { status: 400 });

  try {
    const response = await client.messages.create({
      model: 'claude-opus-5-6',
      max_tokens: 2048,
      output_config: { effort: 'low' },
      tools: [{ name: tool.name, description: tool.description, input_schema: tool.inputSchema }],
      messages: [{ role: 'user', content: prompt + '\\nAnswer using the supplied tool.' }],
    }, { signal: request.signal });
    if (response.stop_reason === 'refusal')
      return new Response('The model declined this request.', { status: 422 });
    if (response.stop_reason !== 'tool_use') return Response.json(null);
    const call = response.content.find(block => block.type === 'tool_use' && block.name === tool.name);
    return Response.json(call?.type === 'tool_use' ? call.input : null);
  } catch (error) {
    const limited = error instanceof Anthropic.APIError && error.status === 429;
    return new Response(limited ? 'Try again later.' : 'Model unavailable.', {
      status: limited ? 429 : 502,
    });
  }
}`;

const which = {
  type: 'table' as const,
  head: ['', 'Local server', 'Hosted server', 'Command line'],
  rows: [
    ['Answers from', 'the versions you installed', 'the newest release, or versions you name', 'the versions you installed'],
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
    description: 'React hooks and components for AI features: streamed chat that screen readers follow, tool calls a person approves, and computed answers about your data.',
    lead: 'Most AI interfaces are built fast and fail quietly. Screen readers hear nothing or every token, a model’s guess at a total is shown as fact, and a tool runs because a button was easy to press. `@koiwu/react-hooklink-ai` gives you the pieces that get those parts right, and leaves the model, the server and the look to you.',
    blocks: [
      { type: 'h', text: 'Four promises' },
      { type: 'list', items: [
        '**Computed.** Questions about data are answered by the data engine. The model writes a query from column names and types; it never sees a row, and it never adds up a number. That is `useDataAnswer`.',
        '**Approved.** A tool call is shown with its real inputs and waits. Nothing runs until a person presses Approve, and the buttons name the action. That is `ToolCall`.',
        '**Heard.** Streamed answers are told to screen readers one sentence at a time, then that the answer finished: never token by token, and never silence. That is `useStreamAnnouncer`, inside `StreamingText` and `MessageList`.',
        '**Light.** React and Hooklink core are peers. Add the data package for file questions. Each piece is a few kilobytes gzipped, and you import only what you use. Benchmarks lists the size of each.',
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
        '`useDataAnswer`: questions about a file, computed locally. Counts and integer or decimal sums are exact.',
        '`useFormSuggestions`: values a model suggests, written into the form only when accepted.',
      ] },
      { type: 'links', pages: tools },
      { type: 'h', text: 'Docs for agents' },
      { type: 'p', text: 'The same package serves Hooklink’s docs to coding agents: a local MCP server for the versions you installed, a hosted one at hooklink.org/mcp with nothing to install, and a command line for scripts.' },
      { type: 'links', pages: ['hooklink-init', 'mcp-server', 'hosted-mcp', 'command-line', 'claude-code-plugin'] },
      { type: 'h', text: 'Works with any model' },
      { type: 'p', text: 'Every piece takes text you already have, or a function you write that calls your model: the Anthropic SDK, the OpenAI SDK, a local model or your own server. With the Vercel AI SDK, `fromAISDK` turns `useChat` messages into what `MessageList` shows, without Hooklink depending on the SDK.' },
      { type: 'h', text: 'Install' },
      { type: 'command', code: 'npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink' },
      { type: 'p', text: 'Add `@koiwu/react-hooklink-data` for `useDataAnswer`, and import `@koiwu/react-hooklink-ai/styles.css` once for the components.' },
      { type: 'h', text: 'Connect your model' },
      { type: 'p', text: 'Use the first pair for streamed text and the second for structured answers. In a Next.js app, put the React examples in client components and install the SDK on the server. Set `ANTHROPIC_API_KEY` only on the server.' },
      { type: 'command', code: 'npm install @anthropic-ai/sdk' },
      { type: 'p', text: 'These examples assume a protected route. Require sign-in, cap the request body and rate-limit calls before they reach the model. Choose a model allowed by your data policy. The output limits here budget 1,024 tokens for a short answer and 2,048 for structured fields. Adjust them to your task.' },
      { type: 'h', text: 'Stream an answer to React' },
      { type: 'p', text: 'Ask sends a question to `/api/answer`. The route converts provider events to plain text. Stop cancels the fetch and leaves the text already on screen.' },
      { type: 'code', code: aiComponentDocs.useTextStream.example.code },
      { type: 'code', code: answerRoute },
      { type: 'h', text: 'Ask a question about a file' },
      { type: 'p', text: 'Pass a CSV with `city` and `amount` columns to `AskPayments`. The hook builds `query_data` from the column names and types. Your model callback sends the tool and question to `/api/tool`. The returned query runs locally, so the rows stay in the browser.' },
      { type: 'code', code: aiComponentDocs.useDataAnswer.example.code },
      { type: 'p', text: '`useFormSuggestions` supplies `suggest_fields` instead. Send its context as `prompt`. That context leaves the browser, so remove private text first. The route accepts only these two names and returns proposed input. Hooklink validates the result before using it.' },
      { type: 'code', code: toolRoute },
      { type: 'p', text: 'Treat browser-supplied schemas as untrusted. For a fixed form, define the allowed fields on the server. Never execute an action based on the model response alone.' },
      { type: 'links', pages: ['useTextStream','useDataAnswer','useFormSuggestions','benchmarks'] },
      { type: 'h', text: 'What it does not do' },
      { type: 'list', items: [
        'It does not call a model, hold your API key, store a conversation or render Markdown on its own. Bring a renderer you trust for model text.',
        'The pieces have automated tests, and their scrolling is tested in Chromium, Firefox and WebKit.',
      ] },
    ],
  },
  'mcp-server': {
    title: 'Connect Your AI Coding Assistant', category: 'Docs for agents', does: 'MCP setup',
    description: 'Set up Hooklink MCP in Claude Code, Cursor, Codex CLI, VS Code, Claude Desktop, Gemini CLI, Cline or Windsurf. Choose local or hosted docs.',
    lead: 'Give your assistant the exact Hooklink signatures and examples it needs. Choose one MCP connection per project.',
    blocks: [
      { type: 'p', text: '**Local** reads the packages in your project. Install Node.js and the Hooklink packages you use first. `npx -y` can download the server without asking. The server reads docs on your machine.' },
      { type: 'p', text: '**Hosted** uses the latest published docs by default. No install or API key required. Requests go to hooklink.org, including any code sent to `check_snippet`.' },
      { type: 'h', text: 'Choose your assistant' },
      { type: 'client-setup', clients },
      { type: 'h', text: 'Check the connection' },
      { type: 'p', text: 'Reload your assistant, enable the Hooklink tools and try this prompt. For local setup, install `@koiwu/react-hooklink` in your project first.' },
      { type: 'copy', title: 'Verification prompt', value: 'Use the Hooklink MCP tool get_signature for useDebounce. Show the exact TypeScript signature and the package version returned by the tool.' },
      { type: 'p', text: 'Look for a `get_signature` tool call and a signature with a value and delay. If the local server cannot find your packages, set `--root` to the absolute project path.' },
      { type: 'h', text: 'Another client' },
      { type: 'p', text: 'Use Streamable HTTP with `https://hooklink.org/mcp` or run the local server over stdio from the project folder.' },
      { type: 'command', code: 'npx -y @koiwu/react-hooklink-ai' },
      { type: 'h', text: 'Its tools' },
      { type: 'table', head: ['Tool', 'What it does'], rows: [
        ['`find_hook`', 'The hooks and components that fit a job, with an example.'],
        ['`get_page`', 'One docs page, by page or export name.'],
        ['`get_signature`', 'The exact props, options and return type of one export.'],
        ['`search_docs`', 'The sections of the docs that best match a query.'],
        ['`check_snippet`', 'Known mistakes in a piece of code, each with the lint rule that catches it: a decimal column with no scale, a missing stylesheet, the inspector outside development, an exact total turned into a number.'],
      ] },
      { type: 'p', text: 'An agent can ask `find_hook` for “debounce a search input” and get the hooks that fit, each with an example, from the version in your project.' },
      { type: 'h', text: 'Which one?' },
      which,
      { type: 'p', text: 'It reads only Hooklink’s docs; it is not a code search. Add the line from Getting started to your `AGENTS.md` as well.' },
      { type: 'links', pages: ['hosted-mcp', 'command-line', 'hooklink-init', 'agent-evals'] },
    ],
  },
  'hosted-mcp': {
    title: 'Hosted MCP server', category: 'Docs for agents', does: 'the docs over MCP, nothing to install',
    description: 'Connect a coding agent to the Hooklink docs at hooklink.org/mcp over MCP, with nothing to install and no key. It answers from the released packages.',
    lead: 'Connect a coding agent to `https://hooklink.org/mcp` and it answers from the docs of the released packages. It needs no key and keeps no session.',
    blocks: [
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add --transport http hooklink https://hooklink.org/mcp' },
      { type: 'h', text: 'Other clients' },
      { type: 'list', items: [
        '**Cursor**: [add to Cursor](https://cursor.com/en/install-mcp?name=hooklink&config=eyJ1cmwiOiJodHRwczovL2hvb2tsaW5rLm9yZy9tY3AifQ%3D%3D).',
        '**VS Code**: [add to VS Code](https://insiders.vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522hooklink%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fhooklink.org%252Fmcp%2522%257D).',
        '**Codex**: run `codex mcp add hooklink --url https://hooklink.org/mcp`.',
        '**ChatGPT**: on the web, add a custom MCP server in Plugins and give it `https://hooklink.org/mcp`. Your plan or workspace may limit who can add one.',
        '**Anything else**: use the address with the Streamable HTTP transport.',
      ] },
      { type: 'h', text: 'Match your versions' },
      { type: 'p', text: 'By default, it answers from the newest release. To get answers for the versions you use, name them in the address: `core`, `ui`, `data` or `ai`.' },
      { type: 'code', code: `claude mcp add --transport http hooklink "https://hooklink.org/mcp?core=${packageVersions.core}&ui=${packageVersions.ui}"` },
      { type: 'p', text: 'If the server doesn’t have a version you name, it uses the closest one and says so in its answer. This command writes the address for you.' },
      { type: 'command', code: 'npx @koiwu/hooklink-init --mcp hosted' },
      { type: 'p', text: 'Without `--mcp`, it sets up the hosted server only if your project doesn’t have `@koiwu/react-hooklink-ai`. If it does, it sets up the local server that comes with that package.' },
      { type: 'h', text: 'Good to know' },
      { type: 'list', items: [
        'It has the five tools of the local server.',
        '`check_snippet` sends your code to the server. Use the local one if it must not leave your machine.',
      ] },
      { type: 'h', text: 'Which one?' },
      which,
      { type: 'links', pages: ['mcp-server', 'command-line', 'hooklink-init'] },
    ],
  },
  'command-line': {
    title: 'Command line', category: 'Docs for agents', does: 'docs, setup and checks in a terminal',
    description: 'Read and search the installed Hooklink docs, set up a project, check your code and measure imports with the hooklink command of the AI package.',
    lead: 'Read the docs installed in your project without starting an MCP server. The same command also sets up a project, checks your code and measures what you import.',
    blocks: [
      { type: 'h', text: 'Read the docs' },
      { type: 'p', text: 'Run these from the folder containing your app. Start with the list, copy a page name exactly, then try a search when you only know the behavior.' },
      { type: 'command', code: 'npx -p @koiwu/react-hooklink-ai hooklink docs\nnpx -p @koiwu/react-hooklink-ai hooklink docs useDebounce\nnpx -p @koiwu/react-hooklink-ai hooklink search scroll lock' },
      { type: 'list', items: [
        '`docs` lists the pages, `docs <name>` prints one, and `search <words>` prints the lines that hold every word.',
        '`--root <folder>` reads another project.',
        'Exit code 0 means found, 1 nothing found and 2 wrong usage, so a CI job can check for a page.',
        'Keep the `-p @koiwu/react-hooklink-ai`: `npx hooklink` alone could fetch an unrelated package where this one is not installed.',
      ] },
      { type: 'h', text: 'Set up, check and measure' },
      { type: 'command', code: 'npx -p @koiwu/react-hooklink-ai hooklink init\nnpx -p @koiwu/react-hooklink-ai hooklink check\nnpx -p @koiwu/react-hooklink-ai hooklink size' },
      { type: 'p', text: 'These run `@koiwu/hooklink-init` and `@koiwu/hooklink-check`. If your project doesn’t have them, `npx` fetches them and asks first. Options pass through, such as `hooklink init --dry-run`.' },
      { type: 'links', pages: ['hooklink-init', 'hooklink-check', 'bundle-size', 'mcp-server'] },
    ],
  },
};
