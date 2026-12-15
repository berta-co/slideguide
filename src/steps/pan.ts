import { z } from "zod";
import { defineStep } from "../config.ts";
import { point } from "./params.ts";
import { currentView, moveCamera, viewAt } from "./camera.ts";

/** Moves the view to a point, keeping the zoom the last step left: `- pan: { to: [x, y] }`. It only shows something once zoomed in. */
export const pan = defineStep({
  name: "pan",
  params: z.object({ to: point.describe("The point to put in the middle of the view.") }),
  duration: 900,
  render(ctx) {
    return moveCamera(ctx, viewAt(ctx, ctx.params.to[0], ctx.params.to[1], currentView(ctx).z));
  },
});
