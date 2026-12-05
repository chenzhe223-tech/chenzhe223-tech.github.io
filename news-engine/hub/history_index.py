"""DAVYLAB Hub P2.1 — independently validated, content-addressed history state.

No side effects or network. State persistence is intentionally separate: a caller
must provide an isolated, SHA-conditional store and must not touch Radar.
A same-URL observation only proves a repeat listing, never factual truth.
"""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from hub.audit import canonical_digest
from hub.contracts import load_registry, normalize_record
from hub.query import query_shadow, _utc

MAX_HISTORY_DAYS = 90
MAX_RECORDS = 40000
MAX_RUNS = 3000

def _timestamp(v):
    return _utc(v)

def empty_state():
    return {"schema_version": 1, "kind": "hub_history_index",
            "records": {}, "runs": [], "publishable": False,
            "verification_status": "not_independently_verified"}

def validate_state(state):
    if (not isinstance(state,dict) or state.get("schema_version") != 1
        or state.get("kind") != "hub_history_index"
        or state.get("publishable") is not False
        or state.get("verification_status") != "not_independently_verified"
        or not isinstance(state.get("records"),dict)
        or not isinstance(state.get("runs"),list)
        or len(state["records"]) > MAX_RECORDS or len(state["runs"]) > MAX_RUNS):
        raise ValueError("invalid/oversized history state")
    last = None
    hashes = set()
    catalog = {s["id"]: s for s in load_registry()["sources"]}
    for run in state["runs"]:
        if not isinstance(run,dict) or set(run) != {"at","snapshot_hash","accepted","coverage_complete"}:
            raise ValueError("invalid history run")
        at = _timestamp(run["at"])
        if (last is not None and at <= last
            or not isinstance(run["snapshot_hash"],str)
            or not run["snapshot_hash"].startswith("sha256:")
            or len(run["snapshot_hash"]) != 71
            or any(c not in "0123456789abcdef" for c in run["snapshot_hash"][7:])
            or run["snapshot_hash"] in hashes
            or type(run["accepted"]) is not int or run["accepted"] < 0
            or run["coverage_complete"] is not True):
            raise ValueError("invalid history run ordering or digest")
        hashes.add(run["snapshot_hash"])
        last = at
    for rid,item in state["records"].items():
        if (not isinstance(rid,str) or len(rid)!=24
            or not all(c in "0123456789abcdef" for c in rid)
            or not isinstance(item,dict)
            or set(item) != {"source_id","source_url","first_seen","last_seen","last_title","last_published","observations","metadata_changes"}):
            raise ValueError("invalid record metadata")
        first,last_seen = _timestamp(item["first_seen"]),_timestamp(item["last_seen"])
        if last is None or first > last_seen or last_seen > last:
            raise ValueError("history chronology violated")
        if (not isinstance(item["source_url"],str) or not item["source_url"].startswith("https://")
            or not isinstance(item["source_id"],str)
            or type(item["observations"]) is not int or item["observations"] < 1
            or type(item["metadata_changes"]) is not int or item["metadata_changes"] < 0
            or item["metadata_changes"] >= item["observations"]
            or not isinstance(item["last_title"],str)):
            raise ValueError("invalid state record")
        source = catalog.get(item["source_id"])
        if source is None:
            raise ValueError("unknown historical source")
        expected = normalize_record({"title": item["last_title"], "url": item["source_url"],
                                     "published_at": item["last_published"]}, source, last_seen)
        if expected["record_id"] != rid or expected["title"] != item["last_title"]:
            raise ValueError("historical record identity mismatch")
    return state

def advance_history(previous, snapshot, *, now=None):
    """Build a new independent revision; refuse mutation of input or weak QA.

    All records must pass exact P1 provenance, otherwise state is untouched.
    Reject duplicate replay by snapshot content hash or non-monotonic capture time.
    """
    prior = validate_state(previous)
    now = now or datetime.now(timezone.utc)
    data = query_shadow(snapshot, now=now, limit=1)
    if not data["coverage_complete"]:
        raise ValueError("partial source coverage must not advance durable history")
    capture = _timestamp(data["generated_at"])
    if prior["runs"] and capture <= _timestamp(prior["runs"][-1]["at"]):
        raise ValueError("out-of-order or repeated collection")
    digest = canonical_digest(snapshot)
    if any(r["snapshot_hash"] == digest for r in prior["runs"]):
        raise ValueError("duplicate snapshot replay")
    # Keep only genuinely seen-in-last-90-day entries; old records remain in
    # earlier committed storage revisions, never falsely shown as newly created.
    cutoff = capture - timedelta(days=MAX_HISTORY_DAYS)
    records = {rid: dict(row) for rid,row in prior["records"].items()
               if _timestamp(row["last_seen"]) >= cutoff}
    additions = repeats = changes = 0
    for row in snapshot["data"]:
        rid = row["record_id"]
        observed = _timestamp(row["observed_at"])
        if observed > capture or (prior["runs"] and observed <= _timestamp(prior["runs"][-1]["at"])):
            raise ValueError("observation does not belong to new capture")
        if rid not in records:
            additions += 1
            records[rid] = {
                "source_id":row["source_id"], "source_url":row["source_url"],
                "first_seen":observed.isoformat(), "last_seen":observed.isoformat(),
                "last_title":row["title"], "last_published":row["published_at"],
                "observations":1, "metadata_changes":0}
        else:
            old = records[rid]
            if old["source_id"] != row["source_id"] or old["source_url"] != row["source_url"]:
                raise ValueError("identity collision: refusing state overwrite")
            repeats += 1
            updated = old["last_title"] != row["title"] or old["last_published"] != row["published_at"]
            if updated:
                changes += 1
            old["last_seen"] = observed.isoformat()
            old["last_title"] = row["title"]
            old["last_published"] = row["published_at"]
            old["observations"] += 1
            old["metadata_changes"] += int(updated)
    if len(records) > MAX_RECORDS or len(prior["runs"]) >= MAX_RUNS:
        raise ValueError("history capacity exceeded; refusing silent truncation")
    runs = prior["runs"] + [{"at":capture.isoformat(),"snapshot_hash":digest,
                             "accepted":len(snapshot["data"]),"coverage_complete":True}]
    result = {**prior,"records":records,"runs":runs}
    validate_state(result)
    return result, {"new":additions,"repeated":repeats,"metadata_changed":changes,
                    "retained_history":len(records),"snapshot_hash":digest,
                    "publishable":False,"verification_status":"not_independently_verified"}
