import { z } from "zod";
import { defineStep } from "../config.ts";

const unit = z.number().min(0).max(1);
const size = z.number().gt(0).max(1);

/** Draws an ellipse around a box: `- ellipse: { box: [x, y, width, height] }`, all as fractions (0..1) of the image. */
export const ellipse = defineStep({
  name: "ellipse",
  params: z.object({
    box: z.tuple([unit, unit, size, size]).describe("The thing to enclose, as [x, y, width, height], fractions of the image."),
  }),
  duration: 800,
  render({ layer, params: { box: [x, y, w, h] }, at, duration, width, height }) {
    // The ellipse passes through the corners of the box, so the whole box is inside it.
    const el = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
    el.setAttribute("class", "sg-ellipse");
    el.setAttribute("cx", String((x + w / 2) * width));
    el.setAttribute("cy", String((y + h / 2) * height));
    el.setAttribute("rx", String(((w * width) / 2) * Math.SQRT2));
    el.setAttribute("ry", String(((h * height) / 2) * Math.SQRT2));
    el.setAttribute("pathLength", "1"); // so the stroke can be revealed with a dash from 1 to 0, whatever the size
    el.setAttribute("stroke-width", String(0.0032 * width)); // an attribute, so the page's CSS (.sg-ellipse { stroke-width }) can override it
    el.style.strokeDasharray = "1";
    layer.append(el);
    return el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: at, duration, easing: "cubic-bezier(.5,0,.3,1)", fill: "both" });
  },
});
