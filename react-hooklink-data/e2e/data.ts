// Big test files, written to disk once and read by the browser the way a visitor's file is. A file built in memory is not
// the same: WebKit cannot read a 120 MB one back.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADERS, csvLine, jsonLine, rowFor } from './gen';

export type Kind = 'csv' | 'ndjson' | 'json';

const here = dirname(fileURLToPath(import.meta.url));
export const dataFolder = join(here, '..', 'node_modules', '.cache', 'hooklink-data-e2e');

export interface Written {
  path: string;
  rows: number;
  bytes: number;
}

/** A file of about this many megabytes, kept between runs. Returns where it is and how many rows it has. */
export function dataFile(kind: Kind, megabytes: number): Written {
  mkdirSync(dataFolder, { recursive: true });
  const path = join(dataFolder, `rows-${megabytes}.${kind === 'csv' ? 'csv' : kind === 'ndjson' ? 'ndjson' : 'json'}`);
  const note = `${path}.rows`;
  if (existsSync(path) && existsSync(note)) {
    return { path, rows: Number(readNote(note)), bytes: statSync(path).size };
  }
  const temporary = `${path}.partial`;
  const fd = openSync(temporary, 'w');
  const target = megabytes * 1024 * 1024;
  let bytes = 0;
  let id = 0;
  const write = (text: string) => {
    bytes += writeSync(fd, text);
  };
  if (kind === 'csv') write(HEADERS.join(',') + '\n');
  if (kind === 'json') write('[\n');
  while (bytes < target) {
    let block = '';
    for (let k = 0; k < 4000; k++, id++) {
      const row = rowFor(id);
      if (kind === 'csv') block += csvLine(row);
      else if (kind === 'ndjson') block += jsonLine(row) + '\n';
      else block += (id === 0 ? '' : ',\n') + jsonLine(row);
    }
    write(block);
  }
  if (kind === 'json') write('\n]\n');
  closeSync(fd);
  renameSync(temporary, path);
  writeNote(note, String(id));
  return { path, rows: id, bytes };
}

const readNote = (path: string) => readFileSync(path, 'utf8').trim();
const writeNote = (path: string, text: string) => writeFileSync(path, text);
