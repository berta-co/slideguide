import { z } from "zod";
import { defineStep } from "../config.ts";
import { point } from "./params.ts";
import { drawLine, lineWidth, svg } from "./svg.ts";

/** Draws an arrow from one point to another: `- arrow: { from: [x, y], to: [x, y] }`. The head is at `to`. */
export const arrow = defineStep({
  name: "arrow",
  params: z.object({ from: point, to: point }),
  duration: 700,
  render({ layer, params, at, duration, width, height }) {
    const [x1, y1] = [params.from[0] * width, params.from[1] * height];
    const [x2, y2] = [params.to[0] * width, params.to[1] * height];
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = Math.min(0.3 * Math.hypot(x2 - x1, y2 - y1), 0.03 * width);
    const wing = (side: number) => `${x2 - head * Math.cos(angle + side * 0.5)} ${y2 - head * Math.sin(angle + side * 0.5)}`;
    const strokeWidth = lineWidth(width);
    const shaft = svg("line", { class: "sg-arrow-shaft", x1, y1, x2, y2, "stroke-width": strokeWidth }, layer);
    const tip = svg("path", { class: "sg-arrow-head", d: `M${wing(1)} L${x2} ${y2} L${wing(-1)}`, "stroke-width": strokeWidth }, layer);
    // The shaft takes most of the time; the head is drawn at the end of it.
    return [drawLine(shaft, { at, duration: duration * 0.8 }), drawLine(tip, { at: at + duration * 0.8, duration: duration * 0.2 })];
  },
});
