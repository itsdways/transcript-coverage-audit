"""Count tool-event coverage in explicitly normalized local manifests."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys

SCHEMA = "transcript-coverage/1"
LIMIT = 16 * 1024 * 1024

def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError
        result[key] = value
    return result

def read_manifest(path):
    with Path(path).open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError
    data = json.loads(raw, object_pairs_hook=unique_object)
    if type(data) is not dict or set(data) != {"schema", "session", "events"}:
        raise ValueError
    def identifier(s):
        return type(s) is str and 0 < len(s) <= 512 and bool(s.strip())
    if data["schema"] != SCHEMA or not identifier(data["session"]):
        raise ValueError
    if type(data["events"]) is not list:
        raise ValueError
    calls, results = Counter(), Counter()
    for row in data["events"]:
        if type(row) is not dict or set(row) != {"kind", "call_id"}:
            raise ValueError
        kind, call_id = row["kind"], row["call_id"]
        if kind not in ("call", "result") or not identifier(call_id):
            raise ValueError
        (calls if kind == "call" else results)[call_id] += 1
    return data["session"], calls, results

def summarize(calls, results):
    return {
        "call_records": calls.total() if hasattr(calls, "total") else sum(calls.values()),
        "result_records": sum(results.values()),
        "missing_result_ids": len(calls.keys() - results.keys()),
        "orphan_result_ids": len(results.keys() - calls.keys()),
        "duplicate_call_records": sum(n - 1 for n in calls.values()),
        "duplicate_result_records": sum(n - 1 for n in results.values()),
    }

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export")
    parser.add_argument("--reference", help="Normalized comparison snapshot for the same session")
    args = parser.parse_args(argv)
    try:
        session, calls, results = read_manifest(args.export)
        export = summarize(calls, results)
        output = {"export": export}
        flags = any(n for key, n in export.items() if key.startswith(("missing_", "orphan_", "duplicate_")))
        if args.reference:
            ref_session, ref_calls, ref_results = read_manifest(args.reference)
            if ref_session != session or not ref_calls:
                raise ValueError
            reference = summarize(ref_calls, ref_results)
            differences = {}
            for label, observed, expected in (("call", calls, ref_calls), ("result", results, ref_results)):
                differences[f"missing_{label}_records"] = sum((expected - observed).values())
                differences[f"additional_{label}_records"] = sum((observed - expected).values())
            output.update(reference=reference, comparison=differences)
            flags |= any(differences.values()) or any(
                n for key, n in reference.items() if key.startswith(("missing_", "orphan_", "duplicate_"))
            )
        if flags:
            output["status"] = "differences_or_anomalies"
        elif args.reference:
            output["status"] = "matches_supplied_reference"
        elif calls:
            output["status"] = "internally_consistent_completeness_unknown"
        else:
            output["status"] = "no_call_records_completeness_unknown"
        print(json.dumps(output, indent=2, sort_keys=True))
        return 1 if flags else (0 if calls else 3)
    except (OSError, ValueError, RecursionError):
        print("Audit not run: unreadable or unsupported manifest, different sessions, or reference without calls.", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
