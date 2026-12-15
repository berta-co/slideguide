import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { EASE_DRAW, svg } from "./svg.ts";

/** Marks a box like a highlighter, sweeping left to right: `- highlight: { box: [x, y, width, height] }`. Color comes from your CSS (`.sg-highlight { fill }`). */
export const highlight = defineStep({
  name: "highlight",
  params: z.object({ box }),
  duration: 600,
  render({ layer, params: { box: [x, y, w, h] }, at, duration, width, height }) {
    const el = svg("rect", { class: "sg-highlight", x: x * width, y: y * height, width: w * width, height: h * height, rx: 0.003 * width }, layer);
    el.style.transformBox = "fill-box";
    el.style.transformOrigin = "left center";
    return el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { delay: at, duration, easing: EASE_DRAW, fill: "both" });
  },
});
