import { expect, test } from "bun:test";
import { guideJsonSchema } from "./json-schema.ts";

test("schema.json is up to date (run `bun run schema`)", async () => {
  expect(await Bun.file(new URL("../schema.json", import.meta.url)).json()).toEqual(guideJsonSchema());
});

test("describes the fields an editor should offer", () => {
  const s = guideJsonSchema() as any;
  expect(Object.keys(s.properties)).toEqual(["title", "transition", "slides"]);
  expect(s.required).toEqual(["slides"]);
  expect(Object.keys(s.properties.slides.items.properties)).toEqual(["image", "caption"]);
});
