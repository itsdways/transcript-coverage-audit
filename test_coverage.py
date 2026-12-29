import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent
def run(*args):
    return subprocess.run([sys.executable, str(ROOT / "coverage_audit.py"), *map(str,args)],
                          capture_output=True, text=True)

class CoverageTest(unittest.TestCase):
    def test_comparison(self):
        r = run(ROOT/"examples/export.json", "--reference", ROOT/"examples/reference.json")
        self.assertEqual(r.returncode, 1)
        result = json.loads(r.stdout)
        self.assertEqual(result["comparison"]["missing_result_records"], 1)
        self.assertNotIn("example-b", r.stdout)
        self.assertNotIn("synthetic-session", r.stdout)

    def test_standalone_is_not_proof(self):
        r = run(ROOT/"examples/reference.json")
        self.assertEqual(r.returncode, 0)
        self.assertIn("internally_consistent_completeness_unknown", r.stdout)

    def test_unknown_and_empty(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"input.json"
            path.write_text('{"private":"do not disclose"}')
            r = run(path)
            self.assertEqual(r.returncode, 2)
            self.assertNotIn("do not disclose", r.stderr)
            path.write_text('{"schema":"transcript-coverage/1","session":"one","events":[]}')
            self.assertEqual(run(path).returncode, 3)
            self.assertEqual(run(path, "--reference", path).returncode, 2)

    def test_orphans_duplicates_and_mismatched_session(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"input.json"
            data = {"schema":"transcript-coverage/1", "session":"other", "events":[
                {"kind":"call","call_id":"x"}, {"kind":"call","call_id":"x"},
                {"kind":"result","call_id":"wrong"}]}
            path.write_text(json.dumps(data))
            r = run(path)
            self.assertEqual(r.returncode, 1)
            export = json.loads(r.stdout)["export"]
            self.assertEqual(export["orphan_result_ids"], 1)
            self.assertEqual(export["duplicate_call_records"], 1)
            self.assertEqual(run(path, "--reference", ROOT/"examples/reference.json").returncode, 2)

if __name__ == "__main__":
    unittest.main()
