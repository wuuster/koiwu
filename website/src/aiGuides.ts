import { aiComponentDocs } from './aiComponents';
import type { ComponentName } from './components';
import type { Guide } from './guides';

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
      { type: 'links', pages: ['mcp-server', 'hosted-mcp', 'command-line'] },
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
    title: 'MCP server', category: 'Docs for agents', does: 'your installed docs for coding agents',
    description: 'A local MCP server that answers a coding agent from the docs of the Hooklink versions installed in your project, with no network requests.',
    lead: 'A local MCP server that answers a coding agent from the docs of the Hooklink versions in your `node_modules`, so the agent stops guessing at an API from an older version it was trained on.',
    blocks: [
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
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add --transport http hooklink https://hooklink.org/mcp' },
      { type: 'p', text: 'Another client needs the address and the Streamable HTTP transport.' },
      { type: 'list', items: [
        'It has the four tools of the local server.',
        'It answers from the newest released packages. For the versions in your project, name them in the address, such as `https://hooklink.org/mcp?core=1.5.0`, or use the local server.',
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
    lead: 'List API pages, print an example or search for a phrase without starting an MCP server. It reads the docs installed in your project.',
    blocks: [
      { type: 'p', text: 'Run these from the folder containing your app. Start with the list, copy a page name exactly, then try a search when you only know the behavior.' },
      { type: 'command', code: 'npx -p @koiwu/react-hooklink-ai hooklink docs\nnpx -p @koiwu/react-hooklink-ai hooklink docs useDebounce\nnpx -p @koiwu/react-hooklink-ai hooklink search scroll lock' },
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
