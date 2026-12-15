import { z } from "zod";
import { defineConfig, defineTransition } from "../src/config.ts"; // in your own project: from "slideguide/config"

/**
 * Your own transitions. Use one in guide.yml with `transition: <name>`, or `transition: { type: <name>, <param>: ... }`
 * when it has params. The slideshow gives you the slide that is leaving (`from`) and the one arriving (`to`), stacked, and
 * keeps `from` visible until every animation you return has finished. Run `bun src/cli.ts schema example/guide.yml` to add
 * your names and params to the editor schema.
 */

/** Turns the slide over like a card: `transition: flip`, or `transition: { type: flip, axis: x }` to turn it top over bottom. */
const flip = defineTransition({
  name: "flip",
  params: z.object({ axis: z.enum(["x", "y"]).default("y") }),
  // 3D needs a perspective on the parent of the turning slides, and each face must vanish when it turns away.
  css: `
    .sg[data-transition="flip"] .sg-track { perspective: 1200px; }
    .sg[data-transition="flip"] .sg-slide { backface-visibility: hidden; }
  `,
  animate({ from, to, direction, duration, params }) {
    const rotate = params.axis === "x" ? "rotateX" : "rotateY";
    // fill keeps the last frame until the player cleans up, so the old slide never shows flat for a moment.
    const timing = { duration, easing: "ease-in-out", fill: "forwards" } as const;
    return [
      from.animate([{ transform: `${rotate}(0deg)` }, { transform: `${rotate}(${-180 * direction}deg)` }], timing),
      to.animate([{ transform: `${rotate}(${180 * direction}deg)` }, { transform: `${rotate}(0deg)` }], timing),
    ];
  },
});

export default defineConfig({
  transitions: [flip],
});
