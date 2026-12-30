// Builds the docs/ folder that ships in each package for coding agents, from the package's README.md.
// The README stays the one source for every section it has: a generated page is that section, with its links
// made to work from inside node_modules. Pages written by hand (AGENTS.md, and the docs/ pages listed as `manual`)
// are left alone; docs/index.md lists all of them, one line each.
//
//   node scripts/agent-docs.mjs            write the generated pages and docs/index.md for every package
//   node scripts/agent-docs.mjs --check    fail if any of them is out of date, or a page or a @see link is missing
//
// Each core hook also carries its page's first example as an `@example`.
// Each export that has a page carries `@see node_modules/<package>/docs/<page>` in its doc comment, so an agent
// reading the type declarations finds the page. --check makes sure every one does.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MARK = '<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->';

/**
 * `pages` are made from README sections: `sections` are "## " headings taken whole (with their "### " parts).
 * `split` makes one page per "### " heading under a "## " heading, in `dir`, named by `name` (the heading itself,
 * or its slug). `see` names the exports whose doc comments point at a page, by the source file that declares them.
 */
export const PACKAGES = {
  'react-hooklink': {
    name: '@koiwu/react-hooklink',
    summary: 'Small, typed React hooks for state, saved state, timing, the DOM, accessibility, forms, async work and context.',
    manual: [
      { file: 'choosing-a-hook.md', group: 'Start here' },
      { file: 'recipes.md', group: 'Start here' },
      { file: 'gotchas.md', group: 'Start here' },
    ],
    pages: [
      { file: 'getting-started.md', title: 'Getting started', sections: ['Install', "What's inside", 'What hooks return'], group: 'Start here', description: 'Install, every hook by group, and what the hooks return.' },
      { file: 'server-rendering.md', title: 'Server rendering', sections: ['Server rendering'], group: 'Guides', description: 'What every hook returns on the server, where there is no window.' },
      { file: 'developer-tools.md', title: 'Developer tools (experimental)', sections: ['Developer tools (experimental)'], group: 'Guides' },
      { file: 'accessibility.md', title: 'Accessibility hooks', intro: 'Accessibility', group: 'Guides' },
      { file: 'forms.md', title: 'Form hooks', intro: 'Forms', group: 'Guides' },
    ],
    split: [
      { heading: 'State', dir: 'hooks', name: 'heading' },
      { heading: 'Timing and callbacks', dir: 'hooks', name: 'heading' },
      { heading: 'Browser and DOM', dir: 'hooks', name: 'heading' },
      { heading: 'Accessibility', dir: 'hooks', name: 'heading', seeAlso: 'accessibility.md' },
      { heading: 'Forms', dir: 'hooks', name: 'heading', seeAlso: 'forms.md' },
      { heading: 'Async and reducers', dir: 'hooks', name: 'heading' },
      { heading: 'Context', dir: 'hooks', name: 'heading' },
    ],
    // Every hook page's export, declared in src/<name>.ts(x).
    see: 'split-by-file',
  },
  'react-hooklink-ui': {
    name: '@koiwu/react-hooklink-ui',
    summary: 'Accessible React form components, a data table for very large files, and charts, with one plain stylesheet per entry.',
    manual: [{ file: 'names-and-words.md', group: 'Start here' }],
    pages: [
      { file: 'getting-started.md', title: 'Getting started', sections: ['Install'], lead: true, group: 'Start here', description: 'What the package is, how to install it, and a first form.' },
      { file: 'components.md', title: 'Form components', sections: ['Components'], only: 'intro', group: 'Forms' },
      { file: 'table.md', title: 'Data table', sections: ['Data table'], group: 'Data table and charts' },
      { file: 'charts.md', title: 'Charts', sections: ['Charts'], group: 'Data table and charts' },
      { file: 'styling.md', title: 'Styling and the stylesheets', sections: ['Styling'], group: 'Start here' },
      { file: 'accessibility.md', title: 'Accessibility', sections: ['Accessibility', 'Size'], group: 'Guides', description: 'What is built in, what it is tested with and what is left to your page, and what each part costs in size.' },
    ],
    split: [{ heading: 'Components', dir: 'components', name: 'slug', group: 'Forms' }],
    descriptions: {
      'components/progress-loading-steps-and-pages.md': 'ProgressBar, Skeleton, Steps and Pagination.',
      'components/combobox.md': 'A text input with a list of options that narrows as the person types, following the ARIA combobox pattern.',
      'components/numbers-and-money.md': 'NumberField, and CurrencyField, which holds the amount as a decimal string.',
      'components/slider.md': 'A native range input with the number shown beside it.',
    },
    see: {
      'src/forms/text.tsx': 'components.md',
      'src/forms/choice.tsx': 'components.md',
      'src/forms/actions.tsx': 'components/errors.md',
      'src/forms/Field.tsx': 'components.md',
      'src/forms/number.tsx': 'components/numbers-and-money.md',
      'src/forms/search.tsx': 'components/search.md',
      'src/forms/display.tsx': 'components/progress-loading-steps-and-pages.md',
      'src/forms/range.tsx': 'components/slider.md',
      'src/forms/navigation.tsx': 'components/progress-loading-steps-and-pages.md',
      'src/forms/tooltip.tsx': 'components/tooltip.md',
      'src/forms/Combobox.tsx': 'components/combobox.md',
      'src/forms/FileDrop.tsx': 'components/filedrop.md',
      'src/table/DataTable.tsx': 'table.md',
      'src/table/filters.tsx': 'table.md',
      'src/charts/charts.tsx': 'charts.md',
      'src/charts/charts2.tsx': 'charts.md',
    },
  },
  'react-hooklink-data': {
    name: '@koiwu/react-hooklink-data',
    summary: 'Open CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser, with an engine in a Web Worker, exact decimals and React hooks.',
    manual: [{ file: 'worker-setup.md', group: 'Start here' }],
    pages: [
      { file: 'getting-started.md', title: 'Getting started', sections: ['Install', 'Quick start'], lead: true, group: 'Start here', description: 'What the package is, how to install it, and a table of a file in one component.' },
      { file: 'data-engine.md', title: 'The data engine', sections: ['How it works', 'Entry points', 'Opening files', 'Errors, limits and memory', 'Limits and known behavior', 'Measured speed'], group: 'Engine', description: 'How files are read, the entry points, formats and options, errors and memory, known limits and measured speed.' },
      { file: 'column-types.md', title: 'Column types', sections: ['Column types'], group: 'Engine' },
      { file: 'queries.md', title: 'Sorting, filtering, search, selection and summaries', sections: ['Sorting, filtering and search', 'Selection', 'Summaries', 'Starting state and reset'], group: 'Reading data' },
      { file: 'chart-data.md', title: 'Chart data', sections: ['Chart data'], group: 'Reading data' },
      { file: 'editing-and-export.md', title: 'Editing and export', sections: ['Editing', 'Export'], group: 'Changing data', description: 'Edits as an overlay with undo and redo, and exports that stream the rows a query matches.' },
      { file: 'testing.md', title: 'Without React, and in tests', sections: ['Without React, and in tests'], group: 'Guides', description: 'The engine in the calling thread, for tests and Node scripts, and your own source behind the hooks.' },
    ],
    split: [],
    see: {
      'src/index.ts': 'data-engine.md',
      'src/engine.ts': 'testing.md',
      'src/react/use-data-source.ts': 'data-engine.md',
      'src/react/use-data-view.ts': 'queries.md',
      'src/react/use-data-view-state.ts': 'queries.md',
      'src/react/use-saved-view.ts': 'chart-data.md',
      'src/react/use-data-history.ts': 'editing-and-export.md',
    },
  },
  'react-hooklink-ai': {
    name: '@koiwu/react-hooklink-ai',
    summary: 'Figures about your data that the model cannot get wrong, screen reader announcements for streamed text, a tool approval step, and a local MCP server.',
    manual: [],
    pages: [
      { file: 'getting-started.md', title: 'Getting started', sections: ['Install'], lead: true, group: 'Start here', description: 'What the package is, how to install it, and what each entry holds.' },
      { file: 'use-data-answer.md', title: 'useDataAnswer', sections: ['useDataAnswer'], group: 'Pieces' },
      { file: 'use-stream-announcer.md', title: 'useStreamAnnouncer', sections: ['useStreamAnnouncer'], group: 'Pieces' },
      { file: 'tool-call.md', title: 'ToolCall', sections: ['ToolCall'], group: 'Pieces' },
      { file: 'use-text-stream.md', title: 'useTextStream', sections: ['useTextStream'], group: 'Pieces' },
      { file: 'streaming-text.md', title: 'StreamingText', sections: ['StreamingText'], group: 'Pieces' },
      { file: 'use-stick-to-bottom.md', title: 'useStickToBottom', sections: ['useStickToBottom'], group: 'Pieces' },
      { file: 'message-list.md', title: 'MessageList', sections: ['MessageList'], group: 'Pieces' },
      { file: 'from-ai-sdk.md', title: 'fromAISDK', sections: ['fromAISDK'], group: 'Pieces' },
      { file: 'use-form-suggestions.md', title: 'useFormSuggestions', sections: ['useFormSuggestions'], group: 'Pieces' },
      { file: 'command-line.md', title: 'Command line', sections: ['Command line'], group: 'Pieces' },
      { file: 'mcp.md', title: 'MCP server', sections: ['MCP server'], group: 'Tools' },
    ],
    split: [],
    see: {
      'src/useStreamAnnouncer.ts': 'use-stream-announcer.md',
      'src/ToolCall.tsx': 'tool-call.md',
      'src/data/useDataAnswer.ts': 'use-data-answer.md',
      'src/useTextStream.ts': 'use-text-stream.md',
      'src/useStickToBottom.ts': 'use-stick-to-bottom.md',
      'src/StreamingText.tsx': 'streaming-text.md',
      'src/MessageList.tsx': 'message-list.md',
      'src/fromAISDK.ts': 'from-ai-sdk.md',
      'src/useFormSuggestions.ts': 'use-form-suggestions.md',
    },
  },
};

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[`'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** GitHub's anchor for a heading, which is how the README links to its own sections. */
const anchor = (text) =>
  text
    .toLowerCase()
    .replace(/[`]/g, '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-');

