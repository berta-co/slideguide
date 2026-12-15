import { z } from "zod";

const unit = z.number().min(0).max(1);
const size = z.number().gt(0).max(1);

/** A rectangle on the image: `[x, y, width, height]`, all fractions (0..1) of the image. */
export const box = z.tuple([unit, unit, size, size]).describe("A rectangle on the image: [x, y, width, height], fractions (0..1) of the image.");

/** A point on the image: `[x, y]`, fractions (0..1) of the image. */
export const point = z.tuple([unit, unit]).describe("A point on the image: [x, y], fractions (0..1) of the image.");
