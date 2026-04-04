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
