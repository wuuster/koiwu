// Runs setup.sh in an empty folder, with stand-ins for the commands that would change a server, and makes each step fail in
// turn, or stops the script there, as Ctrl-C, a lost connection or a power cut would. EVERY=1 tries every way at every step. The MCP server and the chatbot are the real ones. After npm ci: node --test hosted/setup.check.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { after, before, beforeEach, test as run } from 'node:test';
import { runInNewContext } from 'node:vm';

// The server is Linux, and so are the commands the script uses.
const linux = process.platform === 'linux';
const test = (name, work) => run(name, { skip: linux ? false : 'only on Linux' }, work);
const here = import.meta.dirname;
const work = mkdtempSync(join(tmpdir(), 'hooklink-setup-'));
const root = join(work, 'root');
const bin = join(work, 'bin');
const build = join(work, 'build');
const calls = join(work, 'calls');
/**
 * Every process a test starts gets these, so that none of them can read this machine's settings, or delete from a real log
 * or its copies. The stand-in for sudo refuses to run anything without them.
 */
const own = { HOOKLINK_ADDRESS: '203.0.113.7', ASK_ENV_FILE: join(root, 'etc/hooklink/ask.env'), ASK_DB: join(root, 'var/lib/hooklink/questions.db'), ASK_BACKUPS: join(root, 'var/lib/hooklink/backups') };

/** The build, with one page of docs and a mark to tell versions apart. */
function makeBuild(mark, { ask = true } = {}) {
  rmSync(build, { recursive: true, force: true });
  mkdirSync(join(build, 'app', 'docs'), { recursive: true });
  cpSync(join(here, 'nginx'), join(build, 'nginx'), { recursive: true });
  for (const name of ['setup.sh', 'logrotate.conf']) cpSync(join(here, name), join(build, name));
  cpSync(join(here, 'ecosystem.config.cjs'), join(build, 'app', 'ecosystem.config.cjs'));
  cpSync(join(work, 'server.mjs'), join(build, 'app', 'server.mjs'));
  const docs = join(build, 'app', 'docs', 'react-hooklink', '1.5.0');
  mkdirSync(join(docs, 'docs', 'hooks'), { recursive: true });
  writeFileSync(join(docs, 'package.json'), '{"name":"@koiwu/react-hooklink","version":"1.5.0"}');
  writeFileSync(join(docs, 'docs', 'hooks', 'useDebounce.md'), `# useDebounce\n\nWaits. ${mark}\n`);
  if (!ask) return;
  for (const name of ['ask.mjs', 'questions.mjs']) cpSync(join(work, name), join(build, 'app', name));
  mkdirSync(join(build, 'app', 'pages'));
  writeFileSync(join(build, 'app', 'pages', 'useDebounce.md'), `# useDebounce\n\n[Hooklink 1.6.0](https://hooklink.github.io/useDebounce/)\n\nWaits. ${mark}\n`);
  cpSync(join(here, 'ask', 'ask.env.example'), join(build, 'ask.env.example'));
}

/** Every file and link in a folder, with its contents. */
const contents = (dir) =>
  Object.fromEntries(readdirSync(dir, { recursive: true }).map((name) => join(dir, name)).filter((path) => !lstatSync(path).isDirectory()).sort()
    .map((path) => [relative(dir, path), lstatSync(path).isSymbolicLink() ? `-> ${readlinkSync(path)}` : readFileSync(path, 'utf8')]));
/** Puts a question asked that many days ago in the test's own log. */
async function saveQuestion(daysAgo, id) {
  const { openLog } = await import(join(work, 'log.mjs'));
  mkdirSync(dirname(own.ASK_DB), { recursive: true });
  const log = openLog(own.ASK_DB, () => new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000));
  log.add({ id, chat: id, question: 'q', answer: 'a', answered: true, askedFrom: '', pages: [], botGuess: false, tokensIn: 1, tokensOut: 1, costUsd: 0, ms: 1 });
  log.close();
}
async function questionsLeft() {
  const { openLog } = await import(join(work, 'log.mjs'));
  const log = openLog(own.ASK_DB);
  const ids = log.list().map((row) => row.id).sort();
  log.close();
  return ids;
}
const pidsOf = (name) => { try { return readFileSync(join(work, `pid-${name}`), 'utf8').split('\n').filter(Boolean).map(Number); } catch { return []; } };
const stop = () => { for (const name of ['hooklink-mcp', 'hooklink-ask']) for (const pid of pidsOf(name)) try { process.kill(pid); } catch { /* it has ended */ } };

