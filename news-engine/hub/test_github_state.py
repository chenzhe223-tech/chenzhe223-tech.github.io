"""Offline GitHub contents API simulations: no tokens, external calls or real articles."""
from __future__ import annotations
import base64
from copy import deepcopy
from datetime import timedelta
import hashlib
from io import BytesIO
import json
import unittest
import urllib.error

from hub.github_state import (
    STATE_BRANCH, STATE_PATH, MAX_FILE_BYTES, RemoteConflict,
    RemoteStateMissing, UnsafeRemoteResponse, commit_remote, fetch_remote
)
from hub.history_index import empty_state
from hub.test_history_index import fixture, NOW


class _Response(BytesIO):
    pass


class GitHubFake:
    def __init__(self, *, state=None, branch_exists=True, conflict_once=False,
                 corrupt=False, stale_blob=False, bad_sha=False, bad_receipt=False):
        self.state = state
        self.branch_exists = branch_exists
        self.conflict_once = conflict_once
        self.corrupt = corrupt
        self.stale_blob = stale_blob
        self.bad_sha = bad_sha
        self.bad_receipt = bad_receipt
        self.calls = []
        self.writes = 0

    def _bytes(self):
        if self.corrupt:
            return b'{not-json'
        return (json.dumps(self.state, ensure_ascii=False, sort_keys=True,
                           separators=(",", ":"))+"\n").encode("utf-8")

    def _sha(self):
        raw = self._bytes()
        return hashlib.sha1(b"blob " + str(len(raw)).encode()+b"\0"+raw).hexdigest()

    def __call__(self, request, timeout=15):
        url, method = request.full_url, request.get_method()
        self.calls.append((method,url))
        assert url.startswith("https://api.github.com/repos/chenzhe223-tech/chenzhe223-tech.github.io/")
        assert "/radar/" not in url
        assert STATE_PATH in url or f"git/ref/heads/{STATE_BRANCH}" in url
        if url.endswith("/git/ref/heads/"+STATE_BRANCH):
            if not self.branch_exists:
                raise urllib.error.HTTPError(url,404,"no branch",{},None)
            return _Response(json.dumps({"ref":"refs/heads/"+STATE_BRANCH}).encode())
        if method=="GET":
            if self.state is None:
                raise urllib.error.HTTPError(url,404,"file not found",{},None)
            raw=(json.dumps(empty_state(), sort_keys=True, separators=(",", ":"))+"\n").encode() if self.stale_blob and self.writes else self._bytes()
            # GitHub REST base64 is usually split over multiple lines.
            encoded=base64.b64encode(raw).decode()
            encoded="\n".join(encoded[n:n+65] for n in range(0,len(encoded),65))
            return _Response(json.dumps({"sha":"0"*40 if self.bad_sha else self._sha(), "encoding":"base64",
                                         "type":"file","content":encoded}).encode())
        assert method=="PUT"
        payload=json.loads(request.data)
        assert payload["branch"]==STATE_BRANCH
        if self.conflict_once:
            self.conflict_once=False
            self.state=empty_state()  # a competing writer creates state
            raise urllib.error.HTTPError(url,409,"conflict",{},None)
        existing_sha=self._sha() if self.state is not None else None
        if payload.get("sha") != existing_sha:
            raise urllib.error.HTTPError(url,409,"stale SHA",{},None)
        self.state=json.loads(base64.b64decode(payload["content"]))
        self.writes+=1
        return _Response(json.dumps({"commit":{"sha":None if self.bad_receipt else "b"*40}}).encode())


class RemoteHistoryTests(unittest.TestCase):
    def setUp(self):
        self.snapshot=fixture(NOW)

    def test_first_remote_commit_and_second_remote_commit_survive_runs(self):
        remote=GitHubFake()
        result=commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(result["new"],9)
        self.assertEqual(result["repeated"],0)
        self.assertEqual(result["attempts"],1)
        self.assertTrue(result["readback_verified"])
        self.assertEqual(remote.writes,1)
        self.assertEqual(result["state_branch"],"news-engine-state")
        self.assertEqual(result["state_path"],STATE_PATH)
        self.assertFalse(result["publishable"])
        later=fixture(NOW+timedelta(hours=1),update=True)
        result2=commit_remote(later,token="fake-test-token",now=NOW+timedelta(hours=1),transport=remote)
        self.assertEqual(result2["new"],0)
        self.assertEqual(result2["repeated"],9)
        self.assertEqual(result2["metadata_changed"],9)
        self.assertEqual(remote.writes,2)
        self.assertEqual(len(remote.state["runs"]),2)
        self.assertTrue(all("/contents/"+STATE_PATH in url or "/git/ref/heads/" in url
                            for _,url in remote.calls))

    def test_one_conflict_retry_recomputes_against_current_remote(self):
        remote=GitHubFake(conflict_once=True)
        result=commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(result["attempts"],2)
        self.assertEqual(remote.writes,1)
        self.assertEqual(len(remote.state["runs"]),1)

    def test_conflict_exhaustion_never_claims_a_write(self):
        remote=GitHubFake()
        remote.state=empty_state()
        def every_write_conflicts(request,timeout=15):
            if request.get_method()=="PUT":
                raise urllib.error.HTTPError(request.full_url,409,"conflict",{},None)
            return remote(request,timeout=timeout)
        with self.assertRaises(RemoteConflict):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,
                          transport=every_write_conflicts,max_retries=2)
        self.assertEqual(remote.writes,0)

    def test_missing_state_branch_is_not_silently_created(self):
        remote=GitHubFake(branch_exists=False)
        with self.assertRaises(RemoteStateMissing):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,0)

    def test_corrupt_or_oversized_remote_state_never_overwritten(self):
        remote=GitHubFake(state=empty_state(),corrupt=True)
        with self.assertRaises(UnsafeRemoteResponse):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,0)

    def test_successful_put_without_matching_readback_cannot_claim_success(self):
        remote=GitHubFake(stale_blob=True)
        with self.assertRaises(UnsafeRemoteResponse):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,1)
        self.assertEqual(len(remote.state["runs"]),1)

    def test_valid_json_with_wrong_blob_sha_is_rejected_before_write(self):
        remote=GitHubFake(state=empty_state(),bad_sha=True)
        with self.assertRaisesRegex(UnsafeRemoteResponse,"Git blob digest mismatch"):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,0)

    def test_invalid_commit_receipt_is_not_retried_or_acknowledged(self):
        remote=GitHubFake(bad_receipt=True)
        with self.assertRaisesRegex(UnsafeRemoteResponse,"invalid commit receipt"):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,1)

    def test_duplicate_capture_not_recommitted(self):
        remote=GitHubFake()
        commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        with self.assertRaises(ValueError):
            commit_remote(self.snapshot,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.writes,1)

    def test_stale_and_unverified_snapshot_rejected_before_network(self):
        remote=GitHubFake()
        bad=deepcopy(self.snapshot)
        bad["data"][0]["publishable"]=True
        with self.assertRaises(ValueError):
            commit_remote(bad,token="fake-test-token",now=NOW,transport=remote)
        self.assertEqual(remote.calls,[])

    def test_never_allow_credentials_or_arbitrary_path(self):
        remote=GitHubFake()
        with self.assertRaises(ValueError):
            fetch_remote("",transport=remote)
        self.assertEqual(remote.calls,[])
        self.assertLess(MAX_FILE_BYTES,1_000_000)


if __name__=="__main__":
    unittest.main()
