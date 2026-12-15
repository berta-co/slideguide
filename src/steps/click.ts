import { z } from "zod";
import { defineStep } from "../config.ts";
import { point } from "./params.ts";
import { lineWidth, svg } from "./svg.ts";

/**
 * A pulse where a click happens: `- click: { on: [x, y] }`. A dot pops and two rings spread out and fade; nothing stays.
 * Style it with `.sg-click` (the rings) and `.sg-click-dot`.
 */
export const click = defineStep({
  name: "click",
  params: z.object({ on: point }),
  duration: 900,
  render({ layer, params: { on: [x, y] }, at, duration, width, height }) {
    const make = (tag: "circle", cls: string, r: number) => {
      const el = svg(tag, { class: cls, cx: x * width, cy: y * height, r, "stroke-width": lineWidth(width) * 1.5 }, layer);
      el.style.transformBox = "fill-box";
      el.style.transformOrigin = "center";
      el.style.opacity = "0"; // hidden until its animation starts (a "both" fill would show its first frame during the delay)
      return el;
    };
    // `fill: both` holds the hidden first frame during the delay and the faded last frame after.
    const ring = (delay: number) => {
      const el = make("circle", "sg-click", 0.06 * width);
      return el.animate(
        [
          { transform: "scale(.2)", opacity: 0 },
          { transform: "scale(.2)", opacity: 1, offset: 0.001 },
          { transform: "scale(1)", opacity: 0 },
        ],
        { delay: at + delay, duration: duration - delay, easing: "ease-out", fill: "both" },
      );
    };
    const dot = make("circle", "sg-click-dot", 0.016 * width);
    const pop = dot.animate(
      [
        { transform: "scale(0)", opacity: 1 },
        { transform: "scale(1.6)", opacity: 1, offset: 0.25 },
        { transform: "scale(1)", opacity: 1, offset: 0.5 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { delay: at, duration: duration * 0.75, easing: "ease-out", fill: "both" },
    );
    return [ring(0), ring(duration * 0.2), pop];
  },
});
