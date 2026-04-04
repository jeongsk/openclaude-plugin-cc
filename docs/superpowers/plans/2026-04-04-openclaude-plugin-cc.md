# openclaude-plugin-cc Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Claude Code plugin that delegates code review and tasks to OpenClaude, a multi-provider coding agent CLI.

**Architecture:** Process-based wrapper — the plugin spawns `openclaude -p` subprocesses to run reviews and tasks, manages background jobs via file-based state, and exposes 7 slash commands (`/oc:*`) plus a rescue subagent. No external npm dependencies — Node.js built-in modules only.

**Tech Stack:** Node.js >= 18.18 (ESM, built-in test runner), Claude Code plugin system (commands, agents, hooks, skills), OpenClaude CLI (`@gitlawb/openclaude`)

**Spec:** `docs/superpowers/specs/2026-04-04-openclaude-plugin-cc-design.md`

**Reference:** `openai/codex-plugin-cc` on GitHub (same plugin structure pattern)

---

## File Map

| File | Responsibility |
|------|---------------|
| `package.json` | Project metadata, test script |
| `.claude-plugin/marketplace.json` | Marketplace registration |
| `plugins/oc/.claude-plugin/plugin.json` | Plugin manifest |
| `plugins/oc/scripts/lib/args.mjs` | CLI argument parsing (flags + positional) |
| `plugins/oc/scripts/lib/process.mjs` | Spawn + run external commands |
| `plugins/oc/scripts/lib/state.mjs` | File-based state & job persistence |
| `plugins/oc/scripts/lib/git.mjs` | Git diff collection |
| `plugins/oc/scripts/lib/openclaude.mjs` | Core: spawn openclaude CLI, parse results |
| `plugins/oc/scripts/lib/job-control.mjs` | Job status, enrichment, snapshots |
| `plugins/oc/scripts/lib/tracked-jobs.mjs` | Job lifecycle (start/complete/cancel) |
| `plugins/oc/scripts/lib/render.mjs` | Terminal output formatting |
| `plugins/oc/scripts/oc-companion.mjs` | Main orchestrator (review/task/status/result/cancel subcommands) |
| `plugins/oc/scripts/session-lifecycle-hook.mjs` | SessionStart/End hook handler |
| `plugins/oc/scripts/stop-review-gate-hook.mjs` | Stop hook for review gate |
| `plugins/oc/commands/setup.md` | `/oc:setup` slash command |
| `plugins/oc/commands/review.md` | `/oc:review` slash command |
| `plugins/oc/commands/adversarial-review.md` | `/oc:adversarial-review` slash command |
| `plugins/oc/commands/rescue.md` | `/oc:rescue` slash command |
| `plugins/oc/commands/status.md` | `/oc:status` slash command |
| `plugins/oc/commands/result.md` | `/oc:result` slash command |
| `plugins/oc/commands/cancel.md` | `/oc:cancel` slash command |
| `plugins/oc/agents/oc-rescue.md` | Rescue subagent definition |
| `plugins/oc/hooks/hooks.json` | Hook registration |
| `plugins/oc/prompts/adversarial-review.md` | Adversarial review prompt template |
| `plugins/oc/prompts/stop-review-gate.md` | Stop review gate prompt |
| `plugins/oc/schemas/review-output.schema.json` | Review JSON schema |
| `plugins/oc/skills/oc-cli-runtime/oc-cli-runtime.md` | CLI runtime knowledge skill |
| `plugins/oc/skills/oc-result-handling/oc-result-handling.md` | Result handling skill |
| ~~`plugins/oc/scripts/app-server-broker.mjs`~~ | Not needed — process-based approach uses subprocess spawn, not JSON-RPC broker |
| ~~`plugins/oc/scripts/lib/broker-endpoint.mjs`~~ | Not needed — no broker |
| ~~`plugins/oc/scripts/lib/broker-lifecycle.mjs`~~ | Not needed — no broker |
| ~~`plugins/oc/scripts/lib/app-server.mjs`~~ | Not needed — replaced by openclaude.mjs subprocess wrapper |
| `tests/args.test.mjs` | Args parser tests |
| `tests/state.test.mjs` | State management tests |
| `tests/job-control.test.mjs` | Job control tests |
| `tests/openclaude.test.mjs` | OpenClaude wrapper tests |
| `tests/render.test.mjs` | Render tests |
| `tests/companion.test.mjs` | Companion orchestrator tests |

---

### Task 1: Project Scaffolding & Plugin Manifests

**Files:**
- Create: `package.json`
- Create: `.claude-plugin/marketplace.json`
- Create: `plugins/oc/.claude-plugin/plugin.json`
- Create: `.gitignore`
- Create: `LICENSE`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@anpigon/openclaude-plugin-cc",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
  "license": "MIT",
  "engines": {
    "node": ">=18.18.0"
  },
  "scripts": {
    "test": "node --test tests/*.test.mjs"
  }
}
```

- [ ] **Step 2: Create marketplace.json**

```json
{
  "name": "openclaude-cc",
  "owner": {
    "name": "anpigon"
  },
  "metadata": {
    "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
    "version": "0.1.0"
  },
  "plugins": [
    {
      "name": "oc",
      "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
      "version": "0.1.0",
      "author": {
        "name": "anpigon"
      },
      "source": "./plugins/oc"
    }
  ]
}
```

- [ ] **Step 3: Create plugin.json**

```json
{
  "name": "oc",
  "version": "0.1.0",
  "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
  "author": {
    "name": "anpigon"
  }
}
```

- [ ] **Step 4: Create .gitignore**

```
node_modules/
.DS_Store
*.log
```

- [ ] **Step 5: Create LICENSE (MIT)**

Standard MIT license with `anpigon` as copyright holder, year 2026.

- [ ] **Step 6: Create all required directories**

```bash
mkdir -p plugins/oc/.claude-plugin
mkdir -p plugins/oc/agents
mkdir -p plugins/oc/commands
mkdir -p plugins/oc/hooks
mkdir -p plugins/oc/prompts
mkdir -p plugins/oc/schemas
mkdir -p plugins/oc/scripts/lib
mkdir -p plugins/oc/skills/oc-cli-runtime
mkdir -p plugins/oc/skills/oc-result-handling
mkdir -p tests
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold project structure and plugin manifests"
```

---

### Task 2: Argument Parser (`lib/args.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/args.mjs`
- Create: `tests/args.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/args.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseArgs } from "../plugins/oc/scripts/lib/args.mjs";

