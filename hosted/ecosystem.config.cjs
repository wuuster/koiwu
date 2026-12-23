module.exports = {
  apps: [{ name: 'hooklink-mcp', script: '/var/www/hooklink/server.mjs', env: { PORT: 4310 }, max_memory_restart: '200M' }],
};
