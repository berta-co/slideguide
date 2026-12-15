import { z } from "zod";
import { defineStep } from "../config.ts";
import { drawLine, lineWidth, svg } from "./svg.ts";

const COMMANDS = /^[MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]+$/;
const POINTS = 400; // the curve is drawn as this many short segments

/**
 * Draws any SVG path, in fractions of the image: `- path: { d: "M0.1 0.2 C0.2 0.1 0.3 0.3 0.4 0.2" }`. All SVG path commands work
 * (lines, curves, arcs, relative ones), with x and y each a fraction (0..1) of the image's width and height. One continuous stroke.
 * Style it in your CSS with `.sg-path` (it is not filled unless you set `fill`).
 */
export const path = defineStep({
  name: "path",
  params: z.object({
    d: z
      .string()
      .regex(COMMANDS, "Only SVG path commands and numbers")
      .refine((d) => (d.match(/[Mm]/g) ?? []).length === 1, "One stroke only: a single M (move) at the start")
      .describe("SVG path data with x and y as fractions (0..1) of the image. One continuous stroke."),
  }),
  duration: 900,
  render({ layer, params: { d }, at, duration, width, height }) {
    // The path is in the image's fractions, but the layer is in pixels. Scaling path data by hand means parsing every command (arcs
    // included), so let the browser do it: sample the curve where it is, then draw the same points scaled to the image.
    const probe = svg("path", { d }, layer);
    const total = probe.getTotalLength();
    const points = Array.from({ length: POINTS + 1 }, (_, i) => probe.getPointAtLength((total * i) / POINTS));
    probe.remove();
    const el = svg("path", { class: "sg-path", d: "M" + points.map((p) => `${(p.x * width).toFixed(1)} ${(p.y * height).toFixed(1)}`).join(" L"), "stroke-width": lineWidth(width) }, layer);
    return drawLine(el, { at, duration });
  },
});
