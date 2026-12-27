import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';

/**
 * Says in each reply which version is answering, from the file `release` that setup.sh puts beside the app. It is how setup
 * tells the version it has just started from one that was never stopped. nginx takes it out of what visitors get.
 */
export function sayRelease<S extends Server>(server: S, here: string): S {
  let release = '';
  try {
    release = readFileSync(new URL('./release', here), 'utf8').trim();
  } catch {
    // Not installed by setup.sh.
  }
  if (release) server.prependListener('request', (_, res) => res.setHeader('x-hooklink-release', release));
  return server;
}
