#!/usr/bin/env bash
# Run on the server as root, from the folder build.mjs made:  sudo bash setup.sh
# Safe to run again: after a DNS change it adds the certificate, after a new build it updates the server.
#
# How it stays safe:
# - Each version is a folder of its own in /var/www/hooklink-releases, and its files never change once they are all there.
#   /var/www/hooklink is a link to the one in use, so switching is one step.
# - Before anything in use is touched, what is there is copied, and the file "installing" says where. That file goes only
#   once the new version has answered. If a step fails or the script is stopped, it puts everything back before it ends. If
#   it can't even do that, as after a power cut, the next run finds the file and does it first.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# This server's own IPv4 address, for the DNS check before the first certificate. Name it when the server is behind another
# address:  sudo HOOKLINK_ADDRESS=203.0.113.7 bash setup.sh
address="${HOOKLINK_ADDRESS:-}"
# Only setup.check.mjs sets these, to try the script in an empty folder instead of on a server.
root="${HOOKLINK_ROOT:-}"
wait=${HOOKLINK_WAIT:-1}
# What is in use after going back.
kept="Nothing of this build is in use."
# Yes while a build made with --mcp-only goes on top of a chatbot, which is then neither restarted nor asked how it is.
left_alone=no

app=$root/var/www/hooklink
releases=$root/var/www/hooklink-releases
journal=$releases/installing
site=$root/etc/nginx/sites-available/hooklink.org
enabled=$root/etc/nginx/sites-enabled/hooklink.org
cert=$root/etc/letsencrypt/live/hooklink.org/fullchain.pem
# The chatbot needs a newer Node than the MCP server. Where the server's own is older, as when other apps there need that
# one, a Node unpacked into this folder is used for the chatbot and nothing else (see the README).
own_node=$root/opt/hooklink/node/bin/node
node=node
[ ! -x "$own_node" ] || node=$own_node
# The files outside the app. In a release's etc folder, and in a copy of what was there before, each has its short name.
declare -A place=(
  [site]=$site
  [limits.conf]=$root/etc/nginx/conf.d/hooklink-limits.conf
  [mcp.conf]=$root/etc/nginx/snippets/hooklink-mcp.conf
  [logrotate]=$root/etc/logrotate.d/hooklink
  [cron]=$root/etc/cron.d/hooklink-ask
  [command]=$root/usr/local/bin/hooklink-questions
)

# Without the lock, which a process that goes on running would otherwise keep.
as_deploy() { sudo -u deploy -H "$@" 9>&-; }

# ---- Steps. Each says whether it worked, because "set -e" is off inside a condition. ----

# Puts a file in place in one step. Until then it has a name that nginx, cron and logrotate all pass over.
put() {
  local new
  new="$(dirname "$2")/.$(basename "$2").dpkg-new"
  cp -a "$1" "$new" && mv -fT "$new" "$2"
}
link() {
  local new
  new="$(dirname "$2")/.$(basename "$2").next"
  ln -sfnT "$1" "$new" && mv -fT "$new" "$2"
}

# Points the live path at a version. A folder from before there were releases has been copied by then, so it can go.
point_app() {
  if [ -d "$app" ] && [ ! -L "$app" ]; then
    rm -rf "$releases/.replaced" && mv -T "$app" "$releases/.replaced" || return 1
  fi
  link "$1" "$app" && rm -rf "$releases/.replaced"
}

run_app() {
  local only=()
  [ "$left_alone" = no ] || only=(--only hooklink-mcp)
  as_deploy pm2 startOrReload "$app/ecosystem.config.cjs" ${only[@]+"${only[@]}"} || return 1
  # A version without the chatbot must not leave the last one's running.
  [ -f "$app/ask.mjs" ] || end_app hooklink-ask 4311
}

# Ends one of the two apps, and looks whether it has ended: pm2 may fail, or say that it worked when it didn't.
end_app() {
  local name=$1 port=$2 reply _
  as_deploy pm2 delete "$name" >/dev/null 2>&1 || true
  if as_deploy pm2 describe "$name" >/dev/null 2>&1; then echo "pm2 could not delete $name."; return 1; fi
  for _ in $(seq 1 15); do
    reply=0
    curl -sS -m 5 -o /dev/null "http://127.0.0.1:$port/" 2>/dev/null || reply=$?
    # 7: nothing takes connections there.
    [ "$reply" != 7 ] || return 0
    sleep "$wait"
  done
  echo "$name was deleted, but something still answers on port $port."
  return 1
}

reload_nginx() {
  nginx -t || { echo "nginx rejected the config."; return 1; }
  systemctl reload nginx
}

