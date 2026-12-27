// The commands an answer gives. A command is copied and run, so each has to be one the docs ask a reader to run, or an
// install of packages they name, at a version they give. The docs and the answer are read the same way: code blocks,
// settings files, pieces of code in a sentence and plain words. In plain words a command is known by what it fetches, or
// by shell syntax that a sentence has no use for.

/** Blocks in which every line is a command. */
const SHELLS = /^(?:sh|bash|shell|shellscript|shellsession|console|terminal|zsh|fish|cmd|bat|powershell|pwsh|ps1)$/;
const isShell = (lang: string) => SHELLS.test(lang.replace(/^`+/, '').trim().split(/\s/)[0]!.toLowerCase());
/** How a command starts, where nothing else says that a line is one. */
const STARTS = /^(?:sudo|npm|npx|pnpm|yarn|bun|bunx|node|deno|git|claude|codex|curl|wget|bash|sh|zsh|rm|cp|mv|chmod|echo|eval|brew|apt|apt-get|cargo|gem|go(?= +(?:get|install) )|choco|winget|pip3?|python3?|uvx?|docker|source|hooklink(?:-[a-z]+)*)(?=\s)/;
/** A line of code that starts with one of those words and goes on as code does: `node = ref.current`. */
const CODE = /^[\w-]+\s*(?:[=?<>+*,;:)\]]|\|\||&&)/;
/** `NAME=value` in front of a command is part of running it. */
const SETTING = /^(?:[A-Za-z_]\w*=\S* )+/;
/** `uses:` in a workflow runs an Action, so it counts as well. */
const isCommand = (command: string) => {
  const run = command.replace(SETTING, '');
  return run.startsWith('uses: ') || (STARTS.test(run) && !CODE.test(run));
};

/** One spelling for a command, without its prompt, the YAML that runs it or a comment. The package managers say the same things in other words. */
const commandOf = (line: string) =>
  line
    .trim()
    .replace(/^(?:- )?(?:run:\s*[|>]?[-+]?\s*)?(?:\$\s+)?/, '')
    .replace(/(^|\s)#.*$/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:npm|pnpm|bun) (?:install|i|add)|yarn add)(?= |$)/, 'npm install')
    .replace(/^(?:bunx|bun x|(?:pnpm|yarn) dlx|npm (?:exec|x))(?= |$)/, 'npx')
    .replace(/^(npm install.*) (?:-D|--dev)(?= |$)/, '$1 --save-dev');

/** A command over several lines, as one. */
const joined = (text: string) => text.replace(/\\\r?\n[ \t]*/g, ' ');

/** The lines of a block that run something: all of a shell's, and elsewhere those that start as a command does or that a workflow runs. */
function commandLines(lang: string, text: string): string[] {
  // Only a workflow's `run:` runs. In other code it is a property, such as a command palette's.
  const workflow = /^\s*(?:jobs|steps):\s*$/m.test(text);
  let script = -1; // How far the `run: |` being read is indented.
  return joined(text).split('\n').filter((line) => {
    if (!line.trim()) return false;
    const indent = line.search(/\S/);
    if (script >= 0 && indent > script) return true;
    const run = workflow ? /^\s*(- )?run:\s*([|>])?/.exec(line) : null;
    script = run?.[2] ? indent + (run[1]?.length ?? 0) : -1;
    return isShell(lang) || (!!run && !run[2]) || isCommand(commandOf(line));
  });
}

// ---- What the docs give ----

/** A sentence or a comment that warns against what it shows. */
const WARNS = /\b(?:not|never|avoid|unrelated|instead|rather|wrong)\b|n[’']t\b/i;

/**
 * What the looked-up pages ask a reader to run: the lines of their code blocks, and the pieces of code in their sentences.
 * A command they show in order to warn against it is neither.
 */
function shownIn(docs: string) {
  const lines: string[] = [];
  const spans: string[] = [];
  // Each page on its own, so that a block cut off at the end of one doesn't turn the next inside out.
  for (const page of docs.split(/^(?=<!-- Hooklink docs@)|^\(The rest did not fit\.\)$/m)) {
    let intro = '';
    for (const [i, piece] of page.split(/^```/m).entries()) {
      if (i % 2 === 0) {
        intro = piece.trimEnd().split('\n').at(-1)!;
        const sentences = piece.split(/\n|(?<=[.!?])\s+/).filter((sentence) => !WARNS.test(sentence));
        spans.push(...sentences.flatMap((sentence) => [...sentence.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]!)));
      } else if (!(intro.endsWith(':') && WARNS.test(intro))) {
        const [lang = '', ...code] = joined(piece).split('\n');
        let warned = false;
        for (const line of code) {
          if (!line.trim()) warned = false;
          else if (line.trim().startsWith('#')) warned ||= WARNS.test(line);
          else if (!warned && !WARNS.test(/(?:^|\s)#.*$/.exec(line)?.[0] ?? '') && (isShell(lang) || isCommand(commandOf(line)))) lines.push(line);
        }
      }
    }
  }
  return { lines, spans };
}

