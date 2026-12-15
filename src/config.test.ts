import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { loadGuide, parseGuide } from "./load.ts";
import { loadConfig } from "./load-config.ts";
import { createGuideSchema } from "./schema.ts";

const guide = (transition: string) => `${transition}slides:\n  - image: a.png\n`;
const flip = { name: "flip", params: z.object({ axis: z.enum(["x", "y"]).default("y") }) };
const spin = { name: "spin" };

test("an unregistered transition is rejected, a registered one accepted", () => {
  expect(() => parseGuide(guide("transition: spin\n"), "g.yml")).toThrow("transition");
  expect(parseGuide(guide("transition: spin\n"), "g.yml", [spin]).transition).toBe("spin");
});

test("the built-in transitions keep working next to registered ones", () => {
  for (const t of ["fade", "slide", "none"]) expect(parseGuide(guide(`transition: ${t}\n`), "g.yml", [spin]).transition).toBe(t);
});

test("a transition with params takes { type, ...params } and fills in defaults", () => {
  expect(parseGuide(guide("transition: { type: flip, axis: x }\n"), "g.yml", [flip]).transition).toEqual({ type: "flip", axis: "x" });
  expect(parseGuide(guide("transition: { type: flip }\n"), "g.yml", [flip]).transition).toEqual({ type: "flip", axis: "y" });
});

test("rejects params that do not fit the transition", () => {
  expect(() => parseGuide(guide("transition: { type: flip, axis: z }\n"), "g.yml", [flip])).toThrow("transition");
});

test("a name can not be defined twice, nor shadow a built-in", () => {
  expect(() => createGuideSchema([spin, spin])).toThrow('"spin"');
  expect(() => createGuideSchema([{ name: "fade" }])).toThrow('"fade"');
});

test("loadConfig reads slideguide.config.* from the guide's folder", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  expect(await loadConfig(dir)).toEqual({});
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  expect((await loadConfig(dir)).transitions?.map((t) => t.name)).toEqual(["spin"]);
});

test("loadGuide accepts the transitions its folder's config registers", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  await writeFile(join(dir, "g.yml"), guide("transition: spin\n"));
  expect((await loadGuide(join(dir, "g.yml"))).transition).toBe("spin");
});

test("loadConfig explains a config that is broken", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ css: 'x' }] };");
  await expect(loadConfig(dir)).rejects.toThrow("needs a name");
  await writeFile(join(dir, "slideguide.config.mjs"), "throw new Error('boom');");
  await Bun.file(join(dir, "slideguide.config.js")).delete();
  await expect(loadConfig(dir)).rejects.toThrow("boom");
});

test("example/schema.json matches the example config (run `bun src/cli.ts schema example/guide.yml`)", async () => {
  const dir = new URL("../example/", import.meta.url).pathname;
  const { guideJsonSchema } = await import("./json-schema.ts");
  expect(await Bun.file(join(dir, "schema.json")).json()).toEqual(guideJsonSchema((await loadConfig(dir)).transitions));
});

test("the example guide is valid with the example config", async () => {
  const guide = await loadGuide(new URL("../example/guide.yml", import.meta.url).pathname);
  expect(guide.transition).toBe("flip");
});

test("writeGuideSchema writes schema.json with the config's transitions, and leaves an identical file alone", async () => {
  const { writeGuideSchema } = await import("./json-schema.ts");
  const dir = await mkdtemp(join(tmpdir(), "sg-"));
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }] };");
  const first = await writeGuideSchema(dir);
  expect(first.changed).toBe(true);
  expect(JSON.stringify(await Bun.file(first.path).json())).toContain('"spin"');
  expect((await writeGuideSchema(dir)).changed).toBe(false);
  await writeFile(join(dir, "slideguide.config.js"), "export default { transitions: [{ name: 'spin' }, { name: 'wipe' }] };");
  expect((await writeGuideSchema(dir)).changed).toBe(true);
  expect(JSON.stringify(await Bun.file(first.path).json())).toContain('"wipe"');
});
