---
description: Cancel an active background OpenClaude job
argument-hint: '[task-id]'
disable-model-invocation: true
allowed-tools: Bash(node:*)
---

Cancel a running OpenClaude job.

Raw slash-command arguments:
`$ARGUMENTS`

Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" cancel $ARGUMENTS
```

Return the output verbatim.
