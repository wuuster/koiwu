// Version-aware answers for the hosted server. hooklink.org holds the docs of several released versions of each
// package, and a client says which versions its project has in the server's address, such as
// https://hooklink.org/mcp?core=1.5.0&ui=0.3.0 (hooklink init writes it). Each package is answered from that
// version, or from the closest one the server holds, with a note saying so. Not part of the npm package.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readPackage, type Page } from './docs';

/** The short names a client uses in the address, and the packages they stand for. */
export const SHORT: Record<string, string> = { core: 'react-hooklink', ui: 'react-hooklink-ui', data: 'react-hooklink-data', ai: 'react-hooklink-ai' };

type Version = [number, number, number];
const parse = (text: string): Version | undefined => {
  const m = /^[\^~=v]?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(text.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
};
const compare = (a: Version, b: Version) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const show = (v: Version) => v.join('.');

/**
 * The held version to answer from: the one asked for, else the newest held one below it in the same release line
 * (the same major, or in 0.x the same minor), else the oldest held one above it in that line, else the newest held.
 */
export function pickVersion(held: readonly string[], wanted: string | undefined): { version: string; note?: string } {
  const versions = held.map((v) => [v, parse(v)] as const).filter((x): x is readonly [string, Version] => !!x[1]).sort((a, b) => compare(a[1], b[1]));
  const newest = versions.at(-1);
  if (!newest) throw new Error('no version is held');
  if (wanted === undefined) return { version: newest[0] };
  const want = parse(wanted);
  if (!want) return { version: newest[0], note: `"${wanted.slice(0, 40)}" is not a version such as 1.5.0, so the newest docs this server has, ${newest[0]}, answer.` };
  const exact = versions.find((x) => compare(x[1], want) === 0);
  if (exact) return { version: exact[0] };
  const sameLine = versions.filter(([, v]) => v[0] === want[0] && (want[0] !== 0 || v[1] === want[1]));
  const below = sameLine.filter(([, v]) => compare(v, want) < 0).at(-1);
  if (below) return { version: below[0], note: `this server has no docs for ${show(want)}, so ${below[0]}, the closest earlier version, answers. Your version may have more than these docs say.` };
  const above = sameLine.find(([, v]) => compare(v, want) > 0);
  if (above) return { version: above[0], note: `this server has no docs for ${show(want)}, so ${above[0]}, the closest later version, answers. Some of what these docs describe may be newer than your version.` };
  return { version: newest[0], note: `this server has no docs for any ${want[0] === 0 ? `0.${want[1]}` : `${want[0]}.x`} version, so ${newest[0]} answers, which may differ from yours in ways that break.` };
}

/** The versions held for each package: `<dir>/<package>/<version>/` folders, each a package as npm has it. */
export function heldVersions(dir: string): Map<string, string[]> {
  const held = new Map<string, string[]>();
  for (const name of Object.values(SHORT)) {
    const folder = join(dir, name);
    if (!existsSync(folder)) continue;
    const versions = readdirSync(folder).filter((v) => parse(v) && existsSync(join(folder, v, 'package.json')));
    if (versions.length) held.set(name, versions);
  }
  return held;
}

/** What a request's address asks for, by package, from `?core=1.5.0&ui=0.3.0`. Unknown names are left out. */
export function wantedFrom(query: URLSearchParams): Map<string, string> {
  const wanted = new Map<string, string>();
  for (const [short, name] of Object.entries(SHORT)) {
    const value = query.get(short) ?? query.get(name);
    if (value !== null && value !== '') wanted.set(name, value);
  }
  return wanted;
}

export interface Versioned {
  pages: Page[];
  /** One line for each package answered from another version than the one asked for. */
  notes: string[];
}

/**
 * Loads the pages for what a request asks for. Every package the server holds is answered, at the version picked
 * for it; the result for each combination is kept, since the docs only change with a deploy.
 */
export function versionedLoader(dir: string): (query: URLSearchParams) => Versioned {
  // Read on first use, like the single-version server: the folders only change with a deploy, which restarts it.
  let held: Map<string, string[]> | undefined;
  const packages = new Map<string, Page[]>();
  const combined = new Map<string, Page[]>();
  return (query) => {
    held ??= heldVersions(dir);
    const wanted = wantedFrom(query);
    const picks = [...held].map(([name, versions]) => ({ name, ...pickVersion(versions, wanted.get(name)) }));
    // The pages depend only on the versions picked; the notes also on what was asked, so they aren't kept.
    const key = picks.map((p) => `${p.name}@${p.version}`).join(' ');
    let pages = combined.get(key);
    if (!pages) {
      pages = picks.flatMap(({ name, version }) => {
        const id = `${name}@${version}`;
        if (!packages.has(id)) packages.set(id, readPackage(join(dir, name, version), name));
        return packages.get(id)!;
      });
      // Only held versions can be picked, so there are as many combinations as the server holds.
      combined.set(key, pages);
    }
    return { pages, notes: picks.filter((p) => p.note).map((p) => `@koiwu/${p.name}: ${p.note}`) };
  };
}
