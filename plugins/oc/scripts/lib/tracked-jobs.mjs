// plugins/oc/scripts/lib/tracked-jobs.mjs
import fs from "node:fs";
import { generateJobId, upsertJob, writeJobFile, resolveJobLogFile, ensureStateDir } from "./state.mjs";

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
  ensureStateDir(cwd);  // ensure jobs dir exists before resolving log file path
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
