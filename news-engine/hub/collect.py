"""DAVYLAB Information Hub: isolated real RSS/Atom collection with honest diagnostics.

Source inventory is deliberately allowlisted. Raw publisher feeds only supply
unverified metadata. A successful fetch is NOT a factual verification.
No database mutation, downstream publish, paid provider or arbitrary URL.
"""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from collector import fetch, parse
from hub.contracts import load_registry, normalize_record

MAX_RECORDS_PER_SOURCE = 80


def collect_hub(*, registry=None, http_get=fetch, now=None):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("current time requires timezone")
    # Re-load authority even if callers provide a tampered registry object.
    authorized = load_registry()["sources"]
    sources = authorized if registry is None else registry
    if not isinstance(sources, list) or any(s not in authorized for s in sources):
        raise ValueError("unregistered source in collection request")
    diagnostics, items, seen = [], [], set()
    for source in sources:
        if not source["enabled"]:
            diagnostics.append({"source_id": source["id"], "status": "disabled",
                                "accepted": 0, "rejected": 0})
            continue
        detail = {"source_id": source["id"], "topic": source["topic"],
                  "status": "error", "accepted": 0, "rejected": 0}
        try:
            payload = http_get(source["url"])
            # Existing bounded, DTD-safe RSS/Atom parser: publication times and
            # item domains are independently screened by hub contracts below.
            parsed = parse(payload, source["id"], now)
            detail["parsed_recent"] = len(parsed)
            for row in parsed[:MAX_RECORDS_PER_SOURCE]:
                try:
                    record = normalize_record(row, source, now)
                    # URL-level duplicate tracking only; no fuzzy assumptions
                    # about whether different publishers discuss the same event.
                    if record["record_id"] in seen:
                        detail["rejected"] += 1
                        continue
                    seen.add(record["record_id"])
                    items.append(record)
                    detail["accepted"] += 1
                except (ValueError, KeyError, TypeError):
                    detail["rejected"] += 1
            detail["status"] = "ok" if detail["accepted"] else "no_eligible_records"
        except Exception as exc:
            # Fail independently. Never represent a failing feed as zero news.
            detail["status"] = "error"
            detail["error_type"] = type(exc).__name__
        diagnostics.append(detail)
    items.sort(key=lambda x: (x["published_at"], x["record_id"]), reverse=True)
    return {"schema_version": 1, "kind": "hub_shadow_collection",
            "generated_at": now.astimezone(timezone.utc).isoformat(),
            "verification_status": "not_independently_verified",
            "publishable": False, "data": items, "sources": diagnostics,
            "source_count": len(sources),
            "source_error_count": sum(x["status"] == "error" for x in diagnostics),
            "accepted_count": len(items),
            "coverage_complete": all(x["status"] in ("ok", "disabled") for x in diagnostics)}


def main():
    parser = argparse.ArgumentParser(description="Isolated, honest, unverified feed discovery")
    parser.add_argument("--out", required=True, help="Output shadow JSON, never Radar production")
    args = parser.parse_args()
    output = Path(args.out).resolve()
    forbidden = ("/radar/data/", "/radar/daily/", "/news-engine/data/latest.json")
    if any(x in output.as_posix() for x in forbidden):
        parser.error("cannot overwrite Radar or existing News Engine production data")
    result = collect_hub()
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_name(output.name + ".tmp")
    tmp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(output)
    print(json.dumps({"accepted": result["accepted_count"],
                      "source_errors": result["source_error_count"],
                      "sources": result["sources"]}, ensure_ascii=False))
    if result["source_error_count"]:
        raise SystemExit(2)  # Emit artifact but NEVER call a degraded run PASS.


if __name__ == "__main__":
    main()
