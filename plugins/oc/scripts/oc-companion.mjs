// plugins/oc/scripts/oc-companion.mjs
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "./lib/args.mjs";
import { checkSetup, runReview, runTask, parseReviewOutput, buildProviderEnv } from "./lib/openclaude.mjs";
import { gitDiffFull, gitChangedFiles, gitRoot } from "./lib/git.mjs";
import { ensureStateDir, getConfig, setConfig, listJobs } from "./lib/state.mjs";
import { startJob, completeJob, cancelJob, appendJobLog } from "./lib/tracked-jobs.mjs";
import {
  buildStatusSnapshot,
  resolveResultJob,
  resolveCancelableJob,
  readStoredJob,
  enrichJob,
  sortJobsNewestFirst
} from "./lib/job-control.mjs";
import { renderReviewResult, renderStatusSnapshot, renderJobResult } from "./lib/render.mjs";

const PLUGIN_ROOT = path.resolve(
  process.env.CLAUDE_PLUGIN_ROOT ?? path.join(import.meta.dirname, "..")
);

function getCwd() {
  return gitRoot(process.cwd()) ?? process.cwd();
}

function readPromptFile(name) {
  const promptPath = path.join(PLUGIN_ROOT, "prompts", `${name}.md`);
  if (fs.existsSync(promptPath)) {
    return fs.readFileSync(promptPath, "utf8");
  }
  return null;
}

function readSchemaFile(name) {
  const schemaPath = path.join(PLUGIN_ROOT, "schemas", `${name}.schema.json`);
  if (fs.existsSync(schemaPath)) {
    return fs.readFileSync(schemaPath, "utf8");
  }
  return null;
}

function buildReviewPrompt(diff, changedFiles, options = {}) {
  const schema = readSchemaFile("review-output");
  const parts = [];
  parts.push("You are a code reviewer. Analyze the following diff and provide your review.");
  parts.push("");
  parts.push("Changed files: " + changedFiles.join(", "));
  parts.push("");

  if (options.adversarial) {
    const adversarialPrompt = readPromptFile("adversarial-review");
    if (adversarialPrompt) {
      parts.push(adversarialPrompt);
      parts.push("");
    }
    if (options.focusText) {
      parts.push(`Focus area: ${options.focusText}`);
      parts.push("");
    }
  }

  if (schema) {
    parts.push("Respond ONLY with valid JSON matching this schema:");
    parts.push("```json");
    parts.push(schema);
    parts.push("```");
    parts.push("");
  }

  parts.push("## Diff");
  parts.push("```");
  parts.push(diff.slice(0, 100_000)); // Limit diff size
  parts.push("```");

  return parts.join("\n");
}

// --- Subcommand handlers ---

async function handleSetup(argv) {
  const { options } = parseArgs(argv, {
    booleanOptions: ["enable-review-gate", "disable-review-gate"]
  });

  const cwd = getCwd();

  if (options["enable-review-gate"]) {
    setConfig(cwd, "stopReviewGate", true);
    process.stdout.write("Review gate enabled.\n");
    return;
  }
  if (options["disable-review-gate"]) {
    setConfig(cwd, "stopReviewGate", false);
    process.stdout.write("Review gate disabled.\n");
    return;
  }

  const setup = checkSetup(cwd);
  const config = getConfig(cwd);
  const lines = [];
  lines.push("## OpenClaude Setup");
  lines.push("");

  if (setup.available) {
    lines.push(`- [x] openclaude ${setup.version ?? "?"} installed`);
  } else {
    lines.push(`- [ ] openclaude not found: ${setup.detail}`);
    lines.push("");
    lines.push("Install with: `npm install -g @gitlawb/openclaude`");
  }

  lines.push(`- ${config.stopReviewGate ? "[x]" : "[ ]"} Review gate: ${config.stopReviewGate ? "enabled" : "disabled"}`);
  lines.push("");

  if (setup.available) {
    lines.push("Ready to use!");
  }

  process.stdout.write(lines.join("\n") + "\n");
}

async function handleReview(argv, adversarial = false) {
  const { options, positional } = parseArgs(argv, {
    booleanOptions: ["wait", "background"],
    valueOptions: ["base", "provider", "model"]
  });

  const cwd = getCwd();
  ensureStateDir(cwd);

  const diff = gitDiffFull(cwd, { base: options.base });
  const changedFiles = gitChangedFiles(cwd, { base: options.base });

  if (!diff.trim() && changedFiles.length === 0) {
    process.stdout.write("Nothing to review — no changes detected.\n");
    return;
  }

  const focusText = adversarial ? positional.join(" ") : null;
  const prompt = buildReviewPrompt(diff, changedFiles, { adversarial, focusText });
  const kind = adversarial ? "adversarial-review" : "review";

  const { jobId, logFile } = startJob(cwd, { kind, prompt: prompt.slice(0, 200) });
  appendJobLog(logFile, `Starting ${kind} with ${changedFiles.length} file(s).`);

  try {
    const result = await runReview(cwd, {
      prompt,
      provider: options.provider,
      model: options.model,
      onStderr: (data) => appendJobLog(logFile, data.trim())
    });

    const parsed = parseReviewOutput(result.stdout);
    completeJob(cwd, jobId, {
      status: result.status === 0 ? "completed" : "failed",
      result: parsed.parsed ?? { rawOutput: result.stdout, stderr: result.stderr }
    });

    if (parsed.parsed) {
      process.stdout.write(renderReviewResult(parsed.parsed) + "\n");
    } else {
      appendJobLog(logFile, `Parse error: ${parsed.parseError}`);
      process.stdout.write(result.stdout + "\n");
    }
  } catch (error) {
    completeJob(cwd, jobId, { status: "failed", result: { error: error.message } });
    process.stderr.write(`Review failed: ${error.message}\n`);
    process.exit(1);
  }
}

