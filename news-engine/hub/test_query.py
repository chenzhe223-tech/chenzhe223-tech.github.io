"""Synthetic only. Tests validate consumer isolation, not factual credibility."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import unittest

from hub.collect import collect_hub
from hub.contracts import load_registry
from hub.query import query_shadow

NOW = datetime(2026, 12, 1, 3, 0, tzinfo=timezone.utc)

class SearchContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.registry = load_registry()["sources"]
        def fake_feed(url):
            src = next(s for s in cls.registry if s["url"] == url)
            return (f'<?xml version="1.0"?><rss version="2.0"><channel><item>'
                    f'<title>Clearly synthetic information hub fixture for {src["id"]}</title>'
                    f'<link>https://{src["domain"]}/synthetic-{src["id"]}</link>'
                    f'<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate>'
                    f'</item></channel></rss>').encode()
        cls.snapshot = collect_hub(http_get=fake_feed, now=NOW)

    def test_valid_filters_and_no_text_republication(self):
        result = query_shadow(self.snapshot, now=NOW, topic="technology")
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["data"][0]["source_id"], "github-blog")
        self.assertFalse(result["publishable"])
        self.assertTrue(result["coverage_complete"])
        self.assertNotIn("summary",result["data"][0])
        self.assertNotIn("body",result["data"][0])
        self.assertEqual(result["verification_status"],"not_independently_verified")

    def test_pagination_and_search(self):
        response = query_shadow(self.snapshot, now=NOW, q="synthetic",limit=2,offset=0)
        self.assertEqual(response["total"],9)
        self.assertEqual(len(response["data"]),2)
        self.assertEqual(response["next_offset"],2)
        result = query_shadow(self.snapshot, now=NOW, source_id="openai-news")
        self.assertEqual(result["total"],1)
        self.assertEqual(result["data"][0]["topic"],"ai")

    def test_reject_stale_or_future_snapshots(self):
        for stamp in ((NOW-timedelta(hours=37)).isoformat(),
                      (NOW+timedelta(hours=1)).isoformat()):
            data=deepcopy(self.snapshot)
            data["generated_at"]=stamp
            with self.assertRaises(ValueError):
                query_shadow(data,now=NOW)

    def test_reject_tampered_verification_and_metadata(self):
        for field,value in [
            ("publishable",True),("verification_status","verified"),
            ("external_copy_allowed",True),("summary","fake confirmed claims"),
            ("source_url","https://untrusted.example/story"),
            ("source_id","arxiv-cs-ai"),("topic","finance"),("record_id","spoofed")
        ]:
            with self.subTest(field=field):
                data=deepcopy(self.snapshot)
                data["data"][0][field]=value
                with self.assertRaises(ValueError):
                    query_shadow(data,now=NOW)

    def test_replayed_old_observation_is_not_recent_evidence(self):
        data=deepcopy(self.snapshot)
        data["data"][0]["observed_at"]=(NOW-timedelta(days=6)).isoformat()
        with self.assertRaises(ValueError):
            query_shadow(data,now=NOW)

    def test_no_unreviewed_candidate_source_or_invalid_pagination(self):
        for opts in [
            {"source_id":"arxiv-cs-ai"}, {"topic":"untrusted"},
            {"limit":0}, {"limit":1000},{"offset":-1},
            {"q":"f"*100},{"limit":True},
        ]:
            with self.subTest(opts=opts),self.assertRaises(ValueError):
                query_shadow(self.snapshot, now=NOW, **opts)

    def test_incomplete_coverage_is_visible_not_falsely_passed(self):
        data=deepcopy(self.snapshot)
        data["sources"][0]["status"]="error"
        result=query_shadow(data,now=NOW)
        self.assertFalse(result["coverage_complete"])
        self.assertLess(result["healthy_source_count"],result["enabled_source_count"])

    def test_health_inventory_omission_rejected(self):
        data=deepcopy(self.snapshot)
        data["sources"].pop()
        with self.assertRaises(ValueError):
            query_shadow(data,now=NOW)

if __name__=="__main__":
    unittest.main()
