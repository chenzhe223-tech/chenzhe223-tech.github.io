"""DAVYLAB Information Hub P2.2 GitHub state-branch CAS adapter.

Uses *only* news-engine-state:news-engine/state/hub/index.json.
Never touches Radar data, shared News Engine weekly dedup, or a production API.
Runs with a write token only in an explicitly approved main-branch scheduled or manual trusted workflow.
A SHA conflict requires fresh GET + full P2 provenance revalidation.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from hub.audit import canonical_digest
from hub.history_index import empty_state, validate_state, advance_history
from hub.query import query_shadow

REPOSITORY = "chenzhe223-tech/chenzhe223-tech.github.io"
STATE_BRANCH = "news-engine-state"
STATE_PATH = "news-engine/state/hub/index.json"
MAX_FILE_BYTES = 900_000
MAX_RESPONSE_BYTES = 1_500_000
MAX_CONFLICT_RETRIES = 3
API_ROOT = f"https://api.github.com/repos/{REPOSITORY}"

class RemoteConflict(RuntimeError):
    """A competing writer won the state branch; re-read and recompute."""

class RemoteStateMissing(RuntimeError):
    """The isolated state branch is unavailable; never silently create it."""

class UnsafeRemoteResponse(ValueError):
    """Malformed or oversize state; never silently replace corrupted data."""


def _decode_response(response):
    raw = response.read(MAX_RESPONSE_BYTES + 1)
    if len(raw) > MAX_RESPONSE_BYTES:
        raise UnsafeRemoteResponse("oversized remote GitHub response")
    try:
        return json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise UnsafeRemoteResponse("remote response is not JSON") from exc


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise UnsafeRemoteResponse("GitHub API redirect denied")


def _request(method, url, token, *, body=None, transport=None):
    if not isinstance(token, str) or not token:
        raise ValueError("explicit GitHub token required")
    parsed = urllib.parse.urlsplit(url)
    if (parsed.scheme != "https" or parsed.netloc != "api.github.com"
        or not parsed.path.startswith(f"/repos/{REPOSITORY}/")
        or parsed.fragment):
        raise ValueError("unexpected GitHub API endpoint")
    raw = None
    if body is not None:
        raw = json.dumps(body, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    request = urllib.request.Request(
        url, data=raw, method=method,
        headers={"Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
                 "Content-Type": "application/json", "X-GitHub-Api-Version": "2022-11-28",
                 "User-Agent": "DAVYLAB-Information-Hub-P2.2"})
    try:
        if transport is None:
            with urllib.request.build_opener(_NoRedirect).open(request, timeout=15) as response:
                return _decode_response(response)
        with transport(request, timeout=15) as response:
            return _decode_response(response)
    except urllib.error.HTTPError as exc:
        if method == "GET" and exc.code == 404:
            return None
        if method == "PUT" and exc.code in (409, 422):
            raise RemoteConflict("GitHub content SHA conflict; retry from fresh state") from None
        raise RuntimeError(f"GitHub state HTTP {exc.code}; no write accepted") from None


def _contents_url():
    return API_ROOT + "/contents/" + STATE_PATH


def _branch_url():
    return API_ROOT + "/git/ref/heads/" + STATE_BRANCH


def fetch_remote(token, *, transport=None):
    """Return (validated state, GitHub blob SHA); never assume a 404 is safe."""
    ref = _request("GET", _branch_url(), token, transport=transport)
    if not isinstance(ref, dict) or ref.get("ref") != f"refs/heads/{STATE_BRANCH}":
        raise RemoteStateMissing("isolated state branch missing or invalid")
    url = _contents_url() + "?ref=" + urllib.parse.quote(STATE_BRANCH)
    result = _request("GET", url, token, transport=transport)
    if result is None:
        return empty_state(), None
    if (not isinstance(result, dict) or result.get("encoding") != "base64"
        or not isinstance(result.get("sha"), str)
        or not re.fullmatch(r"[0-9a-f]{40}", result["sha"])
        or not isinstance(result.get("content"), str)
        or result.get("type") not in (None, "file")):
        raise UnsafeRemoteResponse("invalid GitHub content envelope")
    try:
        raw = base64.b64decode(result["content"].replace("\n", "").replace("\r", ""), validate=True)
    except (ValueError, base64.binascii.Error) as exc:
        raise UnsafeRemoteResponse("invalid base64 remote state") from exc
    if len(raw) > MAX_FILE_BYTES:
        raise UnsafeRemoteResponse("remote state exceeds capacity")
    if hashlib.sha1(b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw).hexdigest() != result["sha"]:
        raise UnsafeRemoteResponse("Git blob digest mismatch; refusing state")
    try:
        data = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise UnsafeRemoteResponse("corrupt Hub state: refusing reset") from exc
    validate_state(data)
    return data, result["sha"]


def _encode_state(state):
    validate_state(state)
    raw = (json.dumps(state, sort_keys=True, ensure_ascii=False,
                      separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    if len(raw) > MAX_FILE_BYTES:
        raise UnsafeRemoteResponse("90-day index exceeds safe GitHub file size; stop rather than drop records")
    return base64.b64encode(raw).decode("ascii")


def put_remote(token, state, sha, *, transport=None):
    """Write only the isolated blob on state branch with GitHub SHA precondition."""
    if sha is not None and not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ValueError("invalid prior GitHub blob SHA")
    body = {
        "message": "chore(info-hub-state): append validated metadata-only history",
        "branch": STATE_BRANCH,
        "content": _encode_state(state),
    }
    if sha:
        body["sha"] = sha
    result = _request("PUT", _contents_url(), token, body=body, transport=transport)
    if not isinstance(result, dict) or not isinstance(result.get("commit"), dict):
        raise UnsafeRemoteResponse("GitHub PUT response missing commit; inspect state before any retry")
    commit_sha = result["commit"].get("sha")
    if not isinstance(commit_sha, str) or not re.fullmatch(r"[0-9a-f]{40}", commit_sha):
        raise UnsafeRemoteResponse("invalid commit receipt; inspect remote before retry")
    return commit_sha


def commit_remote(snapshot, *, token, now=None, transport=None, max_retries=MAX_CONFLICT_RETRIES):
    """Rebase on each collision, do not ever acknowledge an uncommitted update."""
    if type(max_retries) is not int or not 1 <= max_retries <= 5:
        raise ValueError("invalid conflict retry policy")
    now = now or datetime.now(timezone.utc)
    # Verify BEFORE a GitHub read: invalid payloads do not need network rights.
    checked = query_shadow(snapshot, now=now, limit=1)
    if not checked["coverage_complete"]:
        raise ValueError("partial source collection cannot advance history")
    for attempt in range(1, max_retries + 1):
        previous, sha = fetch_remote(token, transport=transport)
        updated, metrics = advance_history(previous, snapshot, now=now)
        try:
            commit_sha = put_remote(token, updated, sha, transport=transport)
            # A successful PUT response alone is not durable proof. Read back
            # the exact isolated branch record; never silently claim success
            # when the remote state does not equal the version we committed.
            confirmed, confirmed_blob_sha = fetch_remote(token, transport=transport)
            if canonical_digest(confirmed) != canonical_digest(updated):
                raise UnsafeRemoteResponse("post-commit readback mismatch; inspect remote before retry")
            return {**metrics, "backend": "github_state_branch_cas",
                    "readback_verified": True,
                    "confirmed_blob_sha": confirmed_blob_sha,
                    "state_branch": STATE_BRANCH, "state_path": STATE_PATH,
                    "previous_blob_sha": sha, "state_revision": canonical_digest(updated),
                    "commit_sha": commit_sha, "attempts": attempt,
                    "publishable": False}
        except RemoteConflict:
            if attempt == max_retries:
                raise
    raise RemoteConflict("bounded GitHub state write retries exhausted")


def main():
    parser = argparse.ArgumentParser(description="Manual GitHub isolated-state commit, metadata only")
    parser.add_argument("--snapshot", required=True)
    args = parser.parse_args()
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        parser.error("GITHUB_TOKEN missing; cannot claim persistent write")
    path = Path(args.snapshot).resolve()
    if any(x in path.as_posix() for x in ("/radar/", "/news-engine/data/")):
        parser.error("cannot use production Radar or previous News Engine snapshots")
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    result = commit_remote(snapshot, token=token)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
