#!/usr/bin/env python3
"""Prints what the counter saw, unique visitors first. Run it on the server:

    python3 /var/www/hooklink/counter/stats.py            # the last 24 hours
    python3 /var/www/hooklink/counter/stats.py --hours 1
    python3 /var/www/hooklink/counter/stats.py --days 30 --top 20
    python3 /var/www/hooklink/counter/stats.py --json     # the same numbers, for a script

A visitor is unique within one UTC day. Over more than one day, visitors are the sum of each day's
unique visitors, so someone who came on two days counts twice.
"""
import argparse
import json
import os
import sqlite3
import time

DB = os.environ.get("DB", "/var/lib/hooklink-counter/counter.db")

# Unique visitors per day, summed over the days in the window, for each value of one column.
PER_DAY_UNIQUES = """
SELECT {column}, SUM(visitors), SUM(n) FROM (
  SELECT {column}, day, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS n
  FROM events WHERE ts >= ? AND {where} GROUP BY {column}, day
) GROUP BY {column} ORDER BY 2 DESC, 3 DESC LIMIT ?
"""


def summary(db, since, top):
    def rows(sql, *args):
        return db.execute(sql, (since, *args)).fetchall()

    days = rows(
        "SELECT day, COUNT(DISTINCT visitor), SUM(type = 'view') FROM events WHERE ts >= ? GROUP BY day ORDER BY day DESC"
    )
    pages = rows(PER_DAY_UNIQUES.format(column="path", where="type = 'view'"), top)
    refs = rows(PER_DAY_UNIQUES.format(column="ref", where="ref IS NOT NULL"), top)
    events = rows(
        "SELECT type, COALESCE(detail, ''), COUNT(DISTINCT day || visitor), COUNT(*) FROM events"
        " WHERE ts >= ? AND type != 'view' GROUP BY type, detail ORDER BY 3 DESC, 4 DESC LIMIT ?",
        top,
    )
    return {
        "visitors": sum(v for _, v, _ in days),
        "views": sum(n for _, _, n in days),
        "days": [{"day": d, "visitors": v, "views": n} for d, v, n in days],
        "pages": [{"path": p, "visitors": v, "views": n} for p, v, n in pages],
        "referrers": [{"host": h, "visitors": v} for h, v, _ in refs],
        "events": [{"type": t, "detail": json.loads(d) if d else {}, "visitors": v, "count": n} for t, d, v, n in events],
    }


def show(numbers, label):
    print(f"Hooklink docs, {label}")
    print(f"  {numbers['visitors']} unique visitors, {numbers['views']} page views\n")
    if len(numbers["days"]) > 1:
        print("By day (UTC)     visitors   views")
        for item in numbers["days"]:
            print(f"  {item['day']}     {item['visitors']:>6}  {item['views']:>6}")
        print()
    if numbers["pages"]:
        print("Pages            visitors   views")
        for item in numbers["pages"]:
            print(f"  {item['visitors']:>6}  {item['views']:>6}  {item['path']}")
        print()
    if numbers["referrers"]:
        print("Came from        visitors")
        for item in numbers["referrers"]:
            print(f"  {item['visitors']:>6}  {item['host']}")
        print()
    if numbers["events"]:
        print("Actions          visitors   times")
        for item in numbers["events"]:
            detail = " ".join(f"{k}={v}" for k, v in item["detail"].items())
            print(f"  {item['visitors']:>6}  {item['count']:>6}  {item['type']} {detail}".rstrip())


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    span = args.add_mutually_exclusive_group()
    span.add_argument("--hours", type=float)
    span.add_argument("--days", type=float)
    args.add_argument("--top", type=int, default=10)
    args.add_argument("--json", action="store_true")
    args.add_argument("--db", default=DB)
    opts = args.parse_args()

    hours = opts.hours or (opts.days * 24 if opts.days else 24)
    db = sqlite3.connect(f"file:{opts.db}?mode=ro", uri=True)
    numbers = summary(db, int(time.time() - hours * 3600), opts.top)
    if opts.json:
        print(json.dumps(numbers, indent=2))
    else:
        show(numbers, f"last {hours:g} hours")


if __name__ == "__main__":
    main()
