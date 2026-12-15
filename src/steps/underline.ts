import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { drawLine, lineWidth, svg } from "./svg.ts";

/** Draws a line under a box, left to right: `- underline: { box: [x, y, width, height] }`. */
export const underline = defineStep({
  name: "underline",
  params: z.object({ box }),
  duration: 500,
  render({ layer, params: { box: [x, y, w, h] }, at, duration, width, height }) {
    const lineY = (y + h) * height + 0.004 * width; // just under the box, not through its text
    const el = svg("line", { class: "sg-underline", x1: x * width, y1: lineY, x2: (x + w) * width, y2: lineY, "stroke-width": lineWidth(width) }, layer);
    return drawLine(el, { at, duration });
  },
});
