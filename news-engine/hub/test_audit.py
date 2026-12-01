"""P2 synthetic fixtures; no real story, factual verification, or rights assertions."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import unittest

from hub.audit import audit_snapshots, canonical_digest
from hub.collect import collect_hub
from hub.contracts import load_registry

NOW = datetime(2026, 12, 1, 3, 0, tzinfo=timezone.utc)
THEN = NOW + timedelta(hours=1)


def make_shadow(now=NOW, *, revisions=False, missing=False, additional=False):
    sources = load_registry()["sources"]
    def feed(url):
        source = next(s for s in sources if s["url"] == url)
        if not source["enabled"]:
            raise AssertionError("disabled source was fetched")
        if missing and source["id"] == "github-blog":
            return b"<rss version='2.0'><channel></channel></rss>"
        title = "Synthetic test information — not verified " + source["id"]
        if revisions and source["id"] == "github-blog":
            title = "Corrected synthetic test information " + source["id"]
        records = [
            f"<item><title>{title}</title>"
            f"<link>https://{source['domain']}/synthetic-{source['id']}</link>"
            f"<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item>"
        ]
        if additional and source["id"] == "github-blog":
            records.append(
                f"<item><title>Additional synthetic source example</title>"
                f"<link>https://{source['domain']}/synthetic-added</link>"
                f"<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item>")
        return ('<?xml version="1.0"?><rss version="2.0"><channel>'
                + "".join(records) + "</channel></rss>").encode()
    return collect_hub(http_get=feed, now=now)


class AuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.first = make_shadow()
        cls.second = make_shadow(THEN)

    def test_equal_snapshots_retain_items_without_claiming_truth(self):
        a = audit_snapshots(self.first, self.second, now=THEN)
        self.assertEqual(a["retained_record_count"], 9)
        self.assertEqual(a["new_record_count"], 0)
        self.assertEqual(a["metadata_revision_count"], 0)
        self.assertFalse(a["publishable"])
        self.assertEqual(a["verification_status"],"not_independently_verified")
        self.assertEqual(a["previous_sha256"],canonical_digest(self.first))

    def test_realistic_add_remove_and_revision_reported_but_never_fact_checked(self):
        change = make_shadow(THEN, revisions=True, additional=True, missing=False)
        a = audit_snapshots(self.first,change,now=THEN)
        self.assertEqual(a["new_record_count"],1)
        self.assertEqual(a["metadata_revision_count"],1)
        self.assertEqual(a["retained_record_count"],9)
        self.assertIn("metadata_revisions_require_review",a["quality_warnings"])

    def test_missing_feed_is_not_reported_as_retraction(self):
        change = make_shadow(THEN,missing=True)
        a = audit_snapshots(self.first,change,now=THEN)
        self.assertEqual(a["not_observed_in_current_count"],1)
        self.assertEqual(a["retained_record_count"],8)
        self.assertFalse(a["current_coverage_complete"])
        self.assertIn("current_collection_partial",a["quality_warnings"])
        self.assertIn("source_health_changed",a["quality_warnings"])

    def test_deterministic_content_hash_changes_when_payload_changes(self):
        a = canonical_digest(self.first)
        b = canonical_digest(deepcopy(self.first))
        self.assertEqual(a,b)
        altered = deepcopy(self.first)
        altered["data"][0]["title"] += " changed"
        self.assertNotEqual(a,canonical_digest(altered))

    def test_reject_reversed_or_equal_time(self):
        with self.assertRaises(ValueError):
            audit_snapshots(self.second,self.first,now=THEN)
        with self.assertRaises(ValueError):
            audit_snapshots(self.first,self.first,now=NOW)

    def test_reject_fabricated_facts_or_sources(self):
        for key,value in (("publishable",True),("verification_status","verified"),
                          ("source_url","https://fake.invalid/fake"),
                          ("license_status","cleared")):
            altered=deepcopy(self.second)
            if key in ("publishable","verification_status"):
                altered[key]=value
            else:
                altered["data"][0][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):
                audit_snapshots(self.first,altered,now=THEN)

    def test_reject_partial_snapshot_masquerading_as_full(self):
        altered=deepcopy(self.second)
        altered["sources"].pop()
        with self.assertRaises(ValueError):
            audit_snapshots(self.first,altered,now=THEN)

    def test_previous_snapshot_may_be_old_but_not_falsely_current(self):
        previous=make_shadow(NOW)
        later=make_shadow(NOW+timedelta(hours=40))
        # Live query is too old if asked to consume the prior snapshot.
        # The audit compares each capture at its genuine timestamp, then
        # separately checks the current snapshot's actual age.
        report=audit_snapshots(previous,later,now=NOW+timedelta(hours=40))
        self.assertEqual(report["retained_record_count"],9)

if __name__ == "__main__":
    unittest.main()
