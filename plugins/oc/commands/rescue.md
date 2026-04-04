---
description: Delegate investigation or fix to OpenClaude via the rescue subagent
argument-hint: '[--background|--wait] [--resume|--fresh] [--provider <provider>] [--model <model>] [what OpenClaude should investigate or fix]'
context: fork
allowed-tools: Bash(node:*), AskUserQuestion
---

Route this request to the `oc:oc-rescue` subagent.
The final user-visible response must be OpenClaude's output verbatim.

Raw user request:
$ARGUMENTS

Execution mode:
- `--background`: run subagent in background.
- `--wait`: run subagent in foreground.
- Default: foreground.
- `--resume`: continue prior work, add `--resume-last`.
- `--fresh`: start new thread.
- If neither: check for resumable task:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task-resume-candidate --json
```

If `available: true`, use `AskUserQuestion` with:
- `Continue current OpenClaude thread`
- `Start a new OpenClaude thread`

Route to `oc:oc-rescue` subagent. Return output verbatim.

If OpenClaude is missing, tell the user to run `/oc:setup`.
If the user did not supply a request, ask what OpenClaude should investigate or fix.
