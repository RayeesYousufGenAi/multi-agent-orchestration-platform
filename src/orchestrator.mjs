/**
 * Multi-agent DAG orchestrator with retries and human-in-the-loop approval gates.
 */

export async function runAgentPipeline(tasks, handlers, options = {}) {
  const outputs = {};
  const trace = [];
  const maxRetries = Number(options.maxRetries ?? 1);

  for (const task of tasks) {
    for (const dep of task.dependsOn || []) {
      if (!(dep in outputs)) {
        throw new Error(`Missing dependency ${dep} for task ${task.id}`);
      }
    }
    if (task.requiresApproval && !options.approvedTasks?.includes(task.id)) {
      trace.push({ id: task.id, role: task.role, status: "awaiting_approval" });
      return { status: "paused_for_approval", outputs, trace };
    }

    const fn = handlers[task.id];
    if (typeof fn !== "function") {
      throw new Error(`No handler registered for ${task.id}`);
    }

    let attempt = 0;
    let lastError = null;
    while (attempt <= maxRetries) {
      attempt += 1;
      try {
        outputs[task.id] = await fn(outputs);
        trace.push({ id: task.id, role: task.role, status: "completed", attempts: attempt });
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (lastError) {
      trace.push({ id: task.id, role: task.role, status: "failed", error: lastError.message });
      return { status: "failed", outputs, trace };
    }
  }

  return { status: "completed", outputs, trace };
}