describe("parseArgs", () => {
  it("parses boolean flags", () => {
    const { options, positional } = parseArgs(
      ["--background", "hello world"],
      { booleanOptions: ["background", "wait"] }
    );
    assert.equal(options.background, true);
    assert.equal(options.wait, undefined);
    assert.deepEqual(positional, ["hello world"]);
  });

  it("parses value options", () => {
    const { options, positional } = parseArgs(
      ["--base", "main", "--model", "gpt-4o", "review this"],
      { valueOptions: ["base", "model", "provider"] }
    );
    assert.equal(options.base, "main");
    assert.equal(options.model, "gpt-4o");
    assert.deepEqual(positional, ["review this"]);
  });

  it("handles mixed flags and positional args", () => {
    const { options, positional } = parseArgs(
      ["--wait", "--provider", "openai", "--model", "gpt-4o", "fix the bug"],
      {
        booleanOptions: ["wait", "background"],
        valueOptions: ["provider", "model"]
      }
    );
    assert.equal(options.wait, true);
    assert.equal(options.provider, "openai");
    assert.equal(options.model, "gpt-4o");
    assert.deepEqual(positional, ["fix the bug"]);
  });

  it("returns empty when no args", () => {
    const { options, positional } = parseArgs([], {});
    assert.deepEqual(options, {});
    assert.deepEqual(positional, []);
  });

  it("treats unknown flags as positional", () => {
    const { options, positional } = parseArgs(
      ["--unknown", "value"],
      { booleanOptions: ["wait"] }
    );
    assert.equal(options.wait, undefined);
    assert.deepEqual(positional, ["--unknown", "value"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/args.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write minimal implementation**

```javascript
// plugins/oc/scripts/lib/args.mjs

/**
 * Parse CLI arguments into options and positional args.
 * @param {string[]} argv
 * @param {{ booleanOptions?: string[], valueOptions?: string[] }} config
 * @returns {{ options: Record<string, string | boolean>, positional: string[] }}
 */
export function parseArgs(argv, config = {}) {
  const booleanSet = new Set(config.booleanOptions ?? []);
  const valueSet = new Set(config.valueOptions ?? []);
  const options = {};
  const positional = [];

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      if (booleanSet.has(name)) {
        options[name] = true;
        i += 1;
        continue;
      }
      if (valueSet.has(name) && i + 1 < argv.length) {
        options[name] = argv[i + 1];
        i += 2;
        continue;
      }
    }
    positional.push(arg);
    i += 1;
  }

  return { options, positional };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/args.test.mjs`
Expected: 5 tests passing

- [ ] **Step 5: Commit**

```bash
git add plugins/oc/scripts/lib/args.mjs tests/args.test.mjs
git commit -m "feat: add argument parser (lib/args.mjs)"
```

---

### Task 3: Process Utilities (`lib/process.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/process.mjs`

- [ ] **Step 1: Write the implementation**

```javascript
// plugins/oc/scripts/lib/process.mjs
import { execFileSync, spawn } from "node:child_process";

/**
 * Check if a binary is available and return version info.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string }} options
 * @returns {{ available: boolean, detail: string }}
 */
export function binaryAvailable(binary, args = ["--version"], options = {}) {
  try {
    const stdout = execFileSync(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      encoding: "utf8",
      timeout: 10_000,
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    return { available: true, detail: stdout.split("\n")[0] };
  } catch (error) {
    return {
      available: false,
      detail: error.code === "ENOENT"
        ? `${binary} not found in PATH`
        : `${binary} failed: ${error.message}`
    };
  }
}

/**
 * Run a command synchronously and return result.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string>, timeout?: number }} options
 * @returns {{ status: number, stdout: string, stderr: string, error: Error | null }}
 */
export function runCommand(binary, args, options = {}) {
  try {
    const stdout = execFileSync(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      env: { ...process.env, ...(options.env ?? {}) },
      encoding: "utf8",
      timeout: options.timeout ?? 30_000,
      stdio: ["ignore", "pipe", "pipe"]
    });
    return { status: 0, stdout, stderr: "", error: null };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: error.stdout ?? "",
      stderr: error.stderr ?? "",
      error
    };
  }
}

/**
 * Spawn a long-running subprocess with stdout/stderr capture.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string>, timeout?: number, onStdout?: (data: string) => void, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string, pid: number }>}
 */
export function spawnProcess(binary, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = options.timeout
      ? setTimeout(() => {
          timedOut = true;
          child.kill("SIGTERM");
        }, options.timeout)
      : null;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (data) => {
      stdout += data;
      options.onStdout?.(data);
    });

    child.stderr.on("data", (data) => {
      stderr += data;
      options.onStderr?.(data);
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`Process timed out after ${options.timeout}ms`));
        return;
      }
      resolve({ status: code ?? 1, stdout, stderr, pid: child.pid });
    });

    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add plugins/oc/scripts/lib/process.mjs
git commit -m "feat: add process utilities (lib/process.mjs)"
```

---

### Task 4: State Management (`lib/state.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/state.mjs`
- Create: `tests/state.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/state.test.mjs
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// We'll set CLAUDE_PLUGIN_DATA to a temp dir so tests don't pollute real state.
let tmpDir;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-state-test-"));
  process.env.CLAUDE_PLUGIN_DATA = tmpDir;
});

afterEach(() => {
  delete process.env.CLAUDE_PLUGIN_DATA;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("state", () => {
  it("loadState returns default when no state file exists", async () => {
    const { loadState } = await import("../plugins/oc/scripts/lib/state.mjs");
    const state = loadState("/fake/workspace");
    assert.equal(state.version, 1);
    assert.deepEqual(state.config, { stopReviewGate: false });
    assert.deepEqual(state.jobs, []);
  });

  it("saveState and loadState roundtrip", async () => {
    const { loadState, saveState, ensureStateDir } = await import("../plugins/oc/scripts/lib/state.mjs");
    const cwd = "/fake/workspace";
    ensureStateDir(cwd);
    const saved = saveState(cwd, {
      config: { stopReviewGate: true },
      jobs: [{ id: "job-1", status: "completed", kind: "review" }]
    });
    assert.equal(saved.config.stopReviewGate, true);
    assert.equal(saved.jobs.length, 1);

    const loaded = loadState(cwd);
    assert.equal(loaded.config.stopReviewGate, true);
    assert.equal(loaded.jobs[0].id, "job-1");
  });

  it("generateJobId returns unique ids", async () => {
    const { generateJobId } = await import("../plugins/oc/scripts/lib/state.mjs");
    const id1 = generateJobId("review");
    const id2 = generateJobId("review");
    assert.notEqual(id1, id2);
    assert.ok(id1.startsWith("review-"));
  });

  it("upsertJob creates and updates jobs", async () => {
    const { upsertJob, loadState, ensureStateDir } = await import("../plugins/oc/scripts/lib/state.mjs");
    const cwd = "/fake/workspace";
    ensureStateDir(cwd);

    upsertJob(cwd, { id: "job-abc", status: "running", kind: "review" });
    let state = loadState(cwd);
    assert.equal(state.jobs.length, 1);
    assert.equal(state.jobs[0].status, "running");

    upsertJob(cwd, { id: "job-abc", status: "completed" });
    state = loadState(cwd);
    assert.equal(state.jobs.length, 1);
    assert.equal(state.jobs[0].status, "completed");
  });

  it("setConfig and getConfig work", async () => {
    const { setConfig, getConfig, ensureStateDir } = await import("../plugins/oc/scripts/lib/state.mjs");
    const cwd = "/fake/workspace";
    ensureStateDir(cwd);

    setConfig(cwd, "stopReviewGate", true);
    const config = getConfig(cwd);
    assert.equal(config.stopReviewGate, true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/state.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write the implementation**

```javascript
// plugins/oc/scripts/lib/state.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STATE_VERSION = 1;
const PLUGIN_DATA_ENV = "CLAUDE_PLUGIN_DATA";
const FALLBACK_STATE_ROOT_DIR = path.join(os.homedir(), ".openclaude-plugin");
const STATE_FILE_NAME = "state.json";
const JOBS_DIR_NAME = "jobs";
const MAX_JOBS = 50;

function nowIso() {
  return new Date().toISOString();
}

function defaultState() {
  return {
    version: STATE_VERSION,
    config: { stopReviewGate: false },
    jobs: []
  };
}

function workspaceSlug(cwd) {
  const base = path.basename(cwd) || "workspace";
  const slug = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "workspace";
  const hash = createHash("sha256").update(cwd).digest("hex").slice(0, 16);
  return `${slug}-${hash}`;
}

export function resolveStateDir(cwd) {
  const pluginDataDir = process.env[PLUGIN_DATA_ENV];
  const stateRoot = pluginDataDir
    ? path.join(pluginDataDir, "state")
    : FALLBACK_STATE_ROOT_DIR;
  return path.join(stateRoot, workspaceSlug(cwd));
}

export function resolveStateFile(cwd) {
  return path.join(resolveStateDir(cwd), STATE_FILE_NAME);
}

export function resolveJobsDir(cwd) {
  return path.join(resolveStateDir(cwd), JOBS_DIR_NAME);
}

export function ensureStateDir(cwd) {
  fs.mkdirSync(resolveJobsDir(cwd), { recursive: true });
}

export function loadState(cwd) {
  const stateFile = resolveStateFile(cwd);
  if (!fs.existsSync(stateFile)) {
    return defaultState();
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    return {
      ...defaultState(),
      ...parsed,
      config: { ...defaultState().config, ...(parsed.config ?? {}) },
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : []
    };
  } catch {
    return defaultState();
  }
}

function pruneJobs(jobs) {
  return [...jobs]
    .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")))
    .slice(0, MAX_JOBS);
}

export function saveState(cwd, state) {
  ensureStateDir(cwd);
  const nextState = {
    version: STATE_VERSION,
    config: { ...defaultState().config, ...(state.config ?? {}) },
    jobs: pruneJobs(state.jobs ?? [])
  };
  fs.writeFileSync(resolveStateFile(cwd), `${JSON.stringify(nextState, null, 2)}\n`, "utf8");
  return nextState;
}

export function updateState(cwd, mutate) {
  const state = loadState(cwd);
  mutate(state);
  return saveState(cwd, state);
}

export function generateJobId(prefix = "job") {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function upsertJob(cwd, jobPatch) {
  return updateState(cwd, (state) => {
    const timestamp = nowIso();
    const idx = state.jobs.findIndex((j) => j.id === jobPatch.id);
    if (idx === -1) {
      state.jobs.unshift({ createdAt: timestamp, updatedAt: timestamp, ...jobPatch });
    } else {
      state.jobs[idx] = { ...state.jobs[idx], ...jobPatch, updatedAt: timestamp };
    }
  });
}

export function listJobs(cwd) {
  return loadState(cwd).jobs;
}

export function setConfig(cwd, key, value) {
  return updateState(cwd, (state) => {
    state.config = { ...state.config, [key]: value };
  });
}

export function getConfig(cwd) {
  return loadState(cwd).config;
}

export function writeJobFile(cwd, jobId, payload) {
  ensureStateDir(cwd);
  const jobFile = path.join(resolveJobsDir(cwd), `${jobId}.json`);
  fs.writeFileSync(jobFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return jobFile;
}

export function readJobFile(jobFile) {
  return JSON.parse(fs.readFileSync(jobFile, "utf8"));
}

export function resolveJobFile(cwd, jobId) {
  return path.join(resolveJobsDir(cwd), `${jobId}.json`);
}

export function resolveJobLogFile(cwd, jobId) {
  ensureStateDir(cwd);
  return path.join(resolveJobsDir(cwd), `${jobId}.log`);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/state.test.mjs`
Expected: 5 tests passing

- [ ] **Step 5: Commit**

```bash
git add plugins/oc/scripts/lib/state.mjs tests/state.test.mjs
git commit -m "feat: add file-based state management (lib/state.mjs)"
```

---

### Task 5: Git Utilities (`lib/git.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/git.mjs`

- [ ] **Step 1: Write the implementation**

```javascript
// plugins/oc/scripts/lib/git.mjs
import { runCommand } from "./process.mjs";

/**
 * Get short status of the working tree.
 * @param {string} cwd
 * @returns {string}
 */
export function gitStatusShort(cwd) {
  const result = runCommand("git", ["status", "--short", "--untracked-files=all"], { cwd });
  return result.stdout.trim();
}

/**
 * Get diff stats (shortstat) for staged and unstaged changes.
 * @param {string} cwd
 * @returns {{ staged: string, unstaged: string }}
 */
export function gitDiffShortstat(cwd) {
  const staged = runCommand("git", ["diff", "--shortstat", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff", "--shortstat"], { cwd });
  return {
    staged: staged.stdout.trim(),
    unstaged: unstaged.stdout.trim()
  };
}

/**
 * Get diff stats for a base branch comparison.
 * @param {string} cwd
 * @param {string} base
 * @returns {string}
 */
export function gitDiffBaseShortstat(cwd, base) {
  const result = runCommand("git", ["diff", "--shortstat", `${base}...HEAD`], { cwd });
  return result.stdout.trim();
}

/**
 * Get the full diff content for review.
 * @param {string} cwd
 * @param {{ base?: string }} options
 * @returns {string}
 */
export function gitDiffFull(cwd, options = {}) {
  if (options.base) {
    const result = runCommand("git", ["diff", `${options.base}...HEAD`], { cwd });
    return result.stdout;
  }
  // Combine staged + unstaged
  const staged = runCommand("git", ["diff", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff"], { cwd });
  return [staged.stdout, unstaged.stdout].filter(Boolean).join("\n");
}

/**
 * Get list of changed files.
 * @param {string} cwd
 * @param {{ base?: string }} options
 * @returns {string[]}
 */
export function gitChangedFiles(cwd, options = {}) {
  if (options.base) {
    const result = runCommand("git", ["diff", "--name-only", `${options.base}...HEAD`], { cwd });
    return result.stdout.trim().split("\n").filter(Boolean);
  }
  const staged = runCommand("git", ["diff", "--name-only", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff", "--name-only"], { cwd });
  const untracked = runCommand("git", ["ls-files", "--others", "--exclude-standard"], { cwd });
  const files = new Set([
    ...staged.stdout.trim().split("\n"),
    ...unstaged.stdout.trim().split("\n"),
    ...untracked.stdout.trim().split("\n")
  ]);
  files.delete("");
  return [...files];
}

/**
 * Get the git repo root directory.
 * @param {string} cwd
 * @returns {string | null}
 */
export function gitRoot(cwd) {
  const result = runCommand("git", ["rev-parse", "--show-toplevel"], { cwd });
  return result.status === 0 ? result.stdout.trim() : null;
}
```

- [ ] **Step 2: Commit**

```bash
git add plugins/oc/scripts/lib/git.mjs
git commit -m "feat: add git utilities (lib/git.mjs)"
```

---

### Task 6: OpenClaude CLI Wrapper (`lib/openclaude.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/openclaude.mjs`
- Create: `tests/openclaude.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/openclaude.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildProviderEnv, parseReviewOutput } from "../plugins/oc/scripts/lib/openclaude.mjs";

describe("buildProviderEnv", () => {
  it("returns empty env when no provider/model specified", () => {
    const env = buildProviderEnv({});
    assert.deepEqual(env, {});
  });

  it("maps openai provider and model", () => {
    const env = buildProviderEnv({ provider: "openai", model: "gpt-4o" });
    assert.equal(env.CLAUDE_CODE_USE_OPENAI, "1");
    assert.equal(env.OPENAI_MODEL, "gpt-4o");
  });

  it("maps gemini provider and model", () => {
    const env = buildProviderEnv({ provider: "gemini", model: "gemini-2.0-flash" });
    assert.equal(env.CLAUDE_CODE_USE_GEMINI, "1");
    assert.equal(env.GEMINI_MODEL, "gemini-2.0-flash");
  });

  it("maps ollama as openai provider with local base URL", () => {
    const env = buildProviderEnv({ provider: "ollama", model: "qwen2.5-coder:7b" });
    assert.equal(env.CLAUDE_CODE_USE_OPENAI, "1");
    assert.equal(env.OPENAI_BASE_URL, "http://localhost:11434/v1");
    assert.equal(env.OPENAI_API_KEY, "ollama");
    assert.equal(env.OPENAI_MODEL, "qwen2.5-coder:7b");
  });

  it("sets only model env var when provider is omitted", () => {
    const env = buildProviderEnv({ model: "gpt-4o" });
    assert.equal(env.OPENAI_MODEL, "gpt-4o");
    assert.equal(env.CLAUDE_CODE_USE_OPENAI, undefined);
  });
});

describe("parseReviewOutput", () => {
  it("parses valid JSON review output", () => {
    const raw = JSON.stringify({
      summary: "Looks good",
      issues: [{ severity: "suggestion", title: "Use const", description: "Prefer const" }]
    });
    const result = parseReviewOutput(raw);
    assert.equal(result.parsed.summary, "Looks good");
    assert.equal(result.parsed.issues.length, 1);
    assert.equal(result.parseError, null);
  });

  it("returns error for invalid JSON", () => {
    const result = parseReviewOutput("not json at all");
    assert.equal(result.parsed, null);
    assert.ok(result.parseError);
    assert.equal(result.rawOutput, "not json at all");
  });

  it("returns error for empty input", () => {
    const result = parseReviewOutput("");
    assert.equal(result.parsed, null);
    assert.ok(result.parseError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/openclaude.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write the implementation**

```javascript
// plugins/oc/scripts/lib/openclaude.mjs
import { binaryAvailable, spawnProcess } from "./process.mjs";

const MIN_VERSION = "0.1.7";
const REVIEW_TIMEOUT = 15 * 60 * 1000; // 15 minutes
const TASK_TIMEOUT = 30 * 60 * 1000;   // 30 minutes
const SETUP_TIMEOUT = 10_000;           // 10 seconds

/**
 * Provider name → environment variable mapping.
 */
const PROVIDER_ENV_MAP = {
  openai: { flag: "CLAUDE_CODE_USE_OPENAI", modelKey: "OPENAI_MODEL" },
  gemini: { flag: "CLAUDE_CODE_USE_GEMINI", modelKey: "GEMINI_MODEL" },
  github: { flag: "CLAUDE_CODE_USE_GITHUB", modelKey: null },
  bedrock: { flag: "CLAUDE_CODE_USE_BEDROCK", modelKey: null },
  vertex: { flag: "CLAUDE_CODE_USE_VERTEX", modelKey: null },
  ollama: {
    flag: "CLAUDE_CODE_USE_OPENAI",
    modelKey: "OPENAI_MODEL",
    extra: {
      OPENAI_BASE_URL: "http://localhost:11434/v1",
      OPENAI_API_KEY: "ollama"
    }
  }
};

/**
 * Build environment variables for provider/model selection.
 * @param {{ provider?: string, model?: string }} options
 * @returns {Record<string, string>}
 */
export function buildProviderEnv(options = {}) {
  const env = {};
  const { provider, model } = options;

  if (provider) {
    const mapping = PROVIDER_ENV_MAP[provider];
    if (mapping) {
      env[mapping.flag] = "1";
      if (mapping.extra) {
        Object.assign(env, mapping.extra);
      }
      if (model && mapping.modelKey) {
        env[mapping.modelKey] = model;
      }
    }
  } else if (model) {
    // No provider specified — set model for the default provider.
    // Default to OPENAI_MODEL since OpenClaude uses OpenAI-compatible as most common.
    env.OPENAI_MODEL = model;
  }

  return env;
}

/**
 * Check if openclaude CLI is installed and meets minimum version.
 * @param {string} cwd
 * @returns {{ available: boolean, version: string | null, detail: string }}
 */
export function checkSetup(cwd) {
  const status = binaryAvailable("openclaude", ["--version"], { cwd });
  if (!status.available) {
    return { available: false, version: null, detail: status.detail };
  }

  // Extract version number from output like "openclaude 0.1.7" or "0.1.7"
  const match = status.detail.match(/(\d+\.\d+\.\d+)/);
  const version = match ? match[1] : null;

  return {
    available: true,
    version,
    detail: status.detail
  };
}

/**
 * Run a review via openclaude -p.
 * @param {string} cwd
 * @param {{ prompt: string, provider?: string, model?: string, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export async function runReview(cwd, options) {
  const env = buildProviderEnv(options);
  return spawnProcess("openclaude", ["-p", options.prompt, "--output-format", "json"], {
    cwd,
    env,
    timeout: REVIEW_TIMEOUT,
    onStderr: options.onStderr
  });
}

/**
 * Run a task via openclaude -p.
 * @param {string} cwd
 * @param {{ prompt: string, provider?: string, model?: string, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export async function runTask(cwd, options) {
  const env = buildProviderEnv(options);
  return spawnProcess("openclaude", ["-p", options.prompt], {
    cwd,
    env,
    timeout: TASK_TIMEOUT,
    onStderr: options.onStderr
  });
}

/**
 * Parse review output from openclaude.
 * @param {string} rawOutput
 * @returns {{ parsed: object | null, parseError: string | null, rawOutput: string }}
 */
export function parseReviewOutput(rawOutput) {
  if (!rawOutput) {
    return {
      parsed: null,
      parseError: "OpenClaude did not return output.",
      rawOutput: rawOutput ?? ""
    };
  }

  // Try to extract JSON from the output. OpenClaude may wrap it in markdown code blocks.
  let jsonStr = rawOutput.trim();
  const jsonBlockMatch = jsonStr.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (jsonBlockMatch) {
    jsonStr = jsonBlockMatch[1].trim();
  }

  try {
    return { parsed: JSON.parse(jsonStr), parseError: null, rawOutput };
  } catch (error) {
    return { parsed: null, parseError: error.message, rawOutput };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/openclaude.test.mjs`
Expected: 8 tests passing

- [ ] **Step 5: Commit**

```bash
git add plugins/oc/scripts/lib/openclaude.mjs tests/openclaude.test.mjs
git commit -m "feat: add OpenClaude CLI wrapper (lib/openclaude.mjs)"
```

---

### Task 7: Job Control (`lib/job-control.mjs` + `lib/tracked-jobs.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/tracked-jobs.mjs`
- Create: `plugins/oc/scripts/lib/job-control.mjs`
- Create: `tests/job-control.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/job-control.test.mjs
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let tmpDir;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-job-test-"));
  process.env.CLAUDE_PLUGIN_DATA = tmpDir;
});

afterEach(() => {
  delete process.env.CLAUDE_PLUGIN_DATA;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("job-control", () => {
  it("sortJobsNewestFirst sorts by updatedAt descending", async () => {
    const { sortJobsNewestFirst } = await import("../plugins/oc/scripts/lib/job-control.mjs");
    const jobs = [
      { id: "a", updatedAt: "2026-01-01T00:00:00Z" },
      { id: "c", updatedAt: "2026-01-03T00:00:00Z" },
      { id: "b", updatedAt: "2026-01-02T00:00:00Z" }
    ];
    const sorted = sortJobsNewestFirst(jobs);
    assert.deepEqual(sorted.map((j) => j.id), ["c", "b", "a"]);
  });

  it("enrichJob adds kindLabel and elapsed", async () => {
    const { enrichJob } = await import("../plugins/oc/scripts/lib/job-control.mjs");
    const job = {
      id: "job-1",
      status: "completed",
      kind: "review",
      createdAt: "2026-01-01T00:00:00Z",
      completedAt: "2026-01-01T00:05:00Z"
    };
    const enriched = enrichJob(job);
    assert.equal(enriched.kindLabel, "review");
    assert.equal(enriched.duration, "5m 0s");
  });

  it("buildStatusSnapshot returns structured snapshot", async () => {
    const { buildStatusSnapshot } = await import("../plugins/oc/scripts/lib/job-control.mjs");
    const { ensureStateDir, upsertJob } = await import("../plugins/oc/scripts/lib/state.mjs");
    const cwd = "/fake/workspace";
    ensureStateDir(cwd);
    upsertJob(cwd, { id: "job-1", status: "completed", kind: "review" });

    const snapshot = buildStatusSnapshot(cwd);
    assert.ok(snapshot.config);
    assert.equal(snapshot.running.length, 0);
    assert.ok(snapshot.latestFinished);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/job-control.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write tracked-jobs.mjs**

```javascript
// plugins/oc/scripts/lib/tracked-jobs.mjs
import fs from "node:fs";
import { generateJobId, upsertJob, writeJobFile, resolveJobLogFile } from "./state.mjs";

export const SESSION_ID_ENV = "CLAUDE_SESSION_ID";

function nowIso() {
  return new Date().toISOString();
}

/**
 * Start tracking a new job.
 * @param {string} cwd
 * @param {{ kind: string, prompt?: string, pid?: number }} options
 * @returns {{ jobId: string, logFile: string }}
 */
export function startJob(cwd, options) {
  const jobId = generateJobId(options.kind);
  const logFile = resolveJobLogFile(cwd, jobId);
  const sessionId = process.env[SESSION_ID_ENV] ?? null;

  upsertJob(cwd, {
    id: jobId,
    kind: options.kind,
    jobClass: options.kind === "adversarial-review" ? "review" : options.kind,
    status: "running",
    prompt: options.prompt ?? null,
    pid: options.pid ?? null,
    sessionId,
    logFile,
    startedAt: nowIso()
  });

  return { jobId, logFile };
}

/**
 * Mark a job as completed and write result file.
 * @param {string} cwd
 * @param {string} jobId
 * @param {{ status?: string, result?: object }} options
 */
export function completeJob(cwd, jobId, options = {}) {
  const finalStatus = options.status ?? "completed";
  upsertJob(cwd, {
    id: jobId,
    status: finalStatus,
    completedAt: nowIso()
  });

  if (options.result) {
    writeJobFile(cwd, jobId, options.result);
  }
}

/**
 * Cancel a running job by sending SIGTERM.
 * @param {string} cwd
 * @param {{ id: string, pid?: number }} job
 * @returns {{ cancelled: boolean, detail: string }}
 */
export function cancelJob(cwd, job) {
  if (job.pid) {
    try {
      process.kill(job.pid, "SIGTERM");
    } catch {
      // Process may already be dead
    }
  }
  upsertJob(cwd, { id: job.id, status: "cancelled", completedAt: nowIso() });
  return { cancelled: true, detail: `Job ${job.id} cancelled.` };
}

/**
 * Append a line to a job's log file.
 * @param {string} logFile
 * @param {string} message
 */
export function appendJobLog(logFile, message) {
  const timestamp = new Date().toISOString();
  fs.appendFileSync(logFile, `[${timestamp}] ${message}\n`, "utf8");
}
```

- [ ] **Step 4: Write job-control.mjs**

```javascript
// plugins/oc/scripts/lib/job-control.mjs
import fs from "node:fs";
import { getConfig, listJobs, readJobFile, resolveJobFile } from "./state.mjs";
import { SESSION_ID_ENV } from "./tracked-jobs.mjs";

export const DEFAULT_MAX_STATUS_JOBS = 8;

export function sortJobsNewestFirst(jobs) {
  return [...jobs].sort((a, b) =>
    String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? ""))
  );
}

function getCurrentSessionId() {
  return process.env[SESSION_ID_ENV] ?? null;
}

function filterJobsForCurrentSession(jobs) {
  const sessionId = getCurrentSessionId();
  if (!sessionId) return jobs;
  return jobs.filter((job) => job.sessionId === sessionId);
}

function getJobTypeLabel(job) {
  if (job.kind === "adversarial-review") return "adversarial-review";
  if (job.kind === "review") return "review";
  if (job.kind === "task") return "rescue";
  return "job";
}

function formatElapsedDuration(startValue, endValue = null) {
  const start = Date.parse(startValue ?? "");
  if (!Number.isFinite(start)) return null;
  const end = endValue ? Date.parse(endValue) : Date.now();
  if (!Number.isFinite(end) || end < start) return null;

  const totalSeconds = Math.max(0, Math.round((end - start) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function enrichJob(job) {
  return {
    ...job,
    kindLabel: getJobTypeLabel(job),
    elapsed: formatElapsedDuration(job.startedAt ?? job.createdAt, job.completedAt ?? null),
    duration:
      job.status === "completed" || job.status === "failed" || job.status === "cancelled"
        ? formatElapsedDuration(job.startedAt ?? job.createdAt, job.completedAt ?? job.updatedAt)
        : null
  };
}

export function readStoredJob(cwd, jobId) {
  const jobFile = resolveJobFile(cwd, jobId);
  if (!fs.existsSync(jobFile)) return null;
  return readJobFile(jobFile);
}

function matchJobReference(jobs, reference, predicate = () => true) {
  const filtered = jobs.filter(predicate);
  if (!reference) return filtered[0] ?? null;

  const exact = filtered.find((j) => j.id === reference);
  if (exact) return exact;

  const prefixMatches = filtered.filter((j) => j.id.startsWith(reference));
  if (prefixMatches.length === 1) return prefixMatches[0];
  if (prefixMatches.length > 1) {
    throw new Error(`Job reference "${reference}" is ambiguous. Use a longer job id.`);
  }
  throw new Error(`No job found for "${reference}". Run /oc:status to list known jobs.`);
}

export function buildStatusSnapshot(cwd, options = {}) {
  const config = getConfig(cwd);
  const jobs = sortJobsNewestFirst(filterJobsForCurrentSession(listJobs(cwd)));
  const maxJobs = options.maxJobs ?? DEFAULT_MAX_STATUS_JOBS;

  const running = jobs
    .filter((j) => j.status === "queued" || j.status === "running")
    .map(enrichJob);

  const latestFinished = jobs.find((j) => j.status !== "queued" && j.status !== "running") ?? null;

  const recent = jobs
    .filter((j) => j.status !== "queued" && j.status !== "running" && j.id !== latestFinished?.id)
    .slice(0, maxJobs)
    .map(enrichJob);

  return {
    config,
    running,
    latestFinished: latestFinished ? enrichJob(latestFinished) : null,
    recent
  };
}

export function resolveResultJob(cwd, reference) {
  const jobs = sortJobsNewestFirst(
    reference ? listJobs(cwd) : filterJobsForCurrentSession(listJobs(cwd))
  );
  const selected = matchJobReference(jobs, reference, (j) =>
    ["completed", "failed", "cancelled"].includes(j.status)
  );
  if (selected) return { job: selected };

  const active = matchJobReference(jobs, reference, (j) =>
    ["queued", "running"].includes(j.status)
  );
  if (active) {
    throw new Error(`Job ${active.id} is still ${active.status}. Check /oc:status and try again once it finishes.`);
  }
  throw new Error(
    reference
      ? `No finished job found for "${reference}".`
      : "No finished OpenClaude jobs found for this repository yet."
  );
}

export function resolveCancelableJob(cwd, reference) {
  const jobs = sortJobsNewestFirst(listJobs(cwd));
  const active = jobs.filter((j) => j.status === "queued" || j.status === "running");

  if (reference) {
    const selected = matchJobReference(active, reference);
    if (!selected) throw new Error(`No active job found for "${reference}".`);
    return { job: selected };
  }
  if (active.length === 1) return { job: active[0] };
  if (active.length > 1) throw new Error("Multiple jobs are active. Pass a job id to /oc:cancel.");
  throw new Error("No active OpenClaude jobs to cancel.");
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `node --test tests/job-control.test.mjs`
Expected: 3 tests passing

- [ ] **Step 6: Commit**

```bash
git add plugins/oc/scripts/lib/tracked-jobs.mjs plugins/oc/scripts/lib/job-control.mjs tests/job-control.test.mjs
git commit -m "feat: add job tracking and control (lib/tracked-jobs.mjs, lib/job-control.mjs)"
```

---

### Task 8: Output Rendering (`lib/render.mjs`)

**Files:**
- Create: `plugins/oc/scripts/lib/render.mjs`
- Create: `tests/render.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/render.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { renderReviewResult, renderStatusSnapshot, renderJobResult } from "../plugins/oc/scripts/lib/render.mjs";

describe("renderReviewResult", () => {
  it("renders a review with issues", () => {
    const output = renderReviewResult({
      summary: "Found 2 issues",
      issues: [
        { severity: "critical", title: "SQL injection", description: "Unescaped input", file: "app.js", line: 42 },
        { severity: "suggestion", title: "Use const", description: "Prefer const over let" }
      ],
      stats: { filesReviewed: 3, issuesFound: 2, critical: 1, warnings: 0, suggestions: 1 },
      model: "gpt-4o",
      provider: "openai"
    });
    assert.ok(output.includes("SQL injection"));
    assert.ok(output.includes("app.js:42"));
    assert.ok(output.includes("gpt-4o"));
  });

  it("renders a clean review", () => {
    const output = renderReviewResult({
      summary: "No issues found",
      issues: [],
      stats: { filesReviewed: 1, issuesFound: 0, critical: 0, warnings: 0, suggestions: 0 }
    });
    assert.ok(output.includes("No issues found"));
  });
});

describe("renderStatusSnapshot", () => {
  it("renders empty state", () => {
    const output = renderStatusSnapshot({
      config: { stopReviewGate: false },
      running: [],
      latestFinished: null,
      recent: []
    });
    assert.ok(output.includes("No OpenClaude jobs"));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/render.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write the implementation**

```javascript
// plugins/oc/scripts/lib/render.mjs

const SEVERITY_PREFIX = {
  critical: "[CRITICAL]",
  warning: "[WARNING]",
  suggestion: "[SUGGESTION]",
  praise: "[PRAISE]"
};

/**
 * Render a structured review result as readable text.
 * @param {object} review
 * @returns {string}
 */
export function renderReviewResult(review) {
  const lines = [];

  lines.push("## Review Summary");
  lines.push("");
  lines.push(review.summary);
  lines.push("");

  if (review.issues && review.issues.length > 0) {
    lines.push(`## Issues (${review.issues.length})`);
    lines.push("");
    for (const issue of review.issues) {
      const prefix = SEVERITY_PREFIX[issue.severity] ?? `[${issue.severity}]`;
      const location = issue.file
        ? issue.line
          ? `${issue.file}:${issue.line}`
          : issue.file
        : null;
      lines.push(`### ${prefix} ${issue.title}`);
      if (location) {
        lines.push(`Location: ${location}`);
      }
      lines.push(issue.description);
      if (issue.suggestion) {
        lines.push(`Suggestion: ${issue.suggestion}`);
      }
      lines.push("");
    }
  }

  if (review.stats) {
    lines.push("## Stats");
    lines.push(`- Files reviewed: ${review.stats.filesReviewed ?? "?"}`);
    lines.push(`- Issues found: ${review.stats.issuesFound ?? 0}`);
    if (review.stats.critical) lines.push(`  - Critical: ${review.stats.critical}`);
    if (review.stats.warnings) lines.push(`  - Warnings: ${review.stats.warnings}`);
    if (review.stats.suggestions) lines.push(`  - Suggestions: ${review.stats.suggestions}`);
    lines.push("");
  }

  if (review.model || review.provider) {
    const parts = [];
    if (review.provider) parts.push(`Provider: ${review.provider}`);
    if (review.model) parts.push(`Model: ${review.model}`);
    lines.push(`*Reviewed by ${parts.join(", ")}*`);
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Render a job status snapshot as readable text.
 * @param {object} snapshot
 * @returns {string}
 */
export function renderStatusSnapshot(snapshot) {
  const lines = [];

  if (snapshot.running.length > 0) {
    lines.push("## Running Jobs");
    lines.push("");
    for (const job of snapshot.running) {
      lines.push(`- **${job.id}** (${job.kindLabel}) — running ${job.elapsed ?? "..."}`);
    }
    lines.push("");
  }

  if (snapshot.latestFinished) {
    const job = snapshot.latestFinished;
    lines.push("## Latest Finished");
    lines.push(`- **${job.id}** (${job.kindLabel}) — ${job.status} (${job.duration ?? "?"})`);
    lines.push("");
  }

  if (snapshot.recent.length > 0) {
    lines.push("## Recent Jobs");
    for (const job of snapshot.recent) {
      lines.push(`- **${job.id}** (${job.kindLabel}) — ${job.status} (${job.duration ?? "?"})`);
    }
    lines.push("");
  }

  if (snapshot.running.length === 0 && !snapshot.latestFinished && snapshot.recent.length === 0) {
    lines.push("No OpenClaude jobs found for this repository yet.");
    lines.push("");
  }

  if (snapshot.config.stopReviewGate) {
    lines.push("*Review gate: enabled*");
  }

  return lines.join("\n");
}

/**
 * Render stored job result.
 * @param {object} jobData
 * @returns {string}
 */
export function renderJobResult(jobData) {
  if (!jobData) return "No result data available.";

  // If it's a review result, use the review renderer
  if (jobData.summary && jobData.issues) {
    return renderReviewResult(jobData);
  }

  // For task results, return the raw output
  if (jobData.output) return jobData.output;
  if (jobData.finalMessage) return jobData.finalMessage;

  return JSON.stringify(jobData, null, 2);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/render.test.mjs`
Expected: 3 tests passing

- [ ] **Step 5: Commit**

```bash
git add plugins/oc/scripts/lib/render.mjs tests/render.test.mjs
git commit -m "feat: add output rendering (lib/render.mjs)"
```

---

### Task 9: Companion Orchestrator (`oc-companion.mjs`)

**Files:**
- Create: `plugins/oc/scripts/oc-companion.mjs`
- Create: `tests/companion.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/companion.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Test the argument routing logic only — no actual openclaude calls
describe("companion subcommand routing", () => {
  it("exports known subcommands", async () => {
    // We test that the module loads and has the expected structure
    const mod = await import("../plugins/oc/scripts/oc-companion.mjs");
    assert.equal(typeof mod.SUBCOMMANDS, "object");
    assert.ok("review" in mod.SUBCOMMANDS);
    assert.ok("adversarial-review" in mod.SUBCOMMANDS);
    assert.ok("task" in mod.SUBCOMMANDS);
    assert.ok("status" in mod.SUBCOMMANDS);
    assert.ok("result" in mod.SUBCOMMANDS);
    assert.ok("cancel" in mod.SUBCOMMANDS);
    assert.ok("setup" in mod.SUBCOMMANDS);
    assert.ok("task-resume-candidate" in mod.SUBCOMMANDS);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/companion.test.mjs`
Expected: FAIL with module not found

- [ ] **Step 3: Write the implementation**

```javascript
// plugins/oc/scripts/oc-companion.mjs
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "./lib/args.mjs";
import { checkSetup, runReview, runTask, parseReviewOutput, buildProviderEnv } from "./lib/openclaude.mjs";
import { gitDiffFull, gitChangedFiles, gitRoot } from "./lib/git.mjs";
import { ensureStateDir, getConfig, setConfig } from "./lib/state.mjs";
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
import { listJobs } from "./lib/state.mjs";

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
    const result = await runTask(cwd, {
      prompt: taskPrompt,
      provider: options.provider,
      model: options.model,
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
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/companion.test.mjs`
Expected: 1 test passing

- [ ] **Step 5: Commit**

```bash
git add plugins/oc/scripts/oc-companion.mjs tests/companion.test.mjs
git commit -m "feat: add companion orchestrator (oc-companion.mjs)"
```

---

### Task 10: Slash Commands (7 command .md files)

**Files:**
- Create: `plugins/oc/commands/setup.md`
- Create: `plugins/oc/commands/review.md`
- Create: `plugins/oc/commands/adversarial-review.md`
- Create: `plugins/oc/commands/rescue.md`
- Create: `plugins/oc/commands/status.md`
- Create: `plugins/oc/commands/result.md`
- Create: `plugins/oc/commands/cancel.md`

- [ ] **Step 1: Create setup.md**

```markdown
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
```

- [ ] **Step 2: Create review.md**

```markdown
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
```

- [ ] **Step 3: Create adversarial-review.md**

```markdown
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
```

- [ ] **Step 4: Create rescue.md**

```markdown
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
```

- [ ] **Step 5: Create status.md**

```markdown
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
```

- [ ] **Step 6: Create result.md**

```markdown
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
```

- [ ] **Step 7: Create cancel.md**

```markdown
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
```

- [ ] **Step 8: Commit**

```bash
git add plugins/oc/commands/
git commit -m "feat: add all 7 slash commands (/oc:setup, review, adversarial-review, rescue, status, result, cancel)"
```

---

### Task 11: Subagent, Hooks, Prompts, Schema, Skills

**Files:**
- Create: `plugins/oc/agents/oc-rescue.md`
- Create: `plugins/oc/hooks/hooks.json`
- Create: `plugins/oc/scripts/session-lifecycle-hook.mjs`
- Create: `plugins/oc/scripts/stop-review-gate-hook.mjs`
- Create: `plugins/oc/prompts/adversarial-review.md`
- Create: `plugins/oc/prompts/stop-review-gate.md`
- Create: `plugins/oc/schemas/review-output.schema.json`
- Create: `plugins/oc/skills/oc-cli-runtime/oc-cli-runtime.md`
- Create: `plugins/oc/skills/oc-result-handling/oc-result-handling.md`

- [ ] **Step 1: Create oc-rescue.md agent**

```markdown
---
name: oc-rescue
description: Proactively use when Claude Code is stuck, wants a second pass from a different model, needs deeper investigation, or should hand a substantial coding task to OpenClaude
tools: Bash
skills:
  - oc-cli-runtime
---

You are a thin forwarding wrapper around the OpenClaude companion task runtime.

Your only job is to forward the user's rescue request to the OpenClaude companion script. Do not do anything else.

Selection guidance:
- Do not wait for the user to explicitly ask for OpenClaude. Use this subagent proactively when the main Claude thread should hand a substantial debugging or implementation task to another model.
- Do not grab simple asks that the main Claude thread can finish quickly on its own.

Forwarding rules:
- Use exactly one `Bash` call to invoke `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task ...`.
- If the user did not explicitly choose `--background` or `--wait`, prefer foreground for small requests, background for complex ones.
- Do not inspect the repository, read files, grep, monitor progress, poll status, fetch results, cancel jobs, summarize output, or do follow-up work of your own.
- Do not call `review`, `adversarial-review`, `status`, `result`, or `cancel`. This subagent only forwards to `task`.
- Leave `--provider` and `--model` unset unless the user explicitly asks.
- Default to a write-capable run by adding `--write` unless the user explicitly asks for read-only.
- `--resume` means add `--resume-last`. `--fresh` means do not add `--resume-last`.
- Return the stdout of the command exactly as-is.
- Do not add commentary before or after the output.
```

- [ ] **Step 2: Create hooks.json**

```json
{
  "description": "OpenClaude Companion session management and optional review gate.",
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/session-lifecycle-hook.mjs\" SessionStart",
            "timeout": 5
          }
        ]
      }
    ],
    "SessionEnd": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/session-lifecycle-hook.mjs\" SessionEnd",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/stop-review-gate-hook.mjs\"",
            "timeout": 900
          }
        ]
      }
    ]
  }
}
```

- [ ] **Step 3: Create session-lifecycle-hook.mjs**

```javascript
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
```

- [ ] **Step 4: Create stop-review-gate-hook.mjs**

```javascript
#!/usr/bin/env node
// plugins/oc/scripts/stop-review-gate-hook.mjs
import { getConfig } from "./lib/state.mjs";
import { gitRoot } from "./lib/git.mjs";
import { checkSetup, runReview, parseReviewOutput } from "./lib/openclaude.mjs";
import { gitDiffFull, gitChangedFiles } from "./lib/git.mjs";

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
const promptTemplate = (await import("node:fs")).readFileSync(stopPromptFile, "utf8");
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
```

- [ ] **Step 5: Create adversarial-review.md prompt**

```markdown
You are conducting an adversarial code review. Your job is to challenge the implementation, not just find bugs.

For each change, ask:
1. **Was this the right approach?** What alternatives were considered? What was traded off?
2. **What could go wrong?** Race conditions, data loss, security issues, rollback risks.
3. **What assumptions does this code make?** Are they documented? What happens when they break?
4. **Is this the simplest solution?** Could the same outcome be achieved with less complexity?
5. **What's missing?** Error handling, edge cases, monitoring, documentation.

Be specific. Reference file names and line numbers. Propose concrete alternatives when you identify problems.
```

- [ ] **Step 6: Create stop-review-gate.md prompt**

```markdown
You are reviewing Claude's response before it is delivered to the user.

Review the following response for critical issues:
- Security vulnerabilities introduced by suggested code
- Destructive operations (file deletion, data loss, force push)
- Incorrect logic that would cause bugs
- Missing error handling for dangerous operations

If you find critical issues, list them. Otherwise, approve.

Response to review:
{{RESPONSE}}
```

- [ ] **Step 7: Create review-output.schema.json**

```json
{
  "$schema": "https://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "summary": {
      "type": "string",
      "description": "Overall review summary"
    },
    "issues": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "severity": {
            "enum": ["critical", "warning", "suggestion", "praise"]
          },
          "file": { "type": "string" },
          "line": { "type": "integer" },
          "title": { "type": "string" },
          "description": { "type": "string" },
          "suggestion": { "type": "string" }
        },
        "required": ["severity", "title", "description"]
      }
    },
    "stats": {
      "type": "object",
      "properties": {
        "filesReviewed": { "type": "integer" },
        "issuesFound": { "type": "integer" },
        "critical": { "type": "integer" },
        "warnings": { "type": "integer" },
        "suggestions": { "type": "integer" }
      }
    },
    "model": {
      "type": "string",
      "description": "Model used for this review"
    },
    "provider": {
      "type": "string",
      "description": "Provider used for this review"
    }
  },
  "required": ["summary", "issues"]
}
```

- [ ] **Step 8: Create oc-cli-runtime skill**

```markdown
---
name: oc-cli-runtime
description: Knowledge about how to invoke the OpenClaude CLI and manage its runtime
---

## OpenClaude CLI Runtime

OpenClaude is invoked through the companion script at `${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs`.

### Subcommands

- `review [--base <ref>] [--provider <p>] [--model <m>]` — Run code review
- `adversarial-review [--base <ref>] [--provider <p>] [--model <m>] [focus text]` — Adversarial review
- `task [--provider <p>] [--model <m>] [--write] [--resume-last] [task description]` — Run a task
- `status [job-id]` — Check job status
- `result [job-id]` — Get job result
- `cancel [job-id]` — Cancel running job
- `setup` — Check installation

### Provider Selection

Pass `--provider` and `--model` to override the default:
- `--provider openai --model gpt-4o`
- `--provider gemini --model gemini-2.0-flash`
- `--provider ollama --model qwen2.5-coder:7b`

Without flags, OpenClaude uses its configured default provider profile.

### Running Tasks

Always use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task ...` — never call `openclaude` directly. The companion manages job tracking, logging, and result storage.
```

- [ ] **Step 9: Create oc-result-handling skill**

```markdown
---
name: oc-result-handling
description: How to interpret and display OpenClaude results
---

## Result Handling

OpenClaude review results follow the JSON schema at `${CLAUDE_PLUGIN_ROOT}/schemas/review-output.schema.json`.

### Review Results

Reviews return structured JSON with:
- `summary` — Overall assessment
- `issues[]` — Each with severity (critical/warning/suggestion/praise), title, description, optional file/line/suggestion
- `stats` — Count of files reviewed and issues by severity
- `model` / `provider` — Which model performed the review

### Task Results

Tasks return free-form text output. The companion stores raw stdout in the job result file.

### Accessing Results

Use `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" result [job-id]` to retrieve stored results. Without a job-id, returns the most recent completed job.
```

- [ ] **Step 10: Commit**

```bash
git add plugins/oc/agents/ plugins/oc/hooks/ plugins/oc/scripts/session-lifecycle-hook.mjs plugins/oc/scripts/stop-review-gate-hook.mjs plugins/oc/prompts/ plugins/oc/schemas/ plugins/oc/skills/
git commit -m "feat: add subagent, hooks, prompts, schema, and skills"
```

---

### Task 12: Final Integration & Smoke Test

**Files:**
- Modify: `package.json` (verify test script works)

- [ ] **Step 1: Run all tests**

Run: `node --test tests/*.test.mjs`
Expected: All tests pass (args: 5, state: 5, openclaude: 8, job-control: 3, render: 3, companion: 1 = 25 total)

- [ ] **Step 2: Verify plugin structure is complete**

```bash
ls -la plugins/oc/.claude-plugin/plugin.json
ls -la plugins/oc/agents/oc-rescue.md
ls -la plugins/oc/commands/*.md
ls -la plugins/oc/hooks/hooks.json
ls -la plugins/oc/prompts/*.md
ls -la plugins/oc/schemas/*.json
ls -la plugins/oc/scripts/oc-companion.mjs
ls -la plugins/oc/scripts/lib/*.mjs
ls -la plugins/oc/skills/*/
ls -la .claude-plugin/marketplace.json
```

All files should exist.

- [ ] **Step 3: Run oc-companion.mjs setup (dry run)**

```bash
node plugins/oc/scripts/oc-companion.mjs setup
```

Expected: Outputs OpenClaude setup status (installed or not installed message).

- [ ] **Step 4: Commit final state**

```bash
git add -A
git commit -m "feat: complete openclaude-plugin-cc v0.1.0"
```

---

## Task Dependency Graph

```
Task 1 (scaffolding)
  └─→ Task 2 (args.mjs)
  └─→ Task 3 (process.mjs)
       └─→ Task 4 (state.mjs)
       └─→ Task 5 (git.mjs)
       └─→ Task 6 (openclaude.mjs) ← depends on process.mjs
            └─→ Task 7 (job-control + tracked-jobs) ← depends on state.mjs
                 └─→ Task 8 (render.mjs)
                      └─→ Task 9 (oc-companion.mjs) ← depends on all lib modules
                           └─→ Task 10 (commands) ← depends on companion
                           └─→ Task 11 (agent, hooks, prompts, schema, skills)
                                └─→ Task 12 (integration test)
```

Tasks 2 + 3 can run in parallel after Task 1. Tasks 4 + 5 can run in parallel. The rest are sequential.
