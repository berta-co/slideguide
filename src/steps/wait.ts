import { z } from "zod";
import { defineStep } from "../config.ts";

/** Pauses before the next step: `- wait: { ms: 500 }`. */
export const wait = defineStep({
  name: "wait",
  params: z.object({ ms: z.number().int().min(0).max(60000).describe("Milliseconds to wait.") }),
  duration: ({ ms }) => ms,
  render() {}, // the time is in the plan: the next step starts `ms` later
});
