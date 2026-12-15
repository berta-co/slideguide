import { z } from "zod";
import { defineStep } from "../config.ts";
import { box } from "./params.ts";
import { svg } from "./svg.ts";

/**
 * Types text into a box, one character at a time, like filling in a field: `- type: { box: [x, y, width, height], text: "Dana" }`.
 * The text is as high as the box allows and shrinks to fit its width. Font, color and weight come from your CSS (`.sg-type`).
 */
export const type = defineStep({
  name: "type",
  params: z.object({ box, text: z.string().min(1).describe("What gets typed.") }),
  duration: ({ text }) => Math.min(4000, 200 + 60 * [...text].length),
  render({ layer, params: { box: [x, y, w, h], text }, at, duration, width, height }) {
    const inset = 0.006 * width;
    const size = h * height * 0.6;
    const el = svg("text", { class: "sg-type", x: x * width + inset, y: (y + h / 2) * height, "dominant-baseline": "central", "font-size": size }, layer);
    el.style.whiteSpace = "pre";
    const chars = [...text];
    const letters = chars.map((c) => {
      const t = svg("tspan", {}, el);
      t.textContent = c;
      return t;
    });
    // Too long for the box (another font, a long value): shrink it to fit.
    const room = w * width - 2 * inset;
    const len = el.getComputedTextLength();
    if (len > room) el.setAttribute("font-size", String((size * room) / len));
    const each = duration / chars.length;
    return letters.map((t, i) => t.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], { delay: at + i * each, duration: 1, fill: "both" }));
  },
});
