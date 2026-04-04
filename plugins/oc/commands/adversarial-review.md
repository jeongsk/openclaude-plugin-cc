---
description: Run a steerable adversarial review that challenges the implementation
argument-hint: '[--wait|--background] [--base <ref>] [--provider <provider>] [--model <model>] [focus text]'
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node:*), Bash(git:*), AskUserQuestion
---

Run an adversarial OpenClaude review that questions design decisions and implementation choices.

Raw slash-command arguments:
`$ARGUMENTS`

Same execution mode rules as `/oc:review`. This command supports extra focus text after flags.

Foreground:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" adversarial-review $ARGUMENTS
```

Background:
```typescript
Bash({
  command: `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" adversarial-review $ARGUMENTS`,
  description: "OpenClaude adversarial review",
  run_in_background: true
})
```

Return stdout verbatim. Do not fix issues. This command is read-only.
