---
description: Check OpenClaude installation and configure the plugin
argument-hint: '[--enable-review-gate|--disable-review-gate]'
disable-model-invocation: true
allowed-tools: Bash(node:*), Bash(which:*), Bash(npm:*), AskUserQuestion
---

Check if OpenClaude is installed and properly configured.

Raw slash-command arguments:
`$ARGUMENTS`

Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" setup $ARGUMENTS
```

Return the output verbatim.

If OpenClaude is not installed, ask the user if they want to install it with:
```bash
npm install -g @gitlawb/openclaude
```

If OpenClaude is installed but no provider is configured, tell the user to run `!openclaude` and use `/provider` to set up a provider profile.
