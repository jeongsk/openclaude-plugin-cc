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
