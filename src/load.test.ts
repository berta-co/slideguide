import { expect, test } from "bun:test";
import { parseGuide } from "./load.ts";

const slide = { image: "a.png", caption: "Hi" };

test("reads yml and json to the same guide", () => {
  const yml = parseGuide("title: T\nslides:\n  - image: a.png\n    caption: Hi\n", "g.yml");
  const json = parseGuide(JSON.stringify({ title: "T", slides: [slide] }), "g.json");
  expect(yml).toEqual(json);
});

test("rejects an empty slide list with a readable path", () => {
  expect(() => parseGuide("slides: []", "g.yml")).toThrow("slides");
});

test("rejects an unknown extension", () => {
  expect(() => parseGuide("{}", "g.txt")).toThrow("Unsupported");
});
