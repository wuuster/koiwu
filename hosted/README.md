# hooklink.org

`https://hooklink.org/mcp` is the MCP server of `@koiwu/react-hooklink-ai` over Streamable HTTP. `https://hooklink.org/e` is the docs site's usage counter. Every other address on hooklink.org redirects to https://hooklink.github.io/.

It serves the docs of the released packages (pinned in `build.mjs`), answers each request on its own and needs no key. The MCP server stores nothing about callers, and nginx does not log requests to `/mcp`; its error log can still record an IP address when a request is rejected or fails. `check_snippet` sends your code to the server; use the local `hooklink-mcp` if it must not leave your machine.

## Usage counter

`counter/counter.py` counts page views and a few actions on the published docs site, next to Google Analytics, so the numbers can be read within seconds. It is Python's standard library only and keeps its records in SQLite at `/var/lib/hooklink-counter/counter.db`, outside the app folder, so a new build keeps them.

- The site sends, for each record, the page, what happened (`view`, `copy`, `share`, `helpful`, `search` or `outbound`) and that action's own fields, such as which result a search opened or the host and path of a link that leaves the site. On the first view only, it also sends the host of the site the visitor came from.
- It is counted only on https://hooklink.github.io, and not when the browser sends Do Not Track or Global Privacy Control. It sets no cookie.
- No IP address, cookie or user agent is stored. A visitor is a hash of the address and user agent with a random salt that lives in memory and changes every UTC day, so visits can be counted per day but not followed across days. A restart starts a new salt, so that day's visitors can be counted twice.
- nginx does not log requests to `/e`. Records older than 395 days are deleted. Obvious bots are not counted.

Read the numbers on the server:

```bash
ssh deploy@66.179.208.194 python3 /var/www/hooklink/counter/stats.py
```

It shows unique visitors first, then views, by day, by page, by the site visitors came from, and for each action. It covers the last 24 hours; `--hours 1`, `--days 30`, `--top 20` and `--json` change that. A visitor is unique within one UTC day, so over several days a returning visitor is counted once for each day. Run the tests with `python3 -m unittest discover hosted/counter`.

## Deploy

```bash
node hosted/build.mjs
```

```bash
rsync -a --delete hosted/out/ deploy@66.179.208.194:hooklink-setup/
```

```bash
ssh -t deploy@66.179.208.194 sudo bash hooklink-setup/setup.sh
```

nginx listens publicly; the server itself only on 127.0.0.1:4310, run by pm2 as `deploy`.

After a release, set the new versions in `build.mjs`, then deploy again.

## Connect a client

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```
