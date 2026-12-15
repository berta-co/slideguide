import { defineTransition } from "../config.ts";

/** Switches at once. Lets a guide turn off the transition its config sets by default. */
export const none = defineTransition({ name: "none" });
