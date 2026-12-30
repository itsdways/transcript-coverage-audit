---
title: Transcript Coverage Audit
emoji: 🧾
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
license: mit
---

# Transcript Coverage Audit

Do transcript exports actually include the records they promise? This static
browser demo uses **synthetic** examples, including 21 tool calls and 13 results
with 8 omissions. It is a local counts-only audit: pasted normalized manifests
are processed in the browser, not sent to a server. No account, model, API key,
or inference service is needed to run the audit. The hosting platform may log
ordinary page requests; the page imposes `connect-src 'none'` and has no analytics.

It cannot establish completeness of provider-side history or parse native
export formats. A match applies solely to the supplied source and selected
window. Reports omit all aliases, payloads, and digests.

CLI, schema, limitations and tests: [GitHub source](https://github.com/itsdways/transcript-coverage-audit).
