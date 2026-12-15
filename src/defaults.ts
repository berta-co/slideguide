import { defineConfig } from "./config.ts";
import { arrow, click, ellipse, highlight, pan, path, rectangle, type, underline, wait, zoom } from "./steps/index.ts";
import { fade, none, slide } from "./transitions/index.ts";

/**
 * The config used for a guide whose folder has no slideguide.config.*. Nothing is built into the player: these are
 * ordinary transitions. A config of your own replaces this one; to keep these, merge it in:
 *   defineConfig(defaultConfig, { transitions: [myTransition] })
 */
export const defaultConfig = defineConfig({
  transitions: [fade, slide, none],
  steps: [zoom, pan, ellipse, rectangle, highlight, underline, arrow, path, type, click, wait],
  /** Used by a guide that has no `transition` of its own. */
  defaultTransition: "fade",
});

export default defaultConfig;
