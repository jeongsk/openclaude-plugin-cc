---
description: Show the final output of a finished OpenClaude job
argument-hint: '[task-id]'
disable-model-invocation: true
allowed-tools: Bash(node:*)
---

Show the stored result of a completed OpenClaude job.

Raw slash-command arguments:
`$ARGUMENTS`

Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" result $ARGUMENTS
```

Return the output verbatim. Do not paraphrase or summarize.
