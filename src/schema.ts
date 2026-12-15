import { z } from "zod";

export const Slide = z.object({
  image: z.string().min(1).describe("Path to the screenshot, relative to this file."),
  caption: z.string().optional().describe("Text shown under the screenshot. May contain <b> and <code>."),
});

export const Guide = z.object({
  title: z.string().optional().describe("Name of the guide."),
  slides: z.array(Slide).min(1).describe("The screenshots, in the order they are shown."),
});

export type Slide = z.infer<typeof Slide>;
export type Guide = z.infer<typeof Guide>;
