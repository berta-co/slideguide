import { expect, test } from "bun:test";
import { imageSize } from "./image-size.ts";

const example = new URL("../example/", import.meta.url).pathname;
const read = (f: string) => Bun.file(f).bytes();

test("reads the size of AVIF, PNG, JPEG, GIF and WebP", async () => {
  expect(imageSize(await read(example + "form-1.avif"))).toEqual([2048, 1360]);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  expect(imageSize(png)).toEqual([1, 1]);
  for (const format of ["jpeg", "webp"] as const) {
    const bytes = await new Bun.Image(png).resize(3, 2, { fit: "fill" })[format]().bytes();
    expect(imageSize(bytes)).toEqual([3, 2]);
  }
  expect(imageSize(Buffer.from("474946383961030002000000", "hex"))).toEqual([3, 2]);
});

test("returns nothing for what it does not know", () => {
  expect(imageSize(Buffer.from("not an image"))).toBeUndefined();
});
