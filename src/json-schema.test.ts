import { expect, test } from "bun:test";
import { z } from "zod";
import { guideJsonSchema } from "./json-schema.ts";

test("schema.json is up to date (run `bun run schema`)", async () => {
  expect(await Bun.file(new URL("../schema.json", import.meta.url)).json()).toEqual(guideJsonSchema());
});

test("describes the fields an editor should offer", () => {
  const s = guideJsonSchema() as any;
  expect(Object.keys(s.properties)).toEqual(["title", "transition", "slides"]);
  expect(s.required).toEqual(["slides"]);
  expect(Object.keys(s.properties.slides.items.properties)).toEqual(["image", "caption", "view", "steps"]);
});

test("a project's transitions and their params appear in its schema", () => {
  const s = guideJsonSchema({ transitions: [{ name: "spin" }, { name: "flip", params: z.object({ axis: z.enum(["x", "y"]) }) }] }) as any;
  expect(JSON.stringify(s.properties.transition)).toContain('"spin"');
  expect(JSON.stringify(s.properties.transition)).toContain('"axis"');
  expect(s.$id).toBeUndefined();
  expect(JSON.stringify(s.properties.transition)).not.toContain('"fade"'); // nothing is built in
});