# Asks until the reply has the words it should and comes from the version the live path leads to, for about 15 seconds. An
# app that was never restarted goes on answering from the version before. One from before there were releases names none.
expect() {
  local name=$1 status=$2 words=$3 reply="" from release _
  release="$(cat "$app/release" 2>/dev/null || true)"
  shift 3
  for _ in $(seq 1 15); do
    reply="$(curl -sS -i -m 5 -w '\n%{http_code}' "$@" 2>&1)" || true
    from="$(sed -n 's/^x-hooklink-release: *\([^[:space:]]*\).*/\1/Ip;/^[[:space:]]*$/q' <<<"$reply")"
    if [ "${reply##*$'\n'}" = "$status" ] && [[ "$reply" == *"$words"* ]] && [ "$from" = "$release" ]; then return 0; fi
    sleep "$wait"
  done
  if [ "$from" != "$release" ]; then echo "$name still runs another version: ${from:-one from before there were releases}."
  else echo "$name did not answer as it should. It said: ${reply:0:500}"; fi
  echo "Its own output: sudo -u deploy -H pm2 logs"
  return 1
}
answers() {
  # A real lookup, so that a server without its docs doesn't pass.
  expect "The MCP server" 200 'useDebounce' -X POST http://127.0.0.1:4310/mcp \
    -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_page","arguments":{"name":"useDebounce"}}}' || return 1
  # An empty question from the website is refused before the model, so this costs nothing.
  [ "$left_alone" = yes ] || [ ! -f "$app/ask.mjs" ] || expect "The docs chatbot" 400 'Send a question' -X POST http://127.0.0.1:4311/ask -H 'Origin: https://hooklink.github.io' -d '{}'
}

# Writes down what is in place: the files, whether the site is on, and which version runs.
remember() {
  local to=$1 name
  rm -rf "$to" && mkdir -p "$to" || return 1
  for name in "${!place[@]}"; do
    if [ -e "${place[$name]}" ]; then cp -a "${place[$name]}" "$to/$name" || return 1; fi
  done
  if [ -L "$enabled" ] || [ -e "$enabled" ]; then cp -a "$enabled" "$to/enabled" || return 1; fi
  if [ -L "$app" ]; then readlink "$app" > "$to/app" || return 1; fi
  # So that going back, also in a later run, leaves the chatbot alone as this one does.
  [ "$left_alone" = no ] || : > "$to/mcp-only"
}

# Puts back what "remember" wrote down. Fails only when a file could not be put back.
restore() {
  local from=$1 name failed=0 target
  for name in "${!place[@]}"; do
    rm -f "$(dirname "${place[$name]}")/.$(basename "${place[$name]}").dpkg-new"
    if [ -e "$from/$name" ]; then put "$from/$name" "${place[$name]}" || failed=1; else rm -f "${place[$name]}" || failed=1; fi
  done
  rm -f "$(dirname "$enabled")/.$(basename "$enabled").next" "$(dirname "$app")/.$(basename "$app").next"
  if [ -L "$from/enabled" ]; then link "$(readlink "$from/enabled")" "$enabled" || failed=1
  elif [ -e "$from/enabled" ]; then put "$from/enabled" "$enabled" || failed=1
  else rm -f "$enabled" || failed=1; fi
  if [ -f "$from/app" ]; then
    target="$(cat "$from/app")"
    if [ -f "$target/server.mjs" ]; then point_app "$target" || failed=1; else echo "The earlier version is not at $target."; failed=1; fi
  elif [ -L "$app" ]; then rm -f "$app" || failed=1; fi
  return "$failed"
}

# Goes back to what was there before, and checks that it runs, or that nothing does where nothing did. 0: so it is. 2: the
# files are back, but not what runs. 1: a file could not be put back. The journal goes only after 0, so the next run tries again.
go_back() {
  local from
  from="$(cat "$journal")"
  local left_alone=no
  [ ! -f "$from/mcp-only" ] || left_alone=yes
  if [ ! -d "$from" ]; then echo "The copy of the earlier version is not at $from."; return 1; fi
  restore "$from" || return 1
  local healthy=yes
  reload_nginx >/dev/null 2>&1 || { echo "nginx does not take the earlier config: see nginx -t."; healthy=no; }
  if [ -f "$from/app" ]; then
    # pm2 gets a second chance. Both apps are looked at, whatever it says.
    { { run_app || run_app; } && answers && as_deploy pm2 save; } >"$releases/.new-log" 2>&1 || { cat "$releases/.new-log"; healthy=no; }
  else
    end_app hooklink-mcp 4310 || healthy=no
    end_app hooklink-ask 4311 || healthy=no
    # Or pm2 would start them again with the server.
    as_deploy pm2 save --force >/dev/null 2>&1 || { echo "pm2 could not save its list."; healthy=no; }
  fi
  rm -f "$releases/.new-log"
  [ "$healthy" = yes ] || return 2
  sync && rm -f "$journal"
}
# From here on, a failure goes back to what is in the given folder.
begin() { echo "$1" > "$journal.new" && sync && mv -fT "$journal.new" "$journal" && sync; }
commit() { sync && rm -f "$journal"; }

