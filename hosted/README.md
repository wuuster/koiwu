# hooklink.org

`https://hooklink.org/mcp` is the MCP server of `@koiwu/react-hooklink-ai` over Streamable HTTP. Every other address on hooklink.org redirects to https://hooklink.github.io/.

It serves the docs of the released packages (pinned in `build.mjs`), answers each request on its own and needs no key. The server stores nothing about callers, and nginx does not log requests to `/mcp`, also when it refuses one. Only a fault of nginx itself is logged there, which can include an IP address and the address asked for. Visits to other addresses are logged in `/var/log/hooklink`, which `logrotate.conf` keeps for at most 12 months. `check_snippet` sends your code to the server; use the local `hooklink-mcp` if it must not leave your machine.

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

After a release, add the new versions to `build.mjs`, then deploy again. Earlier versions stay: the server holds every version listed there, in `docs/<package>/<version>/`.

## Versions

An address such as `https://hooklink.org/mcp?core=1.5.0&ui=0.2.1` asks for the docs of those versions (`core`, `ui`, `data`, `ai`, or the full package names); `hooklink init` writes it from the versions a project has. A package with no version in the address is answered from the newest version the server holds. When the server doesn't hold the version asked for, it answers from the closest one in the same release line (earlier first; in 0.x the same minor), or else the newest, and the tool's answer opens with a line that says which version answered and why. Versions are matched only against the folders the server holds, so the address can't make it read anything else.

## Connect a client

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```
