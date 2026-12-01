# DAVYLAB Information Hub P1 · genuine multi-domain metadata + consumer adapter

## Boundaries (2026-12-01)

Nine explicitly registered, HTTPS RSS/Atom **metadata** sources have passed real HTTP + RSS parsing + linked original-host + publication time window probes. This confirms source reachability and parser provenance **only**, never factual accuracy or rights to redistribute articles. The snapshot is read-only and unverified by contract.

| Topic | Admitted | Source |
| --- | ---: | --- |
| AI/engineering/technology | 6 | OpenAI, Google AI, Hugging Face, Simon Willison, TechCrunch AI, GitHub Blog |
| Public policy | 2 | US Federal Register, European Commission |
| Finance/regulatory releases | 1 | US Securities & Exchange Commission |
| Scientific research | 0 | arXiv cs.AI probe produced zero eligible results; disabled |
| Travel, procurement, consumer, education, macro | 0 | Topic schemas only. No source activated. |

The new public policy / finance sources yielded 80 + 2 + 1 eligible metadata items in the first **single** real CI probe. This is not an ongoing daily coverage guarantee. National law interpretations, securities advice, factual claims, prices, trade figures, journal results and press release contents **are not independently verified**.

## Shared consumer contract (local / shadow only)

`news-engine/hub/query.py` provides a strict *offline* versioned query adapter on a trusted shadow file. It is not deployed as HTTP and never updates Radar, Worker data, articles, pictures or an app. Available parameters:

- `--topic ai|engineering|technology|policy|finance|...|all`
- `--source <exact registry source id>|all`
- `--q <literal headline substring>`
- `--limit 1..50 --offset 0..500`
- `--input <isolated shadow.json path>`

Example, no production writes:

```sh
PYTHONPATH=news-engine python -m hub.collect --out /tmp/davylab-hub-shadow.json
PYTHONPATH=news-engine python -m hub.query --input /tmp/davylab-hub-shadow.json --topic policy --limit 10
PYTHONPATH=news-engine python -m unittest discover -s news-engine/hub -t news-engine -p 'test_*.py' -v
```

Query response schema `1.0.0` includes `data`, `total`, `next_offset`, `source_health`, `coverage_complete`, `enabled_source_count`, `healthy_source_count`, `filters`, and `generated_at`; each result retains original source URL, publisher/source ID, published timestamp, content-rights marker, `verification_status:not_independently_verified` and `publishable:false`. Never returns article body, image URL or unpublished generated summary. A stale, future, tampered, forged or unregistered record **rejects the whole query**.

## Real acceptance evidence

[PR #178](https://github.com/chenzhe223-tech/chenzhe223-tech.github.io/pull/178) CI includes fresh real RSS ingestion and a consumer query against the same generated shadow snapshot; adversarial unit fixtures are explicitly synthetic. At 2026-12-01T02:55Z the nine enabled sources returned **144 unique unverified leads** (five AI/engineering feeds + GitHub 61, Federal Register 80, Commission 2, SEC 1), zero source errors. The disabled arXiv source was not counted as healthy and could not enter results.

Do not use the total count as a quality score. A subsequent CI failure must be displayed honestly, not suppressed to meet a release target.

## Future controlled release

1. Evidence retention with explicit source admission and licensing records, independently verified primary documents, and source-specific delivery health history.
2. Stable HTTP versioned read-only API, with Cloudflare route/limits and authentic production end-to-end test.
3. Individual opt-in adapters for AI Radar, KNOWA, WorldToon, INKORA, CostQuest and travel. User data private / authorized; no automated content publishing.
4. Existing Radar production and posters must remain on their old pipeline until separate user-approved opt-in, observed shadow comparison, and rollback QA.

No paid LLM, private key, additional scheduler, production Cloudflare deployment or any change to existing Radar is part of this P1.
