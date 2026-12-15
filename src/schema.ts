import { z } from "zod";

export const Slide = z.object({
  /** Path to the image, relative to the guide file. */
  image: z.string().min(1),
  caption: z.string().optional(),
});

export const Guide = z.object({
  title: z.string().optional(),
  slides: z.array(Slide).min(1),
});

export type Slide = z.infer<typeof Slide>;
export type Guide = z.infer<typeof Guide>;
