import type { Step } from "./config.ts";

/** Used when a step does not set its own `duration`. */
export const DEFAULT_STEP_DURATION = 800;

export type PlannedStep = { step: Step<any>; params: unknown; at: number; duration: number };

/**
 * Turns a slide's `steps:` into a timeline: in the order listed, each starting when the previous one ends.
 * The result holds absolute times (ms from when the slide is revealed), so nothing downstream has to assume the order.
 * `instant` puts every step at 0 with no duration, for readers who prefer reduced motion.
 * A name that is not registered is reported and skipped (the guide is validated before this, so it only happens with a stale config).
 */
export function planSteps(steps: Record<string, unknown>[] | undefined, registry: Step<any>[] = [], instant = false): PlannedStep[] {
  const plan: PlannedStep[] = [];
  let cursor = 0;
  for (const entry of steps ?? []) {
    const [name, params] = Object.entries(entry)[0] ?? [];
    const step = registry.find((s) => s.name === name);
    if (!step) {
      console.error(`slideguide: unknown step "${name}"`);
      continue;
    }
    const own = typeof step.duration === "function" ? step.duration(params) : step.duration;
    const duration = instant ? 0 : (own ?? DEFAULT_STEP_DURATION);
    plan.push({ step, params, at: instant ? 0 : cursor, duration });
    cursor += duration;
  }
  return plan;
}
