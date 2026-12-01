# DAVYLAB Information Hub — P2 snapshot provenance & change audit

P2 adds **a reproducible offline comparison of two real metadata snapshots**, preserving all P1 safety boundaries. It is **not** an article verification tool and it does not create a new production API, scheduler or database.

## Contract

- `hub.audit.audit_snapshots(previous, current)`: expects two P1-format `hub_shadow_collection` JSON payloads with **strictly increasing capture timestamps**. Every record is revalidated against the currently approved source registry and all P1 restrictions; modified verification, dates, source IDs, usage-rights status or missing health inventory fails closed.
- `previous_sha256` and `current_sha256`: reproducible canonical JSON digests. **Not** signed or externally attested evidence. They do not prove a source's truth, copyright rights or snapshot authenticity if the source itself is malicious.
- Detects **newly observed**, **retained**, **not observed in the later feed**, **metadata revisions**, **source health transitions**; reports explicit partial coverage. Absence from a bounded RSS feed is **not** a retraction or article deletion.
- Only metadata (headline, original publisher URL, source, dates, hashes, health status), **never** copies third-party full text/images. Changes are marked `metadata_changed_requires_review`, never auto-corrected factual claims.
- `verification_status: not_independently_verified`, `publishable: false`, and `integrity_proof: reproducible_content_hash_not_signature` stay mandatory.

## Test and run

```bash
PYTHONPATH=news-engine python -m unittest discover -s news-engine/hub -t news-engine -p 'test_*.py' -v
PYTHONPATH=news-engine python -m hub.collect --out /tmp/hub-before.json
# Perform a separate real read, ensuring increasing capture time.
PYTHONPATH=news-engine python -m hub.collect --out /tmp/hub-after.json
PYTHONPATH=news-engine python -m hub.audit --previous /tmp/hub-before.json --current /tmp/hub-after.json --out /tmp/hub-diff.json
```

The PR CI performs **two independent real HTTP collections** after contract tests and publishes the two metadata-only JSON files plus audit JSON as ephemeral 3-day CI artifacts. It fails rather than claiming success if enabled source coverage fails, a timestamp is invalid or the audit contract is rejected.

## Next independent gates

1. Durable append-only 90-day source history with safety against concurrent or corrupt writes (separate state branch or approved storage; don't overwrite Radar history).
2. Cross-publisher *candidate similarity* is not automatic factual event deduplication; retained URL-based identity remains a distinct signal.
3. Editorial evidence ledger: each factual claim must link to primary documents, record review actor/time and source license; do not fabricate reviewer decisions.
4. Authenticated, rate-limited HTTP read-only gateway for downstream DAVYLAB apps, opt-in per consumer with live production browser/API QA, never automatic publishing.

No incremental paid cost, Cloudflare deployment, alteration to daily AI Radar, or unreviewed content publication.
