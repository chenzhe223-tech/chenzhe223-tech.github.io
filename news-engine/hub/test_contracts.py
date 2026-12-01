"""Fail-closed tests. Fixtures are synthetic and MUST NOT be called live news."""
import datetime as dt
import unittest
from .contracts import load_registry, normalize_record, public_metadata

NOW = dt.datetime(2026, 12, 1, 1, 0, tzinfo=dt.timezone.utc)
FAKE = {"title": "Synthetic test headline is not a real report",
        "url": "https://openai.com/news/test-fixture",
        "published_at": "2026-11-30T10:00:00Z"}

class HubContractsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = load_registry()["sources"]
        cls.source = next(s for s in cls.sources if s["id"] == "openai-news")

    def test_registry_is_not_unbounded_source_search(self):
        self.assertEqual(len(self.sources), 10)
        self.assertTrue(all(x["url"].startswith("https://") for x in self.sources))
        self.assertEqual(sum(x["enabled"] for x in self.sources), 6)
        self.assertEqual({x["id"] for x in self.sources if not x["enabled"]}, {"arxiv-cs-ai", "federal-register", "eu-commission-news", "sec-press"})

    def test_only_unverified_provenance_metadata(self):
        item = normalize_record(FAKE, self.source, NOW)
        self.assertFalse(item["publishable"])
        self.assertFalse(item["external_copy_allowed"])
        self.assertEqual(item["verification_status"], "not_independently_verified")
        self.assertEqual(item["license_status"], "not_assessed")
        self.assertIsNone(item["summary"])
        self.assertEqual(public_metadata(item)["record_id"], item["record_id"])

    def test_never_trust_upstream_verified_or_reuse_claims(self):
        forged = {**FAKE, "verification_status": "verified", "publishable": True,
                  "external_copy_allowed": True, "summary": "fabricated facts"}
        item = normalize_record(forged, self.source, NOW)
        self.assertFalse(item["publishable"])
        self.assertFalse(item["external_copy_allowed"])
        self.assertIsNone(item["summary"])

    def test_fake_url_and_wrong_domain_fail(self):
        for url in ("http://openai.com/article", "https://evil.example/article",
                    "https://openai.com.evil.example/article", "https://localhost/news",
                    "https://openai.com:8080/news"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                normalize_record({**FAKE,"url":url},self.source,NOW)

    def test_stale_future_and_unstamped_fail(self):
        for published in ("2026-11-01T00:00:00Z", "2026-12-02T00:00:00Z",
                          "2026-11-30", None, "not-a-date"):
            with self.subTest(published=published), self.assertRaises(ValueError):
                normalize_record({**FAKE,"published_at":published},self.source,NOW)

    def test_disabled_source_fail(self):
        with self.assertRaises(ValueError):
            normalize_record(FAKE,{**self.source,"enabled":False},NOW)

    def test_forged_registry_entry_rejected(self):
        with self.assertRaises(ValueError):
            normalize_record({**FAKE, "url": "https://unapproved.example/story"},
                             {**self.source, "id": "unapproved", "domain": "unapproved.example"}, NOW)
        with self.assertRaises(ValueError):
            normalize_record(FAKE, {**self.source, "priority": "primary", "url": "https://openai.com/changed"}, NOW)

    def test_public_metadata_rejects_publisher_verified_flag(self):
        item = normalize_record(FAKE,self.source,NOW)
        with self.assertRaises(ValueError):
            public_metadata({**item,"publishable":True})

if __name__=="__main__":
    unittest.main()
