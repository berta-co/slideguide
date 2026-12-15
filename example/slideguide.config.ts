import { defineConfig } from "../src/config.ts"; // in your own project: from "slideguide/config"

/**
 * Your own transitions. Use one in guide.yml with `transition: <name>`, or `transition: { type: <name>, <param>: ... }`
 * when it has params. The slideshow gives you the slide that is leaving (`from`) and the one arriving (`to`), stacked, and
 * keeps `from` visible until every animation you return has finished. Run `bun src/cli.ts schema example/guide.yml` to add
 * your names and params to the editor schema.
 *
 * import { z } from "zod";
 * import { defineTransition } from "../src/config.ts";
 * const flip = defineTransition({
 *   name: "flip",
 *   params: z.object({ axis: z.enum(["x", "y"]).default("y") }),   // optional
 *   css: ``,                                                         // optional: .sg[data-transition="flip"] .sg-slide { ... }
 *   animate({ from, to, direction, duration, params }) {             // optional: runs on every slide change
 *     const rotate = params.axis === "x" ? "rotateX" : "rotateY";
 *     return [from.animate([...], { duration, easing: "ease" }), to.animate([...], { duration, easing: "ease" })];
 *   },
 * });
 * // ...then: transitions: [flip]
 */
export default defineConfig({
  transitions: [],
});