/** Splits a README into "## " sections, each with its intro and "### " parts. Code fences are respected. */
export function parse(readme) {
  const lines = readme.split('\n');
  const sections = [];
  let current = null;
  let part = null;
  let fence = false;
  for (const line of lines) {
    if (/^```/.test(line)) fence = !fence;
    const h2 = !fence && /^## (.+)$/.exec(line);
    const h3 = !fence && /^### (.+)$/.exec(line);
    if (h2) {
      current = { title: h2[1], intro: [], parts: [] };
      part = null;
      sections.push(current);
    } else if (h3 && current) {
      part = { title: h3[1], lines: [] };
      current.parts.push(part);
    } else if (part) part.lines.push(line);
    else if (current) current.intro.push(line);
  }
  const lead = [];
  for (const line of lines) {
    if (/^## /.test(line)) break;
    if (!/^# /.test(line)) lead.push(line);
  }
  return { sections, lead: lead.join('\n') };
}

const trim = (text) => text.replace(/^\n+|\s+$/g, '');

/** The first sentence of a page's text, for its line in the index. */
function firstSentence(markdown) {
  let fence = false;
  const paragraph = [];
  for (const line of markdown.split('\n')) {
    if (/^```/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    if (!line.trim()) {
      if (paragraph.length) break;
      continue;
    }
    if (/^(#|<!--|\||>|-\s|\d+\.\s)/.test(line.trim()) || /^\s/.test(line)) {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(line.trim());
  }
  const text = paragraph.join(' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '');
  let code = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '`') code = !code;
    else if (!code && text[i] === '.' && (i + 1 === text.length || text[i + 1] === ' ')) return text.slice(0, i + 1);
  }
  return text;
}

/**
 * The signatures behind a page, from the package's docs/spec.json: each export the page documents, then the types
 * those name, two steps deep. It is what an agent would otherwise dig out of the built files.
 */
export function signatures(spec, file) {
  const byName = new Map();
  for (const entry of spec.exports) if (!byName.has(entry.name)) byName.set(entry.name, entry);
  const roots = spec.exports.filter((e) => e.docs === `docs/${file}` && e.kind !== 'type');
  const seen = new Set();
  const out = [];
  let level = roots;
  for (let depth = 0; depth <= 2 && level.length; depth++) {
    const next = [];
    for (const entry of level) {
      if (seen.has(entry.name)) continue;
      seen.add(entry.name);
      out.push(entry.signature);
      for (const [word] of entry.signature.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\b[A-Z][A-Za-z0-9]+\b/g)) {
        const named = byName.get(word);
        if (named?.kind === 'type' && !seen.has(word)) next.push(named);
      }
    }
    level = next;
  }
  return out.length ? ['## Signatures', '', 'Every prop, option and return value of what is on this page, from `spec.json`.', '', '```ts', out.join('\n\n'), '```'].join('\n') : '';
}

function build(dir, config) {
  const pkgDir = join(ROOT, dir);
  const readme = readFileSync(join(pkgDir, 'README.md'), 'utf8');
  const { sections, lead } = parse(readme);
  const specFile = join(pkgDir, 'docs', 'spec.json');
  const spec = existsSync(specFile) ? JSON.parse(readFileSync(specFile, 'utf8')) : null;
  const find = (title) => {
    const section = sections.find((s) => s.title === title);
    if (!section) throw new Error(`${dir}/README.md has no "## ${title}" section`);
    return section;
  };

  // Where each README heading ends up, so that "#anchor" links can point at the right page.
  const pages = [];
  const anchors = new Map();
  for (const spec of config.pages) {
    const page = { ...spec, body: [] };
    if (spec.lead) page.body.push(trim(lead.replace(/^> \*\*Coding agents:\*\*.*\n?/m, '')));
    if (spec.intro) {
      const section = find(spec.intro);
      page.body.push(trim(section.intro.join('\n')));
      anchors.set(anchor(section.title), spec.file);
    }
    for (const title of spec.sections ?? []) {
      const section = find(title);
      anchors.set(anchor(title), spec.file);
      const text = [`## ${section.title}`, '', trim(section.intro.join('\n'))];
      if (spec.only !== 'intro') {
        for (const part of section.parts) {
          anchors.set(anchor(part.title), spec.file);
          text.push('', `### ${part.title}`, '', trim(part.lines.join('\n')));
        }
      }
      page.body.push(text.join('\n'));
    }
    pages.push(page);
  }
  for (const spec of config.split) {
    const section = find(spec.heading);
    for (const part of section.parts) {
      const file = `${spec.dir}/${spec.name === 'slug' ? slug(part.title) : part.title}.md`;
      anchors.set(anchor(part.title), file);
      const seeAlso = spec.seeAlso ? `\n\nRead [${spec.heading} hooks](#${anchor(spec.heading)}) first: it holds what every hook in this group shares.` : '';
      pages.push({ file, title: part.title, group: spec.group ?? spec.heading, export: spec.name === 'heading' ? part.title : null, description: config.descriptions?.[file], body: [trim(part.lines.join('\n')) + seeAlso] });
    }
  }

  const fixLinks = (text, file) =>
    text.replace(/\]\(([^)\s]+)\)/g, (whole, target) => {
      if (/^[a-z]+:/i.test(target)) return whole;
      const from = posix.dirname(`docs/${file}`);
      if (target.startsWith('#')) {
        const page = anchors.get(target.slice(1));
        if (!page) return whole;
        const to = posix.relative(from, `docs/${page}`) || posix.basename(page);
        return `](${to}${target})`;
      }
      // A sibling package's README: its AGENTS.md, which sits beside it in node_modules and in the repository.
      const sibling = /^\.\.\/(react-hooklink(?:-[a-z]+)?)\/README\.md(#.*)?$/.exec(target);
      if (sibling) return `](${posix.relative(from, `../${sibling[1]}/AGENTS.md`)})`;
      return `](${posix.relative(from, target)})`;
    });

  const out = new Map();
  for (const page of pages) {
    const body = fixLinks(page.body.filter(Boolean).join('\n\n'), page.file);
    const types = spec ? signatures(spec, page.file) : '';
    out.set(page.file, `${MARK}\n\n# ${page.title}\n\n${body}\n${types ? `\n${types}\n` : ''}`);
    page.description = page.description ?? firstSentence(body);
  }

  // The index: like llms.txt, one line per page with what it is for.
  const groups = new Map();
  const add = (group, line) => groups.set(group, [...(groups.get(group) ?? []), line]);
  add('Start here', `- [AGENTS.md](../AGENTS.md): read first. What the package is for, imports, rules that prevent wrong results, and how to check your work.`);
  for (const manual of config.manual) {
    const text = readFileSync(join(pkgDir, 'docs', manual.file), 'utf8');
    const title = /^# (.+)$/m.exec(text)?.[1] ?? manual.file;
    add(manual.group, `- [${title}](${manual.file}): ${firstSentence(text.replace(/^# .+$/m, ''))}`);
  }
  for (const page of pages) add(page.group, `- [${page.title}](${page.file}): ${page.description}`);
  const index = [MARK, '', `# ${config.name} docs`, '', `> ${config.summary}`, ''];
  index.push(`These pages ship in the package, so they match the installed version. Paths are relative to \`node_modules/${config.name}/docs/\`.`, '');
  if (spec) index.push('[spec.json](spec.json) holds every export with its signature, import path and example. Look there before reading built files.', '');
  for (const [group, list] of groups) index.push(`## ${group}`, '', ...list, '');
  out.set('index.md', index.join('\n'));
  return { out, pages };
}

