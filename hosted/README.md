# hooklink.org

`https://hooklink.org/mcp` is the MCP server of `@koiwu/react-hooklink-ai` over Streamable HTTP. Every other address on hooklink.org redirects to https://hooklink.github.io/.

It serves the docs of the released packages (pinned in `build.mjs`), answers each request on its own and needs no key. The server stores nothing about callers, and nginx does not log requests to `/mcp`; its error log can still record an IP address when a request is rejected or fails. `check_snippet` sends your code to the server; use the local `hooklink-mcp` if it must not leave your machine.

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

After a release, set the new versions in `build.mjs` (and add the AI package once it is on npm), then deploy again.

## Connect a client

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```
