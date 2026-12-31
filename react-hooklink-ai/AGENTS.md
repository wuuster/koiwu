# @koiwu/react-hooklink-ai: notes for coding agents

AI pieces for a React app that already has a model to call. Not a chat client and not a model SDK.

## Looking things up

If the Hooklink MCP server is connected, ask it before reading built files or whole docs folders: `get_signature` for
exact props and options, `get_page` for usage, `search_docs` for how pieces fit, `check_snippet` for known traps.
Skip what you already know. Offline, search [docs/api.md](docs/api.md) for one export and its named types.

## Which one

| The person wants | Use | Page |
|---|---|---|
| People can ask about a file or a table of data | `useDataAnswer` from `@koiwu/react-hooklink-ai/data` | [docs/use-data-answer.md](docs/use-data-answer.md) |
| Streamed text to work with screen readers | `useStreamAnnouncer` | [docs/use-stream-announcer.md](docs/use-stream-announcer.md) |
| A model's tool call to wait for the person's approval | `ToolCall` | [docs/tool-call.md](docs/tool-call.md) |
| A streamed answer read into state, with Stop | `useTextStream` | [docs/use-text-stream.md](docs/use-text-stream.md) |
| Streamed text on screen | `StreamingText` | [docs/streaming-text.md](docs/streaming-text.md) |
| A chat or log that follows new text | `useStickToBottom` | [docs/use-stick-to-bottom.md](docs/use-stick-to-bottom.md) |
| A list of chat messages | `MessageList` | [docs/message-list.md](docs/message-list.md) |
| Docs from a terminal or CI, without MCP | `npx -p @koiwu/react-hooklink-ai hooklink search <words>` | [docs/command-line.md](docs/command-line.md) |
| `useChat` from the AI SDK | `fromAISDK` with `MessageList` | [docs/from-ai-sdk.md](docs/from-ai-sdk.md) |
| A model to help fill in a form | `useFormSuggestions` | [docs/use-form-suggestions.md](docs/use-form-suggestions.md) |

## Two rules

1. **Never announce every token.** No `aria-live`, `role="status"` or `role="log"` around streaming text. Pass the text and its status to `useStreamAnnouncer`, which speaks sentences or the end.
2. **Never show a figure the model worked out.** Any number that comes from data goes through `useDataAnswer`, so the engine computes it. Declare decimal columns with their scale.

## Check

- `ToolCall` runs nothing. Run the tool only from `onApprove`, and check approval on the server too.
- `ToolCall` needs `@koiwu/react-hooklink-ai/styles.css` for its look.
- Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest.
