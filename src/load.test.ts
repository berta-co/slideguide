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

test("transition is optional and takes fade, slide or none", () => {
  const text = (t: string) => `${t}slides:\n  - image: a.png\n`;
  expect(parseGuide(text(""), "g.yml").transition).toBeUndefined();
  for (const t of ["fade", "slide", "none"] as const) expect(parseGuide(text(`transition: ${t}\n`), "g.yml").transition).toBe(t);
});

test("rejects an unknown transition with its path", () => {
  expect(() => parseGuide("transition: spin\nslides:\n  - image: a.png\n", "g.yml")).toThrow("transition");
});

test("a slide's view is optional: a point or a box of fractions", () => {
  const text = (v: string) => `slides:\n  - image: a.png\n${v}`;
  expect(parseGuide(text(""), "g.yml").slides[0]!.view).toBeUndefined();
  expect(parseGuide(text("    view: [0.1, 0.2, 0.5, 0.4]\n"), "g.yml").slides[0]!.view).toEqual([0.1, 0.2, 0.5, 0.4]);
  expect(parseGuide(text("    view: [0.1, 0.2]\n"), "g.yml").slides[0]!.view).toEqual([0.1, 0.2]);
  expect(() => parseGuide(text("    view: [0.1, 0.2, 0.5]\n"), "g.yml")).toThrow("view");
  expect(() => parseGuide(text("    view: [0.1, 0.2, 0, 0.4]\n"), "g.yml")).toThrow("view");
});
