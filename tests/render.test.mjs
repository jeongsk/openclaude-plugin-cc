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
