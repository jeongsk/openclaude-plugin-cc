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
