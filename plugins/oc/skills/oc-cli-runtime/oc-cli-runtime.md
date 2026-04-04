---
name: oc-cli-runtime
description: Knowledge about how to invoke the OpenClaude CLI and manage its runtime
---

## OpenClaude CLI Runtime

OpenClaude is invoked through the companion script at `${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs`.

### Subcommands

- `review [--base <ref>] [--provider <p>] [--model <m>]` — Run code review
- `adversarial-review [--base <ref>] [--provider <p>] [--model <m>] [focus text]` — Adversarial review
- `task [--provider <p>] [--model <m>] [--write] [--resume-last] [task description]` — Run a task
- `status [job-id]` — Check job status
- `result [job-id]` — Get job result
- `cancel [job-id]` — Cancel running job
- `setup` — Check installation

### Provider Selection

Pass `--provider` and `--model` to override the default:
- `--provider openai --model gpt-4o`
- `--provider gemini --model gemini-2.0-flash`
- `--provider ollama --model qwen2.5-coder:7b`

Without flags, OpenClaude uses its configured default provider profile.

### Running Tasks

Always use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task ...` — never call `openclaude` directly. The companion manages job tracking, logging, and result storage.
