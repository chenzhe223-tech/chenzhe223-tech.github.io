"""Synthetic adversarial history integrity tests."""
from copy import deepcopy
from datetime import timedelta
import unittest

from hub.history_index import advance_history, empty_state, validate_state
from hub.test_history_index import NOW, fixture


class HistoryIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = fixture(NOW)
        self.state, _ = advance_history(empty_state(), self.snapshot, now=NOW)

    def test_forged_persisted_provenance(self):
        for key, value in (("source_url", "https://unknown.example/forged"),
                           ("source_id", "unknown"),
                           ("last_title", "x")):
            state = deepcopy(self.state)
            next(iter(state["records"].values()))[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_state(state)

    def test_invalid_digest_and_partial_run(self):
        for key, value in (("snapshot_hash", "sha256:" + "z" * 64),
                           ("coverage_complete", False)):
            state = deepcopy(self.state)
            state["runs"][0][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_state(state)

    def test_relabelled_capture_cannot_replay_old_observations(self):
        later = NOW + timedelta(hours=1)
        snapshot = deepcopy(self.snapshot)
        snapshot["generated_at"] = later.isoformat()
        with self.assertRaises(ValueError):
            advance_history(self.state, snapshot, now=later)

    def test_orphan_records_rejected(self):
        state = deepcopy(self.state)
        state["runs"] = []
        with self.assertRaises(ValueError):
            validate_state(state)

if __name__ == "__main__":
    unittest.main()
