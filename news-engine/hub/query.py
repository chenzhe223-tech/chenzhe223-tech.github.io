"""Strict read-only DAVYLAB Information Hub consumer query contract (offline, no server).

Versioned JSON result for opt-in client adapters. This MUST NOT be promoted to
public HTTP or Radar publishing until auth/rights and integration are accepted.
"""
from __future__ import annotations
from datetime import datetime, timezone, timedelta
import argparse
import json
from pathlib import Path

from hub.contracts import load_registry, normalize_record, public_metadata

MAX_PAGE_SIZE = 50
MAX_QUERY_LEN = 80
MAX_SNAPSHOT_AGE_HOURS = 36

def _utc(value):
    if not isinstance(value, str):
        raise ValueError("timestamp required")
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise ValueError("UTC-aware timestamp required")
    return result.astimezone(timezone.utc)

def query_shadow(snapshot, *, topic="all", source_id="all", q="", limit=20,
                 offset=0, now=None):
    """Return provenance-only metadata, never article text or verified facts.

    A stale snapshot is rejected; a single malformed/falsified record fails the
    ENTIRE response, not merely the offending item.
    """
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("current date requires timezone")
    now = now.astimezone(timezone.utc)
    if not isinstance(snapshot, dict) or snapshot.get("kind") != "hub_shadow_collection" or snapshot.get("schema_version") != 1:
        raise ValueError("invalid shadow collection")
    if snapshot.get("publishable") is not False or snapshot.get("verification_status") != "not_independently_verified":
        raise ValueError("untrusted snapshot flags")
    generated = _utc(snapshot.get("generated_at"))
    if generated > now + timedelta(minutes=5) or now - generated > timedelta(hours=MAX_SNAPSHOT_AGE_HOURS):
        raise ValueError("stale or future shadow snapshot")
    if not isinstance(snapshot.get("data"), list) or not isinstance(snapshot.get("sources"), list):
        raise ValueError("missing shadow diagnostics")
    if not isinstance(q, str) or len(q) > MAX_QUERY_LEN:
        raise ValueError("invalid query")
    if type(limit) is not int or not 1 <= limit <= MAX_PAGE_SIZE or type(offset) is not int or not 0 <= offset <= 500:
        raise ValueError("invalid pagination")
    registry = load_registry()
    catalog = {s["id"]: s for s in registry["sources"] if s["enabled"]}
    if topic != "all" and topic not in registry["domains"]:
        raise ValueError("unknown topic")
    if source_id != "all" and source_id not in catalog:
        raise ValueError("unknown source or disabled source")
    diagnostics = snapshot["sources"]
    if len(diagnostics) != len(registry["sources"]):
        raise ValueError("missing source health diagnostics")
    ids = [d.get("source_id") for d in diagnostics if isinstance(d, dict)]
    if len(ids) != len(set(ids)) or set(ids) != {s["id"] for s in registry["sources"]}:
        raise ValueError("source health mismatch")
    for diagnostic in diagnostics:
        source = next(s for s in registry["sources"] if s["id"] == diagnostic["source_id"])
        if diagnostic.get("status") not in ("ok", "no_eligible_records", "error", "disabled"):
            raise ValueError("invalid source status")
        if (source["enabled"] and diagnostic["status"] == "disabled") or (not source["enabled"] and diagnostic["status"] != "disabled"):
            raise ValueError("source status contradicts registry")
    results, seen = [], set()
    for record in snapshot["data"]:
        if not isinstance(record, dict):
            raise ValueError("malformed record")
        source = catalog.get(record.get("source_id"))
        if not source:
            raise ValueError("record references unknown or disabled source")
        observed = _utc(record.get("observed_at"))
        if observed > generated + timedelta(minutes=5) or generated - observed > timedelta(hours=MAX_SNAPSHOT_AGE_HOURS):
            raise ValueError("record observed_at does not belong to this snapshot window")
        expected = normalize_record({
            "title": record.get("title"), "url": record.get("source_url"),
            "published_at": record.get("published_at"),
        }, source, observed)
        # Published fields must match normalized contract, not untrusted caller flags.
        for key, value in expected.items():
            if record.get(key) != value:
                raise ValueError("shadow record provenance or safety field modified: " + key)
        if expected["record_id"] in seen:
            raise ValueError("duplicate original URL in snapshot")
        seen.add(expected["record_id"])
        if record.get("topic") != source["topic"]:
            raise ValueError("topic mismatch")
        if topic != "all" and source["topic"] != topic:
            continue
        if source_id != "all" and source["id"] != source_id:
            continue
        if q.casefold().strip() and q.casefold().strip() not in record["title"].casefold():
            continue
        results.append(public_metadata(record))
    results.sort(key=lambda x: (x["published_at"], x["record_id"]), reverse=True)
    healthy = sum(d["status"] == "ok" for d in diagnostics)
    enabled = sum(s["enabled"] for s in registry["sources"])
    return {
        "schema_version": "1.0.0", "kind": "hub_review_only_search",
        "generated_at": generated.isoformat(), "publishable": False,
        "verification_status": "not_independently_verified",
        "coverage_complete": bool(healthy == enabled),
        "enabled_source_count": enabled, "healthy_source_count": healthy,
        "source_health": [{"source_id": d["source_id"], "status": d["status"]} for d in diagnostics],
        "filters": {"topic": topic, "source_id": source_id, "q": q.strip(), "limit": limit, "offset": offset},
        "total": len(results), "data": results[offset:offset + limit],
        "next_offset": offset + limit if offset + limit < len(results) else None,
    }


def main():
    parser = argparse.ArgumentParser(description="Local offline query of audited, read-only shadow metadata")
    parser.add_argument("--input", required=True)
    parser.add_argument("--topic", default="all")
    parser.add_argument("--source", default="all")
    parser.add_argument("--q", default="")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--offset", type=int, default=0)
    args = parser.parse_args()
    input_path = Path(args.input).resolve()
    forbidden = ("/radar/data/latest.json", "/radar/data/history.json")
    if any(value in input_path.as_posix() for value in forbidden):
        parser.error("Only isolated Hub snapshots are accepted")
    snapshot = json.loads(input_path.read_text(encoding="utf-8"))
    result = query_shadow(snapshot, topic=args.topic, source_id=args.source,
                          q=args.q, limit=args.limit, offset=args.offset)
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
