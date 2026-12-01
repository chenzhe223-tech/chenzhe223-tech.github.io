"""DAVYLAB Info Hub P0: provenance-first metadata contracts, no fabricated verification.

This module never fetches arbitrary URLs, generates facts, or publishes content.
A source being registered/allowlisted is NOT evidence of its uptime or accuracy.
"""
from __future__ import annotations
from datetime import datetime, timezone, timedelta
from urllib.parse import urlsplit
import hashlib
import json
from pathlib import Path

REGISTRY = Path(__file__).with_name("source_registry.json")
MAX_AGE_DAYS = 7
ALLOWED_TOPICS = frozenset((
    "ai", "engineering", "finance", "macro", "policy",
    "scientific_research", "technology", "travel", "consumer",
    "procurement", "education",
))
ALLOWED_PRIORITIES = frozenset(("primary", "specialist", "secondary"))
STATES = frozenset(("discovered", "review_required", "rejected"))
def _https(value):
    if not isinstance(value, str) or any(c.isspace() for c in value):
        return False
    try:
        parts = urlsplit(value)
        return (
            parts.scheme == "https" and bool(parts.hostname)
            and not parts.username and not parts.password and not parts.fragment
            and parts.port in (None, 443) and not parts.hostname.endswith(".local")
            and parts.hostname not in ("localhost",)
            and not parts.hostname.replace(".", "").isdigit()
        )
    except ValueError:
        return False

def load_registry(path=REGISTRY):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if data.get("schema_version") != 1 or not isinstance(data.get("sources"), list):
        raise ValueError("invalid registry")
    ids = set()
    for source in data["sources"]:
        if not isinstance(source, dict) or source.get("id") in ids:
            raise ValueError("duplicate/malformed source id")
        sid = source.get("id")
        if not isinstance(sid, str) or not sid or not sid.replace("-", "").isalnum():
            raise ValueError("invalid source id")
        ids.add(sid)
        if (not _https(source.get("url"))
            or urlsplit(source["url"]).hostname != source.get("domain")
            or source.get("topic") not in ALLOWED_TOPICS
            or source.get("priority") not in ALLOWED_PRIORITIES
            or source.get("kind") not in ("rss", "atom", "official_api")
            or type(source.get("enabled")) is not bool):
            raise ValueError("unsafe registry source: " + sid)
    return data

def _timestamp(value):
    if not isinstance(value, str):
        raise ValueError("missing publication timestamp")
    try:
        d = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as e:
        raise ValueError("invalid publication timestamp") from e
    if d.tzinfo is None:
        raise ValueError("timestamp must specify timezone")
    return d.astimezone(timezone.utc)

def normalize_record(raw, source, observed_at):
    """Fail closed; return unverified, traceable metadata only.

    No item can claim verified, publishable or unrestricted reuse via an
    upstream field, a trusted source label, or high priority score.
    """
    if not isinstance(raw, dict) or not isinstance(source, dict):
        raise ValueError("invalid record")
    observed = observed_at.astimezone(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("observed time must be aware")
    title = raw.get("title")
    original = raw.get("url") or raw.get("source_url")
    if not isinstance(title, str) or not 8 <= len(title.strip()) <= 300:
        raise ValueError("missing/oversized headline")
    if not _https(original):
        raise ValueError("invalid original source URL")
    published = _timestamp(raw.get("published_at"))
    if published > observed + timedelta(hours=6) or observed - published > timedelta(days=MAX_AGE_DAYS):
        raise ValueError("future/stale publication time")
    domain = urlsplit(original).hostname
    if domain != source.get("domain") and not domain.endswith("." + source.get("domain", "")):
        raise ValueError("source domain mismatch (manual provenance review required)")
    approved = {entry["id"]: entry for entry in load_registry()["sources"]}
    if source.get("enabled") is not True or approved.get(source.get("id")) != source:
        raise ValueError("source not enabled or registry entry altered")
    digest = hashlib.sha256(original.encode("utf-8")).hexdigest()[:24]
    return {
        "schema_version": 1, "record_id": digest, "title": title.strip(),
        "source_id": source["id"], "source_domain": domain,
        "source_url": original, "published_at": published.isoformat(),
        "observed_at": observed.isoformat(), "topic": source["topic"],
        "source_priority": source["priority"], "state": "discovered",
        "verification_status": "not_independently_verified",
        "evidence_status": "original_link_only",
        "fact_check_required": True, "publishable": False,
        "external_copy_allowed": False, "license_status": "not_assessed",
        "summary": None, "confidence": None, "claim_count_verified": 0,
    }

def public_metadata(record):
    """Never forward unchecked descriptions, body text, user-provided claims or media."""
    if (not isinstance(record, dict) or record.get("schema_version") != 1
        or record.get("verification_status") != "not_independently_verified"
        or record.get("publishable") is not False
        or record.get("state") not in STATES):
        raise ValueError("untrusted contract")
    return {k:record[k] for k in (
        "record_id", "title", "source_id", "source_domain", "source_url",
        "published_at", "observed_at", "topic", "state",
        "verification_status", "evidence_status", "publishable",
        "external_copy_allowed", "license_status", "fact_check_required",
    )}
