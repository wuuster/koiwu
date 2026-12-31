<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# @koiwu/react-hooklink-ai docs

> Figures about your data that the model cannot get wrong, screen reader announcements for streamed text, a tool approval step, and a local MCP server.

These pages ship in the package, so they match the installed version. Paths are relative to `node_modules/@koiwu/react-hooklink-ai/docs/`.

Search [api.md](api.md) for one export and its named types, or use `get_signature`.

## Start here

- [AGENTS.md](../AGENTS.md): read first. What the package is for, imports, rules that prevent wrong results, and how to check your work.
- [@koiwu/react-hooklink-ai API](api.md): Search for the export name, then its named types.
- [Getting started](getting-started.md): What the package is, how to install it, and what each entry holds.

## Pieces

- [useDataAnswer](use-data-answer.md): Answers a question about a file with figures the data engine computes.
- [useStreamAnnouncer](use-stream-announcer.md): Tells screen readers about text that arrives in pieces, without reading it token by token.
- [ToolCall](tool-call.md): One tool call a model asked for: its real inputs as text, and an approval step when it waits for one.
- [useTextStream](use-text-stream.md): Reads a plain text stream into state: split characters joined, renders throttled, and a Stop that aborts the request.
- [StreamingText](streaming-text.md): Text that arrives in pieces, shown as it comes and spoken in whole sentences.
- [useStickToBottom](use-stick-to-bottom.md): Keeps a scrolling element at its end while content grows, until the person scrolls up to read.
- [MessageList](message-list.md): A conversation: messages named by author, answers spoken in sentences, tool approvals and scrolling that follows new text.
- [fromAISDK](from-ai-sdk.md): Turns the AI SDK’s `useChat` messages into the messages `MessageList` shows, without depending on the SDK.
- [useFormSuggestions](use-form-suggestions.md): Suggestions for a form’s fields from your model, written into the form only when the person accepts them.
- [Command line](command-line.md): The same lookups for agents and CI jobs that can run a command but not an MCP server.

## Tools

- [MCP server](mcp.md): A local Model Context Protocol server that answers a coding agent from the docs of the Hooklink versions installed in your project.
