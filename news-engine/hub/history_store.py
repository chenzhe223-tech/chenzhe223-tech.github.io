"""Atomic, isolated local history store: mandatory optimistic lock and no Radar writes.

Linux CI implementation; future GitHub state-branch adapter can reuse the
pure history_index advance function without weakening write preconditions.
"""
from __future__ import annotations
import argparse
import fcntl
import json
import os
from pathlib import Path
import tempfile

from hub.audit import canonical_digest
from hub.history_index import empty_state, validate_state, advance_history

class HistoryConflict(RuntimeError):
    pass

def _safe_state_path(path):
    path = Path(path).resolve()
    normalized = path.as_posix()
    if ("/radar/" in normalized or "/comic-studio/" in normalized
        or "/topic-studio/" in normalized or "/news-engine/data/" in normalized
        or path.suffix != ".json"):
        raise ValueError("Hub history may not write production data")
    return path

def load_state(path):
    state_path = _safe_state_path(path)
    if not state_path.exists():
        return empty_state(), None
    raw = state_path.read_bytes()
    if len(raw) > 8_000_000:
        raise ValueError("oversized Hub history; refusing import")
    state = json.loads(raw)
    validate_state(state)
    return state, canonical_digest(state)

def commit_snapshot(path, snapshot, *, expected_revision, now=None):
    """Commit with lock, atomic replace, fsync and explicit compare-and-swap.

    A missing file has revision None; if a second writer commits first the
    caller gets HistoryConflict, not implicit merge or lost updates.
    """
    state_path = _safe_state_path(path)
    if state_path.parent.exists() is False:
        raise ValueError("state directory must exist; no implicit setup")
    lock_path = state_path.with_suffix(state_path.suffix + ".lock")
    with lock_path.open("a+b") as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        previous, revision = load_state(state_path)
        if revision != expected_revision:
            raise HistoryConflict("state changed: re-read and recompute against newest revision")
        updated, metrics = advance_history(previous, snapshot, now=now)
        raw = (json.dumps(updated,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False) + "\n").encode("utf-8")
        if len(raw) > 8_000_000:
            raise ValueError("state exceeds capacity; refusing overwrite")
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(mode="wb",prefix=".hub-history-",suffix=".tmp",
                                             dir=state_path.parent,delete=False) as tmp:
                tmp_path = Path(tmp.name)
                tmp.write(raw)
                tmp.flush()
                os.fsync(tmp.fileno())
            os.replace(tmp_path, state_path)
            dir_fd = os.open(state_path.parent, os.O_RDONLY)
            try:
                os.fsync(dir_fd)
            finally:
                os.close(dir_fd)
        finally:
            if tmp_path and tmp_path.exists():
                tmp_path.unlink()
    return {**metrics,"revision":canonical_digest(updated)}

def main():
    parser=argparse.ArgumentParser(description="Isolated, local CAS metadata history")
    parser.add_argument("--state",required=True)
    parser.add_argument("--snapshot",required=True)
    parser.add_argument("--expected-revision",default="missing")
    args=parser.parse_args()
    snapshot_path=Path(args.snapshot).resolve()
    if "/radar/" in snapshot_path.as_posix():
        parser.error("Hub may not consume Radar production files")
    snapshot=json.loads(snapshot_path.read_text(encoding="utf-8"))
    result=commit_snapshot(args.state,snapshot,
                           expected_revision=None if args.expected_revision=="missing" else args.expected_revision)
    print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
    main()
