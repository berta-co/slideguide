import type { StepContext } from "../config.ts";
import { EASE_VIEW } from "./svg.ts";

/** Where the stage is: the zoom, and its offset as a percentage of the stage's own size. */
export type View = { z: number; x: number; y: number };
const IDENTITY: View = { z: 1, x: 0, y: 0 };

/** The zoom at which one pixel of the image is one CSS pixel: as far in as the camera goes, so a picture is never enlarged. */
function nativeZoom(stage: HTMLElement): number {
  const natural = stage.querySelector("img")?.naturalWidth;
  return natural ? Math.max(1, natural / stage.offsetWidth) : 1;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const transform = ({ z, x, y }: View) => `translate(${x}%, ${y}%) scale(${z})`;

/**
 * The view a slide starts in, as a state, not a move: a box is framed the way `zoom` frames it; a point is centered at the
 * image's own size.
 */
export const viewOf = (stage: HTMLElement, v: readonly number[]): View =>
  v.length === 2 ? viewAt({ stage }, v[0]!, v[1]!, Infinity) : viewAt({ stage }, v[0]! + v[2]! / 2, v[1]! + v[3]! / 2, zoomToFit({ stage }, v[2]!, v[3]!));

/** Puts the stage at `view` at once, with no animation. */
export const showView = (stage: HTMLElement, view: View) => void (stage.style.transform = transform(view));

/** The view a step left, for the next one to start from (the whole image, to begin with). */
export const currentView = (ctx: Pick<StepContext, "state">): View => (ctx.state.view as View | undefined) ?? IDENTITY;

/**
 * The view that puts the point (cx, cy), fractions of the image, in the middle of the frame at zoom `z`, never showing past the image.
 * Zoom 1 is the image at rest (covering the frame, unless it is too small to). Below that, down to the whole image being visible, the axis that no longer fills the
 * frame is centered.
 */
export function viewAt(ctx: Pick<StepContext, "stage">, cx: number, cy: number, z: number): View {
  const frame = ctx.stage.parentElement!;
  const [fw, fh, sw, sh] = [frame.clientWidth, frame.clientHeight, ctx.stage.offsetWidth, ctx.stage.offsetHeight];
  const rest = (fw - sw) / 2; // the stylesheet centers the stage across the frame; a move is measured from there
  z = clamp(z, Math.min(1, fw / sw, fh / sh), nativeZoom(ctx.stage));
  const offset = (c: number, frameSize: number, size: number) => (size * z < frameSize ? (frameSize - size * z) / 2 : clamp(frameSize / 2 - c * size * z, frameSize - size * z, 0));
  return { z, x: ((offset(cx, fw, sw) - rest) / sw) * 100, y: (offset(cy, fh, sh) / sh) * 100 };
}

/** The zoom that brings a box (fractions of the image) into the frame, as large as it goes with a margin around it. */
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