/** The @see line each export with a page should carry. */
const seeLine = (config, page) => `@see node_modules/${config.name}/docs/${page}`;

function seeTargets(dir, config, pages) {
  const pkgDir = join(ROOT, dir);
  if (config.see === 'split-by-file') {
    return pages
      .filter((p) => p.export)
      .map((p) => {
        const file = ['ts', 'tsx'].map((ext) => `src/${p.export}.${ext}`).find((f) => existsSync(join(pkgDir, f)));
        return { file, page: p.file, name: p.export, example: firstExample(p.body.join('\n\n')) };
      });
  }
  return Object.entries(config.see).map(([file, page]) => ({ file, page, name: null }));
}

/** Adds the @see line to the doc comment of each exported function or component in a file. Returns the new text. */
export function addSee(code, line, name) {
  // A one-line comment on an export becomes a block, so the @see line has somewhere to go.
  const decl = name ? `export (?:function|const) ${name}\\b` : 'export (?:function|const) [A-Za-z]\\w*';
  code = code.replace(new RegExp(`/\\*\\* ((?:(?!\\*/).)+?) \\*/(\\s*\\n${decl})`, 'g'), (whole, text, rest) =>
    text.includes('@see node_modules/') ? whole : `/**\n * ${text}\n */${rest}`,
  );
  const re = name
    ? new RegExp(`(/\\*\\*(?:(?!\\*/)[\\s\\S])*?)(\\n\\s*\\*/)(\\s*\\nexport (?:function|const) ${name}\\b)`, 'g')
    : /(\/\*\*(?:(?!\*\/)[\s\S])*?)(\n\s*\*\/)(\s*\nexport (?:function|const) [A-Za-z]\w*)/g;
  return code.replace(re, (whole, body, close, decl) => (body.includes('@see node_modules/') ? whole : `${body}\n *\n * ${line}${close}${decl}`));
}

