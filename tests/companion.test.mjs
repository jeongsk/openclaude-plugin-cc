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
