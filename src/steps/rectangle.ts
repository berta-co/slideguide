import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { drawLine, lineWidth, svg } from "./svg.ts";

/** Draws the outline of a box: `- rectangle: { box: [x, y, width, height] }`. */
export const rectangle = defineStep({
  name: "rectangle",
  params: z.object({ box }),
  duration: 700,
  render({ layer, params: { box: [x, y, w, h] }, at, duration, width, height }) {
    const el = svg(
      "rect",
      { class: "sg-rectangle", x: x * width, y: y * height, width: w * width, height: h * height, rx: 0.004 * width, "stroke-width": lineWidth(width) },
      layer,
    );
    return drawLine(el, { at, duration });
  },
});
