"""DAVYLAB Information Hub P2 — audit two independently captured shadow snapshots.

This is integrity/coverage evidence, NOT a factual-verification or licensing
decision. Hashes provide reproducible equality only (NOT cryptographic signing).
All source records remain unverified and non-publishable.
"""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

from hub.query import _utc, query_shadow


def canonical_digest(value):
    canonical = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False,
                           allow_nan=False).encode("utf-8")
    return "sha256:" + hashlib.sha256(canonical).hexdigest()


def audit_snapshots(previous, current, *, now=None):
    """Do not mistake a disappeared item for a retraction or a new item for truth."""
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("current timestamp must be timezone aware")
    current_time = _utc(current.get("generated_at")) if isinstance(current, dict) else None
    previous_time = _utc(previous.get("generated_at")) if isinstance(previous, dict) else None
    if previous_time is None or current_time is None or previous_time >= current_time:
        raise ValueError("snapshots require strictly increasing timestamps")
    # validate records, source identities, age and completeness through the
    # same fail-closed consumer contract, regardless of caller-controlled flags.
    old = query_shadow(previous, limit=1, now=previous_time)
    new = query_shadow(current, limit=1, now=now)
    old_ids = {x["record_id"]: x for x in _all_records(previous)}
    new_ids = {x["record_id"]: x for x in _all_records(current)}
    new_only = sorted(new_ids.keys() - old_ids.keys())
    no_longer_seen = sorted(old_ids.keys() - new_ids.keys())
    retained = sorted(new_ids.keys() & old_ids.keys())
    revisions = []
    for rid in retained:
        a, b = old_ids[rid], new_ids[rid]
        if (a["title"], a["published_at"], a["source_id"]) != (b["title"], b["published_at"], b["source_id"]):
            revisions.append({
                "record_id": rid, "old_title": a["title"], "new_title": b["title"],
                "old_published_at": a["published_at"], "new_published_at": b["published_at"],
                "status": "metadata_changed_requires_review"
            })
    health_changes = []
    old_health = {x["source_id"]: x["status"] for x in old["source_health"]}
    new_health = {x["source_id"]: x["status"] for x in new["source_health"]}
    for source in sorted(old_health):
        if old_health[source] != new_health[source]:
            health_changes.append({"source_id": source, "previous": old_health[source],
                                   "current": new_health[source]})
    return {
        "schema_version": "2.0.0", "kind": "hub_shadow_diff_audit",
        "previous_generated_at": previous_time.isoformat(),
        "current_generated_at": current_time.isoformat(),
        "audited_at": now.isoformat(),
        "previous_sha256": canonical_digest(previous),
        "current_sha256": canonical_digest(current),
        "verification_status": "not_independently_verified",
        "publishable": False, "integrity_proof": "reproducible_content_hash_not_signature",
        "current_coverage_complete": new["coverage_complete"],
        "previous_coverage_complete": old["coverage_complete"],
        "current_healthy_source_count": new["healthy_source_count"],
        "previous_healthy_source_count": old["healthy_source_count"],
        "new_record_count": len(new_only),
        "retained_record_count": len(retained),
        "not_observed_in_current_count": len(no_longer_seen),
        "metadata_revision_count": len(revisions),
        "new_record_ids": new_only,
        "not_observed_in_current_ids": no_longer_seen,
        "metadata_revisions": revisions,
        "health_changes": health_changes,
        "quality_warnings": (
            ["current_collection_partial"] if not new["coverage_complete"] else []
        ) + (["source_health_changed"] if health_changes else [])
          + (["metadata_revisions_require_review"] if revisions else [])
    }


def _all_records(snapshot):
    # Strictly validate ALL items and not just the first page.
    results = []
    for item in snapshot["data"]:
        results.append({key: item[key] for key in ("record_id", "title", "published_at", "source_id")})
    return results


def main():
    parser = argparse.ArgumentParser(description="Read-only, offline evidence diff; no automatic factual verification")
    parser.add_argument("--previous", required=True)
    parser.add_argument("--current", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    paths = [Path(x).resolve() for x in (args.previous, args.current, args.out)]
    if len(set(paths)) != 3:
        parser.error("input and output paths must differ")
    if any("/radar/data/" in p.as_posix() for p in paths):
        parser.error("never access Radar production data in Hub audit")
    result = audit_snapshots(
        json.loads(paths[0].read_text(encoding="utf-8")),
        json.loads(paths[1].read_text(encoding="utf-8")))
    paths[2].parent.mkdir(parents=True, exist_ok=True)
    tmp = paths[2].with_name(paths[2].name + ".tmp")
    tmp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(paths[2])
    print(json.dumps({
        "new": result["new_record_count"], "retained": result["retained_record_count"],
        "no_longer_seen": result["not_observed_in_current_count"],
        "revisions": result["metadata_revision_count"],
        "quality_warnings": result["quality_warnings"]
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
