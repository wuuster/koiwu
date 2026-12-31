import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { index: 'src/index.ts', data: 'src/data/index.ts' },
    format: ['esm'],
    dts: true,
    sourcemap: false, // maps held the source again: a third of the download, and most of what a search of node_modules found
    // Cleaned by the build script, since two builds write here at once.
    // These are hooks and components: a Next.js server must treat them as client code.
    banner: { js: '"use client";' },
  },
  {
    // The MCP server and the `hooklink` command, never imported by an app. They need Node and nothing else.
    entry: { mcp: 'src/mcp/cli.ts', cli: 'src/cli.ts' },
    format: ['esm'],
    platform: 'node',
    target: 'node18',
    banner: { js: '#!/usr/bin/env node' },
  },
]);
