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
# The usage counter's database. It lives outside $app, so a new build keeps it.
command -v python3 >/dev/null || { echo "The usage counter needs python3: apt-get install python3"; exit 1; }
install -d -o deploy -g deploy -m 750 /var/lib/hooklink-counter
rm -rf "$app/docs"
cp -R "$here/app/." "$app/"
chown -R deploy:deploy "$app"

sudo -u deploy -H pm2 startOrReload "$app/ecosystem.config.cjs"
sudo -u deploy -H pm2 save
sleep 1
curl -fsS -o /dev/null -X POST http://127.0.0.1:4310/mcp -d '{"jsonrpc":"2.0","id":1,"method":"ping"}'
curl -fsS -o /dev/null http://127.0.0.1:4311/e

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
echo "Done: https://hooklink.org/mcp and https://hooklink.org/e"