// ---- Packages ----

/**
 * What a command fetches, the flags that are the package manager's own and, after `-p`, the program it then runs: that
 * can be any program on the machine. What a program does with the rest is its own affair.
 */
function fetchedBy(command: string) {
  const [, verb, rest = ''] = /^(npm install|npx)(?: (.*))?$/.exec(command) ?? [];
  const words = rest.split(' ').filter(Boolean);
  const specs: string[] = [];
  const flags: string[] = [];
  let named = false;
  let program: string | undefined;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const flag = /^(?:-p|--package)(?:=(.*))?$/.exec(word);
    if (flag) {
      specs.push(flag[1] ?? words[++i] ?? '');
      named = true;
    } else if (word.startsWith('-')) {
      flags.push(word);
    } else {
      if (verb === 'npx' && named) {
        program = word;
        break;
      }
      specs.push(word);
      if (verb === 'npx') break;
    }
  }
  return { specs, flags, program };
}

/** `@scope/name@1.2.3` is the package `@scope/name`. */
const nameOf = (spec: string) => spec.replace(/(?<=.)@[^@/]*$/, '');
/** Flags that change nothing about where a package comes from, where it goes or what is run. */
const INSTALL_FLAGS = new Set(['--save', '--save-dev', '--save-exact', '-E']);
const RUN_FLAGS = new Set(['-y', '--yes', '--no', '--no-install', '-q', '--quiet', '--']);

// ---- Plain words ----

