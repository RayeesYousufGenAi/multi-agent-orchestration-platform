import test from "node:test";
import assert from "node:assert/strict";
import { runAgentPipeline } from "../src/orchestrator.mjs";

test("pauses at approval checkpoint and retries transient failure", async () => {
  let tries = 0;
  const tasks = [
    { id: "plan", role: "planner" },
    { id: "draft", role: "writer", dependsOn: ["plan"] },
    { id: "publish", role: "publisher", dependsOn: ["draft"], requiresApproval: true },
  ];
  const handlers = {
    plan: async () => ({ outline: ["intro", "body"] }),
    draft: async (ctx) => {
      tries += 1;
      if (tries === 1) throw new Error("Transient timeout");
      return `Draft(${ctx.plan.outline.join(",")})`;
    },
    publish: async (ctx) => `Published: ${ctx.draft}`,
  };

  const paused = await runAgentPipeline(tasks, handlers, { maxRetries: 1 });
  assert.equal(paused.status, "paused_for_approval");
  assert.equal(paused.outputs.draft, "Draft(intro,body)");

  const done = await runAgentPipeline(tasks, handlers, { maxRetries: 1, approvedTasks: ["publish"] });
  assert.equal(done.status, "completed");
  assert.equal(done.outputs.publish, "Published: Draft(intro,body)");
});
