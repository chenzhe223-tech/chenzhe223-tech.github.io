"""Synthetic, deterministic collector contract tests. No sample is real news."""
import unittest
from datetime import datetime, timezone
from hub.collect import collect_hub
from hub.contracts import load_registry

NOW = datetime(2026, 12, 1, 2, 0, tzinfo=timezone.utc)
RSS = b"""<?xml version="1.0"?>
<rss version="2.0"><channel>
<item><title>Synthetic test story from approved original</title>
<link>https://openai.com/news/synthetic-test-story</link>
<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item>
<item><title>Malicious cross domain story must be rejected</title>
<link>https://untrusted.example/story</link>
<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item>
</channel></rss>"""

class CollectorContractTest(unittest.TestCase):
    def setUp(self):
        self.source = next(s for s in load_registry()["sources"] if s["id"] == "openai-news")
    def test_real_parser_and_provenance_rejection(self):
        result=collect_hub(registry=[self.source],http_get=lambda url: RSS,now=NOW)
        self.assertEqual(result["accepted_count"],1)
        self.assertEqual(result["sources"][0]["rejected"],1)
        self.assertEqual(result["source_error_count"],0)
        self.assertTrue(result["coverage_complete"])
        self.assertFalse(result["publishable"])
        self.assertEqual(result["data"][0]["verification_status"],"not_independently_verified")
        self.assertFalse(result["data"][0]["external_copy_allowed"])
    def test_failed_source_is_never_silently_empty_success(self):
        def broken(_url):
            raise TimeoutError("feed timed out")
        result=collect_hub(registry=[self.source],http_get=broken,now=NOW)
        self.assertEqual(result["sources"][0]["status"],"error")
        self.assertEqual(result["source_error_count"],1)
        self.assertFalse(result["coverage_complete"])
        self.assertEqual(result["accepted_count"],0)
    def test_no_recent_items_is_not_healthy(self):
        old=RSS.replace(b"30 Nov 2026",b"01 Nov 2026")
        result=collect_hub(registry=[self.source],http_get=lambda _: old,now=NOW)
        self.assertEqual(result["sources"][0]["status"],"no_eligible_records")
        self.assertFalse(result["coverage_complete"])
    def test_unapproved_registry_rejected_before_fetch(self):
        calls=[]
        def mock(url):
            calls.append(url)
            return RSS
        unauthorized={**self.source,"id":"fake-source", "url":"https://openai.com/changed"}
        with self.assertRaises(ValueError):
            collect_hub(registry=[unauthorized],http_get=mock,now=NOW)
        self.assertFalse(calls)
    def test_duplicate_original_link_cannot_count_twice(self):
        dup=RSS.replace(b"</channel>",b"""<item><title>Repeated test story</title>
<link>https://openai.com/news/synthetic-test-story</link>
<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item></channel>""")
        result=collect_hub(registry=[self.source],http_get=lambda _:dup,now=NOW)
        self.assertEqual(result["accepted_count"],1)
        self.assertGreaterEqual(result["sources"][0]["rejected"],2)

if __name__=="__main__":
    unittest.main()
