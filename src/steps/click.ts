import { z } from "zod";
import { defineStep } from "../config.ts";
import { point } from "./params.ts";
import { lineWidth, svg } from "./svg.ts";

/** A ripple where a click happens: `- click: { on: [x, y] }`. It expands and fades; nothing stays. */
export const click = defineStep({
  name: "click",
  params: z.object({ on: point }),
  duration: 700,
  render({ layer, params: { on: [x, y] }, at, duration, width, height }) {
    const ring = svg("circle", { class: "sg-click", cx: x * width, cy: y * height, r: 0.03 * width, "stroke-width": lineWidth(width) }, layer);
    ring.style.transformBox = "fill-box";
    ring.style.transformOrigin = "center";
    return ring.animate(
      [
        { transform: "scale(.15)", opacity: 0 }, // hidden until the click: "both" fill would otherwise show the first frame during the delay
        { transform: "scale(.15)", opacity: 1, offset: 0.001 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { delay: at, duration, easing: "ease-out", fill: "both" },
    );
  },
});
