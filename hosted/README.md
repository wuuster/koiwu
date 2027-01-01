# hooklink.org

`https://hooklink.org/mcp` is the MCP server of `@koiwu/react-hooklink-ai` over Streamable HTTP. `https://hooklink.org/ask` answers the docs chatbot on the website, as described [below](#docs-chatbot). Every other address on hooklink.org redirects to https://hooklink.github.io/.

It serves the docs of the released packages (pinned in `build.mjs`), answers each request on its own and needs no key. This server stores nothing about callers. A daily total of which agents use which tools is kept apart from it, without addresses or what was asked. nginx does not log requests to `/mcp`, also when it refuses one. Only a fault of nginx itself is logged there, which can include an IP address and the address asked for. Visits to other addresses are logged in `/var/log/hooklink`, which `logrotate.conf` keeps for at most 12 months. `check_snippet` sends your code to the server; use the local `hooklink-mcp` if it must not leave your machine.

## Deploy

```bash
npm run build --workspace website
```

```bash
node hosted/build.mjs
```

The chatbot answers from the site's own pages, so build the released site first. `node hosted/build.mjs --mcp-only` leaves the chatbot out: one already on the server is not restarted, and its health doesn't decide whether the update stays. A full deploy needs `cron` running, which is what deletes old questions.

`hooklink` below is a name for the server in your own `~/.ssh/config`. Its address and login stay there, not in this repository.

```bash
rsync -a --delete hosted/out/ hooklink:hooklink-setup/
```

```bash
ssh -t hooklink sudo bash hooklink-setup/setup.sh
```

The script first checks everything it can and puts the new version in a folder of its own in `/var/www/hooklink-releases`. `/var/www/hooklink` is a link to the one in use. If a later step fails, or you stop the script or lose the connection, it puts back the files, nginx config and processes that were there before, and says whether they work again. It asks each app which version it is, so a version that pm2 left running is noticed. If the version before could not be started, or the failed one not ended, it says so, and the next run tries that again before it looks at the build. After something it can't act on, such as a power cut, **run it again**: it goes back first, then installs. The version before the current one is kept, and older ones are deleted.

nginx listens publicly; the MCP server only on 127.0.0.1:4310 and the chatbot only on 127.0.0.1:4311, both run by pm2 as `deploy`.

After a release, add the new versions to `build.mjs`, build the site, then deploy again. Until then the chatbot answers from the older pages. Earlier versions stay: the server holds every version listed there, in `docs/<package>/<version>/`.

## Versions

An address such as `https://hooklink.org/mcp?core=1.5.0&ui=0.2.1` asks for the docs of those versions (`core`, `ui`, `data`, `ai`, or the full package names); `hooklink init` writes it from the versions a project has. A package with no version in the address is answered from the newest version the server holds. When the server doesn't hold the version asked for, it answers from the closest one in the same release line (earlier first; in 0.x the same minor), or else the newest, and the tool's answer opens with a line that says which version answered and why. Versions are matched only against the folders the server holds, so the address can't make it read anything else.

## Connect a client

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```

## Docs chatbot

`POST /ask` takes a question from the website and sends back an answer written by Claude Haiku. The model finds and reads the site's pages with the MCP server's own `find_hook` and `get_page`, at most 4 lookups a question. An answer is sent only once it has passed these checks, and otherwise the visitor is told that the docs don't cover it:

- It was looked up, and its links and addresses lead to pages that were read.
- Each command in it is one a page gives, word for word, or an install of packages the pages name. A CI workflow is made of the docs' own lines (its name, trigger, Node version and source folder may differ), and a server in a settings file starts only what the docs' settings start. An address in its code is one the pages give, or a stand-in such as `example.com`.
- Each Hooklink name and option in it, in code or in a sentence, is in the docs. "The turbo option" is one too, without being written as code.
- Each sentence is about something the pages it read are about, and at most a third of its words are ones the docs never use. An answer that isn't in English can't be checked, so it is held back.

**The checks can't tell whether a sentence is true.** It can also hold back a right answer that is put in unusual words. A wrong sentence in the docs' own words, or one about a closely related page, passes. [The 20 questions](#test-it) are for that.

The code is in [`ask/`](ask).

Unlike `/mcp`, **it saves each question and answer**, without the visitor's address, and sends the question to Anthropic. Email addresses, long numbers and what looks like a key are taken out before it is saved.

### Turn it on

1. Make a [Claude Console](https://platform.claude.com) account, buy a small amount of credit and leave auto-reload off. That credit is the hard limit on what the bot can cost.
2. Make an API key for this bot alone, and put it in `/etc/hooklink/ask.env` on the server:

   ```bash
   ssh -t hooklink sudo nano /etc/hooklink/ask.env
   ```

3. Restart it:

   ```bash
   ssh hooklink pm2 restart hooklink-ask
   ```

The website shows its Ask button only once `ask` in `website/site.json` has the address.

### Node on a server with other apps

The chatbot needs Node 22.13 or later. Where the server's own Node is older and other apps need it, unpack a newer one into `/opt/hooklink/node`, which only the chatbot uses. On the server (x86-64), before deploying:

```bash
cd "$(mktemp -d)" && u=https://nodejs.org/dist/latest-v22.x &&
  curl -fsSLO "$u/SHASUMS256.txt" && f=$(grep -o 'node-v22[0-9.]*-linux-x64.tar.xz' SHASUMS256.txt) &&
  curl -fsSLO "$u/$f" && grep " $f\$" SHASUMS256.txt | sha256sum -c - &&
  sudo mkdir -p /opt/hooklink/node && sudo tar -xJf "$f" -C /opt/hooklink/node --strip-components=1 --no-same-owner &&
  sudo -u deploy /opt/hooklink/node/bin/node -v
```

Run it again to move to a newer 22, then `pm2 restart hooklink-ask`.

### Settings

All in `/etc/hooklink/ask.env`, which a deploy never writes over. Restart `hooklink-ask` after a change.

| Setting | Default | Meaning |
| --- | --- | --- |
| `ASK_ENABLED` | `on` | `off` turns the bot off. The website then says it is unavailable. |
| `ASK_DAILY_CAP_USD` | `2` | The most dollars a day (UTC), at least `0.10`. Only the word `off` removes the cap. The highest price of each reply is set aside before it is asked for, at the higher rate when the prompt could be a long one, so many questions at once can't pass the cap. What is set aside stays counted if the app crashes, or if a reply ends without saying what it cost. |
| `ASK_LOG` | `on` | Whether to save questions. Spending is counted either way. |
| `ASK_LOG_DAYS` | `90` | Days before a question is deleted, at most 90. |
| `ASK_DB` | `/var/lib/hooklink/questions.db` | The log. A name that isn't a full path is inside `/var/lib/hooklink`. |
| `ASK_BACKUPS` | `/var/lib/hooklink/backups` | Where the nightly copies go, and where old ones are deleted from. `deploy` must be able to write there. If you move it, delete the copies in the old folder, which nothing looks at any more. |

A value it doesn't know stops the bot from starting, and `pm2 logs hooklink-ask` says why.

### Read the questions

```bash
ssh hooklink hooklink-questions --unanswered --last 7d
```

`--each` shows the answers, `--cost` the spending and `--help` the rest. The log is `/var/lib/hooklink/questions.db`. A copy is made every night in `/var/lib/hooklink/backups` (or `ASK_BACKUPS`) and deleted within 14 days, so a deleted question can stay in a copy for 14 days more. A job in `/etc/cron.d/hooklink-ask` deletes what is too old every hour, also while the chatbot is stopped. The copies are on the same server: they don't help if the server is lost.

### Test it

```bash
npm test --workspace hosted
```

The tests use a stand-in for the model. To ask the real one 20 questions, 5 of which the docs can't answer, build the site and run this with `ANTHROPIC_API_KEY` set. It costs a few cents:

```bash
npm run ask:eval --workspace hosted
```
