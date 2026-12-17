import { expect, test } from "bun:test";
import { viewAt, zoomToFit } from "./steps/camera.ts";

/** Where the stylesheet puts the stage before any move: centered across the frame, from its top. */
const rest = (stage: HTMLElement) => (stage.parentElement!.clientWidth - stage.offsetWidth) / 2;

// The stage covers the frame: a 1500x1000 screenshot in a 600x1000 (phone-like) frame is 1500x1000 on the page.
const stageIn = (fw: number, fh: number, sw: number, sh: number) =>
  ({ offsetWidth: sw, offsetHeight: sh, parentElement: { clientWidth: fw, clientHeight: fh } }) as unknown as HTMLElement;

/** Where a box of the image lands in the frame, in pixels, after zooming on it. */
function zoomed(stage: HTMLElement, [x, y, w, h]: [number, number, number, number]) {
  const v = viewAt({ stage }, x + w / 2, y + h / 2, zoomToFit({ stage }, w, h));
  const { offsetWidth: sw, offsetHeight: sh } = stage;
  const at = rest(stage) + (v.x / 100) * sw;
  const left = at + x * sw * v.z;
  const top = (v.y / 100) * sh + y * sh * v.z;
  return { z: v.z, x: at, y: (v.y / 100) * sh, left, top, right: left + w * sw * v.z, bottom: top + h * sh * v.z };
}

test("a box wider than the cover crop is brought fully into the frame", () => {
  const r = zoomed(stageIn(600, 1000, 1500, 1000), [0.1, 0.4, 0.8, 0.1]);
  expect(r.left).toBeGreaterThan(0);
  expect(r.right).toBeLessThan(600);
  expect(r.top).toBeGreaterThanOrEqual(0);
  expect(r.bottom).toBeLessThanOrEqual(1000);
});

test("an image that no longer fills the frame is centered in it", () => {
  const r = zoomed(stageIn(600, 1000, 1500, 1000), [0.1, 0.4, 0.8, 0.1]);
  expect(r.y).toBeCloseTo((1000 - 1000 * r.z) / 2);
});

test("zooming out stops where the whole image is visible", () => {
  expect(zoomed(stageIn(600, 1000, 1500, 1000), [0, 0, 1, 1]).z).toBeCloseTo(0.4);
});

test("a box that fits keeps the image covering the frame", () => {
  const r = zoomed(stageIn(600, 1000, 1500, 1000), [0.4, 0.4, 0.1, 0.1]);
  expect(r.z).toBeGreaterThan(1);
  expect(r.y).toBeLessThanOrEqual(0);
  expect(r.y + 1000 * r.z).toBeGreaterThanOrEqual(1000);
});

test("a move that stays at zoom 1 keeps a wider image centered, from its top", () => {
  const stage = stageIn(600, 1000, 1500, 1000);
  expect(viewAt({ stage }, 0.5, 0, 1)).toEqual({ z: 1, x: 0, y: 0 });
});
