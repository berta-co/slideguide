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

test("the default config registers the basic steps", () => {
  expect(defaultConfig.steps?.map((s) => s.name)).toEqual(["zoom", "pan", "ellipse", "rectangle", "highlight", "underline", "arrow", "path", "type", "click", "wait"]);
});

// Every step: something valid, and something each of its fields must reject (with the path of the field).
const BOX = "[0.1, 0.2, 0.3, 0.4]";
const cases: Record<string, { ok: string[]; bad: [string, string][] }> = {
  zoom: { ok: ["{}", `{ box: ${BOX} }`], bad: [["{ box: [0.1, 0.2] }", "zoom.box"], ["{ box: [0.1, 0.2, 0, 0.4] }", "zoom.box.2"]] },
  pan: { ok: ["{ to: [0.5, 0.5] }"], bad: [["{}", "pan.to"], ["{ to: [0.5, 2] }", "pan.to.1"], ["{ to: [0.5] }", "pan.to"]] },
  ellipse: { ok: [`{ box: ${BOX} }`], bad: [["{}", "ellipse.box"], ["{ box: [0.1, 0.2, 0.3, 1.5] }", "ellipse.box.3"]] },
  rectangle: { ok: [`{ box: ${BOX} }`], bad: [["{}", "rectangle.box"], ["{ box: [-1, 0, 0.3, 0.4] }", "rectangle.box.0"]] },
  highlight: { ok: [`{ box: ${BOX} }`], bad: [["{}", "highlight.box"], ["{ box: [0.1, 0.2, 0.3] }", "highlight.box"]] },
  underline: { ok: [`{ box: ${BOX} }`], bad: [["{}", "underline.box"], ["{ box: [0.1, 0.2, 0.3, 0] }", "underline.box.3"]] },
  arrow: { ok: ["{ from: [0.1, 0.1], to: [0.5, 0.5] }"], bad: [["{ from: [0.1, 0.1] }", "arrow.to"], ["{ to: [0.5, 0.5] }", "arrow.from"], ["{ from: [0.1, 0.1], to: [5, 0.5] }", "arrow.to.0"]] },
  path: { ok: ["{ d: M0.1 0.2 C0.2 0.1 0.3 0.3 0.4 0.2 }", "{ d: M0.1 0.2 l0.1 0.1 a0.1 0.1 0 0 1 0.2 0 z }"], bad: [["{}", "path.d"], ["{ d: M0.1 0.2 L0.3 0.3 M0.5 0.5 L0.6 0.6 }", "single M"], ["{ d: 'M0 0 L1 1; alert(1)' }", "path.d"]] },
  type: { ok: [`{ box: ${BOX}, text: Dana }`], bad: [[`{ box: ${BOX} }`, "type.text"], [`{ box: ${BOX}, text: "" }`, "type.text"], ["{ text: Dana }", "type.box"]] },
  click: { ok: ["{ on: [0.5, 0.5] }"], bad: [["{}", "click.on"], ["{ on: [0.5, -0.5] }", "click.on.1"]] },
  wait: { ok: ["{ ms: 0 }", "{ ms: 500 }"], bad: [["{}", "wait.ms"], ["{ ms: -1 }", "wait.ms"], ["{ ms: 1.5 }", "wait.ms"], ["{ ms: 999999 }", "wait.ms"]] },
};
for (const [name, { ok, bad }] of Object.entries(cases)) {
  test(`step ${name}: valid params are accepted`, () => {
    for (const params of ok) expect(parseGuide(slide(`      - ${name}: ${params}\n`), "g.yml").slides[0]!.steps).toHaveLength(1);
  });
  test(`step ${name}: each field is checked, naming the field`, () => {
    for (const [params, where] of bad) expect(() => parseGuide(slide(`      - ${name}: ${params}\n`), "g.yml")).toThrow(where);
  });
}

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
  expect(() => parseGuide(slide("      - ellpse: { box: [0, 0, 1, 1] }\n"), "g.yml", { steps: [ellipse] })).toThrow('Unknown step "ellpse". Registered: ellipse');
});

test("a step that takes other params is checked with them, in a list of several steps", () => {
  const config = { steps: [ellipse, wait] };
  expect(parseGuide(slide(box + "      - wait: { ms: 5 }\n"), "g.yml", config).slides[0]!.steps).toHaveLength(2);
  expect(() => parseGuide(slide("      - wait: { ms: no }\n"), "g.yml", config)).toThrow("slides.0.steps.0.wait.ms");
});

test("a step's duration can depend on its params: wait takes its ms, type grows with its text", () => {
  const dur = (e: Record<string, unknown>) => planSteps([e], defaultConfig.steps)[0]!.duration;
  expect(dur({ wait: { ms: 1234 } })).toBe(1234);
  expect(dur({ type: { box: [0, 0, 1, 1], text: "ab" } })).toBeLessThan(dur({ type: { box: [0, 0, 1, 1], text: "abcdefgh" } }));
  expect(dur({ type: { box: [0, 0, 1, 1], text: "x".repeat(500) } })).toBe(4000); // capped
});

test("steps are planned in order, each starting when the previous one ends", () => {
  const plan = planSteps([{ ellipse: { box: [0, 0, 1, 1] } }, { wait: { ms: 1 } }, { ellipse: { box: [0, 0, 1, 1] } }], [ellipse, wait]);
  expect(plan.map((p) => [p.step.name, p.at, p.duration])).toEqual([
    ["ellipse", 0, 800],
    ["wait", 800, 100],
    ["ellipse", 900, 800],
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
  const extra = defineStep({ name: "extra", params: z.object({}), render: () => {} });
  const names = defaultConfig.steps!.map((s) => s.name);
  const c = defineConfig(defaultConfig, { steps: [extra] }, { steps: [myEllipse] });
  expect(c.steps?.map((s) => s.name)).toEqual([...names, "extra"]);
  expect(c.steps?.[names.indexOf("ellipse")]).toBe(myEllipse);
  expect(() => defineConfig({ steps: [wait, wait] })).toThrow('Step "wait"');
});

test("loadConfig keeps a config's steps and rejects a step without params or render", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  await writeFile(join(dir, "slideguide.config.js"), "export default { steps: [{ name: 's', params: { }, render() {} }] };");
  expect((await loadConfig(dir)).steps?.map((s) => s.name)).toEqual(["s"]);
  await writeFile(join(dir, "slideguide.config.js"), "export default { steps: [{ name: 's' }] };");
  await expect(loadConfig(dir)).rejects.toThrow('step "s" needs params');
});

const image = (src: string) => () => parseGuide(`slides:\n  - image: ${src}\n`, "g.yml");

test("an image is a path relative to the guide, or an https:// URL", () => {
  for (const ok of ["a.png", "shots/step 1.png", "../up.png", "/abs.png", "https://example.com/a.png", "https://cdn.example.com/p/a.png?w=800&v=2"])
    expect(parseGuide(`slides:\n  - image: '${ok}'\n`, "g.yml").slides[0]!.image).toBe(ok);
});

test("an image can not use another scheme", () => {
  for (const bad of ["http://example.com/a.png", "ftp://example.com/a.png", "data:image/png;base64,AAAA", "javascript:alert(1)", "file:///etc/passwd", "https://", "HTTPS://x.com/a.png"])
    expect(image(`'${bad}'`), bad).toThrow("slides.0.image");
});
