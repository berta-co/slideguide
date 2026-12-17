import { expect, test } from "bun:test";

const css = await Bun.file(new URL("./player.css", import.meta.url)).text();
const theme = css.split("/* Default look")[1] ?? "";

test("there is a default look, built from variables a page can set", () => {
  for (const name of ["--sg-accent", "--sg-surface", "--sg-ink", "--sg-font", "--sg-radius", "--sg-type-color"]) expect(theme).toContain(`var(${name}`);
});

test("every rule of the default look has no specificity, so any rule of the page wins", () => {
  const rules = theme.slice(theme.indexOf("*/") + 2).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  const selectors = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1]!.trim()).filter((s) => !s.startsWith("@"));
  expect(selectors.length).toBeGreaterThan(8);
  for (const s of selectors) expect(s).toMatch(/^:where\(.*\)$/);
});

test("an image is never laid out larger than its own width", () => {
  expect(css).toMatch(/\.sg-stage \{[^}]*width: min\(var\(--sg-w/);
});
