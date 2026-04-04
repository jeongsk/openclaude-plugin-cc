---
description: Show running and recent OpenClaude jobs
argument-hint: '[task-id]'
disable-model-invocation: true
allowed-tools: Bash(node:*)
---

Show OpenClaude job status.

Raw slash-command arguments:
`$ARGUMENTS`

Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" status $ARGUMENTS
```

Return the output verbatim.
