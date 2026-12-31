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

## Export-promise audit (new, Node.js 20+ or modern browser)

For a richer audit, compare event identities from an independently collected
source window with the records of an actual export. The opt-in command is separate
from the original Python command above; no change to the v1 manifest or exit codes.

```sh
node promise_audit.mjs examples/promise-export.json --source examples/promise-source.json
node --test test_promise.mjs
```

The synthetic example retains 21 calls, only 13 of 21 results: **8 known missing
result records**, exit 1. It models the counts reported in the linked Claude
Code issue; it is not a captured product transcript. [Codex #67580](https://github.com/openai/codex/issues/67580)
reports a related possible truncated export (source review and proposed mock
reproduction), and [Codex #70215](https://github.com/openai/codex/issues/70215)
requests separate completeness indicators for text, attachment metadata and
pagination. The new audit does not fix either upstream system.

### Format: `transcript-promise/1`

Normalize only the records you independently have permission to examine. Use
short aliases for the **same** session and bounded window, and matching stable
record identities across snapshots. Include `kind` and `id` for each row. `id`
is a stable *event* ID within its kind, not an index assigned independently to
an export; otherwise missing events can shift indexes and create false matches.
Unlike v1, calls and results each have their own event identity. This version
checks presence of records, not call-result pairing; use v1 for normalized
call/result pair consistency. Do not invent stable identities if they cannot
be established.

Source (`coverage`) and export (`promise`) are independent declarations:

```json
{
  "schema":"transcript-promise/1", "side":"source", "session":"s", "window":"w",
  "coverage":{"user_message":"complete","assistant_message":"complete","call":"complete","result":"complete","attachment":"unknown"},
  "events":[{"kind":"call","id":"c1"},{"kind":"result","id":"r1","status":"success"}]
}
```

```json
{
  "schema":"transcript-promise/1", "side":"export", "session":"s", "window":"w",
  "promise":{"user_message":"include","assistant_message":"include","call":"include","result":"include","attachment":"exclude"},
  "events":[{"kind":"call","id":"c1"},{"kind":"result","id":"r1","status":"success"}]
}
```

- Coverage `complete` means you have evidence that your **source window** was
  exhausted for that category (e.g. no continuation cursor remains and all pages
  were obtained). `partial` means known gaps; `unknown` means not established.
  Do not label incomplete pagination, missing attachment metadata or an uncertain
  extraction as complete. This is a caller declaration, not a server audit.
- Promise `include` means records of that category should be present. `exclude`
  is a deliberate omission; no missing errors are raised for it, but its presence
  in the export is flagged. `unspecified` means there was no established promise.
- For included categories, known source rows missing from the export are flagged;
  export rows not found in a partial/unknown source are reported as unverified,
  not falsely classified as extras. Duplicate source/export identities are
  reported separately. Relative order compares only common unambiguous included
  identities, not indexes. Use chronological order consistently; if the two
  extractors use different order conventions, a reorder will be reported.
- Optional result `status`: `success`, `error`, `cancelled_unknown`,
  `timeout_unknown`, `pending`, `unknown`. Only known classifications on both
  sides are compared; an unknown outcome is not evidence of failure or success.
  No retry safety or external side effect is inferred.
- Optional `digest`: `hmac-sha256:` followed by 64 lowercase hex digits, computed
  locally over identically encoded content using the same private random key.
  If used, both manifests specify the same `digest_context` alias (a label for
  the key and encoding, **not the key**). The utility checks equality only: it
  cannot establish that the supplied digests are authentic or correctly generated.
  Generate one locally, with the same key bytes and identical record encoding:

  ```sh
  # Create once; keep outside your repository and do not share the key.
  (umask 077; set -C; openssl rand 32 > "$HOME/.tca-hmac.key")
  node promise_audit.mjs --digest --key-file "$HOME/.tca-hmac.key" < record.bin
  ```

  A missing digest or different context is unverified, never reported as a verified
  payload match. A digest comparison mismatch or a changed result status is an
  anomaly; optional metadata coverage is reported separately from record coverage.
- Nothing in the report discloses aliases, filenames, digest values, or payloads.
  No raw transcript fields are accepted. Both files are limited to 16 MiB. A match
  does not certify server history completeness, authentication, or the absence of
  omissions shared by both snapshots. A source with no comparable selected events
  cannot produce a positive coverage verdict.

Exit codes: **0** matches supplied source window and declared promise, **1** known
anomalies or differences, **2** unreadable/invalid or unmatched session/window,
**3** coverage unverified (such as incomplete included source, unspecified promise,
or no comparable evidence) with no known discrepancy. When both a known difference
and uncertainty exist, exit 1 and category coverage flags retain the uncertainty.

There is no provider-specific adapter: no verified native schema for the reported
exports was available. The CLI never reads hidden session folders or attempts to
extract history on its own.

### Browser demo / Hugging Face Space package

`space/` contains a dependency-free static demo using the same audit core as the
Node CLI. With a local server, open the printed URL in a browser:

```sh
python3 -m http.server 8000 --directory space
```

The static package is also suitable for a free Hugging Face Static Space. Its
README includes the metadata, `index.html` loads only local files, and CSP prohibits
outbound connections. No API call or model is involved. The examples are synthetic;
do not paste actual conversation content, credentials or keys into the page.
Try the deployed, free [Hugging Face Space](https://huggingface.co/spaces/itsdways/transcript-coverage-audit) with synthetic examples. It was verified in Chrome with eight missing results and an exact matching window.
