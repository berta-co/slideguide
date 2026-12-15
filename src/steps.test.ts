import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { defineConfig, defineStep } from "./config.ts";
import { defaultConfig } from "./defaults.ts";
import { loadConfig } from "./load-config.ts";
import { parseGuide } from "./load.ts";
import { DEFAULT_STEP_DURATION, planSteps } from "./plan.ts";
import { ellipse } from "./steps/index.ts";

const slide = (steps: string) => `slides:\n  - image: a.png\n    steps:\n${steps}`;
const box = "      - ellipse: { box: [0.1, 0.2, 0.3, 0.4] }\n";
const wait = defineStep({ name: "wait", params: z.object({ ms: z.number() }), duration: 100, render: () => {} });
const noop = defineStep({ name: "noop", params: z.object({}), render: () => {} });

test("steps are optional, and an ellipse takes a box of fractions", () => {
  expect(parseGuide("slides:\n  - image: a.png\n", "g.yml").slides[0]!.steps).toBeUndefined();
  expect(parseGuide(slide(box), "g.yml").slides[0]!.steps).toEqual([{ ellipse: { box: [0.1, 0.2, 0.3, 0.4] } }]);
});

test("the default config registers the ellipse step", () => {
  expect(defaultConfig.steps?.map((s) => s.name)).toEqual(["ellipse"]);
});

test("an ellipse box needs four numbers, each a fraction of the image", () => {
  const bad = (b: string) => () => parseGuide(slide(`      - ellipse: { box: ${b} }\n`), "g.yml");
  expect(bad("[0.1, 0.2, 0.3]")).toThrow("slides.0.steps.0.ellipse.box");
  expect(bad("[0.1, 0.2, 0.3, 1.5]")).toThrow("slides.0.steps.0.ellipse.box.3");
  expect(bad("[-0.1, 0.2, 0.3, 0.4]")).toThrow("slides.0.steps.0.ellipse.box.0");
  expect(bad("[0.1, 0.2, 0, 0.4]")).toThrow("slides.0.steps.0.ellipse.box.2"); // a box has to have a size
});

test("an ellipse without its box is rejected, naming it", () => {
  expect(() => parseGuide(slide("      - ellipse: {}\n"), "g.yml")).toThrow("slides.0.steps.0.ellipse.box");
});

test("an unknown step says what is registered and where to add it", () => {
  expect(() => parseGuide(slide("      - cirlce: { box: [0, 0, 1, 1] }\n"), "g.yml", { steps: [ellipse, wait] })).toThrow(
    /Unknown step "cirlce". Registered: ellipse, wait.*slideguide\.config\.ts/,
  );
  expect(() => parseGuide(slide("      - ellipse: { box: [0, 0, 1, 1] }\n"), "g.yml", { steps: [] })).toThrow("Unknown step");
});

test("a step has exactly one key", () => {
  expect(() => parseGuide(slide("      - { ellipse: { box: [0, 0, 1, 1] }, wait: { ms: 1 } }\n"), "g.yml", { steps: [ellipse, wait] })).toThrow("exactly one key");
});

test("with one step registered a typo is still an unknown step, not a vague error", () => {
  expect(() => parseGuide(slide("      - ellpse: { box: [0, 0, 1, 1] }\n"), "g.yml")).toThrow('Unknown step "ellpse". Registered: ellipse');
});

test("a step that takes other params is checked with them, in a list of several steps", () => {
  const config = { steps: [ellipse, wait] };
  expect(parseGuide(slide(box + "      - wait: { ms: 5 }\n"), "g.yml", config).slides[0]!.steps).toHaveLength(2);
  expect(() => parseGuide(slide("      - wait: { ms: no }\n"), "g.yml", config)).toThrow("slides.0.steps.0.wait.ms");
});

test("steps are planned in order, each starting when the previous one ends", () => {
  const plan = planSteps([{ ellipse: { box: [0, 0, 1, 1] } }, { wait: { ms: 1 } }, { ellipse: { box: [0, 0, 1, 1] } }], [ellipse, wait]);
  expect(plan.map((p) => [p.step.name, p.at, p.duration])).toEqual([
    ["ellipse", 0, ellipse.duration!],
    ["wait", ellipse.duration!, 100],
    ["ellipse", ellipse.duration! + 100, ellipse.duration!],
  ]);
});

test("a step without a duration of its own takes the default", () => {
  expect(planSteps([{ noop: {} }, { noop: {} }], [noop]).map((p) => [p.at, p.duration])).toEqual([
    [0, DEFAULT_STEP_DURATION],
    [DEFAULT_STEP_DURATION, DEFAULT_STEP_DURATION],
  ]);
});

test("instant planning puts every step at 0 with no duration", () => {
  expect(planSteps([{ ellipse: {} }, { wait: {} }], [ellipse, wait], true).map((p) => [p.at, p.duration])).toEqual([[0, 0], [0, 0]]);
});

test("planning no steps, or a step that is not registered, plans nothing for them", () => {
  expect(planSteps(undefined, [ellipse])).toEqual([]);
  const log = console.error;
  console.error = () => {};
  try {
    expect(planSteps([{ gone: {} }], [ellipse])).toEqual([]);
  } finally {
    console.error = log;
  }
});

test("defineConfig merges steps like transitions: added up, a later one replaces a name in place", () => {
  const myEllipse = defineStep({ name: "ellipse", params: z.object({}), render: () => {} });
  const c = defineConfig(defaultConfig, { steps: [wait] }, { steps: [myEllipse] });
  expect(c.steps?.map((s) => s.name)).toEqual(["ellipse", "wait"]);
  expect(c.steps?.[0]).toBe(myEllipse);
  expect(() => defineConfig({ steps: [wait, wait] })).toThrow('Step "wait"');
});

test("loadConfig keeps a config's steps and rejects a step without params or render", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  await writeFile(join(dir, "slideguide.config.js"), "export default { steps: [{ name: 's', params: { }, render() {} }] };");
  expect((await loadConfig(dir)).steps?.map((s) => s.name)).toEqual(["s"]);
  await writeFile(join(dir, "slideguide.config.js"), "export default { steps: [{ name: 's' }] };");
  await expect(loadConfig(dir)).rejects.toThrow('step "s" needs params');
});
