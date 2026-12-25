"""Run with:  python3 -m unittest discover hosted/counter"""
import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(__file__))
import counter  # noqa: E402
import stats  # noqa: E402

ORIGIN = "https://hooklink.github.io"


class ParseTest(unittest.TestCase):
    def test_takes_a_view(self):
        self.assertEqual(counter.parse(b'{"t":"view","p":"/useForm/","r":"github.com"}'),
                         {"type": "view", "path": "/useForm/", "ref": "github.com", "detail": None})

    def test_keeps_event_fields(self):
        record = counter.parse(b'{"t":"copy","p":"/","kind":"snippet"}')
        self.assertEqual(json.loads(record["detail"]), {"kind": "snippet"})

    def test_refuses_what_it_does_not_take(self):
        for body in (b"nope", b"[]", b'{"t":"buy","p":"/"}', b'{"t":"view","p":"useForm"}',
                     b'{"t":"view","p":"/' + b"a" * 300 + b'"}', b'{"t":"copy","p":"/","Kind":"x"}',
                     b'{"t":"copy","p":"/","kind":1}', b'{"t":"copy","p":"/","kind":"' + b"x" * 200 + b'"}'):
            self.assertIsNone(counter.parse(body), body)


class CounterTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.dir.name, "c.db")
        self.counter = counter.Counter(self.path)

    def tearDown(self):
        self.counter.db.close()
        self.dir.cleanup()

    def test_same_visitor_within_a_day_but_not_across_days(self):
        view = counter.parse(b'{"t":"view","p":"/"}')
        day = 1_800_000_000 - 1_800_000_000 % 86400
        self.counter.add(view, "1.2.3.4", "Firefox", now=day + 10)
        self.counter.add(view, "1.2.3.4", "Firefox", now=day + 20)
        self.counter.add(view, "1.2.3.4", "Firefox", now=day + 86400 + 10)
        who = [r[0] for r in self.counter.db.execute("SELECT visitor FROM events ORDER BY ts")]
        self.assertEqual(who[0], who[1])
        self.assertNotEqual(who[1], who[2])

    def test_stats_counts_unique_visitors_per_day_and_page(self):
        day = 1_800_000_000 - 1_800_000_000 % 86400
        a, b = counter.parse(b'{"t":"view","p":"/a/"}'), counter.parse(b'{"t":"view","p":"/b/"}')
        self.counter.add(a, "1.1.1.1", "Firefox", now=day + 1)
        self.counter.add(a, "1.1.1.1", "Firefox", now=day + 2)
        self.counter.add(b, "1.1.1.1", "Firefox", now=day + 3)
        self.counter.add(a, "2.2.2.2", "Firefox", now=day + 4)
        self.counter.add(a, "1.1.1.1", "Firefox", now=day + 86400 + 1)
        numbers = stats.summary(self.counter.db, 0, 10)
        self.assertEqual(numbers["visitors"], 3)
        self.assertEqual(numbers["views"], 5)
        self.assertEqual([d["visitors"] for d in numbers["days"]], [1, 2])
        self.assertEqual(numbers["pages"][0], {"path": "/a/", "visitors": 3, "views": 4})
        self.assertEqual(numbers["pages"][1], {"path": "/b/", "visitors": 1, "views": 1})

    def test_keeps_no_address_or_agent(self):
        self.counter.add(counter.parse(b'{"t":"view","p":"/"}'), "1.2.3.4", "Firefox")
        row = " ".join(str(v) for v in self.counter.db.execute("SELECT * FROM events").fetchone())
        self.assertNotIn("1.2.3.4", row)
        self.assertNotIn("Firefox", row)


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.db = os.path.join(cls.dir.name, "c.db")
        cls.counter = counter.Counter(cls.db)
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), counter.handler_for(cls.counter))
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}/e"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.counter.db.close()
        cls.dir.cleanup()

    def post(self, body, origin=ORIGIN, agent="Mozilla/5.0 Firefox"):
        request = urllib.request.Request(self.url, data=body, method="POST",
                                         headers={"Origin": origin, "Content-Type": "text/plain", "User-Agent": agent})
        try:
            with urllib.request.urlopen(request) as response:
                return response.status
        except urllib.error.HTTPError as error:
            return error.code

    def count(self):
        return self.counter.db.execute("SELECT COUNT(*) FROM events").fetchone()[0]

    def test_counts_a_view_from_the_site(self):
        before = self.count()
        self.assertEqual(self.post(b'{"t":"view","p":"/useForm/"}'), 204)
        self.assertEqual(self.count(), before + 1)

    def test_refuses_other_sites_and_bad_records(self):
        before = self.count()
        self.assertEqual(self.post(b'{"t":"view","p":"/"}', origin="https://example.com"), 403)
        self.assertEqual(self.post(b'{"t":"nope","p":"/"}'), 400)
        self.assertEqual(self.post(b"x" * 5000), 413)
        self.assertEqual(self.count(), before)

    def test_skips_bots_quietly(self):
        before = self.count()
        self.assertEqual(self.post(b'{"t":"view","p":"/"}', agent="Googlebot/2.1"), 204)
        self.assertEqual(self.count(), before)

    def test_stats_reads_it_back(self):
        self.post(b'{"t":"view","p":"/useDebounce/","r":"news.ycombinator.com"}')
        self.post(b'{"t":"copy","p":"/useDebounce/","kind":"snippet"}')
        numbers = stats.summary(sqlite3.connect(self.db), 0, 10)
        self.assertGreaterEqual(numbers["views"], 1)
        self.assertIn({"host": "news.ycombinator.com", "visitors": 1}, numbers["referrers"])
        self.assertIn("copy", [e["type"] for e in numbers["events"]])


if __name__ == "__main__":
    unittest.main()
