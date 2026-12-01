# DAVYLAB Information Hub · P2.2 · Isolated remote state CAS

## Implementation

`hub/github_state.py` adds a GitHub Contents API adapter for the existing `news-engine-state` branch, writing **only** `news-engine/state/hub/index.json`. It uses independent source metadata from the approved Hub collector; it does not read or write existing News Engine weekly state, Radar website, reports, posters or other app data.

For each explicit manual run: validate all source records and coverage; confirm the state branch exists; read and validate existing state; apply 90-day history index; write with GitHub blob SHA (compare-and-swap); on HTTP 409/422, **re-read and recompute from fresh committed state**, maximum three attempts. If the state blob is malformed, oversized, replayed, out of order, or a source is incomplete: **fail without modifying remote data**. No automatic reset or synthetic backfill.

The content history is kept only as metadata (original URL, title, source ID, publication and observation timestamps). `publishable=false`, `verification_status=not_independently_verified`. SHA-256 digests prove equality/differences but not publisher truth or license rights.

### Safety boundaries
- GitHub REST base URL is hardcoded to `chenzhe223-tech/chenzhe223-tech.github.io`; state path and branch hardcoded. No generic arbitrary path write or redirects.
- Source requests are bounded by existing collector safeguards; GitHub state payload is capped at 900kB with explicit capacity error rather than losing records.
- Pull-request CI is **read-only** with no secret exposure. Only the `durable-hub-state-manual` job has `contents:write`, gated on **workflow_dispatch + main ref + exact confirmation** `WRITE_HUB_STATE_ONLY`. No schedule, auto-write or token in source outputs.
- A successful PR test proves CAS behavior against simulated GitHub replies plus real RSS shadow acceptance; **it is not proof of a completed durable remote write**. Confirm remote write separately using GitHub Actions manual job logs and persisted state SHA.

### Local acceptance

```sh
PYTHONPATH=news-engine python -m unittest discover -s news-engine/hub -t news-engine -p 'test_*.py' -v
```

The dedicated CI also performs two independent live collections, a SHA provenance audit and an ephemeral local CAS commit. Remote adapter tests cover initial state creation, read-after-write, a second run, SHA conflicts, retry exhaustion, missing branch, corrupt state, repeat snapshot, and fabricated verification flags.

### Controlled next gate

After merge, manually dispatch `.github/workflows/news-engine-hub-p0.yml` on `main` with input `confirm_state_write=WRITE_HUB_STATE_ONLY` **only after verifying the trusted repository state branch and write permission**. Inspect the real returned commit SHA and independently read back `news-engine-state:news-engine/state/hub/index.json`. A failed manual dispatch is not a successful cloud persistence deployment.

No Cloudflare Worker deployment or change to daily AI Radar is included.

## P2.3 scheduled progression (opt-in 2026-12-01)

The repository now defines a main-branch-only daily scheduled durability job at **02:17 UTC / 10:17 Singapore**. The task first runs all Hub + News Engine Python tests, then a fresh real-source collection; the nine enabled sources must all be healthy, or **no persistent write** takes place. The only permitted state update is the existing `news-engine-state:news-engine/state/hub/index.json` blob via GitHub SHA compare-and-swap.

After a remote PUT, the adapter MUST read the state branch back and verify the exact content digest before returning `readback_verified:true`. Incorrect/missing readback fails CI; it is not silently retried as a new observation. The main workflow has only `contents:read` globally; `contents:write` is scoped to this job. No deployment step, Radar change, story auto-publish, new secrets, or paid API is added. A manual run remains available on main with the explicit confirmation input.

**Evidence standard:** a passing PR run proves the code and simulation tests only. Scheduled durability is considered *operational* only after a scheduled Actions run succeeds and the independent GitHub state file is read back with nonzero real records and runs. GitHub schedules may be delayed; failure must be recorded, not disguised as zero news. The state branch was independently verified to exist on 2026-12-01 with an intentionally empty index; that initialization is not a successful news collection.
