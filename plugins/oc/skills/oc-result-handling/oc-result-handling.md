---
name: oc-result-handling
description: How to interpret and display OpenClaude results
---

## Result Handling

OpenClaude review results follow the JSON schema at `${CLAUDE_PLUGIN_ROOT}/schemas/review-output.schema.json`.

### Review Results

Reviews return structured JSON with:
- `summary` — Overall assessment
- `issues[]` — Each with:
  - `severity`: `"critical"` | `"warning"` | `"suggestion"` | `"praise"`
  - `title`, `description` (required)
  - `file`, `line`, `suggestion` (optional)
- `stats` — Aggregate counts: `filesReviewed`, `issuesFound`, `critical`, `warnings`, `suggestions`
  - Note: `"praise"` severity items appear in `issues[]` but are not counted separately in `stats`
- `model` / `provider` — Which model performed the review

If OpenClaude wraps the JSON in a markdown code block, the companion strips it automatically before parsing. If parsing fails entirely, the raw stdout is stored as `{ rawOutput, stderr }` in the job result file.

### Task Results

Tasks return free-form text output (not JSON). Do not attempt to JSON-parse task results.

The companion stores results in two possible shapes depending on whether the subprocess exited or threw:
- **Process exited** (any exit code, including non-zero): `{ output: <stdout>, stderr: <stderr> }`
- **Process threw** (timeout or spawn error): `{ error: <message> }`

When displayed via `result`, the `output` field is rendered as-is. The `{ error }` shape has no `output` field, so it is rendered as raw JSON.

### Accessing Results

Use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" result [job-id]` to retrieve stored results.

- Without a job-id, returns the most recent **finished** job (`completed`, `failed`, or `cancelled`) scoped to the current session.
- With a job-id, searches across all sessions.
- If the referenced job is still `running` or `queued`, the command exits with an error:
  `"Job <id> is still running. Check /oc:status and try again once it finishes."`
- If no finished jobs exist yet, an error is returned — check `/oc:status` first.

Partial job-id prefix matching is supported (e.g. `result abc12` resolves `abc12...` if unambiguous).
