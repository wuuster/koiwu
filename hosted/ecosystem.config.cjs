module.exports = {
  apps: [
    { name: 'hooklink-mcp', script: '/var/www/hooklink/server.mjs', env: { PORT: 4310 }, max_memory_restart: '200M' },
    // The usage counter behind /e. Python's standard library only.
    {
      name: 'hooklink-counter',
      script: '/var/www/hooklink/counter/counter.py',
      interpreter: 'python3',
      env: { PORT: 4311, DB: '/var/lib/hooklink-counter/counter.db' },
      max_memory_restart: '100M',
    },
  ],
};
