<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Getting started

AI pieces for React apps: figures about your data calculated by the data engine, not the model, screen reader announcements for streamed text, a tool approval step, and a local MCP server for the Hooklink docs. It is not a chat client: bring your own model and SDK.

## Install

```bash
npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink
```

`useDataAnswer` also needs `@koiwu/react-hooklink-data`. React 18 or 19.

| Import | What is in it |
|---|---|
| `@koiwu/react-hooklink-ai` | `useStreamAnnouncer`, `ToolCall`, `useTextStream`, `StreamingText`, `useStickToBottom`, `MessageList`, `fromAISDK`, `useFormSuggestions` |
| `@koiwu/react-hooklink-ai/data` | `useDataAnswer`, `describeColumnsForModel`, `queryTool`, `validateQuery` |
| `@koiwu/react-hooklink-ai/styles.css` | The look of `ToolCall`, `StreamingText` and `MessageList` |

Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest.
