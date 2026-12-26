#!/usr/bin/env bash
# Run on the server as root, from the folder build.mjs made:  sudo bash setup.sh
# Safe to run again: after a DNS change it adds the certificate, after a new build it updates the server.
#
# Everything is checked and copied beside the running version first. If a later step fails, the files, links, scheduled
# jobs and processes that were there before are put back, and the script ends with an error.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
address=66.179.208.194
# Only setup.check.mjs sets this, to try the script in an empty folder instead of on a server.
root="${HOOKLINK_ROOT:-}"
app=$root/var/www/hooklink
site=$root/etc/nginx/sites-available/hooklink.org
enabled=$root/etc/nginx/sites-enabled/hooklink.org
limits=$root/etc/nginx/conf.d/hooklink-limits.conf
snippet=$root/etc/nginx/snippets/hooklink-mcp.conf
rotate=$root/etc/logrotate.d/hooklink
job=$root/etc/cron.d/hooklink-ask
command=$root/usr/local/bin/hooklink-questions
cert=$root/etc/letsencrypt/live/hooklink.org/fullchain.pem
wait=${HOOKLINK_WAIT:-1}

as_deploy() { sudo -u deploy -H "$@"; }

# ---- 1. Checks. Nothing is changed until they have all passed. ----

[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
for file in app/server.mjs app/ecosystem.config.cjs app/docs logrotate.conf nginx/hooklink-limits.conf nginx/hooklink-mcp.conf nginx/hooklink.org.conf nginx/hooklink.org.http.conf; do
  [ -e "$here/$file" ] || { echo "This build has no $file. Run node hosted/build.mjs again. Nothing was changed."; exit 1; }
done
for tool in nginx systemctl curl; do
  command -v "$tool" >/dev/null || { echo "This server has no $tool. Nothing was changed."; exit 1; }
done
as_deploy pm2 --version >/dev/null 2>&1 || { echo "pm2 doesn't run as deploy. Nothing was changed."; exit 1; }
nginx -t 2>/dev/null || { echo "nginx's own config has a fault already, so see nginx -t. Nothing was changed."; exit 1; }
ask=no
if [ -f "$here/app/ask.mjs" ]; then
  ask=yes
  for file in app/questions.mjs app/pages ask.env.example; do
    [ -e "$here/$file" ] || { echo "This build has no $file. Run node hosted/build.mjs again. Nothing was changed."; exit 1; }
  done
  # The question log uses the SQLite that comes with Node.
  as_deploy node -e 'require("node:sqlite")' 2>/dev/null || {
    echo "The docs chatbot needs Node 22.13 or later, and this server has $(as_deploy node -v)."
    echo "Update Node, or build with --mcp-only. Nothing was changed."
    exit 1
  }
fi

# ---- 2. What to put back if something fails. ----

kept="$(mktemp -d)"
files=("$site" "$enabled" "$limits" "$snippet" "$rotate" "$job" "$command")
keep() {
  rm -rf "${kept:?}"/*
  local i
  for i in "${!files[@]}"; do
    if [ -e "${files[$i]}" ] || [ -L "${files[$i]}" ]; then cp -a "${files[$i]}" "$kept/$i"; fi
  done
}
put_back_files() {
  local i
  for i in "${!files[@]}"; do
    rm -f "${files[$i]}"
    if [ -e "$kept/$i" ] || [ -L "$kept/$i" ]; then cp -a "$kept/$i" "${files[$i]}"; fi
  done
}

app_switched=no
back_to="what was there before"
finish() {
  local status=$?
  trap - EXIT
  set +e
  if [ "$status" != 0 ]; then
    echo
    echo "Setup failed. Going back to $back_to."
    put_back_files
    if nginx -t 2>/dev/null; then systemctl reload nginx; else echo "nginx's config still has a fault: see nginx -t."; fi
    if [ "$app_switched" = yes ]; then
      rm -rf "$app"
      if [ -d "$app.old" ]; then
        mv "$app.old" "$app"
        # An app that only the failed version had would otherwise go on without its files.
        [ -f "$app/ask.mjs" ] || as_deploy pm2 delete hooklink-ask >/dev/null 2>&1
        as_deploy pm2 startOrReload "$app/ecosystem.config.cjs" && as_deploy pm2 save
      else
        as_deploy pm2 delete hooklink-mcp hooklink-ask >/dev/null 2>&1
        as_deploy pm2 save --force >/dev/null 2>&1
      fi
    fi
    echo "That is done. The other sites are unchanged."
  fi
  rm -rf "$app.new" "$kept"
  exit "$status"
}
keep
trap finish EXIT

# ---- 3. The app, copied beside the running one and then switched to. ----

mkdir -p "$(dirname "$app")"
# Left over from a run that was cut off. If the app itself is missing, the old one is the only copy.
if [ -d "$app.old" ] && [ ! -d "$app" ]; then mv "$app.old" "$app"; fi
rm -rf "$app.new" "$app.old"
install -d -o deploy -g deploy "$app.new"
cp -R "$here/app/." "$app.new/"
if [ "$ask" = no ] && [ -f "$app/ask.mjs" ]; then
  # A build made with --mcp-only leaves the chatbot on the server as it is.
  cp -R "$app/ask.mjs" "$app/questions.mjs" "$app/pages" "$app.new/"
fi
chown -R deploy:deploy "$app.new"

if [ "$ask" = yes ]; then
  # Its key, settings and questions are outside $app, so no deploy touches them.
  install -d -o deploy -g deploy -m 700 "$root/var/lib/hooklink" "$root/var/lib/hooklink/backups"
  install -d -o root -g deploy -m 750 "$root/etc/hooklink"
  [ -f "$root/etc/hooklink/ask.env" ] || install -o root -g deploy -m 640 "$here/ask.env.example" "$root/etc/hooklink/ask.env"
fi

app_switched=yes
[ ! -d "$app" ] || mv "$app" "$app.old"
mv "$app.new" "$app"
as_deploy pm2 startOrReload "$app/ecosystem.config.cjs"

# Asks until the reply has the words it should, for about 15 seconds.
expect() {
  local name=$1 status=$2 words=$3 reply i
  shift 3
  for i in $(seq 1 15); do
    reply="$(curl -sS -m 5 -w '\n%{http_code}' "$@" 2>&1)" || true
    if [ "${reply##*$'\n'}" = "$status" ] && [[ "$reply" == *"$words"* ]]; then return 0; fi
    sleep "$wait"
  done
  echo "$name did not answer as it should. It said: ${reply:0:300}"
  echo "Its own output: sudo -u deploy -H pm2 logs"
  return 1
}
# A real lookup, so that a server without its docs doesn't pass.
expect "The MCP server" 200 'useDebounce' -X POST http://127.0.0.1:4310/mcp \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_page","arguments":{"name":"useDebounce"}}}'
if [ "$ask" = yes ]; then
  # An empty question from the website is refused before the model, so this costs nothing.
  expect "The docs chatbot" 400 'Send a question' -X POST http://127.0.0.1:4311/ask -H 'Origin: https://hooklink.github.io' -d '{}'
fi

# ---- 4. The scheduled job, the command that reads the questions, and the logs. ----

if [ "$ask" = yes ]; then
  # Named so that cron reads it: a file with a dot in its name is skipped. The first line runs every hour, also while the
  # chatbot is stopped, because the privacy policy says when questions are gone.
  cat > "$job" <<'CRON'
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
47 * * * * deploy node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs --clean
17 3 * * * deploy node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs --backup /var/lib/hooklink/backups >/dev/null
CRON
  cat > "$command" <<'RUN'
#!/bin/sh
# The question log belongs to deploy, so it is read as deploy.
[ "$(id -un)" = deploy ] || exec sudo -u deploy -H "$0" "$@"
exec node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs "$@"
RUN
  chmod 644 "$job"
  chmod 755 "$command"
fi
# hooklink.org has its own logs, which logrotate deletes when the privacy policy says.
install -d -o root -g adm -m 750 "$root/var/log/hooklink"
install -m 644 "$here/logrotate.conf" "$rotate"

# ---- 5. nginx. ----

install -m 644 "$here/nginx/hooklink-limits.conf" "$limits"
install -m 644 "$here/nginx/hooklink-mcp.conf" "$snippet"
use() {
  install -m 644 "$here/nginx/$1" "$site"
  ln -sfn "$site" "$enabled"
  nginx -t || { echo "nginx rejected the config."; return 1; }
  systemctl reload nginx
}
# From here on, a failure goes back to this version and not to the one before.
settled() {
  back_to="this version as it was before the certificate"
  as_deploy pm2 save
  keep
  app_switched=no
  rm -rf "$app.old"
  if [ "$ask" = yes ] && ! grep -q '^ANTHROPIC_API_KEY=.' "$root/etc/hooklink/ask.env"; then
    echo "The docs chatbot is off until /etc/hooklink/ask.env has an API key."
  fi
}

if [ ! -f "$cert" ]; then
  use hooklink.org.http.conf
  settled
  # A certificate can only be issued once the name leads here, over IPv4 and with no IPv6 address elsewhere.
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
  use hooklink.org.conf
else
  use hooklink.org.conf
  settled
fi
echo "Done: https://hooklink.org/mcp"
