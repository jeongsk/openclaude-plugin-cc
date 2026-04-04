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
