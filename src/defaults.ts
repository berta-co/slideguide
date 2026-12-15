import { defineConfig } from "./config.ts";
import { fade, none, slide } from "./transitions/index.ts";

/**
 * The config used for a guide whose folder has no slideguide.config.*. Nothing is built into the player: these are
 * ordinary transitions. A config of your own replaces this one, so spread it to keep them:
 *   defineConfig({ ...defaultConfig, transitions: [...defaultConfig.transitions!, myTransition] })
 */
export const defaultConfig = defineConfig({
  transitions: [fade, slide, none],
  /** Used by a guide that has no `transition` of its own. */
  defaultTransition: "fade",
});

export default defaultConfig;