finish() {
  local status=$? result=0
  trap - EXIT
  # Going back must not be cut short by a second Ctrl-C or a lost connection.
  trap '' INT TERM HUP
  set +e
  if [ "$status" != 0 ] && [ -f "$journal" ]; then
    echo
    echo "Setup did not finish. Going back to what was there before."
    go_back
    result=$?
    case $result in
      0) echo "That is done and checked. $kept" ;;
      2) echo "The files are back, but what runs is NOT what was there before. Look at pm2 list, pm2 logs and nginx -t, and run this script again: it tries that first." ;;
      *) echo "NOT everything could be put back. Run this script again: it tries that first." ;;
    esac
  fi
  rm -rf "$releases"/.new-*
  exit "$status"
}

# ---- 1. Checks. Nothing is changed until they have all passed. ----

[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
for tool in nginx systemctl curl flock; do
  command -v "$tool" >/dev/null || { echo "This server has no $tool. Nothing was changed."; exit 1; }
done
mkdir -p "$root/run"
exec 9>"$root/run/hooklink-setup.lock"
flock -n 9 || { echo "Another setup is running. Nothing was changed."; exit 1; }
as_deploy pm2 --version >/dev/null 2>&1 || { echo "pm2 doesn't run as deploy. Nothing was changed."; exit 1; }

trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

if [ -f "$journal" ]; then
  echo "The last run was cut off. Going back to what was there before it."
  # Status 2 is not a reason to stop: this build may be what gets the server going again.
  result=0
  go_back || result=$?
  case $result in
    0) echo "That is done and checked." ;;
    2) echo "The files are back, but what runs is not what was there before. Going on, because this build may repair that." ;;
    *) echo "That did not work, so nothing else was tried."; exit 1 ;;
  esac
fi

# Only now the build itself: going back doesn't need it, so a fault in it must not stop that.
for file in app/server.mjs app/ecosystem.config.cjs app/docs logrotate.conf nginx/hooklink-limits.conf nginx/hooklink-mcp.conf nginx/hooklink.org.conf nginx/hooklink.org.http.conf; do
  [ -e "$here/$file" ] || { echo "This build has no $file. Run node hosted/build.mjs again. Nothing was changed."; exit 1; }
done

nginx -t 2>/dev/null || { echo "nginx's own config has a fault already, so see nginx -t. Nothing was changed."; exit 1; }
ask=no
if [ -f "$here/app/ask.mjs" ]; then
  ask=yes
  for file in app/questions.mjs app/pages ask.env.example; do
    [ -e "$here/$file" ] || { echo "This build has no $file. Run node hosted/build.mjs again. Nothing was changed."; exit 1; }
  done
  # The policy says when questions are gone, and a scheduled job is what sees to it while the chatbot is stopped.
  systemctl is-active --quiet cron || { echo "cron is not running on this server, so old questions would not be deleted. Nothing was changed."; exit 1; }
  # The question log uses the SQLite that comes with Node.
  as_deploy "$node" -e 'require("node:sqlite")' 2>/dev/null || {
    echo "The docs chatbot needs Node 22.13 or later, and this server has $(as_deploy "$node" -v)."
    echo "Update Node, put one for the chatbot alone in /opt/hooklink/node, or build with --mcp-only. Nothing was changed."
    exit 1
  }
fi
[ "$ask" = yes ] || [ ! -f "$app/ask.mjs" ] || left_alone=yes

# ---- 2. The new version in a folder of its own, and a copy of what is in place. Nothing in use changes yet. ----

id="$(date -u +%Y%m%d-%H%M%S)-$$"
mkdir -p "$releases"
rm -rf "$releases"/.new-*
new=$releases/.new-$id
mkdir -p "$new/etc"
cp -R "$here/app" "$new/app"
if [ "$ask" = no ] && [ -f "$app/ask.mjs" ]; then
  # A build made with --mcp-only leaves the chatbot on the server as it is.
  cp -R "$app/ask.mjs" "$app/questions.mjs" "$app/pages" "$new/app/"
fi
echo "$id" > "$new/app/release"
cp "$here/nginx/hooklink-limits.conf" "$new/etc/limits.conf"
cp "$here/nginx/hooklink-mcp.conf" "$new/etc/mcp.conf"
cp "$here/nginx/hooklink.org.conf" "$new/etc/site.https"
cp "$here/nginx/hooklink.org.http.conf" "$new/etc/site.http"
cp "$here/logrotate.conf" "$new/etc/logrotate"
# With --mcp-only, the scheduled job and the command already there go with the chatbot there, so they stay as they are.
if [ "$ask" = yes ]; then
  # The first line runs every hour, also while the chatbot is stopped, because the privacy policy says when questions are gone.
  cat > "$new/etc/cron" <<CRON
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
47 * * * * deploy $node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs --clean
17 3 * * * deploy $node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs --backup >/dev/null
CRON
  cat > "$new/etc/command" <<'RUN'
