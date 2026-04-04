---
description: Run an OpenClaude code review against local git state
argument-hint: '[--wait|--background] [--base <ref>] [--provider <provider>] [--model <model>]'
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node:*), Bash(git:*), AskUserQuestion
---

Run an OpenClaude review through the companion script.

Raw slash-command arguments:
`$ARGUMENTS`

Core constraint:
- This command is review-only.
- Do not fix issues, apply patches, or suggest that you are about to make changes.
- Your only job is to run the review and return OpenClaude's output verbatim to the user.

Execution mode rules:
- If the raw arguments include `--wait`, run in the foreground.
- If the raw arguments include `--background`, run in a Claude background task.
- Otherwise, estimate the review size:
  - Use `git status --short --untracked-files=all` and `git diff --shortstat`.
  - For base-branch review, use `git diff --shortstat <base>...HEAD`.
  - Recommend waiting only when the review is clearly tiny (1-2 files).
  - Otherwise recommend background.
- Use `AskUserQuestion` with two options, recommended option first:
  - `Wait for results` / `Run in background`

Foreground flow:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" review $ARGUMENTS
```
Return stdout verbatim. Do not paraphrase or add commentary.

Background flow:
```typescript
Bash({
  command: `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" review $ARGUMENTS`,
  description: "OpenClaude review",
  run_in_background: true
})
```
Tell the user: "OpenClaude review started in the background. Check `/oc:status` for progress."
