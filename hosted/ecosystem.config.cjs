const { existsSync } = require('node:fs');

const app = '/var/www/hooklink';

module.exports = {
  apps: [
    { name: 'hooklink-mcp', script: `${app}/server.mjs`, env: { PORT: 4310 }, max_memory_restart: '200M' },
    // The docs chatbot, in a process of its own, so that a fault in it can't take the MCP server down. It is not in a
    // build made with --mcp-only.
    ...(existsSync(`${app}/ask.mjs`)
      ? [{ name: 'hooklink-ask', script: `${app}/ask.mjs`, node_args: '--disable-warning=ExperimentalWarning', env: { PORT: 4311 }, max_memory_restart: '300M', exp_backoff_restart_delay: 1000 }]
      : []),
  ],
};
