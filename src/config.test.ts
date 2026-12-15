import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { defineConfig } from "./config.ts";
import { defaultConfig } from "./defaults.ts";
import { loadGuide, parseGuide } from "./load.ts";
import { loadConfig } from "./load-config.ts";
import { createGuideSchema } from "./schema.ts";
import { fade, flip as flipTransition } from "./transitions/index.ts";

const guide = (transition: string) => `${transition}slides:\n  - image: a.png\n`;
const flip = { name: "flip", params: z.object({ axis: z.enum(["x", "y"]).default("y") }) };
const spin = { name: "spin" };
const only = (...transitions: { name: string }[]) => ({ transitions });
const tmp = () => mkdtemp(join(tmpdir(), "sg-"));

test("nothing is built in: only the registered transitions are accepted", () => {
  expect(parseGuide(guide("transition: spin\n"), "g.yml", only(spin)).transition).toBe("spin");
  expect(() => parseGuide(guide("transition: fade\n"), "g.yml", only(spin))).toThrow('Unknown transition "fade"');
  expect(() => parseGuide(guide("transition: spin\n"), "g.yml", { transitions: [] })).toThrow("Unknown transition");
});

test("the default config registers fade, slide and none, and fades by default", () => {
  expect(defaultConfig.transitions?.map((t) => t.name)).toEqual(["fade", "slide", "none"]);
  expect(defaultConfig.defaultTransition).toBe("fade");
  for (const t of ["fade", "slide", "none"]) expect(parseGuide(guide(`transition: ${t}\n`), "g.yml").transition).toBe(t);
  expect(parseGuide(guide(""), "g.yml").transition).toBeUndefined();
});

test("the error for an unknown transition says what is registered and where to add it", () => {
  expect(() => parseGuide(guide("transition: spin\n"), "g.yml")).toThrow(/Registered: fade, slide, none.*slideguide\.config\.ts/);
  expect(() => parseGuide(guide("transition: { type: spin }\n"), "g.yml", only(flip))).toThrow('Unknown transition "spin"');
});

test("a transition with params takes { type, ...params } and fills in defaults", () => {
  const config = { transitions: [flip] };
  expect(parseGuide(guide("transition: { type: flip, axis: x }\n"), "g.yml", config).transition).toEqual({ type: "flip", axis: "x" });
  expect(parseGuide(guide("transition: { type: flip }\n"), "g.yml", config).transition).toEqual({ type: "flip", axis: "y" });
});

test("rejects params that do not fit the transition, naming the parameter", () => {
  expect(() => parseGuide(guide("transition: { type: flip, axis: z }\n"), "g.yml", { transitions: [flip] })).toThrow("transition.axis");
});

test("a name can not be registered twice", () => {
  expect(() => createGuideSchema(only(spin, spin))).toThrow('"spin"');
});

test("the library transitions are plain definitions", () => {
  expect(fade.name).toBe("fade");
  expect(typeof fade.animate).toBe("function");
  expect(flipTransition.params).toBeDefined();
});

test("loadConfig falls back to the default config when the folder has none", async () => {
  expect(await loadConfig(await tmp())).toBe(defaultConfig);
});

test("loadConfig reads slideguide.config.* from the guide's folder and does not add the defaults", async () => {
  const dir = await tmp();
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  expect((await loadConfig(dir)).transitions?.map((t) => t.name)).toEqual(["spin"]);
});

test("loadGuide checks a guide against the config in its folder", async () => {
  const dir = await tmp();
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  await writeFile(join(dir, "g.yml"), guide("transition: spin\n"));
  expect((await loadGuide(join(dir, "g.yml"))).transition).toBe("spin");
  await writeFile(join(dir, "h.yml"), guide("transition: fade\n"));
  await expect(loadGuide(join(dir, "h.yml"))).rejects.toThrow('Unknown transition "fade"');
});

test("loadConfig explains a config that is broken", async () => {
  const dir = await tmp();
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ css: 'x' }] };");
  await expect(loadConfig(dir)).rejects.toThrow("needs a name");
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'a' }], defaultTransition: 'b' };");
  await expect(loadConfig(dir)).rejects.toThrow('defaultTransition "b"');
  await Bun.file(join(dir, "slideguide.config.js")).delete();
  await writeFile(join(dir, "slideguide.config.mjs"), "throw new Error('boom');");
  await expect(loadConfig(dir)).rejects.toThrow("boom");
});

test("example/schema.json matches the example config (run `bun src/cli.ts schema example/guide.yml`)", async () => {
  const dir = new URL("../example/", import.meta.url).pathname;
  const { guideJsonSchema } = await import("./json-schema.ts");
  expect(await Bun.file(join(dir, "schema.json")).json()).toEqual(guideJsonSchema(await loadConfig(dir)));
});

test("the example guides are valid with the example config, which also registers flip", async () => {
  const dir = new URL("../example/", import.meta.url).pathname;
  for (const file of ["guide.yml", "paintings.yml"]) expect((await loadGuide(join(dir, file))).slides.length).toBeGreaterThan(0);
  const text = "transition: flip\nslides:\n  - image: a.png\n";
  expect(parseGuide(text, "g.yml", await loadConfig(dir)).transition).toBe("flip");
  expect(() => parseGuide(text, "g.yml")).toThrow("flip"); // the default config does not have it
});

test("writeGuideSchema writes schema.json with the config's transitions, and leaves an identical file alone", async () => {
  const { writeGuideSchema } = await import("./json-schema.ts");
  const dir = await tmp();
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  const first = await writeGuideSchema(dir);
  expect(first.changed).toBe(true);
  expect(JSON.stringify(await Bun.file(first.path).json())).toContain('"spin"');
  expect((await writeGuideSchema(dir)).changed).toBe(false);
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }, { name: 'wipe' }] };");
  expect((await writeGuideSchema(dir)).changed).toBe(true);
  expect(JSON.stringify(await Bun.file(first.path).json())).toContain('"wipe"');
});

test("defineConfig adds up the transitions of its fragments, in order", () => {
  const c = defineConfig(defaultConfig, { transitions: [spin] }, { transitions: [flip] });
  expect(c.transitions?.map((t) => t.name)).toEqual(["fade", "slide", "none", "spin", "flip"]);
  expect(c.defaultTransition).toBe("fade");
});

test("defineConfig without the default config has only what is listed", () => {
  expect(defineConfig({ transitions: [spin] }).transitions?.map((t) => t.name)).toEqual(["spin"]);
  expect(defineConfig().transitions).toEqual([]);
});

test("a later fragment replaces a transition of the same name, in place", () => {
  const myFade = { name: "fade", css: "x" };
  const c = defineConfig(defaultConfig, { transitions: [myFade] });
  expect(c.transitions?.map((t) => t.name)).toEqual(["fade", "slide", "none"]);
  expect(c.transitions?.[0]).toBe(myFade);
});

test("defaultTransition is the last one given", () => {
  expect(defineConfig(defaultConfig, { defaultTransition: "slide" }).defaultTransition).toBe("slide");
  expect(defineConfig({ defaultTransition: "slide" }, { transitions: [spin] }).defaultTransition).toBe("slide");
});

test("one fragment can not register a name twice", () => {
  expect(() => defineConfig({ transitions: [spin, spin] })).toThrow('"spin"');
});