#!/bin/sh
# The question log belongs to deploy, so it is read as deploy.
[ "$(id -un)" = deploy ] || exec sudo -u deploy -H "$0" "$@"
RUN
  echo "exec $node --disable-warning=ExperimentalWarning /var/www/hooklink/questions.mjs \"\$@\"" >> "$new/etc/command"
fi
# Root's, and only to be read, so that nothing changes a version once it is here.
chown -R root:root "$new"
chmod -R u=rwX,go=rX "$new"
[ ! -f "$new/etc/command" ] || chmod 755 "$new/etc/command"
remember "$new/before"
if [ -d "$app" ] && [ ! -L "$app" ]; then
  # From before there were releases. It becomes one, as a copy, while the folder itself goes on being used.
  mkdir "$new/earlier"
  cp -a "$app" "$new/earlier/app"
  mv -T "$new/earlier" "$releases/$id-earlier"
  echo "$releases/$id-earlier/app" > "$new/before/app"
fi
mv -T "$new" "$releases/$id"
new=$releases/$id

if [ "$ask" = yes ]; then
  # Its key, settings and questions are not part of a version, so no deploy touches them.
  install -d -o deploy -g deploy -m 700 "$root/var/lib/hooklink"
  # That folder is deploy's, so what goes in it is made as deploy: root would follow a link put there.
  as_deploy install -d -m 700 "$root/var/lib/hooklink/backups"
  install -d -o root -g deploy -m 750 "$root/etc/hooklink"
  [ -f "$root/etc/hooklink/ask.env" ] || install -o root -g deploy -m 640 "$here/ask.env.example" "$root/etc/hooklink/ask.env"
fi
# hooklink.org has its own logs, which logrotate deletes when the privacy policy says.
install -d -o root -g adm -m 750 "$root/var/log/hooklink"

# ---- 3. The switch. ----

begin "$new/before"
point_app "$new/app"
run_app
answers
# What deletes old questions is run once now, so that a server where it can't work is found out here.
if [ "$ask" = yes ]; then as_deploy "$node" --disable-warning=ExperimentalWarning "$app/questions.mjs" --clean; fi
for name in limits.conf mcp.conf logrotate cron command; do
  if [ -f "$new/etc/$name" ]; then put "$new/etc/$name" "${place[$name]}"; fi
done
if [ -f "$cert" ]; then put "$new/etc/site.https" "$site"; else put "$new/etc/site.http" "$site"; fi
link "$site" "$enabled"
reload_nginx
as_deploy pm2 save
commit

# The version before this one stays, to go back to by hand. Older ones go.
previous="$(cat "$new/before/app" 2>/dev/null || true)"
for one in "$releases"/*/; do
  one=${one%/}
  if [ "$one" != "$new" ] && [ "$one/app" != "$previous" ]; then rm -rf "$one"; fi
done
if [ "$ask" = yes ] && ! grep -q '^ANTHROPIC_API_KEY=.' "$root/etc/hooklink/ask.env"; then
  echo "The docs chatbot is off until /etc/hooklink/ask.env has an API key."
fi

# ---- 4. The certificate, once. ----

if [ ! -f "$cert" ]; then
  [ -n "$address" ] || address="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')" || true
  # A certificate can only be issued once the name leads here, over IPv4 and with no IPv6 address elsewhere.
  v4="$(dig +short A hooklink.org @1.1.1.1 | tr '\n' ' ')"
  v6="$(dig +short AAAA hooklink.org @1.1.1.1 | tr '\n' ' ')"
  if [ "$v4" != "$address " ] || [ -n "$v6" ]; then
    echo
    echo "The MCP server is running, but hooklink.org has no certificate yet."
    echo "hooklink.org now resolves to A: ${v4:-none} AAAA: ${v6:-none}"
    echo "Set its A record to ${address:-the IPv4 address of this server}, delete its AAAA record, wait, and run this script again."
    exit 0
  fi
  certbot certonly --nginx --non-interactive --keep-until-expiring -d hooklink.org -d www.hooklink.org || {
    echo "certbot did not get a certificate. This build is in use over http. Run this script again to try once more."
    exit 1
  }
  # A failure from here goes back to this version over http.
  kept="This build is in use over http, without a certificate."
  remember "$releases/$id/before-https"
  begin "$releases/$id/before-https"
  put "$new/etc/site.https" "$site"
  reload_nginx
  commit
fi
echo "Done: https://hooklink.org/mcp"
