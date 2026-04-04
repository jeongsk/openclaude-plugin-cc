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
