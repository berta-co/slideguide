import { defineConfig } from "../src/config.ts"; // in your own project: from "slideguide/config"
import { defaultConfig } from "../src/defaults.ts"; //                                   "slideguide/defaults"
import { flip } from "../src/transitions/index.ts"; //                                    "slideguide/transitions"

/**
 * The transitions this guide can use (`transition: <name>`, or `transition: { type: <name>, <param>: ... }` when it takes
 * params). A config replaces the default one, so this spreads it to keep fade, slide and none, and adds flip.
 *
 * To write your own, see src/transitions/flip.ts: a `defineTransition({ name, params?, css?, animate? })`, where `animate`
 * gets the leaving slide (`from`) and the arriving one (`to`), stacked, and returns the Web Animations it started.
 * `slideguide dev` keeps schema.json (the editor schema) in step with this file.
 */
export default defineConfig({
  ...defaultConfig,
  transitions: [...defaultConfig.transitions!, flip],
});
