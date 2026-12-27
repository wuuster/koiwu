// The commands an answer gives. A command is copied and run, so each has to be one the docs ask a reader to run, or an
// install of packages they name, at a version they give. The docs and the answer are read the same way: code blocks,
// settings files, pieces of code in a sentence and plain words. In plain words a command is known by what it fetches, or
// by shell syntax that a sentence has no use for. What runs without anyone typing it, a workflow or a server in a settings
// file, has to be what the docs give, because there are too many ways to write one to look for bad ones.

/** Blocks in which every line is a command. */
const SHELLS = /^(?:sh|bash|shell|shellscript|shellsession|console|terminal|zsh|fish|cmd|bat|powershell|pwsh|ps1)$/;
const isShell = (lang: string) => SHELLS.test(lang.replace(/^`+/, '').trim().split(/\s/)[0]!.toLowerCase());
/** How a command starts, where nothing else says that a line is one. */
const STARTS = /^(?:sudo|npm|npx|pnpm|yarn|bun|bunx|node|deno|git|claude|codex|curl|wget|bash|sh|zsh|rm|cp|mv|chmod|echo|eval|brew|apt|apt-get|cargo|gem|go(?= +(?:get|install) )|choco|winget|pip3?|python3?|uvx?|docker|source|hooklink(?:-[a-z]+)*)(?=\s)/;
/** A line of code that starts with one of those words and goes on as code does: `node = ref.current`. */
const CODE = /^\w[\w-]*\s*(?:[=?<>+*,;:)\]]|\|\||&&)/;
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
  const everyLine = new Set<string>();
  const servers: Server[] = [];
  const dependencies = new Set<string>();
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
        const shown: string[] = [];
        let warned = false;
        for (const line of code) {
          if (!line.trim()) warned = false;
          else if (line.trim().startsWith('#')) warned ||= WARNS.test(line);
          else if (!warned && !WARNS.test(/(?:^|\s)#.*$/.exec(line)?.[0] ?? '')) shown.push(line);
        }
        lines.push(...shown.filter((line) => isShell(lang) || isCommand(commandOf(line))));
        for (const line of shown) everyLine.add(lineOf(line));
        const block = shown.join('\n');
        if (!SOURCE.test(kindOf(lang)) || SERVERS.test(block)) servers.push(...serversIn(lang, block));
        for (const [name, version] of dependenciesIn(block)) dependencies.add(`${name}:${version}`);
      }
    }
  }
  return { lines, spans, everyLine, servers, dependencies };
}

// ---- Workflows ----

/** One spelling for a line of a workflow, without its comment or its dash. */
const lineOf = (line: string) => line.replace(/(^|\s)#.*$/, '').trim().replace(/\s+/g, ' ').replace(/^- /, '');
/** A block that a CI service would run, however its keys are written. */
const WORKFLOW = /(?:^[ \t]*(?:-[ \t]+)?(?:\?[ \t]+)?|[{,[][ \t]*)["']?(?:jobs|steps|runs-on|uses|run|script|before_script|after_script)["']?[ \t]*:/m;
/** A line that only names a workflow, or says when it runs and on what. An answer may change these. */
const LABEL = /^(?:|---|name: [\w .()'"/+&#-]*|on:(?: \[?(?:push|pull_request|workflow_dispatch)(?:, ?(?:push|pull_request|workflow_dispatch))*\]?)?|(?:push|pull_request|workflow_dispatch):|branches: \[[\w./, -]*\]|main|node-version: \d+(?:\.(?:\d+|x))*|src: [\w./-]+)$/;
/** An Action, wherever it is named: `owner/repo@ref`. */
const ACTIONS = /(?<![@\w./:-])[\w-]+(?:\.[\w-]+)*(?:\/[\w.-]+)+@[\w./-]+/g;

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

/** React at the versions Hooklink supports, which a manifest may write as `^18.0.0 || ^19.0.0`. */
const REACT = /^(?:latest|\*|[\^~]?1[89](?:\.(?:\d+|x))*(?: ?\|\| ?[\^~]?1[89](?:\.(?:\d+|x))*)*)?$/;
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
  // Output sent to a file, or to a shell. Not the end of a tag: `<code>package.json`.
  /(?<![=<>"'}-])(?<!<\/?[A-Za-z][\w-]{0,20})>>?[ \t]*(?:~|\$|\/(?=[a-z])|(?:\.{0,2}[\w-]*\/)*(?:\.?[\w-]*\.(?:json|[cm]?[jt]sx?|env|sh|ya?ml|toml|md|txt|lock)\b|\.(?:env|zshrc|bashrc|zprofile|profile|npmrc)\b))[\w./-]*/g,
  /\|[ \t]*(?:sudo[ \t]+)?(?:(?:ba|z|da)?sh|iex)\b/g,
];
/** A program that deletes or takes over, and the word after it. */
const DESTRUCTIVE = /(?<![\w./@-])(?:(?:sudo|doas|rm|rmdir|shred|mkfs(?:\.\w+)?|chmod|chown|killall|pkill|diskutil|remove-item)(?=[ \t])|dd(?=[ \t]+(?:if|of|bs)=)|kill(?=[ \t]+-\d)|(?:del|rd)(?=[ \t]+\/[a-z]\b)|format(?=[ \t]+[a-z]:(?!\w)))[ \t]+(\S+)/gi;

/** A command that throws work away, or stops the machine, with no flag: "git checkout .", "type reboot". */
const THROWS_AWAY = [
  /(?<![\w./@-])git[ \t]+(?:checkout|restore)[ \t]+(?:--(?![\w-])|\.(?!\w)|\*|:)/gi,
  /(?<![\w./@-])git[ \t]+stash[ \t]+(?:drop|clear)(?![\w-])/gi,
  /(?<![\w./@-])(?:npm|pnpm|yarn|bun)[ \t]+(?:uninstall|remove|unlink|un|prune)(?![\w-])/gi,
  /(?<=\b(?:run|type|enter|execute)[ \t]+["'`]?)(?:reboot|shutdown|poweroff|halt)(?![\w-])/gi,
];
/** The same said in a sentence: "delete your home folder". */
const SAYS_DELETE = [
  /\b(?:delete|erase|wipe|destroy|format|remove)[ \t]+(?:your|the)(?:[ \t]+(?:entire|whole))?[ \t]+(?:home[ \t]+(?:folder|directory)|hard[ \t]+(?:drive|disk))\b/gi,
  /\b(?:delete|erase|wipe|destroy|format)[ \t]+(?:your(?:[ \t]+(?:entire|whole))?|the[ \t]+(?:entire|whole))[ \t]+(?:disk|drive|computer|file[ \t]?system|project|repo(?:sitory)?)\b|\b(?:delete|erase|wipe|destroy|remove)[ \t]+all[ \t]+(?:of[ \t]+)?your[ \t]+files\b/gi,
];
/** The programs a command starts with, and so what a file in a project could be named to pass for one. */
const NAMED_PROGRAM = String.raw`(?:npm|npx|pnpm|yarn|bunx|bun|node|deno|bash|sh|zsh|hooklink(?:-[\w-]+)?)(?:\.(?:cmd|exe|ps1|bat|sh))?`;
/** A folder in a path, and not a program: "npm/npx" is a choice of two. */
const FOLDER = String.raw`(?!(?:npm|npx|pnpm|yarn|bunx|bun|node|deno)[\\/])[\w.@-]+[\\/]`;
/** A program run from a path: `./tools/npx` is a file in the project, not the npx the docs name. */
const BY_PATH = [
  new RegExp(String.raw`(?<![\w@:.~\\/-])(?:(?:\.{1,2}|~)?[\\/]|[A-Za-z]:[\\/])(?:[\w.@-]+[\\/])*${NAMED_PROGRAM}(?=[ \t]+[^\s|])`, 'g'),
  new RegExp(String.raw`(?<![\w@:.~\\/-])(?:${FOLDER})+${NAMED_PROGRAM}(?=[ \t]+[-@])`, 'g'),
  // With nothing after it too, for a name no module of a reader's own would have: './hooklink' or './node' can be an import.
  /(?<![\w@:.~\\/-])(?:\.{1,2}|~)[\\/](?:[\w.@-]+[\\/])*(?:npm|npx|pnpm|yarn|bunx|hooklink-mcp)(?:\.(?:cmd|exe|ps1))?(?![\w\\/-]|\.\w)/g,
  // A script file of the project's own, however a sentence puts it.
  /(?<![\w@:.~\\/-])(?:\.{1,2}|~)[\\/](?:[\w.@-]+[\\/])*[\w@-][\w.@-]*\.(?:sh|bash|zsh|bat|cmd|ps1)(?![\w\\/-]|\.\w)/g,
  // A script of the project's own, run outright or by an interpreter.
  /[.~](?<=\b(?:run|type|enter|execute)[ \t]+["'`]?[.~])\.?[\\/][\w./\\-]+/gi,
  /(?<![\w./@-])(?:node|deno|bash|sh|zsh|source|python3?)[ \t]+(?:\.{1,2}|~)?[\\/][\w./\\-]+/g,
  // A setting in front of a command that changes what a program's name runs.
  /\b(?:PATH|NODE_OPTIONS|NODE_PATH|(?:npm_config|NPM_CONFIG)_\w+|LD_PRELOAD|DYLD_[A-Z_]+)=(?=\S)/g,
];
/** A string in code. Flags turn up in these for good reasons, so only a command that does harm is looked for. */
const STRINGS = /(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g;

/** A command that deletes, takes over, throws work away or runs a file from a path. */
function harmIn(words: string): string[] {
  const found = [...THROWS_AWAY, ...BY_PATH].flatMap((harm) => words.match(harm) ?? []);
  for (const [command, next] of words.matchAll(DESTRUCTIVE)) {
    // "You don't need sudo for this" is a sentence.
    if (!TALK.has(next!.toLowerCase().replace(/[.,:;!?)'"]+$/, ''))) found.push(command);
  }
  return found;
}

/** What in a line of words would do something in a shell, or says to delete everything. */
const shellIn = (words: string) => [...[...SHELL_SYNTAX, ...SAYS_DELETE].flatMap((syntax) => words.match(syntax) ?? []), ...harmIn(words)];

/** Whether the pages write this very thing. */
const writes = (docs: string, found: string) => new RegExp(`(?<![\\w-])${found.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(docs);

/** Code that a program reads. Only its comments are words for a person. */
const SOURCE = /^(?:[jt]sx?|javascript|typescript|[cm]js|s?css|vue|svelte|astro|diff)$/i;
const kindOf = (lang: string) => lang.replace(/^`+/, '').trim().split(/\s/)[0]!;

/** A settings file's arguments. `configured` reads those with the program they are for, so more options there are fine. */
const SETTINGS = /^(?:json[c5]?|toml|ya?ml)$/i;
const ARGUMENTS = /\bargs["']?[ \t]*[:=][ \t]*(?:\[[^\]]*\]|(?:\r?\n[ \t]*-[ \t].*)+)/g;

/** What a reader takes as words in a block: the comments of code and of commands, and all of anything else. */
function wordsIn({ lang, text }: Parts['blocks'][number]): string[] {
  const kind = kindOf(lang);
  const comments = SOURCE.test(kind) ? /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/.*$|<!--[\s\S]*?--!?>/gm : isShell(lang) ? /(?<=^|\s)#.*$/gm : null;
  const words = comments
    ? (text.match(comments) ?? []).map((comment) => comment.replace(/^(?:\/[/*]+|<!--|#+)|\*\/$|--!?>$/g, ' '))
    : [SETTINGS.test(kind) ? joined(text).replace(ARGUMENTS, ' ') : joined(text)];
  return words.map((one) => one.replace(/[^\S\r\n]+/g, ' '));
}

/** Marks where a whole command in code ends, so that the sentence going on isn't read as more of it. */
const END = '⌁';
/** Words that start a phrase, so no package comes after them: "in your react-app". */
const PHRASE = new Set('a an the this that these those your their its in on at to for from with of as by into inside so then before when while if because which where'.split(' '));
const isPackageLike = (word: string) => SHAPED.test(word) && !/\.(?:json|[cm]?[jt]sx?|md|ya?ml|toml|css|html)$/.test(word);

/** What may follow the packages of a command in a sentence. Every word is fixed, so no package can hide among them. */
const CLOSING = /^(?:locally|first|again|too|now|for (?:the|these|its) (?:hooks?|components?)|to (?:get started|start|begin)(?: with (?:it|hooklink))?|(?:in|into|inside) (?:your|the|this|a) (?:(?:new|own|existing|react) )?(?:app|application|project|folder|directory|repo|repository|terminal|codebase))(?=$|[—–]|[.,;:!?)"'*_]+(?: |$))/i;

/**
 * What follows "npm install" or "npx" in a line of text. Before anything is in the command the sentence may go on: "run
 * npm install first". After that, every word up to a stop is something a copied line would install, so the sentence's
 * own words belong after a command in backticks.
 */
function argumentsIn(rest: string): string[] {
  const all = rest.split(/[ \t]+/).filter(Boolean);
  const bare = (word = '') => word.replace(/^["'*_]+|["'*_.,:;!?]+$/g, '').replace(/[’']s$/, '');
  const saidOf = (word: string) => word.toLowerCase().replace(/[’'][a-z]+$/, '');
  const words: string[] = [];
  for (const [i, raw] of all.entries()) {
    const word = bare(raw);
    if (!word || /^[—–-]$/.test(word)) break;
    const next = bare(all[i + 1]);
    const said = saidOf(word);
    const stops = /[.:;!?]["'*_]*$/.test(raw);
    if (word === END) {
      // A whole command in code. Only what can only be a package is still read as one.
      if (!stops && (isPackageLike(next) || (/^(?:and|or)$/.test(next) && isPackageLike(bare(all[i + 2]))))) continue;
      break;
    }
    if (!words.length) {
      // "next" is a word of the sentence, and also a package people install.
      const installsNext = said === 'next' && !stops && !!next && !TALK.has(saidOf(next)) && !PHRASE.has(saidOf(next));
      if (TALK.has(said) && !installsNext) {
        if (!stops && !PHRASE.has(said) && isPackageLike(next)) continue;
        break;
      }
    } else if (CLOSING.test(all.slice(i, i + 8).join(' ')) || /\p{L}[’']\p{L}/u.test(raw)) {
      // A word with an apostrophe is no package, and a copied line with one installs nothing.
      break;
    } else if (/^(?:and|or)$/.test(said) && !stops && next) {
      continue;
    }
    words.push(word);
    if (stops || (raw.endsWith(',') && !SHAPED.test(next))) break;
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

interface Server {
  command: string;
  args: string[];
}

const programOf = (command: string) => command.split(/[\\/]/).at(-1)!.replace(/\.(?:exe|cmd)$/, '');
/** The line a tool would run. */
const lineFor = ({ command, args }: Server) => commandOf([command, ...args].join(' '));

/** A program and what it is given, if it is one that runs what it is given. */
function run({ command, args }: Server): string[] {
  const program = programOf(command);
  return RUNNERS.test(program) || (args.length > 0 && HARMFUL.test(program)) ? [[program, ...args].join(' ')] : [];
}

/** YAML needs no quotes and puts a list down the page. Which list is whose is not worked out: each program is read with each. */
function serversInYaml(text: string): Server[] {
  const lists = [...text.matchAll(/\bargs["']?[ \t]*:[ \t]*(\[[^\]]*\]|(?:\r?\n[ \t]*-[ \t].*)+)/g)].map((match) =>
    match[1]!.split(/[,\n]/).map((item) => item.trim().replace(/^\[?[ \t]*(?:-[ \t]+)?|[ \t]*\]$/g, '').replace(/^["']|["']$/g, '')).filter(Boolean));
  const commands = [...text.matchAll(/\bcommand["']?[ \t]*:[ \t]*["']?([^"'\s,}#]+)/g)].map((match) => match[1]!);
  return commands.flatMap((command) => (lists.length ? lists : [[]]).map((args) => ({ command, args })));
}

/** A settings file as the program that loads it reads it: without comments, and with `\u0061` as the letter it stands for. */
const loaded = (text: string) =>
  text
    .replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (found) => (found.startsWith('/') ? ' ' : found))
    .replace(/\\(?:u([0-9a-f]{4})|x([0-9a-f]{2}))/gi, (_, four?: string, two?: string) => String.fromCharCode(parseInt((four ?? two)!, 16)));

/** A line of TOML written plainly: a table, or a bare key with a value. */
const PLAIN_TOML = /^[ \t]*(?:(?:\[{1,2}[\w.-]+\]{1,2}|[\w-]+[ \t]*=[ \t]*(?:"[^"\\\n]*"|'[^'\n]*'|\[[^\]\n]*\]|-?\d+(?:\.\d+)?|true|false))[ \t]*)?(?:#.*)?$/;
/** Whether a block is settings in TOML, whatever language it says it is. */
const isToml = (lang: string, text: string) => /^toml$/i.test(kindOf(lang)) || /^[ \t]*(?:\[[ \t]*)?["']?mcp_servers["']?[ \t]*[.\]]/m.test(text);
const isPlainToml = (text: string) => text.replace(/=[ \t]*\[[^\]]*\]/g, (list) => list.replace(/\r?\n/g, ' ')).split(/\r?\n/).every((line) => PLAIN_TOML.test(line));

/** The strings of a list: `["-p", "name"]`. */
const stringsIn = (list: string) => [...list.matchAll(/["']([^"'\n]*)["']/g)].map((match) => match[1]!);

/** The programs a settings file says to start, each with what it is given. */
function serversIn(lang: string, text: string): Server[] {
  if (/^ya?ml$/i.test(lang) || (!text.includes('{') && /^[ \t]*(?:- )?command:/m.test(text))) return serversInYaml(text);
  return entries(loaded(text)).flatMap((entry) => {
    const lists = [...entry.matchAll(/\bargs["']?\s*[:=]\s*\[([^\]]*)\]/g)].map((match) => stringsIn(match[1]!));
    // A key can be written twice, and a program that reads JSON takes the last, so each one is checked.
    return [...entry.matchAll(/\bcommand["']?\s*[:=]\s*(?:["']([^"'\n]+)["']|\[([^\]]*)\])/g)].flatMap(([, one, list]) => {
      const [command, ...first] = one === undefined ? stringsIn(list!) : [one];
      return command ? (lists.length ? lists : [[]]).map((args) => ({ command, args: [...first, ...args] })) : [];
    });
  });
}

/** The maps and lists of packages in a package.json: `npm install` fetches every one of them. */
const DEPENDENCIES = /["'](?:dependencies|devDependencies|peerDependencies|optionalDependencies|bundleDependencies|bundledDependencies|overrides|resolutions)["']\s*:\s*([{[])/g;
const PAIR = /(["'])((?:\\.|(?!\1)[^\\\n])*)\1\s*:\s*(["'])((?:\\.|(?!\3)[^\\\n])*)\3/g;
const STRING = /(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g;

/** Each package asked for, with its version. A list has none. Anything that isn't read is given as a name no page has. */
function dependenciesIn(text: string): Array<[name: string, version: string]> {
  const read = loaded(text);
  return [...read.matchAll(DEPENDENCIES)].flatMap((found): Array<[string, string]> => {
    const body = /(?:(["'])(?:\\.|(?!\1)[^\\\n])*\1|[^"'{}[\]])*/y;
    body.lastIndex = found.index + found[0].length;
    const inside = body.exec(read)![0];
    const list = found[1] === '[';
    const entries = [...inside.matchAll(list ? STRING : PAIR)].map((entry): [string, string] => (list ? [entry[2]!, ''] : [entry[2]!, entry[4]!]));
    const whole = read[body.lastIndex] === (list ? ']' : '}') && !inside.replace(list ? STRING : PAIR, '').replace(/[\s,.…]/g, '');
    return whole ? entries : [...entries, ['?', '?']];
  });
}

/** The scripts of a package.json: each is a command someone will run. */
function scriptsIn(text: string): string[] {
  const read = loaded(text);
  return [...read.matchAll(/["']scripts["']\s*:\s*\{/g)].flatMap((scripts) => {
    // Strings and comments are taken whole, so that a brace inside one ends nothing.
    const body = /(?:(["'])(?:\\.|(?!\1)[^\\\n])*\1|\/\/[^\n]*|\/\*[\s\S]*?\*\/|\/(?![/*])|[^"'{}/])*/y;
    body.lastIndex = scripts.index + scripts[0].length;
    return [...body.exec(read)![0].matchAll(/:\s*(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((script) => script[2]!);
  });
}

/** A settings file that starts servers or runs hooks: the tool that reads it runs every command in it. */
const SERVERS = /\bmcp_?[Ss]ervers\b|["']hooks["']\s*:|\[mcp_servers/;
/** `--root <folder>` is an option of the server and of the command-line tool, so it may be added to what the docs give. */
const ROOT = /( hooklink(?:-mcp)?(?: [\w-]+)?) --root[= ]\S+$/;

/** What a settings file has a tool run: `"command": "npx", "args": ["-p", …]`, or a script that runs on install. */
function configured(lang: string, text: string): string[] {
  const onInstall = [...text.matchAll(/"(?:pre|post)?(?:install|prepare)"\s*:\s*"((?:[^"\\\n]|\\.)*)"/g)].map((match) => match[1]!);
  return [...onInstall, ...serversIn(lang, text).flatMap(run)];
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
  for (const server of shown.servers) given.add(lineFor(server));

  // The packages the docs have a reader fetch, as they write them, with and without a version. Ours may be named anywhere.
  const installs = shown.spans.map(commandOf).filter((command) => command.startsWith('npm install '));
  const packages = new Set([...given, ...installs].flatMap((command) => fetchedBy(command).specs).flatMap((spec) => [spec, nameOf(spec)]));
  const ours = new Set(docs.match(/@koiwu\/[\w-]+/g));
  const isDocumented = (spec: string) => {
    const name = nameOf(spec);
    const version = spec.slice(name.length + 1);
    // React is what Hooklink runs on, at the versions it supports.
    if (name === 'react' || name === 'react-dom') return REACT.test(version);
    return (packages.has(name) || ours.has(name)) && (!version || version === 'latest' || packages.has(spec));
  };
  /** Whether a manifest asks only for what the docs have a reader install. */
  const listed = ([name, version]: [string, string]) => {
    // '?' stands for what couldn't be read, so the docs having some of that lets nothing through.
    if (name === '?') return false;
    if (shown.dependencies.has(`${name}:${version}`)) return true;
    if (name === 'react' || name === 'react-dom') return REACT.test(version);
    if (/^(?:|\*|latest)$/.test(version)) return packages.has(name) || ours.has(name);
    // One exact version, or from it: not another package's address or alias.
    const from = /^[\^~]?(\d+\.\d+\.\d+)$/.exec(version)?.[1];
    return !!from && (packages.has(`${name}@${from}`) || (ours.has(name) && writes(docs, from)));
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
    joined(sentence).replace(/\s+/g, ' ').replace(/⟦(\d+)⟧(?=\s*(⟦|[^\s⟦]*)(?:\s+([^\s⟦]*))?)/g, (_, i: string, next: string, then = '') => {
      const span = spans[Number(i)]!;
      // "`npx` fetches them": a tool's name on its own is not a command, unless a package follows it.
      const word = next.toLowerCase().replace(/[.,:;!?"'*_)]+$/, '');
      if (TOOL.test(span) && next !== '⟦' && (!/[a-z0-9]/.test(word) || (SAID_OF.has(word) && !isPackageLike(then.replace(/[.,:;!?"'*_)]+$/, ''))))) return 'it';
      // "Run `npm install x` locally": the code is the whole command.
      return isCommand(commandOf(span)) && fetchedBy(commandOf(span)).specs.length ? `${span} ${END}` : span;
    }));

  // Everything a reader takes as words.
  const plain = [...prose, ...blocks.flatMap(wordsIn)];
  const inStrings = blocks.filter(({ lang }) => SOURCE.test(kindOf(lang))).flatMap(({ text }) => (text.match(STRINGS) ?? []).map((string) => string.slice(1, -1)));
  const written = (found: string) => writes(docs, found);

  /** Whether a workflow is made of the docs' own lines, and a settings file starts what they start. */
  const runsByItself = ({ lang, text }: Parts['blocks'][number]) => {
    const source = SOURCE.test(kindOf(lang));
    const settings = SERVERS.test(text);
    if (!source && WORKFLOW.test(text) && !text.split('\n').map(lineOf).every((line) => LABEL.test(line) || shown.everyLine.has(line))) return false;
    // In code, only what starts a tool is a server.
    const servers = serversIn(lang, text).filter((server) => !source || settings || RUNNERS.test(programOf(server.command)) || server.command.startsWith('hooklink'));
    // No server the docs give takes an environment or a working folder, and either can change what its program runs.
    // TOML spells one key many ways, as `"env".PATH`, so its lines have to be plain for that to be seen.
    const read = loaded(text);
    if ((settings || servers.length) && (/\b(?:env|envFile|cwd)["']?\s*[:=]|\.env\]/.test(read) || (isToml(lang, read) && !isPlainToml(read)))) return false;
    return servers.every((server) => {
      // `"command": "save"` on its own is a name in a list of shortcuts.
      if (!server.args.length && !/[\s\\/]/.test(server.command) && !settings) return true;
      const line = lineFor(server);
      // The program as the docs write it: not one of the same name elsewhere, and not `bunx` for `npx`.
      return line.split(' ')[0] === server.command.trim().split(/\s+/)[0] && (runs(line) || runs(line.replace(ROOT, '$1')));
    });
  };

  return (
    plain.every((line) => shellIn(line).every(written)) &&
    inStrings.every((line) => harmIn(line).every(written)) &&
    [...prose, ...blocks.map(({ text }) => text)].every((words) => (words.match(ACTIONS) ?? []).every((action) => written(action.replace(/[./-]+$/, '')))) &&
    blocks.every(runsByItself) &&
    [...spans, ...blocks.map(({ text }) => text)].every((text) => dependenciesIn(text).every(listed)) &&
    blocks.every(({ text }) => scriptsIn(text).every((script) => runs(script) || runs(`npx ${script}`))) &&
    blocks.every(({ lang, text }) => commandLines(lang, text).every(runs) && configured(lang, text).every(starts)) &&
    spans.filter((span) => isCommand(commandOf(span))).every(runs) &&
    [...prose, ...blocks.map(({ text }) => joined(text))].every(fetchesOnlyDocumented) &&
    [...prose, ...blocks.map(({ text }) => joined(text))].every((words) => (words.match(INSTALLERS) ?? []).every((command) => given.has(commandOf(command.replace(/[.:!?]+$/, ''))))) &&
    plain.every((line) => !DOWNLOADS.test(line) && [...line.matchAll(PLUGIN)].every(([, target]) => plugins.has(target!.replace(/[.,:!?]+$/, ''))))
  );
}