/** The first tsx example on a page, which the export's doc comment repeats. */
export function firstExample(markdown) {
  const code = /^```tsx\n([\s\S]*?)^```/m.exec(markdown)?.[1]?.trimEnd();
  // A comment inside the example would end the doc comment around it.
  return code && !code.includes('*/') ? code : null;
}

/** The doc comment lines of an @example. */
const exampleLines = (code) => ['@example', '```tsx', ...code.split('\n'), '```'].map((text) => ` * ${text}`.trimEnd()).join('\n');

/** Puts `example` in the doc comment that carries `line`, before it, replacing one that was there. */
export function addExample(code, line, example) {
  return code.replace(/\/\*\*(?:(?!\*\/)[\s\S])*?\*\//g, (comment) => {
    if (!comment.includes(line)) return comment;
    const without = comment.replace(/^ \* @example\n \* ```tsx\n[\s\S]*?^ \* ```\n \*\n/m, '');
    return without.replace(` * ${line}`, () => `${exampleLines(example)}\n *\n * ${line}`);
  });
}

function main() {
  const check = process.argv.includes('--check');
  const problems = [];
  for (const [dir, config] of Object.entries(PACKAGES)) {
    const docs = join(ROOT, dir, 'docs');
    const { out, pages } = build(dir, config);

    // Generated pages: written, or compared. A generated page that is no longer made is removed (or reported).
    const existing = existsSync(docs) ? listMarkdown(docs) : [];
    for (const rel of existing) {
      const text = readFileSync(join(docs, rel), 'utf8');
      if (text.startsWith(MARK) && !out.has(rel)) {
        if (check) problems.push(`${dir}/docs/${rel} is generated but no longer made from the README; run npm run docs`);
        else rmSync(join(docs, rel));
      }
    }
    for (const [rel, text] of out) {
      const path = join(docs, rel);
      const now = existsSync(path) ? readFileSync(path, 'utf8') : null;
      if (now === text) continue;
      if (check) problems.push(`${dir}/docs/${rel} is out of date with README.md; run npm run docs`);
      else {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      }
    }
    for (const manual of config.manual) if (!existsSync(join(docs, manual.file))) problems.push(`${dir}/docs/${manual.file} is missing`);
    if (!existsSync(join(ROOT, dir, 'AGENTS.md'))) problems.push(`${dir}/AGENTS.md is missing`);

    // Links between pages must land on a file.
    for (const rel of [...out.keys(), ...config.manual.map((m) => m.file)]) {
      const text = out.get(rel) ?? readFileSync(join(docs, rel), 'utf8');
      for (const m of text.matchAll(/\]\(([^)\s#]+)(#[^)]*)?\)/g)) {
        if (/^[a-z]+:/i.test(m[1])) continue;
        if (!existsSync(join(docs, dirname(rel), m[1]))) problems.push(`${dir}/docs/${rel} links to ${m[1]}, which does not exist`);
      }
    }

    // @see links in the source.
    for (const { file, page, name, example } of seeTargets(dir, config, pages)) {
      if (!out.has(page) && !config.manual.some((m) => m.file === page)) problems.push(`${dir}: @see points at docs/${page}, which is not a page`);
      if (!file || !existsSync(join(ROOT, dir, file))) {
        problems.push(`${dir}: no source file for ${name ?? page}`);
        continue;
      }
      const path = join(ROOT, dir, file);
      const code = readFileSync(path, 'utf8');
      const line = seeLine(config, page);
      if (check) {
        if (!code.includes(line)) problems.push(`${dir}/${file} has no "${line}" in its doc comments; run npm run docs`);
        else if (example && addExample(code, line, example) !== code) problems.push(`${dir}/${file}: the @example is not the one in docs/${page}; run npm run docs`);
      } else {
        const linked = addSee(code, line, name);
        const next = example ? addExample(linked, line, example) : linked;
        if (next !== code) writeFileSync(path, next);
        if (!next.includes(line)) problems.push(`${dir}/${file}: found no doc comment on an export to add "${line}" to`);
      }
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(check ? 'The bundled docs are up to date.' : 'Wrote the bundled docs.');
}

function listMarkdown(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listMarkdown(dir, rel));
    else if (entry.name.endsWith('.md')) out.push(rel);
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
