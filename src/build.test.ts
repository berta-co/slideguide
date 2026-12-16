import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "./build.ts";

async function folder(files: Record<string, string>) {
  const dir = await mkdtemp(join(tmpdir(), "sg-build-"));
  for (const [name, text] of Object.entries(files)) await Bun.write(join(dir, name), text);
  return dir;
}

test("writes the script, the guide as JSON and the local images", async () => {
  const src = await folder({ "g.yml": "title: T\nslides:\n  - image: shots/a.png\n  - image: https://example.com/b.png\n", "shots/a.png": "x" });
  const out = join(src, "out");
  const r = await build(join(src, "g.yml"), out);
  expect(r).toEqual({ script: "slideguide.js", guide: "g.json", images: ["shots/a.png"] });
  expect((await Bun.file(join(out, "g.json")).json()).title).toBe("T");
  expect(await Bun.file(join(out, "shots/a.png")).text()).toBe("x");
  expect(await Bun.file(join(out, "slideguide.js")).text()).toContain("data-slideguide");
  await rm(src, { recursive: true });
});

test("a missing image fails with its name", async () => {
  const src = await folder({ "g.yml": "slides:\n  - image: nope.png\n" });
  await expect(build(join(src, "g.yml"), join(src, "out"))).rejects.toThrow("nope.png");
  await rm(src, { recursive: true });
});

test("an image outside the guide's folder is refused", async () => {
  const src = await folder({ "g.yml": "slides:\n  - image: ../secret.png\n" });
  await expect(build(join(src, "g.yml"), join(src, "out"))).rejects.toThrow("inside the guide's folder");
  await rm(src, { recursive: true });
});
