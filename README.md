# Transcript Coverage Audit

Compare two local transcripts' tool-call coverage without printing their IDs,
arguments, outputs, messages or filenames. Nothing is sent to a server.

[Claude Code issue #121262](https://github.com/anthropics/claude-code/issues/121262)
reported one Projects session with 21 tool-call records in both snapshots but
only 13 of 21 results in the downloaded export. This tool illustrates how to
measure that difference, not how to extract or recover cloud history.

## Try it (Python 3.9+)
```sh
python3 coverage_audit.py examples/export.json --reference examples/reference.json
python3 -m unittest -v
```

The example has two calls, one exported result, and one missing result. Run
without `--reference` to check internal consistency only.

## Input boundary
The issue does not publish a full export schema. This utility deliberately does
**not** read native Claude exports, event API responses, JSONL or archives.
From each snapshot you already hold, map the records to this project's manifest
offline. Use the same session alias and stable per-call aliases in both files.
Each result must use the ID of its originating call, not its own event ID.
Keep repeated rows intact. Do not include any content beyond the fields below.

```json
{"schema":"transcript-coverage/1","session":"local-session-alias","events":[{"kind":"call","call_id":"alias-1"},{"kind":"result","call_id":"alias-1"}]}
```

In each manifest, missing/orphan counts use distinct IDs, duplicate counts
are extra records, and comparison counts are directional record differences.
This does not validate payloads, check event order, detect omissions shared by
both files, or establish that the reference itself is complete. A snapshot with
pending calls may legitimately show missing results. Unsupported or mismatched
manifests fail without printing their data. Input is capped at 16 MiB per file.

Exit codes: 0 consistent within the available evidence, 1 discrepancies
or anomalies, 2 invalid/unreadable or incomparable input, 3 no evidence
from a standalone empty manifest. Compare the same completed session window.
