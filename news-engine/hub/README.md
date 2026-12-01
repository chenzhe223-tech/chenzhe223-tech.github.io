# DAVYLAB Information Hub · P0 framework

DAVYLAB News Engine is evolving into the shared *information collection hub* for DAVYLAB applications. This P0 **does not** activate a new collector or publish any news.

## Ownership and hard boundaries

* **Collectors:** source-specific, allowlisted, read-only adapters; no arbitrary user URL fetching, copying full articles, scraping behind logins, AI-generated facts or automatic claims of verification.
* **Registry:** `source_registry.json` contains five legacy RSS/Atom feeds plus GitHub Blog admitted for **read-only discovery metadata** after real RSS/domain/time checks (2026-12-01), and an arXiv candidate intentionally disabled after zero eligible recent records. Registry presence **never** proves that a source is live, up to date, or accurate. All future source categories require real source-by-source tests and rights review before activation.
* **Canonical record:** `contracts.py` requires a real HTTPS original link, independently supplied timezone-aware publication date, non-stale timestamp, source/domain match, title and source identity. Source labels and score cannot certify factual accuracy.
* **Trust states:** discovery metadata is always `not_independently_verified`, `publishable:false`, `external_copy_allowed:false`, `license_status:not_assessed`. Real editorial verification will require **separate immutable evidence and explicit human approval** in later phases, not flipping a Boolean from an external feed.
* **Separation:** this directory does not import or modify Radar daily publishing, existing P0/P1/P2/P3 News API, WorldToon, KNOWA, Topic Studio or cloud bindings.
* **Downstream contracts:** future versioned read-only adapters for AI Radar, WorldToon, KNOWA, INKORA, CostQuest and travel research; each consumer opts in independently and cannot turn a discovered lead into published content.

## Proposed expansion domains (not enabled)

AI and engineering; original scientific research; finance and macroeconomics; public policy and regulation; supply chain, procurement and cost engineering; education; travel; consumer safety; global technology. Source admission requires canonical official/public landing page, permitted machine access, publisher/date, field mapping, explicit licensing review and a real HTTP fixture. **No dummy feeds, fabricated records or threshold relaxation.**

## Acceptance and next gates

`python -m unittest news-engine.hub.test_contracts -v` (note: `news-engine` is a directory, not a Python package: run `python -m unittest discover -s news-engine/hub -t news-engine -p 'test_*.py' -v` after fixing the package import path, or use the CI command below).

Actual local/CI invocation:

```bash
PYTHONPATH=news-engine python -m unittest discover -s news-engine/hub -t news-engine -p 'test_*.py' -v
```

P1 requires isolated live source adapters, no stale/fake source acceptance, provenance logs and durable dedup history. P2 requires audited multi-source research/claims review, legal usage checks and truthful data quality reporting. P3 will expose versioned API contracts to consumers only after independent integration QA. Radar production switch is strictly separate, behind a default-off flag and existing publication gate. Metrics must show source coverage, failure counts, actual item age and rejection reasons, **not just a target story count**.

No scheduled job or billing resource is created by this P0.

## First live shadow evidence (2026-12-01; snapshots, not a guaranteed daily count)

- [First real-source CI #46560468190](https://github.com/chenzhe223-tech/chenzhe223-tech.github.io/actions/runs/46560468190) reached **56 accepted metadata leads from the five original feeds, zero HTTP/source failures**. Its initial overall coverage assertion failed because disabled registry candidates were mistakenly counted as required enabled sources; this *accounting bug* was fixed without changing any source validity test.
- The same run independently probed GitHub Blog and found **five parsable recent RSS items**, all linking to `github.blog`; this source is now enabled **for unverified metadata only**. No permission to reuse article bodies, images or unverified claims is granted. The full six-source regression must independently pass after this admission.
- arXiv RSS endpoint returned **zero eligible records under the 7-day RSS parser**; it remains **disabled** until the RSS format/date mapping, link domains and actual source rights are independently reviewed. No fixture/news candidate is invented to compensate.
- The source-admission probe is a **diagnostic check**: CI success means a candidate remains disabled when it lacks evidence, not that every candidate was accepted.
- The existing P2 history unit test was also repaired to pin an **actual 2026-11-23 quality-approved archival fixture** rather than mutable daily `latest.json`. The original issue-count, deduplication and quality assertions remain unchanged.

Production AI Radar, current News API, integrations, publisher, artwork, Cloudflare bindings and paid AI usage remain unchanged. Latest PR CI evidence, not this static snapshot, determines merge readiness.