function setup(fail = '', env = {}) {
  writeFileSync(calls, '');
  for (const name of ['count', 'reloaded', 'pm2-failed', 'pm2-starts', 'nginx-failed']) rmSync(join(work, name), { force: true });
  const done = spawnSync('bash', ['-c', 'echo $$ > "$WORK/pid"; exec bash "$0"', join(build, 'setup.sh')], { encoding: 'utf8', timeout: 120_000, env: { PATH: `${bin}:${process.env.PATH}`, HOME: work, HOOKLINK_ROOT: root, HOOKLINK_WAIT: '0.1', FAIL: fail, WORK: work, ...own, ...env } });
  return { status: done.status, out: done.stdout + done.stderr, calls: readFileSync(calls, 'utf8') };
}
const lookup = async () => (await fetch('http://127.0.0.1:4310/mcp', { method: 'POST', headers: { connection: 'close' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_page","arguments":{"name":"useDebounce"}}}' })).text();
const asks = async () => (await fetch('http://127.0.0.1:4311/ask', { method: 'POST', headers: { origin: 'https://hooklink.github.io', connection: 'close' }, body: '{}' })).status;
/** Waits for a process that has only just been started again. */
const until = async (work) => {
  for (let i = 0; i < 50; i++) try { return await work(); } catch { await new Promise((done) => setTimeout(done, 100)); }
};

before(async () => {
  if (!linux) return;
  for (const port of [4310, 4311]) {
    // The scripts use these ports by name, so another program there would be tested in their place.
    const free = createServer();
    await new Promise((done, fail) => free.once('error', fail).listen(port, '127.0.0.1', done));
    await new Promise((done) => free.close(done));
  }
  const esbuild = createRequire(join(here, 'package.json'))('esbuild');
  const banner = { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" };
  const node = { bundle: true, platform: 'node', format: 'esm', target: 'node22', banner, logLevel: 'error', define: { VERSION: '"test"' } };
  await esbuild.build({ ...node, entryPoints: [join(here, 'server.ts')], outfile: join(work, 'server.mjs') });
  await esbuild.build({ ...node, entryPoints: [join(here, 'ask', 'main.ts')], outfile: join(work, 'ask.mjs') });
  await esbuild.build({ ...node, entryPoints: [join(here, 'ask', 'questions.ts')], outfile: join(work, 'questions.mjs') });
  await esbuild.build({ ...node, entryPoints: [join(here, 'ask', 'log.ts')], outfile: join(work, 'log.mjs') });

  mkdirSync(bin);
  // Each command the script runs is a step. At the step a test names, by its number or by what it does, it fails, or the
  // script gets a signal.
  const stand = (name, script) => {
    writeFileSync(join(bin, name), `#!/usr/bin/env bash
echo "${name} $*" >> "$WORK/calls"
# Inside deploy's data folder only deploy makes or changes anything: root would follow a link that deploy put there.
if [ "${name}" != sudo ] && [ -z "\${AS_DEPLOY:-}" ] && [[ " $*" == */var/lib/hooklink/* ]]; then echo "Root did this inside deploy’s folder: ${name} $*" >&2; exit 96; fi
# Steps are counted from the start, or from the first failure, to try each step of going back.
if [ -n "$AT" ] && { [ -z "$AFTER" ] || [ -e "$WORK/$AFTER" ]; }; then
  echo >> "$WORK/count"
  if [ "$(wc -l < "$WORK/count")" = "$AT" ]; then
    if [ "$HOW" = fail ]; then exit 1; fi
    kill -s "$HOW" "$(cat "$WORK/pid")"
  fi
fi
if [ -n "$ON_CALL" ] && [[ "${name} $*" == $ON_CALL ]]; then kill -s "$HOW" "$(cat "$WORK/pid")"; fi
${script}
`);
    chmodSync(join(bin, name), 0o755);
  };
  for (const name of ['mv', 'cp', 'ln', 'rm', 'mkdir', 'sync', 'curl', 'chmod']) stand(name, `exec ${spawnSync('which', [name], { encoding: 'utf8' }).stdout.trim()} "$@"`);
  stand('id', '[ "$1" = -u ] && echo 0 || echo deploy');
  // Every command that runs as deploy goes through here.
  stand('sudo', 'shift 3; for path in "$ASK_ENV_FILE" "$ASK_DB" "$ASK_BACKUPS"; do case $path in "${HOOKLINK_ROOT:-unset}"/*) ;; *) echo "A test ran this without files of its own: $*" >&2; exit 97;; esac; done; if [[ " $FAIL " == *" sqlite "* ]] && [ "$1" = node ] && [ "$2" = -e ]; then exit 1; fi; export AS_DEPLOY=1; exec "$@"');
  stand('chown', '');
  // There is no user called deploy here, so owners are left out.
  stand('install', 'args=(); while [ $# -gt 0 ]; do case $1 in -o|-g) shift 2;; *) args+=("$1"); shift;; esac; done; exec /usr/bin/install "${args[@]}"');
  // A config is refused when a test says so, once the script has put its own site in place.
  stand('nginx', '[[ " $FAIL " == *" nginx-before "* ]] && exit 1; if [[ " $FAIL " == *" nginx "* ]] && grep -q startOrReload "$WORK/calls" && [ ! -e "$WORK/nginx-failed" ]; then touch "$WORK/nginx-failed"; echo "nginx: test failed"; exit 1; fi; exit 0');
  stand('systemctl', 'if [ "$1" = is-active ]; then [[ " $FAIL " == *" no-cron "* ]] && exit 3; exit 0; fi; if [[ " $FAIL " == *" reload "* ]] && [ ! -e "$WORK/reloaded" ]; then touch "$WORK/reloaded"; exit 1; fi; exit 0');
  stand('dig', '[[ " $FAIL " == *" no-dns "* ]] || { [ "$2" = A ] && echo 203.0.113.7; }; exit 0');
  stand('certbot', '[[ " $FAIL " == *" certbot "* ]] && exit 1; mkdir -p "$HOOKLINK_ROOT/etc/letsencrypt/live/hooklink.org"; echo cert > "$HOOKLINK_ROOT/etc/letsencrypt/live/hooklink.org/fullchain.pem"');
  // Runs the two apps from wherever the script put them, as pm2 would.
  stand('pm2', `exec "${process.execPath}" "$WORK/pm2.mjs" "$@"`);
  writeFileSync(join(work, 'pm2.mjs'), `
    import { spawn } from 'node:child_process';
    import { existsSync, readFileSync, rmSync, writeFileSync, openSync } from 'node:fs';
    const { WORK, HOOKLINK_ROOT, FAIL = '' } = process.env;
    const [what, ...rest] = process.argv.slice(2);
    const end = async (name) => {
      const file = WORK + '/pid-' + name;
      if (!existsSync(file)) return;
      const pid = Number(readFileSync(file, 'utf8'));
      rmSync(file);
      try { process.kill(pid); for (let i = 0; i < 100 && !readFileSync(\`/proc/\${pid}/stat\`, 'utf8').includes(') Z'); i++) await new Promise((done) => setTimeout(done, 10)); } catch {}
    };
    const fails = (name) => FAIL.split(' ').includes(name);
    // 'pm2-delete': it can't delete. 'pm2-says': it says that it did what it didn't do.
    if (what === 'delete' && fails('pm2-delete')) process.exit(1);
    if (what === 'delete' && !fails('pm2-says')) for (const name of rest) await end(name);
    if (what === 'describe') process.exit(existsSync(WORK + '/pid-' + rest[0]) && !fails('pm2-says') ? 0 : 1);
    if (what === 'startOrReload') {
      writeFileSync(WORK + '/pm2-starts', 'x', { flag: 'a' });
      // Every start but the first of this run, so while going back.
      if (readFileSync(WORK + '/pm2-starts', 'utf8').length > 1) {
        if (fails('pm2-back')) process.exit(1);
        if (fails('pm2-says')) process.exit(0);
      }
      if (fails('pm2') && !existsSync(WORK + '/pm2-failed')) { writeFileSync(WORK + '/pm2-failed', ''); process.exit(1); }
      const app = HOOKLINK_ROOT + '/var/www/hooklink/';
      const only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1] : null;
      for (const [name, script, port] of [['hooklink-mcp', 'server.mjs', 4310], ['hooklink-ask', 'ask.mjs', 4311]]) {
        if (!existsSync(app + script) || (only && name !== only)) continue;
        await end(name);
        const out = openSync(WORK + '/out-' + name, 'a');
        const child = spawn(process.execPath, [app + script], { detached: true, stdio: ['ignore', out, out], env: { ...process.env, PORT: port, ASK_DB: HOOKLINK_ROOT + '/var/lib/hooklink/questions.db', ASK_BACKUPS: HOOKLINK_ROOT + '/var/lib/hooklink/backups', ASK_ENV_FILE: HOOKLINK_ROOT + '/etc/hooklink/ask.env' } });
        writeFileSync(WORK + '/pid-' + name, String(child.pid));
        child.unref();
      }
    }
  `);
});
beforeEach(() => {
  if (!linux) return;
  stop();
  rmSync(root, { recursive: true, force: true });
  for (const name of ['reloaded', 'pm2-failed', 'nginx-failed']) rmSync(join(work, name), { force: true });
  for (const dir of ['etc/nginx/sites-available', 'etc/nginx/sites-enabled', 'etc/nginx/conf.d', 'etc/nginx/snippets', 'etc/logrotate.d', 'etc/cron.d', 'usr/local/bin', 'var/www/other']) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, 'etc/nginx/sites-available/other'), 'another site');
  writeFileSync(join(root, 'var/www/other/index.html'), 'another site');
});
after(() => {
  stop();
  rmSync(work, { recursive: true, force: true });
});
/** What is in use. The question log is a database, so it is looked at on its own, and a version's folder is in use only through the link. */
const state = () => {
  const all = Object.fromEntries(Object.entries(contents(root)).filter(([name]) => !/^(?:var\/lib|run|var\/www\/hooklink-releases)\//.test(name)));
  const app = join(root, 'var/www/hooklink');
  return existsSync(app) ? { ...all, app: contents(realpathSync(app)) } : all;
};
const journal = join(root, 'var/www/hooklink-releases/installing');
/** Nothing half done is left anywhere. */
const isTidy = () => {
  assert.equal(existsSync(journal), false);
  assert.deepEqual(Object.keys(contents(root)).filter((name) => /\.(?:next|dpkg-new)$|\.new-|\.replaced/.test(name)), []);
};

test('a first install works, and a second one replaces it and keeps the settings', async () => {
  makeBuild('one');
  const first = setup();
  assert.equal(first.status, 0, first.out);
  assert.match(await lookup(), /Waits\. one/);
  assert.equal(await asks(), 400);
  assert.ok(existsSync(join(root, 'etc/nginx/sites-enabled/hooklink.org')));
  assert.match(readFileSync(join(root, 'etc/cron.d/hooklink-ask'), 'utf8'), /^\d+ \* \* \* \* deploy .*--clean$/m);
  // The nightly copy names no folder of its own, so it goes where the hourly cleanup looks.
  assert.match(readFileSync(join(root, 'etc/cron.d/hooklink-ask'), 'utf8'), /^\d+ \d+ \* \* \* deploy .*questions\.mjs --backup >\/dev\/null$/m);
  assert.match(first.calls, /pm2 save/);

  writeFileSync(join(root, 'etc/hooklink/ask.env'), 'ASK_LOG_DAYS=30\n');
  makeBuild('two');
  const second = setup();
  assert.equal(second.status, 0, second.out);
  assert.match(await lookup(), /Waits\. two/);
  assert.equal(readFileSync(join(root, 'etc/hooklink/ask.env'), 'utf8'), 'ASK_LOG_DAYS=30\n');
  assert.deepEqual(readdirSync(join(root, 'var/www')).sort(), ['hooklink', 'hooklink-releases', 'other']);
  isTidy();
  // Three versions later, this one and the one before it are kept.
  makeBuild('three');
  assert.equal(setup().status, 0);
  assert.equal(readdirSync(join(root, 'var/www/hooklink-releases')).length, 2);
  assert.match(await lookup(), /Waits\. three/);
  // The scheduled commands run from where they were put, and delete what is too old.
  const scheduled = (option) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'var/www/hooklink/questions.mjs'), option], { encoding: 'utf8', env: { ...process.env, ...own } });
  await saveQuestion(100, 'old');
  writeFileSync(join(own.ASK_BACKUPS, 'questions-2000-01-01.db'), '');
  const clean = scheduled('--clean');
  assert.deepEqual([clean.status, clean.stderr], [0, '']);
  assert.deepEqual(await questionsLeft(), []);
  assert.deepEqual(readdirSync(own.ASK_BACKUPS), []);
  assert.equal(scheduled('--backup').status, 0);
  assert.equal(readdirSync(own.ASK_BACKUPS).length, 1);
});

test('setup deletes what is too old by this server’s settings, also from the copies', async () => {
  makeBuild('one');
  // A chatbot that never opens the log, so that only setup's own cleanup can have deleted anything.
  writeFileSync(join(build, 'app/ask.mjs'), "import { readFileSync } from 'node:fs'; import { createServer } from 'node:http'; const release = readFileSync(new URL('./release', import.meta.url), 'utf8').trim(); createServer((req, res) => res.writeHead(400, { 'x-hooklink-release': release }).end('Send a question')).listen(process.env.PORT, '127.0.0.1');");
  mkdirSync(dirname(own.ASK_ENV_FILE), { recursive: true });
  writeFileSync(own.ASK_ENV_FILE, 'ASK_LOG_DAYS=30\n');
  await saveQuestion(40, 'old');
  await saveQuestion(1, 'new');
  mkdirSync(own.ASK_BACKUPS, { recursive: true });
  writeFileSync(join(own.ASK_BACKUPS, 'questions-2000-01-01.db'), '');
  const done = setup();
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(await questionsLeft(), ['new']);
  assert.deepEqual(readdirSync(own.ASK_BACKUPS), []);
});

for (const [fail, why] of [['sqlite', /needs Node 22\.13/], ['nginx-before', /has a fault already/], ['no-cron', /cron is not running/]]) {
  test(`a check that fails (${fail}) changes nothing at all`, async () => {
    makeBuild('one');
    assert.equal(setup().status, 0);
    const was = contents(root);
    makeBuild('two');
    const failed = setup(fail);
    assert.equal(failed.status, 1);
    assert.match(failed.out, why);
    assert.match(failed.out, /Nothing was changed/);
    assert.deepEqual(contents(root), was);
    assert.doesNotMatch(failed.calls, /startOrReload|systemctl reload/);
    assert.match(await lookup(), /Waits\. one/);
  });
}

test('a Node of its own is used for the chatbot, whatever the server’s is', () => {
  makeBuild('one');
  const node = join(root, 'opt/hooklink/node/bin/node');
  mkdirSync(dirname(node), { recursive: true });
  writeFileSync(node, `#!/bin/sh\necho "own node $*" >> "$WORK/calls"\nexec "${process.execPath}" "$@"\n`);
  chmodSync(node, 0o755);
  // "sqlite": the server's own Node is too old for the chatbot.
  const done = setup('sqlite');
  assert.equal(done.status, 0, done.out);
  assert.match(done.calls, /^own node .*questions\.mjs --clean$/m);
  assert.equal(readFileSync(join(root, 'etc/cron.d/hooklink-ask'), 'utf8').split(`deploy ${node} --disable-warning`).length, 3);
  assert.ok(readFileSync(join(root, 'usr/local/bin/hooklink-questions'), 'utf8').includes(`\nexec ${node} --disable-warning`));
});

// pm2 is a stand-in in these tests, so what the real one is told is read here, on a server with the files named.
test('pm2 starts the chatbot with that Node, and the MCP server as before', () => {
  const interpreters = (...files) => {
    const module = { exports: {} };
    runInNewContext(readFileSync(join(here, 'ecosystem.config.cjs'), 'utf8'), { module, require: () => ({ existsSync: (file) => files.includes(file) }) });
    return Object.fromEntries(module.exports.apps.map((one) => [one.name, one.interpreter]));
  };
  const own = '/opt/hooklink/node/bin/node';
  assert.deepEqual(interpreters('/var/www/hooklink/ask.mjs'), { 'hooklink-mcp': undefined, 'hooklink-ask': undefined });
  assert.deepEqual(interpreters('/var/www/hooklink/ask.mjs', own), { 'hooklink-mcp': undefined, 'hooklink-ask': own });
});

test('a build with a file missing changes nothing', () => {
  makeBuild('one');
  rmSync(join(build, 'app', 'docs'), { recursive: true });
  const was = contents(root);
  assert.match(setup().out, /has no app\/docs.*Nothing was changed/);
  // Only the lock is there, in a folder that a restart empties.
  const { 'run/hooklink-setup.lock': _, ...now } = contents(root);
  assert.deepEqual(now, was);
});

const broken = {
  pm2: () => {},
  nginx: () => {},
  reload: () => {},
  'a server without docs': () => writeFileSync(join(build, 'app/docs/react-hooklink/1.5.0/docs/hooks/useDebounce.md'), '') || rmSync(join(build, 'app/docs/react-hooklink'), { recursive: true }),
  'a server that ends at once': () => writeFileSync(join(build, 'app/server.mjs'), 'process.exit(1)'),
  'a chatbot that ends at once': () => writeFileSync(join(build, 'app/ask.mjs'), 'process.exit(1)'),
  'a chatbot that answers 500': () => writeFileSync(join(build, 'app/ask.mjs'), "import { createServer } from 'node:http'; createServer((req, res) => res.writeHead(500).end('Send a question')).listen(process.env.PORT, '127.0.0.1');"),
};
for (const [fail, damage] of Object.entries(broken)) {
  test(`after a failure (${fail}), the version before is back and running`, async () => {
    makeBuild('one');
    assert.equal(setup().status, 0);
    const was = state();
    makeBuild('two');
    damage();
    const failed = setup(fail);
    assert.notEqual(failed.status, 0, failed.out);
    assert.match(failed.out, /Going back[^]*That is done and checked/);
    assert.deepEqual(state(), was);
    isTidy();
    await until(asks);
    await until(lookup);
    assert.match(await lookup(), /Waits\. one/);
    assert.equal(await asks(), 400);
  });

  test(`a first install that fails (${fail}) leaves nothing running or enabled`, async () => {
    makeBuild('one');
    damage();
    const was = state();
    assert.notEqual(setup(fail).status, 0);
    // The empty settings file stays: it holds no key, and the next run needs it.
    const { 'etc/hooklink/ask.env': _, ...now } = state();
    assert.deepEqual(now, was);
    isTidy();
    await assert.rejects(lookup());
  });
}

test('a chatbot that is new in a build that fails is not left running', async () => {
  makeBuild('one', { ask: false });
  assert.equal(setup().status, 0);
  makeBuild('two');
  assert.notEqual(setup('nginx').status, 0);
  await until(lookup);
  await assert.rejects(asks());
  assert.match(await lookup(), /Waits\. one/);
});

test('a build without the chatbot leaves the one on the server as it is', async () => {
  makeBuild('one');
  assert.equal(setup().status, 0);
  // Its scheduled job stays as it is too: the command it runs is the old one.
  writeFileSync(join(root, 'etc/cron.d/hooklink-ask'), '# the job of the chatbot that is there\n');
  makeBuild('two', { ask: false });
  assert.equal(setup().status, 0);
  assert.match(await lookup(), /Waits\. two/);
  assert.equal(await asks(), 400);
  assert.match(readFileSync(join(root, 'var/www/hooklink/pages/useDebounce.md'), 'utf8'), /Waits\. one/);
  assert.equal(readFileSync(join(root, 'etc/cron.d/hooklink-ask'), 'utf8'), '# the job of the chatbot that is there\n');
});

test('a build without the chatbot does not restart it, and does not depend on its health', async () => {
  makeBuild('one');
  assert.equal(setup().status, 0);
  const running = pidsOf('hooklink-ask');
  // A setting that would stop the chatbot at its next start.
  writeFileSync(join(root, 'etc/hooklink/ask.env'), 'ASK_ENABLED=maybe\n');
  makeBuild('two', { ask: false });
  const done = setup();
  assert.equal(done.status, 0, done.out);
  assert.match(await lookup(), /Waits\. two/);
  assert.deepEqual(pidsOf('hooklink-ask'), running);
  // Nor does going back from a failure.
  makeBuild('three', { ask: false });
  const failed = setup('nginx');
  assert.match(failed.out, /done and checked/, failed.out);
  assert.match(await lookup(), /Waits\. two/);
  assert.deepEqual(pidsOf('hooklink-ask'), running);
});

for (const [when, call] of [['as it switches', 'mv -fT */var/www/.hooklink.next */var/www/hooklink'], ['as it restarts the MCP server', 'pm2 startOrReload * --only hooklink-mcp']]) {
  test(`a build without the chatbot that is cut off ${when} is undone without touching the chatbot`, async () => {
    makeBuild('one');
    assert.equal(setup().status, 0);
    await until(asks);
    const asking = pidsOf('hooklink-ask');
    makeBuild('two', { ask: false });
    // No step is counted: it stops at the command that does this, whichever number that is.
    const cut = setup('', { ON_CALL: call, HOW: 'KILL' });
    assert.notEqual(cut.status, 0, cut.out);
    assert.ok(existsSync(journal));
    const live = join(root, 'var/www/hooklink/docs/react-hooklink/1.5.0/docs/hooks/useDebounce.md');
    assert.match(readFileSync(live, 'utf8'), /Waits\. two/);
    if (call.startsWith('pm2')) assert.match(await until(lookup), /Waits\. two/);
    assert.deepEqual(pidsOf('hooklink-ask'), asking);
    // The next run has a build that can't be installed, so all it can do is go back.
    makeBuild('three', { ask: false });
    rmSync(join(build, 'app/docs'), { recursive: true });
    const next = setup();
    assert.match(next.out, /Going back[^]*That is done and checked[^]*This build has no app\/docs/);
    assert.match(readFileSync(live, 'utf8'), /Waits\. one/);
    assert.match(await until(lookup), /Waits\. one/);
    assert.deepEqual(pidsOf('hooklink-ask'), asking);
    assert.equal(await asks(), 400);
    isTidy();
  });
}

test('without a certificate, the site stays up over http when the name does not lead here or certbot fails', async () => {
  makeBuild('one');
  const waiting = setup('no-dns');
  assert.equal(waiting.status, 0, waiting.out);
  assert.match(waiting.out, /no certificate yet/);
  // The version is installed again each time, in a folder of its own.
  const inUse = () => withoutId(state());
  const http = inUse();
  assert.match(http['etc/nginx/sites-available/hooklink.org'], /listen 80;/);
  const refused = setup('certbot');
  assert.notEqual(refused.status, 0);
  assert.match(refused.out, /certbot did not get a certificate\. This build is in use over http/);
  assert.deepEqual(inUse(), http);
  isTidy();
  await until(lookup);
  assert.match(await lookup(), /Waits\. one/);
});

// ---- Failing, and being stopped, at any step ----

const snapshot = join(work, 'snapshot');
/** A server where version one is installed and running, put there again each time without running the script. */
function serverWithOne() {
  stop();
  rmSync(root, { recursive: true, force: true });
  spawnSync('/usr/bin/cp', ['-a', snapshot, root]);
  spawnSync(join(bin, 'pm2'), ['startOrReload'], { env: { PATH: `${bin}:${process.env.PATH}`, HOOKLINK_ROOT: root, WORK: work, ...own } });
}
const emptyServer = () => {
  stop();
  rmSync(root, { recursive: true, force: true });
  spawnSync('/usr/bin/cp', ['-a', `${snapshot}-empty`, root]);
};
/** Which version answers, on both, or null when neither does. Anything in between is a fault. */
async function running() {
  const mcp = await lookup().catch(() => null);
  const ask = await asks().catch(() => null);
  if (mcp === null && ask === null) return null;
  assert.equal(ask, 400);
  const version = /Waits\. (\w+)/.exec(mcp)?.[1];
  assert.ok(version, mcp);
  assert.match(readFileSync(join(root, 'var/www/hooklink/pages/useDebounce.md'), 'utf8'), new RegExp(`Waits\\. ${version}`));
  return version;
}
/** Without what names the release, for two installs of the same build. */
const withoutId = (all) => Object.fromEntries(Object.entries(withoutSettings(all)).filter(([name]) => !/^var\/www\/hooklink(?:\/release)?$|^release$/.test(name)).map(([name, one]) => [name, name === 'app' ? withoutId(one) : one]));
const withoutSettings = ({ 'etc/hooklink/ask.env': _, ...rest }) => rest;

for (const [where, start] of [['a first install', emptyServer], ['a later install', serverWithOne]]) {
  test(`${where} that fails or is stopped at any step ends with one whole version, or the next run sees to it`, async (t) => {
    // One of each to start from, and how many steps there are.
    cpSync(root, `${snapshot}-empty`, { recursive: true });
    makeBuild('one');
    assert.equal(setup().status, 0);
    rmSync(snapshot, { recursive: true, force: true });
    spawnSync('/usr/bin/cp', ['-a', root, snapshot]);
    makeBuild('two');
    start();
    const was = withoutSettings(state());
    const before = await until(async () => (start === serverWithOne ? (await lookup(), await asks(), running()) : null));
    const whole = setup('', { AT: '-1' });
    assert.equal(whole.status, 0);
    /** The step that touches a live link gets the hardest stop every time. */
    const calls = whole.calls.split('\n').filter((line) => !/^deploy/.test(line));
    const isSwitch = (at) => /^(?:rm|ln|mv) .*(?:var\/www\/\.?hooklink(?:\.next)?|sites-enabled\/\S+)$/.test(calls[at - 1]);
    const steps = readFileSync(join(work, 'count'), 'utf8').length;
    const after = withoutId(state());
    assert.ok(steps > 50);

    const ways = ['fail', 'TERM', 'KILL', 'HUP', 'KILL', 'INT'];
    let kept = 0;
    let went = 0;
    for (let at = 1; at <= steps; at++) {
      for (const how of new Set(process.env.EVERY ? ways : [ways[at % ways.length], ...(isSwitch(at) ? ['KILL'] : [])])) {
        const label = `${where}, ${how} at step ${at}`;
        start();
        if (before) await until(async () => { await lookup(); await asks(); });
        makeBuild('two');
        const run = setup('', { AT: String(at), HOW: how });
        const step = run.calls.split('\n').filter((line) => !/^(?:deploy)/.test(line))[at - 1];
        const say = `${label} (${step})\n${run.out}`;
        try {
          if (how === 'KILL') {
            // Even then the live path led to a whole version all along, and nginx had its site.
            if (before) for (const name of ['var/www/hooklink/server.mjs', 'var/www/hooklink/docs', 'etc/nginx/sites-enabled/hooklink.org']) assert.ok(existsSync(join(root, name)), `${name} is gone`);
            // Nothing could be tidied up. The next run is of a build that doesn't work, so it can only go back, or stay with a version that had been checked.
            const pending = existsSync(journal) ? readFileSync(journal, 'utf8') : '';
            const committed = /before-https/.test(pending) || (!pending && existsSync(join(root, 'var/www/hooklink')) && (await until(running)) === 'two');
            makeBuild('three');
            rmSync(join(build, 'app/docs/react-hooklink'), { recursive: true });
            assert.notEqual(setup().status, 0);
            isTidy();
            assert.equal(await until(async () => (before || committed ? (await lookup(), await asks(), running()) : running())), committed ? 'two' : before);
            if (!committed) assert.deepEqual(withoutSettings(state()), was);
          } else if (run.status === 0) {
            assert.equal(await until(running), 'two');
            isTidy();
            assert.deepEqual(withoutId(state()), after);
            went++;
          } else {
            // Over with, and said so. What was there before is there again, unless the new version had been checked and was in use.
            assert.doesNotMatch(run.out, /NOT/);
            isTidy();
            const version = await until(async () => (before ? (await lookup(), await asks(), running()) : running()));
            if (version === 'two') assert.doesNotMatch(run.out, /Nothing of this build is in use/);
            else {
              assert.equal(version, before);
              assert.deepEqual(withoutSettings(state()), was);
            }
            kept++;
          }
          // Whatever happened, a good build installs.
          if (how === 'KILL' || at % 7 === 0) {
            makeBuild('four');
            const next = setup();
            assert.equal(next.status, 0, next.out);
            assert.equal(await until(running), 'four');
            isTidy();
          }
        } catch (error) {
          throw new Error(`${say}\n${error.message}`, { cause: error });
        }
      }
    }
    assert.ok(kept > 10);
    t.diagnostic(`${steps} steps: ${kept} went back, ${went} went on`);
  });
}

test('a server from before there were releases is taken over, and goes back to that when the new version fails', async () => {
  // As the first setup.sh left it: a folder and not a link, and files that differ from this version's.
  makeBuild('zero');
  spawnSync('/usr/bin/cp', ['-a', join(build, 'app'), join(root, 'var/www/hooklink')]);
  mkdirSync(join(root, 'etc/hooklink'), { recursive: true });
  mkdirSync(join(root, 'var/lib/hooklink/backups'), { recursive: true });
  writeFileSync(join(root, 'etc/nginx/sites-available/hooklink.org'), 'the site as it was');
  symlinkSync(join(root, 'etc/nginx/sites-available/hooklink.org'), join(root, 'etc/nginx/sites-enabled/hooklink.org'));
  writeFileSync(join(root, 'etc/nginx/conf.d/hooklink-limits.conf'), 'the limits as they were');
  spawnSync(join(bin, 'pm2'), ['startOrReload'], { env: { PATH: `${bin}:${process.env.PATH}`, HOOKLINK_ROOT: root, WORK: work, ...own } });
  await until(async () => { await lookup(); await asks(); });
  assert.equal(await running(), 'zero');
  const was = state();
  delete was['etc/hooklink/ask.env'];
  const app = contents(join(root, 'var/www/hooklink'));
  makeBuild('one');
  for (const fail of ['nginx', 'reload', 'pm2']) {
    const failed = setup(fail);
    assert.match(failed.out, /That is done and checked/, failed.out);
    assert.equal(await until(running), 'zero');
    assert.deepEqual(contents(realpathSync(join(root, 'var/www/hooklink'))), app);
    const now = withoutSettings(state());
    for (const name of ['etc/nginx/sites-available/hooklink.org', 'etc/nginx/conf.d/hooklink-limits.conf', 'etc/nginx/sites-enabled/hooklink.org']) assert.equal(now[name], was[name]);
    assert.equal(now['etc/cron.d/hooklink-ask'], undefined);
    isTidy();
  }
  assert.equal(setup().status, 0);
  assert.equal(await until(running), 'one');
});

// ---- Going back that fails itself ----

for (const pm2 of ['pm2-delete', 'pm2-says']) {
  test(`a first install that can't end what it started (${pm2}) says so, and the next run ends it`, async () => {
    makeBuild('one');
    const was = state();
    const failed = setup(`nginx ${pm2}`);
    assert.notEqual(failed.status, 0);
    assert.match(await lookup(), /Waits\. one/);
    assert.doesNotMatch(failed.out, /Nothing of this build is in use|done and checked/);
    assert.match(failed.out, /what runs is NOT what was there before/);
    assert.ok(existsSync(journal));
    // The next run is of a build that can't be installed, and pm2 works again.
    rmSync(join(build, 'app/docs'), { recursive: true });
    assert.match(setup().out, /Going back[^]*done and checked[^]*has no app\/docs/);
    await assert.rejects(lookup());
    await assert.rejects(asks());
    assert.deepEqual(withoutSettings(state()), was);
    isTidy();
  });
}

for (const pm2 of ['pm2-back', 'pm2-says']) {
  test(`an update that can't start the version before again (${pm2}) says so, and the next run does`, async () => {
    makeBuild('one');
    assert.equal(setup().status, 0);
    const was = withoutSettings(state());
    makeBuild('two');
    const failed = setup(`nginx ${pm2}`);
    assert.notEqual(failed.status, 0);
    // Version two goes on running, which is what must not be called a success.
    assert.match(await lookup(), /Waits\. two/);
    assert.doesNotMatch(failed.out, /Nothing of this build is in use|done and checked/);
    assert.match(failed.out, /what runs is NOT what was there before/);
    assert.ok(existsSync(journal));
    rmSync(join(build, 'app/docs'), { recursive: true });
    assert.match(setup().out, /Going back[^]*done and checked[^]*has no app\/docs/);
    assert.equal(await until(running), 'one');
    assert.deepEqual(withoutSettings(state()), was);
    isTidy();
    // And a good build installs after the same fault.
    makeBuild('three');
    setup(`nginx ${pm2}`);
    makeBuild('four');
    assert.equal(setup().status, 0);
    assert.equal(await until(running), 'four');
    isTidy();
  });
}

test('an install that pm2 only says it has started is not taken for one that runs', async () => {
  makeBuild('one');
  assert.equal(setup().status, 0);
  makeBuild('two');
  // As a first start of this run, so that it is the install itself that pm2 does not do.
  const quiet = join(work, 'pm2.mjs');
  const real = readFileSync(quiet, 'utf8');
  writeFileSync(quiet, "if (process.argv[2] !== 'startOrReload') await import('./pm2-real.mjs');");
  writeFileSync(join(work, 'pm2-real.mjs'), real);
  try {
    const failed = setup();
    assert.notEqual(failed.status, 0);
    assert.match(failed.out, /still runs another version[^]*Going back[^]*done and checked/);
  } finally {
    writeFileSync(quiet, real);
  }
  assert.equal(await until(running), 'one');
  isTidy();
});

for (const [where, start] of [['a first install', emptyServer], ['a later install', serverWithOne]]) {
  test(`${where} that fails, and then fails or is stopped at any step of going back, never says more than is true`, async (t) => {
    cpSync(root, `${snapshot}-empty`, { recursive: true });
    makeBuild('one');
    assert.equal(setup().status, 0);
    rmSync(snapshot, { recursive: true, force: true });
    spawnSync('/usr/bin/cp', ['-a', root, snapshot]);
    start();
    const was = withoutSettings(state());
    const before = start === serverWithOne ? 'one' : null;
    if (before) await until(async () => { await lookup(); await asks(); });
    makeBuild('two');
    assert.notEqual(setup('nginx', { AT: '-1', AFTER: 'nginx-failed' }).status, 0);
    const steps = readFileSync(join(work, 'count'), 'utf8').length;
    assert.ok(steps > 15);
    let whole = 0;
    let said = 0;
    for (let at = 1; at <= steps; at++) {
      for (const how of process.env.EVERY ? ['fail', 'KILL', 'TERM'] : [['fail', 'KILL', 'fail', 'TERM'][at % 4]]) {
        start();
        if (before) await until(async () => { await lookup(); await asks(); });
        makeBuild('two');
        const run = setup('nginx', { AT: String(at), HOW: how, AFTER: 'nginx-failed' });
        try {
          assert.notEqual(run.status, 0);
          if (/done and checked/.test(run.out)) {
            assert.equal(await running(), before);
            assert.deepEqual(withoutSettings(state()), was);
            isTidy();
            whole++;
          } else {
            assert.ok(existsSync(journal) || (await running()) === before, 'the journal is gone');
            if (how !== 'KILL') assert.match(run.out, /NOT/);
            said++;
          }
          // Whatever it was, the next run puts it right, with a build that has nothing to install.
          rmSync(join(build, 'app/docs'), { recursive: true });
          assert.match(setup().out, /has no app\/docs/);
          assert.equal(await running(), before);
          assert.deepEqual(withoutSettings(state()), was);
          isTidy();
        } catch (error) {
          throw new Error(`${where}, ${how} at step ${at} of going back\n${run.calls.split('\n').slice(-12).join('\n')}\n${run.out}\n${error.message}`, { cause: error });
        }
      }
    }
    assert.ok(whole > 3 && said > 3);
    t.diagnostic(`${steps} steps of going back: ${whole} went back at once, ${said} left the rest to the next run`);
  });
}

test('a run that was cut off is undone before the new build is looked at', async () => {
  makeBuild('one');
  assert.equal(setup().status, 0);
  const was = withoutSettings(state());
  makeBuild('two');
  assert.notEqual(setup('', { AT: '41', HOW: 'KILL' }).status, 0);
  assert.ok(existsSync(journal));
  for (const missing of ['app/docs', 'app/server.mjs', 'nginx/hooklink-mcp.conf']) rmSync(join(build, missing), { recursive: true });
  const next = setup();
  assert.notEqual(next.status, 0);
  assert.match(next.out, /Going back[^]*done and checked[^]*This build has no/);
  assert.equal(await running(), 'one');
  assert.deepEqual(withoutSettings(state()), was);
  isTidy();
});

test('a server that was already broken does not stop a build that repairs it', async () => {
  makeBuild('one');
  assert.equal(setup().status, 0);
  rmSync(join(realpathSync(join(root, 'var/www/hooklink')), 'docs'), { recursive: true });
  makeBuild('two');
  const failed = setup('nginx');
  assert.notEqual(failed.status, 0);
  assert.match(failed.out, /files are back, but what runs is NOT what was there before/);
  assert.ok(existsSync(journal));
  assert.equal(setup().status, 0);
  assert.equal(await until(running), 'two');
});

test('two setups never run at once', () => {
  makeBuild('one');
  mkdirSync(join(root, 'run'), { recursive: true });
  const done = spawnSync('flock', [join(root, 'run/hooklink-setup.lock'), 'bash', join(build, 'setup.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, HOME: work, HOOKLINK_ROOT: root, WORK: work, ...own } });
  assert.equal(done.status, 1);
  assert.match(done.stdout, /Another setup is running/);
  assert.equal(existsSync(join(root, 'var/www/hooklink')), false);
});
