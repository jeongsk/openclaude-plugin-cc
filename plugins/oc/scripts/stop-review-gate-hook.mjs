#!/usr/bin/env node
// plugins/oc/scripts/stop-review-gate-hook.mjs
import { getConfig } from "./lib/state.mjs";
import { gitRoot } from "./lib/git.mjs";
import { checkSetup, runReview, parseReviewOutput } from "./lib/openclaude.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cwd = gitRoot(process.cwd()) ?? process.cwd();
const config = getConfig(cwd);

// Only run if review gate is enabled
if (!config.stopReviewGate) {
  process.exit(0);
}

const setup = checkSetup(cwd);
if (!setup.available) {
  process.exit(0);
}

// Read the stop hook input from stdin
let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
}

if (!input.trim()) {
  process.exit(0);
}

const stopPromptFile = new URL("../prompts/stop-review-gate.md", import.meta.url);
const promptTemplate = readFileSync(fileURLToPath(stopPromptFile), "utf8");
const prompt = promptTemplate.replace("{{RESPONSE}}", input.slice(0, 50_000));

try {
  const result = await runReview(cwd, { prompt });
  const parsed = parseReviewOutput(result.stdout);

  if (parsed.parsed?.issues?.some((i) => i.severity === "critical")) {
    // Block the stop — write issues to stderr for Claude to see
    process.stderr.write(JSON.stringify(parsed.parsed.issues.filter((i) => i.severity === "critical")));
    process.exit(1);
  }
} catch {
  // On failure, allow the stop to proceed
}

process.exit(0);
