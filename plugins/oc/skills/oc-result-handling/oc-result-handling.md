---
name: oc-result-handling
description: How to interpret and display OpenClaude results
---

## Result Handling

OpenClaude review results follow the JSON schema at `${CLAUDE_PLUGIN_ROOT}/schemas/review-output.schema.json`.

### Review Results

Reviews return structured JSON with:
- `summary` — Overall assessment
- `issues[]` — Each with severity (critical/warning/suggestion/praise), title, description, optional file/line/suggestion
- `stats` — Count of files reviewed and issues by severity
- `model` / `provider` — Which model performed the review

### Task Results

Tasks return free-form text output. The companion stores raw stdout in the job result file.

### Accessing Results

Use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" result [job-id]` to retrieve stored results. Without a job-id, returns the most recent completed job.
