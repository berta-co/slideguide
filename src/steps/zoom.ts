import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { moveCamera, viewAt, zoomToFit } from "./camera.ts";

/** Zooms in on a box: `- zoom: { box: [x, y, width, height] }`. Without a box it zooms back out to the whole image. Marks drawn on the image move with it. */
export const zoom = defineStep({
  name: "zoom",
  params: z.object({ box: box.optional().describe("What to zoom in on. Leave it out to zoom back out.") }),
  duration: 900,
  render(ctx) {
    const b = ctx.params.box;
    return moveCamera(ctx, b ? viewAt(ctx, b[0] + b[2] / 2, b[1] + b[3] / 2, zoomToFit(ctx, b[2], b[3])) : viewAt(ctx, 0.5, 0, 1));
  },
});
