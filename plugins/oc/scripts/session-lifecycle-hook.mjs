#!/usr/bin/env node
// plugins/oc/scripts/session-lifecycle-hook.mjs
import { ensureStateDir } from "./lib/state.mjs";
import { gitRoot } from "./lib/git.mjs";

const event = process.argv[2];
const cwd = gitRoot(process.cwd()) ?? process.cwd();

if (event === "SessionStart") {
  ensureStateDir(cwd);
}

// SessionEnd: nothing to clean up in process-based approach
// (openclaude subprocesses are tracked by PID and cleaned up on cancel)
