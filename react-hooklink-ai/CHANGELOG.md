# Changelog

## Unreleased (0.2.0)

- `useTextStream`, `useStickToBottom`, `StreamingText` and `MessageList` for streamed answers.
- `fromAISDK` and `statusFromAISDK`, for the messages of the AI SDK’s `useChat`.
- A `hooklink` command with `docs` and `search`, over the same docs as the MCP server.
- `useFormSuggestions`: values a model suggests, written only when accepted.

## 0.1.0

First version.

- `useStreamAnnouncer`: speaks streamed text by sentence, or once at the end.
- `ToolCall`: a tool call with its inputs and an approval step.
- `useDataAnswer`, in `./data`: a model writes a query, the data engine computes the figures.
- `hooklink-mcp`: a local MCP server over the docs of the installed Hooklink packages.
