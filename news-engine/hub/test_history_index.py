"""Synthetic-only history tests: no network, no news, no production writes."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

from hub.collect import collect_hub
from hub.contracts import load_registry
from hub.history_index import advance_history, empty_state, validate_state
from hub.history_store import commit_snapshot, load_state, HistoryConflict

NOW = datetime(2026,12,1,3,0,tzinfo=timezone.utc)

def fixture(now=NOW, *, update=False, partial=False):
    sources=load_registry()["sources"]
    def feed(url):
        s=next(x for x in sources if x["url"]==url)
        if partial and s["id"]=="github-blog":
            return b"<rss version='2.0'><channel></channel></rss>"
        title=("Updated synthetic headline " if update else "Synthetic fixture for ") + s["id"]
        return (f"<?xml version='1.0'?><rss version='2.0'><channel><item>"
                f"<title>{title} — not a real news claim</title>"
                f"<link>https://{s['domain']}/synthetic-{s['id']}</link>"
                f"<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate>"
                f"</item></channel></rss>").encode()
    return collect_hub(now=now,http_get=feed)

class HistoryContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.first=fixture(NOW)
        cls.second=fixture(NOW+timedelta(hours=1),update=True)

    def test_first_and_subsequent_record_observations(self):
        first,metric=advance_history(empty_state(),self.first,now=NOW)
        self.assertEqual(metric["new"],9)
        self.assertEqual(metric["repeated"],0)
        self.assertFalse(metric["publishable"])
        second,metric=advance_history(first,self.second,now=NOW+timedelta(hours=1))
        self.assertEqual(metric["new"],0)
        self.assertEqual(metric["repeated"],9)
        self.assertEqual(metric["metadata_changed"],9)
        self.assertEqual(len(second["records"]),9)
        self.assertEqual(len(second["runs"]),2)
        self.assertEqual(len(first["runs"]),1)
        self.assertEqual(next(iter(second["records"].values()))["observations"],2)

    def test_replays_forged_flags_and_partial_inputs_never_advance(self):
        first,_=advance_history(empty_state(),self.first,now=NOW)
        cases=[deepcopy(self.first),deepcopy(self.second),deepcopy(self.second),fixture(NOW+timedelta(hours=1),partial=True)]
        cases[1]["data"][0]["publishable"]=True
        cases[2]["data"][0]["source_url"]="https://unknown.example/forged"
        for i,snap in enumerate(cases):
            with self.subTest(case=i), self.assertRaises(ValueError):
                advance_history(first,snap,now=NOW+timedelta(hours=1))
        self.assertEqual(len(first["runs"]),1)

    def test_state_schema_rejects_damaged_run_and_content(self):
        first,_=advance_history(empty_state(),self.first,now=NOW)
        damaged=deepcopy(first)
        damaged["records"][next(iter(damaged["records"]))]["observations"]=0
        with self.assertRaises(ValueError):
            validate_state(damaged)
        damaged=deepcopy(first)
        damaged["runs"][0]["snapshot_hash"]="sha256:fake"
        with self.assertRaises(ValueError):
            validate_state(damaged)

    def test_atomic_store_conflict_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/"history.json"
            state,rev=load_state(path)
            self.assertIsNone(rev)
            result=commit_snapshot(path,self.first,expected_revision=None,now=NOW)
            self.assertEqual(result["new"],9)
            state,rev=load_state(path)
            self.assertEqual(rev,result["revision"])
            with self.assertRaises(HistoryConflict):
                commit_snapshot(path,self.second,expected_revision=None,now=NOW+timedelta(hours=1))
            self.assertEqual(load_state(path)[1],rev)
            updated=commit_snapshot(path,self.second,expected_revision=rev,
                                    now=NOW+timedelta(hours=1))
            self.assertEqual(updated["repeated"],9)
            self.assertNotEqual(updated["revision"],rev)
            with self.assertRaises(ValueError):
                commit_snapshot(path,self.second,expected_revision=updated["revision"],
                                now=NOW+timedelta(hours=1))
            self.assertEqual(load_state(path)[1],updated["revision"])

    def test_corruption_never_auto_resets_to_empty_state(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/"history.json"
            path.write_text("{unparseable",encoding="utf-8")
            with self.assertRaises(ValueError):
                commit_snapshot(path,self.first,expected_revision=None,now=NOW)
            self.assertEqual(path.read_text(encoding="utf-8"),"{unparseable")

    def test_reject_radar_paths_without_touching_them(self):
        with self.assertRaises(ValueError):
            load_state("/tmp/radar/data/hub-history.json")

if __name__ == "__main__":
    unittest.main()