async function handleTask(argv) {
  const { options, positional } = parseArgs(argv, {
    booleanOptions: ["wait", "background", "write", "resume-last", "resume", "fresh"],
    valueOptions: ["provider", "model", "effort"]
  });

  const cwd = getCwd();
  ensureStateDir(cwd);

  const taskPrompt = positional.join(" ");
  if (!taskPrompt) {
    process.stderr.write("A task description is required.\n");
    process.exit(1);
  }

  const { jobId, logFile } = startJob(cwd, { kind: "task", prompt: taskPrompt.slice(0, 200) });
  appendJobLog(logFile, `Starting task: ${taskPrompt.slice(0, 100)}`);

  try {
    const resumeLast = options.resume || options["resume-last"];
    const result = await runTask(cwd, {
      prompt: taskPrompt,
      provider: options.provider,
      model: options.model,
      resumeLast: Boolean(resumeLast),
      onStderr: (data) => appendJobLog(logFile, data.trim())
    });

    completeJob(cwd, jobId, {
      status: result.status === 0 ? "completed" : "failed",
      result: { output: result.stdout, stderr: result.stderr }
    });

    process.stdout.write(result.stdout + "\n");
  } catch (error) {
    completeJob(cwd, jobId, { status: "failed", result: { error: error.message } });
    process.stderr.write(`Task failed: ${error.message}\n`);
    process.exit(1);
  }
}

function handleStatus(argv) {
  const { positional } = parseArgs(argv, {});
  const cwd = getCwd();
  const reference = positional[0] ?? null;

  if (reference) {
    const jobs = sortJobsNewestFirst(listJobs(cwd));
    const job = jobs.find((j) => j.id === reference || j.id.startsWith(reference));
    if (!job) {
      process.stderr.write(`No job found for "${reference}".\n`);
      process.exit(1);
    }
    const enriched = enrichJob(job);
    process.stdout.write(
      `**${enriched.id}** (${enriched.kindLabel}) — ${enriched.status} (${enriched.duration ?? enriched.elapsed ?? "?"})\n`
    );
    return;
  }

  const snapshot = buildStatusSnapshot(cwd);
  process.stdout.write(renderStatusSnapshot(snapshot) + "\n");
}

function handleResult(argv) {
  const { positional } = parseArgs(argv, {});
  const cwd = getCwd();
  const reference = positional[0] ?? null;

  try {
    const { job } = resolveResultJob(cwd, reference);
    const stored = readStoredJob(cwd, job.id);
    if (stored) {
      process.stdout.write(renderJobResult(stored) + "\n");
    } else {
      process.stdout.write("Job completed but no stored result found.\n");
    }
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

function handleCancel(argv) {
  const { positional } = parseArgs(argv, {});
  const cwd = getCwd();
  const reference = positional[0] ?? null;

  try {
    const { job } = resolveCancelableJob(cwd, reference);
    const result = cancelJob(cwd, job);
    process.stdout.write(`${result.detail}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

function handleTaskResumeCandidate(argv) {
  const { options } = parseArgs(argv, { booleanOptions: ["json"] });
  const cwd = getCwd();
  const jobs = sortJobsNewestFirst(listJobs(cwd));
  const latestTask = jobs.find((j) => j.kind === "task" && j.status === "completed");

  const result = {
    available: Boolean(latestTask),
    jobId: latestTask?.id ?? null
  };

  if (options.json) {
    process.stdout.write(JSON.stringify(result) + "\n");
  } else {
    process.stdout.write(
      result.available
        ? `Resumable task found: ${result.jobId}\n`
        : "No resumable task found.\n"
    );
  }
}

// --- Exported for testing ---

export const SUBCOMMANDS = {
  setup: handleSetup,
  review: (argv) => handleReview(argv, false),
  "adversarial-review": (argv) => handleReview(argv, true),
  task: handleTask,
  status: handleStatus,
  result: handleResult,
  cancel: handleCancel,
  "task-resume-candidate": handleTaskResumeCandidate
};

// --- CLI entry point ---

async function main() {
  const [subcommand, ...argv] = process.argv.slice(2);

  if (!subcommand || !SUBCOMMANDS[subcommand]) {
    process.stderr.write(
      `Usage: node oc-companion.mjs <${Object.keys(SUBCOMMANDS).join("|")}> [args...]\n`
    );
    process.exit(1);
  }

  await SUBCOMMANDS[subcommand](argv);
}

// Only run main when executed directly (not imported in tests)
import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}