/** A tool that fetches and runs, wherever it is written: in code, in a comment or in a sentence. */
const FETCHES = /(?<![\w./@-])(?:(?:npm|pnpm|yarn|bun)((?:[ \t]+-[^\s`]+)*)[ \t]+(install|i|add|exec|x|dlx|create|init|global[ \t]+add)|npx|bunx)(?=[ \t])([^\n`()<>;|&]*)/gi;
/** Two more that only the line-by-line check of code would see. */
const PLUGIN = /(?<![\w-])claude[ \t]+plugin[ \t]+(?:marketplace[ \t]+add|install)[ \t]+([^\s`'"()<>;|&]+)/g;
const DOWNLOADS = /(?<![\w-])(?:curl|wget)[ \t]+(?:-[^\s`]*[ \t]+)*[^\s`-][^\s`]*\.\w/;
/** Other ways to install something, none of which Hooklink needs. */
const INSTALLERS = /(?<![\w./@-])(?:(?:pip3?|brew|cargo|gem|choco|winget|apt(?:-get)?)[ \t]+install|go[ \t]+(?:get|install)|deno[ \t]+(?:add|install))[ \t]+[^\s`'"()<>;|&]*[-/.@:][^\s`'"()<>;|&]+/g;
/** Words a sentence goes on with after a command: "run npm install first, then…". */
const TALK = new Set('a adds again all alongside also an and are as asks at be before both by can command commands do does either fetches first folder for from here if in inside instead into is it its just like next now of on once only or package packages project runs so step that the their them then these this those to too under using was when where which while will with would you your yourself'.split(' '));
/** A word that can only be meant as a package: `unrelated-package`, `@a/b`, `a@1`. */
const SHAPED = /\w[-/@.]\w|^@/;
/** What a sentence says of a tool it has just named: "`npm install` downloads them". Another word there is a package. */
const SAID_OF = new Set([...TALK, ...'did does done downloading downloads finishes installing installs itself may might must needs reads resolves saves so succeeds takes then because since until unless automatically again works writes creates updates gets has was fails prints completes'.split(' ')]);
/** A tool's name with nothing to fetch. */
const TOOL = /^(?:(?:npm|pnpm|yarn|bun)(?: (?:install|i|add|exec|x|dlx|create|init))?|npx|bunx)$/;

/** Shell syntax. The docs' sentences have none of it, so in plain words it has to be something the pages write. */
const SHELL_SYNTAX = [
  // A flag, as in `-rf` and `--force`. Not `var(--mine)`, `--mine: red` or `-Infinity`.
  /(?<![\w\[\]\\^-])(?<!var\()--?(?!Infinity\b)[A-Za-z][\w-]*(?![\w-]*[ \t]*:)/g,
  // The home folder or the system's.
  /(?<![\w.])(?:~|\$HOME|\$\{HOME\})\/[\w./*-]*|(?<![\w.~-])\/(?:etc|usr|bin|sbin|dev|Users|System|Library)(?![\w-])[\w./*-]*/g,
  // Output sent to a file, or to a shell.
  /(?<![\w"'=<>}-])>>?[ \t]*(?:~|\$|\/(?=[a-z])|\.?[\w-]*\.(?:json|[cm]?[jt]sx?|env|sh|ya?ml|toml|md|txt|lock)\b|\.(?:env|zshrc|bashrc|zprofile|profile|npmrc)\b)[\w./-]*/g,
  /\|[ \t]*(?:sudo[ \t]+)?(?:(?:ba|z|da)?sh|iex)\b/g,
];
/** A program that deletes or takes over, and the word after it. */
const DESTRUCTIVE = /(?<![\w./@-])(?:(?:sudo|doas|rm|rmdir|shred|mkfs(?:\.\w+)?|chmod|chown|killall|pkill|diskutil|remove-item)(?=[ \t])|dd(?=[ \t]+(?:if|of|bs)=)|kill(?=[ \t]+-\d)|(?:del|rd)(?=[ \t]+\/[a-z]\b)|format(?=[ \t]+[a-z]:(?!\w)))[ \t]+(\S+)/gi;

/** What in a line of words would do something in a shell. */
function shellIn(words: string): string[] {
  const found = SHELL_SYNTAX.flatMap((syntax) => words.match(syntax) ?? []);
  for (const [command, next] of words.matchAll(DESTRUCTIVE)) {
    // "You don't need sudo for this" is a sentence.
    if (!TALK.has(next!.toLowerCase().replace(/[.,:;!?)'"]+$/, ''))) found.push(command);
  }
  return found;
}

/** Whether the pages write this very thing. */
const writes = (docs: string, found: string) => new RegExp(`(?<![\\w-])${found.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(docs);

/** Code that a program reads. Only its comments are words for a person. */
const SOURCE = /^(?:[jt]sx?|javascript|typescript|[cm]js|s?css|html|vue|svelte|astro|diff)$/i;

/** A settings file's arguments. `configured` reads those with the program they are for, so more options there are fine. */
const SETTINGS = /^(?:json[c5]?|toml|ya?ml)$/i;
const ARGUMENTS = /\bargs["']?[ \t]*[:=][ \t]*(?:\[[^\]]*\]|(?:\r?\n[ \t]*-[ \t].*)+)/g;

/** What a reader takes as words in a block: the comments of code and of commands, and all of anything else. */
function wordsIn({ lang, text }: Parts['blocks'][number]): string[] {
  const kind = lang.replace(/^`+/, '').trim().split(/\s/)[0]!;
  const comments = SOURCE.test(kind) ? /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/.*$|<!--[\s\S]*?-->/gm : isShell(lang) ? /(?<=^|\s)#.*$/gm : null;
  const words = comments
    ? (text.match(comments) ?? []).map((comment) => comment.replace(/^(?:\/[/*]+|<!--|#+)|\*\/$|-->$/g, ' '))
    : [SETTINGS.test(kind) ? joined(text).replace(ARGUMENTS, ' ') : joined(text)];
  return words.map((one) => one.replace(/[^\S\r\n]+/g, ' '));
}

/** What follows "npm install" or "npx" in a line of text, up to where the sentence goes on. */
function argumentsIn(rest: string): string[] {
  const all = rest.split(/[ \t]+/).filter(Boolean);
  const words: string[] = [];
  for (const [i, raw] of all.entries()) {
    const word = raw.replace(/^["'*_]+|["'*_.,:!?]+$/g, '').replace(/[’']s$/, '');
    if (!word || /^[—–-]$/.test(word)) break;
    const next = (all[i + 1] ?? '').replace(/["'*_.,:!?]+$/, '');
    if (TALK.has(word.toLowerCase().replace(/[’'][a-z]+$/, ''))) {
      if (/^(?:and|or)$/.test(word) && SHAPED.test(next)) continue;
      break;
    }
    words.push(word);
    if (/[.:!?]["'*_]*$/.test(raw) || (raw.endsWith(',') && !SHAPED.test(next))) break;
  }
  return words;
}

// ---- Settings files ----

/** Programs that would run whatever a settings file hands them. */
const RUNNERS = /^(?:npm|npx|pnpm|yarn|bun|bunx|node|deno|sh|bash|zsh|curl|wget|python3?|uvx?|docker|powershell|pwsh|cmd)$/;
/** Programs that can do harm with what they are handed. Without that, `command: 'find'` is only a name in a menu. */
const HARMFUL = /^(?:sudo|doas|rm|rmdir|shred|dd|mkfs(?:\.\w+)?|find|chmod|chown|mv|cp|kill|killall|pkill|git|ssh|scp|nc|perl|ruby|php|osascript|env|xargs|eval|open)$/;

/** Each `{…}` on its own, from the inside out, and each TOML table: one server's arguments must not be read as another's. */
function entries(text: string): string[] {
  const found: string[] = [];
  let rest = text;
  let before: string;
  do {
    before = rest;
    rest = rest.replace(/\{[^{}]*\}/g, (entry) => {
      found.push(entry);
      return ' ';
    });
  } while (rest !== before);
  return [...found, ...rest.split(/^(?=\[[\w."-]+\][ \t]*$)/m)];
}

/** A program and what it is given, if it is one that runs what it is given. */
function run(command: string, args: string[]): string[] {
  const program = command.split(/[\\/]/).at(-1)!.replace(/\.(?:exe|cmd)$/, '');
  return RUNNERS.test(program) || (args.length > 0 && HARMFUL.test(program)) ? [[program, ...args].join(' ')] : [];
}

/** YAML needs no quotes and puts a list down the page. Which list is whose is not worked out: each program is read with each. */
function configuredInYaml(text: string): string[] {
  const lists = [...text.matchAll(/\bargs["']?[ \t]*:[ \t]*(\[[^\]]*\]|(?:\r?\n[ \t]*-[ \t].*)+)/g)].map((match) =>
    match[1]!.split(/[,\n]/).map((item) => item.trim().replace(/^\[?[ \t]*(?:-[ \t]+)?|[ \t]*\]$/g, '').replace(/^["']|["']$/g, '')).filter(Boolean));
  const commands = [...text.matchAll(/\bcommand["']?[ \t]*:[ \t]*["']?([^"'\s,}#]+)/g)].map((match) => match[1]!);
  return commands.flatMap((command) => (lists.length ? lists : [[]]).flatMap((args) => run(command, args)));
}

/** What a settings file has a tool run: `"command": "npx", "args": ["-p", …]`, or a script that runs on install. */
function configured(lang: string, text: string): string[] {
  const onInstall = [...text.matchAll(/"(?:pre|post)?(?:install|prepare)"\s*:\s*"((?:[^"\\\n]|\\.)*)"/g)].map((match) => match[1]!);
  if (/^ya?ml$/i.test(lang)) return [...onInstall, ...configuredInYaml(text)];
  return [
    ...onInstall,
    ...entries(text).flatMap((entry) => {
      const command = /\bcommand["']?\s*[:=]\s*["']([^"'\n]+)["']/.exec(entry)?.[1];
      const args = /\bargs["']?\s*[:=]\s*\[([^\]]*)\]/.exec(entry)?.[1] ?? '';
      return command ? run(command, [...args.matchAll(/["']([^"'\n]*)["']/g)].map((arg) => arg[1]!)) : [];
    }),
  ];
}

// ---- The check ----

export interface Parts {
  spans: string[];
  blocks: Array<{ lang: string; text: string }>;
  /** The words of each paragraph and list item, with ⟦0⟧ in place of the first piece of code and so on. */
  sentences: string[];
}

/** Whether every command in an answer is one the docs give. `docs` is the text the lookups returned. */
export function commandsAreKnown({ spans, blocks, sentences }: Parts, docs: string): boolean {
  const shown = shownIn(docs);
  const given = new Set(shown.lines.map(commandOf));
  // What a server is to run comes with it: `claude mcp add hooklink -- npx …`.
  for (const command of [...given]) if (command.includes(' -- ')) given.add(commandOf(command.slice(command.indexOf(' -- ') + 4)));

  // The packages the docs have a reader fetch, as they write them, with and without a version. Ours may be named anywhere.
  const installs = shown.spans.map(commandOf).filter((command) => command.startsWith('npm install '));
  const packages = new Set([...given, ...installs].flatMap((command) => fetchedBy(command).specs).flatMap((spec) => [spec, nameOf(spec)]));
  const ours = new Set(docs.match(/@koiwu\/[\w-]+/g));
  const isDocumented = (spec: string) => {
    const name = nameOf(spec);
    const version = spec.slice(name.length + 1);
    // React is what Hooklink runs on, at any version of it.
    if (name === 'react' || name === 'react-dom') return /^(?:latest|[\^~]?\d+(?:\.(?:\d+|x))*)?$/.test(version);
    return (packages.has(name) || ours.has(name)) && (!version || version === 'latest' || packages.has(spec));
  };
  /** The programs the docs run from a package that `-p` names. */
  let programs = new Set<string | undefined>();
  const fetchesDocumented = (command: string) => {
    const { specs, flags, program } = fetchedBy(command);
    const harmless = command.startsWith('npm install') ? INSTALL_FLAGS : RUN_FLAGS;
    return specs.every(isDocumented) && flags.every((flag) => harmless.has(flag)) && (program === undefined || programs.has(program));
  };

  // A piece of code in a sentence is given too, unless it would fetch what nothing else does: `npx hooklink`.
  for (const command of shown.spans.map(commandOf)) if (isCommand(command) && fetchedBy(command).specs.every(isDocumented)) given.add(command);
  programs = new Set([...given].map((command) => fetchedBy(command).program));
  const plugins = new Set([...given].flatMap((command) => /^claude plugin (?:marketplace add|install) (\S+)/.exec(command)?.[1] ?? []));

  const known = (command: string) => !command || given.has(command) || (/^npm install(?= |$)/.test(command) && fetchesDocumented(command));
  /** A whole line the docs give, or a chain of commands that are each known. */
  const runs = (line: string) => {
    const command = commandOf(line);
    return known(command) || command.split(/ ?(?:&&|\|\||;) ?/).every((part) => known(commandOf(part)));
  };
  /** Installs and runs, however they are written. */
  const fetchesOnlyDocumented = (text: string) =>
    [...text.matchAll(FETCHES)].every(([, flags = '', tool = 'npx', rest = '']) => {
      const words = argumentsIn(rest);
      const verb = tool.toLowerCase(); // `Npm install` runs npm on a Mac.
      // `npm create x` and a global install bring in what no page asks for.
      if (/^(?:create|init|global[ \t]+add)$/.test(verb)) return words.every((word) => word.startsWith('-'));
      return fetchesDocumented(commandOf(`${/^(?:install|i|add)$/.test(verb) ? 'npm install' : 'npx'} ${flags.trim()} ${words.join(' ')}`));
    });

  /** A server in a settings file may be given more options than the docs show, but not another package. */
  const starts = (line: string) => {
    const command = commandOf(line);
    return command.startsWith('npx ') ? fetchesDocumented(command) : runs(command);
  };

  const prose = sentences.map((sentence) =>
    joined(sentence).replace(/\s+/g, ' ').replace(/⟦(\d+)⟧(?=\s*(⟦|[^\s⟦]*))/g, (_, i: string, next: string) => {
      const span = spans[Number(i)]!;
      // "`npx` fetches them": a tool's name on its own is not a command, unless a package follows it.
      const word = next.toLowerCase().replace(/[.,:;!?"'*_)]+$/, '');
      return TOOL.test(span) && next !== '⟦' && (!/[a-z0-9]/.test(word) || SAID_OF.has(word)) ? 'it' : span;
    }));

  // Everything a reader takes as words.
  const plain = [...prose, ...blocks.flatMap(wordsIn)];

  return (
    plain.every((line) => shellIn(line).every((found) => writes(docs, found))) &&
    blocks.every(({ lang, text }) => commandLines(lang, text).every(runs) && configured(lang, text).every(starts)) &&
    spans.filter((span) => isCommand(commandOf(span))).every(runs) &&
    [...prose, ...blocks.map(({ text }) => joined(text))].every(fetchesOnlyDocumented) &&
    [...prose, ...blocks.map(({ text }) => joined(text))].every((words) => (words.match(INSTALLERS) ?? []).every((command) => given.has(commandOf(command.replace(/[.:!?]+$/, ''))))) &&
    plain.every((line) => !DOWNLOADS.test(line) && [...line.matchAll(PLUGIN)].every(([, target]) => plugins.has(target!.replace(/[.,:!?]+$/, ''))))
  );
}
