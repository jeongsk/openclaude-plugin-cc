---
name: oc-cli-runtime
description: Knowledge about how to invoke the OpenClaude CLI and manage its runtime
---

## OpenClaude CLI Runtime

OpenClaude is invoked through the companion script at `${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs`.

`${CLAUDE_PLUGIN_ROOT}` resolves to the `plugins/oc/` directory. If the environment variable is not set, the script falls back to the directory relative to its own location.

### Subcommands

- `review [--base <ref>] [--provider <p>] [--model <m>]` — Run code review
- `adversarial-review [--base <ref>] [--provider <p>] [--model <m>] [focus text]` — Adversarial review with optional focus area
- `task [--provider <p>] [--model <m>] [--resume-last] [--resume] [--write] [--effort <level>] [task description]` — Run a task
- `status [job-id]` — Check job status
- `result [job-id]` — Get result of a completed job
- `cancel [job-id]` — Cancel a running job
- `setup` — Check installation status
- `setup --enable-review-gate` — Enable the stop-time review gate for the current repo
- `setup --disable-review-gate` — Disable the stop-time review gate
- `task-resume-candidate [--json]` — Find the most recent resumable task job

### Task Flags

- `--resume-last` / `--resume` — Resume the most recent OpenClaude session instead of starting fresh
- `--write`, `--fresh`, `--wait`, `--background` — Accepted by the arg parser but not currently forwarded to openclaude (no-op)
- `--effort <level>` — Accepted by the arg parser but not forwarded to openclaude (no-op)

### Provider Selection

Pass `--provider` and `--model` to override the default:
- `--provider openai --model gpt-4o`
- `--provider gemini --model gemini-2.0-flash`
- `--provider ollama --model qwen2.5-coder:7b` — also sets `OPENAI_BASE_URL=http://localhost:11434/v1` and `OPENAI_API_KEY=ollama` automatically
- `--provider github`, `--provider bedrock`, `--provider vertex` — no model passthrough; use provider defaults

Without flags, OpenClaude uses its configured default provider profile.

### Running Tasks

Always use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task ...` — never call `openclaude` directly. The companion manages job tracking, logging, and result storage.

### Error Handling

- If the companion exits with a non-zero status, the error message is written to stderr.
- On review parse failure, raw stdout is preserved in the job result as `{ rawOutput, stderr }`.
- On task failure, the error is stored as `{ error: message }` in the job result file.
- Use `/oc:status` to inspect job state and `/oc:result [job-id]` to retrieve stored output.
