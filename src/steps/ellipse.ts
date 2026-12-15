import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { drawLine, lineWidth, svg } from "./svg.ts";

/** Draws an ellipse around a box: `- ellipse: { box: [x, y, width, height] }`, all as fractions (0..1) of the image. */
export const ellipse = defineStep({
  name: "ellipse",
  params: z.object({ box: box.describe("The thing to enclose, as [x, y, width, height], fractions of the image.") }),
  duration: 800,
  render({ layer, params: { box: [x, y, w, h] }, at, duration, width, height }) {
    // The ellipse passes through the corners of the box, so the whole box is inside it.
    const el = svg(
      "ellipse",
      {
        class: "sg-ellipse",
        cx: (x + w / 2) * width,
        cy: (y + h / 2) * height,
        rx: ((w * width) / 2) * Math.SQRT2,
        ry: ((h * height) / 2) * Math.SQRT2,
        "stroke-width": lineWidth(width), // an attribute, so the page's CSS (.sg-ellipse { stroke-width }) can override it
      },
      layer,
    );
    return drawLine(el, { at, duration });
  },
});
