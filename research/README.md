# Research

Standalone harnesses used while developing the extension. Not part of `npm test`, and not loaded by the extension.

- `experiments/` — end-to-end runs that compare pipeline variants; outputs under `results/` (ignored).
- `probes/` — focused live checks of an integration, endpoint, or behavior.
- `evals/` — comparisons that produce a written verdict/report.
- `verifications/` — standalone checks that a specific fix or behavior holds.
- `fixtures/` — shared input data.

Run from the repo root. Live probes/experiments need a model server at `http://127.0.0.1:8000`; evals/verifications may be hermetic. See each script's header for usage. npm shortcuts: `npm run experiment`, `npm run eval:transcript-index`.
