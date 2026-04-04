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
