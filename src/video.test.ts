import { expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { concatList, findChrome, frameSize, video } from "./video.ts";

test("the frame takes the shape of the first picture, with room for the caption, in even pixels", () => {
  expect(frameSize([2560, 1600])).toEqual({ width: 1280, height: 888, scale: 1.5 });
  expect(frameSize([1724, 1410])).toEqual({ width: 1280, height: 1136, scale: 1.5 });
  expect(frameSize([800, 600])).toEqual({ width: 800, height: 688, scale: 1.5 });
  expect(frameSize([1000, 4000]).height).toBe(1340); // a tall page is capped, and toured with view, zoom and pan
  expect(frameSize(undefined)).toEqual({ width: 1280, height: 720, scale: 1.5 }); // an https:// picture
});

test("each frame lasts until the next one, and the last is repeated so ffmpeg keeps its time", () => {
  expect(concatList([{ file: "a.jpg", at: 0 }, { file: "b.jpg", at: 1.5 }], 4)).toBe("ffconcat version 1.0\nfile 'a.jpg'\nduration 1.500\nfile 'b.jpg'\nduration 2.500\nfile 'b.jpg'\n");
});

const canRecord = !!findChrome() && !!Bun.which("ffmpeg") && !!Bun.which("ffprobe");

test.skipIf(!canRecord)("a guide becomes an mp4 that plays every slide", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-video-"));
  await Bun.write(join(dir, "a.svg"), `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#4f46e5"/></svg>`);
  await Bun.write(join(dir, "guide.yml"), "slides:\n  - image: a.svg\n    caption: One\n    steps:\n      - click: { on: [0.5, 0.5] }\n  - image: a.svg\n    caption: Two\n");
  const out = join(dir, "out", "guide.mp4");
  await video(join(dir, "guide.yml"), out);
  const info = await Bun.$`ffprobe -v error -show_entries stream=codec_name,width,height:format=duration -of json ${out}`.json();
  expect(info.streams[0]).toMatchObject({ codec_name: "h264", width: 1200, height: 882 });
  expect(Number(info.format.duration)).toBeGreaterThan(6); // two slides held, plus the click
}, 60_000);
