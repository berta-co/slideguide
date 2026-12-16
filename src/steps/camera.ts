import type { StepContext } from "../config.ts";
import { EASE_VIEW } from "./svg.ts";

/** Where the stage is: the zoom, and its offset as a percentage of the stage's own size. */
export type View = { z: number; x: number; y: number };
const IDENTITY: View = { z: 1, x: 0, y: 0 };
const MAX_ZOOM = 6;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const transform = ({ z, x, y }: View) => `translate(${x}%, ${y}%) scale(${z})`;

/** The view that frames `box` (fractions of the image), the same as `zoom` does, but as a state to start from, not a move. */
export const viewOf = (stage: HTMLElement, b: readonly [number, number, number, number]): View =>
  viewAt({ stage }, b[0] + b[2] / 2, b[1] + b[3] / 2, zoomToFit({ stage }, b[2], b[3]));

/** Puts the stage at `view` at once, with no animation. */
export const showView = (stage: HTMLElement, view: View) => void (stage.style.transform = transform(view));

/** The view a step left, for the next one to start from (the whole image, to begin with). */
export const currentView = (ctx: Pick<StepContext, "state">): View => (ctx.state.view as View | undefined) ?? IDENTITY;

/** The view that puts the point (cx, cy), fractions of the image, in the middle of the frame at zoom `z`, never showing past the image. */
export function viewAt(ctx: Pick<StepContext, "stage">, cx: number, cy: number, z: number): View {
  const frame = ctx.stage.parentElement!;
  const [fw, fh, sw, sh] = [frame.clientWidth, frame.clientHeight, ctx.stage.offsetWidth, ctx.stage.offsetHeight];
  z = clamp(z, 1, MAX_ZOOM);
  return { z, x: (clamp(fw / 2 - cx * sw * z, fw - sw * z, 0) / sw) * 100, y: (clamp(fh / 2 - cy * sh * z, fh - sh * z, 0) / sh) * 100 };
}

/** The zoom that makes a box (fractions of the image) fill the frame, with a margin. */
export function zoomToFit(ctx: Pick<StepContext, "stage">, w: number, h: number): number {
  const frame = ctx.stage.parentElement!;
  return Math.min(frame.clientWidth / (w * ctx.stage.offsetWidth), frame.clientHeight / (h * ctx.stage.offsetHeight)) / 1.1;
}

/**
 * Moves the camera from where the last step left it to `to`, and remembers it.
 * `fill: "forwards"`, not "both": a later move's backwards fill would hold its starting view from time zero, on top of the
 * earlier moves, and the camera would jump to the last view at once.
 */
export function moveCamera(ctx: Pick<StepContext, "stage" | "state" | "at" | "duration">, to: View): Animation {
  const from = currentView(ctx);
  ctx.state.view = to;
  return ctx.stage.animate([{ transform: transform(from) }, { transform: transform(to) }], { delay: ctx.at, duration: ctx.duration, easing: EASE_VIEW, fill: "forwards" });
}
