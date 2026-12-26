#!/usr/bin/env bash
# Run on the server as root, from the folder build.mjs made:  sudo bash setup.sh
# Safe to run again: after a DNS change it adds the certificate, after a new build it updates the server.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
address=66.179.208.194
app=/var/www/hooklink
site=/etc/nginx/sites-available/hooklink.org

[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }

install -d -o deploy -g deploy "$app"
rm -rf "$app/docs"
# The chatbot, unless this build was made without it. Its key, settings and questions are outside $app, so no deploy touches them.
if [ -f "$here/app/ask.mjs" ]; then
  # The question log uses the SQLite that comes with Node.
  sudo -u deploy -H node -e 'require("node:sqlite")' 2>/dev/null || {
    echo "The docs chatbot needs Node 22.13 or later, and this server has $(sudo -u deploy -H node -v)."
    echo "Update Node, or build with --mcp-only. Nothing was changed."
    exit 1
  }
  rm -rf "$app/pages"
  install -d -o deploy -g deploy -m 700 /var/lib/hooklink /var/lib/hooklink/backups
  install -d -o root -g deploy -m 750 /etc/hooklink
  [ -f /etc/hooklink/ask.env ] || install -o root -g deploy -m 640 "$here/ask.env.example" /etc/hooklink/ask.env
  # Named so that cron reads it: a file with a dot in its name is skipped.
  cat > /etc/cron.d/hooklink-ask <<'CRON'
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
17 3 * * * deploy node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs --backup /var/lib/hooklink/backups >/dev/null
CRON
  cat > /usr/local/bin/hooklink-questions <<'RUN'
#!/bin/sh
# The question log belongs to deploy, so it is read as deploy.
[ "$(id -un)" = deploy ] || exec sudo -u deploy -H "$0" "$@"
exec node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs "$@"
RUN
  chmod 644 /etc/cron.d/hooklink-ask
  chmod 755 /usr/local/bin/hooklink-questions
fi
cp -R "$here/app/." "$app/"
chown -R deploy:deploy "$app"

sudo -u deploy -H pm2 startOrReload "$app/ecosystem.config.cjs"
sudo -u deploy -H pm2 save
sleep 1
curl -fsS -o /dev/null -X POST http://127.0.0.1:4310/mcp -d '{"jsonrpc":"2.0","id":1,"method":"ping"}'
if [ -f "$app/ask.mjs" ]; then
  # Any answer at all means that it is running. This one costs nothing: it is refused before the model.
  curl -sS -o /dev/null -X POST http://127.0.0.1:4311/ask -d '{}' || { echo "The docs chatbot did not start: sudo -u deploy -H pm2 logs hooklink-ask"; exit 1; }
  grep -q '^ANTHROPIC_API_KEY=.' /etc/hooklink/ask.env || echo "The docs chatbot is off until /etc/hooklink/ask.env has an API key."
fi

# hooklink.org has its own logs, which logrotate deletes when the privacy policy says.
install -d -o root -g adm -m 750 /var/log/hooklink
install -m 644 "$here/logrotate.conf" /etc/logrotate.d/hooklink
install -m 644 "$here/nginx/hooklink-limits.conf" /etc/nginx/conf.d/hooklink-limits.conf
install -m 644 "$here/nginx/hooklink-mcp.conf" /etc/nginx/snippets/hooklink-mcp.conf

use() {
  install -m 644 "$here/nginx/$1" "$site"
  ln -sfn "$site" /etc/nginx/sites-enabled/hooklink.org
  if ! nginx -t; then
    rm /etc/nginx/sites-enabled/hooklink.org
    echo "nginx rejected the config, so it was not enabled. The other sites are unchanged."
    exit 1
  fi
  systemctl reload nginx
}

cert=/etc/letsencrypt/live/hooklink.org/fullchain.pem
[ -f "$cert" ] || use hooklink.org.http.conf

# A certificate can only be issued once the name leads here, over IPv4 and with no IPv6 address elsewhere.
if [ ! -f "$cert" ]; then
  v4="$(dig +short A hooklink.org @1.1.1.1 | tr '\n' ' ')"
  v6="$(dig +short AAAA hooklink.org @1.1.1.1 | tr '\n' ' ')"
  if [ "$v4" = "$address " ] && [ -z "$v6" ]; then
    certbot certonly --nginx --non-interactive --keep-until-expiring -d hooklink.org -d www.hooklink.org
  else
    echo
    echo "The MCP server is running, but hooklink.org has no certificate yet."
    echo "hooklink.org now resolves to A: ${v4:-none} AAAA: ${v6:-none}"
    echo "Set its A record to $address, delete its AAAA record, wait, and run this script again."
    exit 0
  fi
fi

use hooklink.org.conf
echo "Done: https://hooklink.org/mcp"
