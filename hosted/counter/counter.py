#!/usr/bin/env python3
"""Hooklink's own usage counter, behind https://hooklink.org/e.

The docs site sends one small JSON record per page view or event. This keeps it in SQLite so the
numbers can be read within seconds with stats.py. Python's standard library only: nothing to install
beyond python3.

It keeps no IP address, cookie or user agent. To count visitors, it keeps a hash of the address and
user agent with a random salt that lives in memory and changes every day (UTC), so a visitor can be
counted within a day but not followed from one day to the next. A restart starts a new salt, so a
visitor seen before and after a restart that day is counted twice.

nginx is in front of it, so it listens on this machine only.

    PORT=4311 DB=/var/lib/hooklink-counter/counter.db python3 counter.py
"""
import hashlib
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "4311"))
DB = os.environ.get("DB", "counter.db")
# Only pages from these sites are counted.
ORIGINS = set(os.environ.get("ORIGINS", "https://hooklink.github.io").split(","))
# How long records are kept, in days.
KEEP_DAYS = int(os.environ.get("KEEP_DAYS", "395"))

TYPES = {"view", "copy", "share", "helpful", "search", "outbound"}
KEY = re.compile(r"^[a-z]{1,12}$")
BOTS = re.compile(r"bot|crawl|spider|slurp|headless|lighthouse|preview", re.I)
MAX_BODY = 2048

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
  ts INTEGER NOT NULL,      -- seconds since 1970, UTC
  day TEXT NOT NULL,        -- YYYY-MM-DD, UTC
  type TEXT NOT NULL,       -- view, copy, share, helpful, search or outbound
  path TEXT NOT NULL,       -- the page, such as /useForm/
  ref TEXT,                 -- the host of the site that sent the visitor, on the first view
  visitor TEXT NOT NULL,    -- the day's salted hash, never the same across days
  detail TEXT               -- the event's own fields, as JSON
);
CREATE INDEX IF NOT EXISTS events_ts ON events (ts);
"""


def open_db(path):
    db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript(SCHEMA)
    return db


def parse(body):
    """The record the page sent, or None when it isn't one this counter takes."""
    try:
        record = json.loads(body)
    except ValueError:
        return None
    if not isinstance(record, dict):
        return None
    kind, path = record.pop("t", None), record.pop("p", None)
    ref = record.pop("r", None)
    if kind not in TYPES or not isinstance(path, str) or not path.startswith("/") or len(path) > 200:
        return None
    if ref is not None and (not isinstance(ref, str) or len(ref) > 100):
        return None
    if len(record) > 6:
        return None
    for key, value in record.items():
        if not KEY.match(key) or not isinstance(value, str) or len(value) > 120:
            return None
    return {"type": kind, "path": path, "ref": ref, "detail": json.dumps(record, sort_keys=True) if record else None}


class Counter:
    def __init__(self, path):
        self.db = open_db(path)
        self.lock = threading.Lock()
        self.day = None
        self.salt = b""

    def visitor(self, address, agent, day):
        if day != self.day:
            self.day, self.salt = day, secrets.token_bytes(16)
            self.forget_old()
        return hashlib.sha256(self.salt + address.encode() + b"\0" + agent.encode()).hexdigest()[:16]

    def forget_old(self):
        self.db.execute("DELETE FROM events WHERE ts < ?", (int(time.time()) - KEEP_DAYS * 86400,))

    def add(self, record, address, agent, now=None):
        now = int(time.time() if now is None else now)
        day = time.strftime("%Y-%m-%d", time.gmtime(now))
        with self.lock:
            who = self.visitor(address, agent, day)
            self.db.execute(
                "INSERT INTO events (ts, day, type, path, ref, visitor, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (now, day, record["type"], record["path"], record["ref"], who, record["detail"]),
            )


def handler_for(counter):
    class Handler(BaseHTTPRequestHandler):
        server_version = "hooklink-counter"
        sys_version = ""

        def reply(self, status, origin=None):
            self.send_response(status)
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_POST(self):
            if self.path != "/e":
                return self.reply(404)
            origin = self.headers.get("Origin", "")
            if origin not in ORIGINS:
                return self.reply(403)
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                return self.reply(413 if length > MAX_BODY else 400, origin)
            record = parse(self.rfile.read(length))
            if record is None:
                return self.reply(400, origin)
            agent = self.headers.get("User-Agent", "")
            if not BOTS.search(agent):
                address = self.headers.get("X-Real-IP") or self.client_address[0]
                counter.add(record, address, agent)
            self.reply(204, origin)

        def do_GET(self):
            # Lets setup.sh and a health check see that it runs.
            self.reply(204 if self.path == "/e" else 404)

        def log_message(self, *args):
            # Requests are not logged: the database is the only record.
            pass

    return Handler


def main():
    counter = Counter(DB)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler_for(counter))
    print(f"hooklink counter on 127.0.0.1:{PORT}, writing {DB}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
