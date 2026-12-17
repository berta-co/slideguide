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
  const r = await build([join(src, "g.yml")], out);
  expect(r).toEqual({ script: "slideguide.js", guides: [{ guide: "g.json", images: ["shots/a.png"] }] });
  const json = await Bun.file(join(out, "g.json")).json();
  expect(json.title).toBe("T");
  expect(json.slides.map((s: { image: string }) => s.image)).toEqual(["g/shots/a.png", "https://example.com/b.png"]);
  expect(await Bun.file(join(out, "g/shots/a.png")).text()).toBe("x");
  expect(await Bun.file(join(out, "slideguide.js")).text()).toContain("data-slideguide");
  await rm(src, { recursive: true });
});

test("a missing image fails with its name", async () => {
  const src = await folder({ "g.yml": "slides:\n  - image: nope.png\n" });
  await expect(build([join(src, "g.yml")], join(src, "out"))).rejects.toThrow("nope.png");
  await rm(src, { recursive: true });
});

test("an image outside the guide's folder is refused", async () => {
  const src = await folder({ "g.yml": "slides:\n  - image: ../secret.png\n" });
  await expect(build([join(src, "g.yml")], join(src, "out"))).rejects.toThrow("inside the guide's folder");
  await rm(src, { recursive: true });
});

test("several guides share one script and keep their images apart", async () => {
  const src = await folder({ "a/g.yml": "slides:\n  - image: 1.png\n", "a/1.png": "A", "b/h.yml": "slides:\n  - image: 1.png\n", "b/1.png": "B" });
  const out = join(src, "out");
  await build([join(src, "a/g.yml"), join(src, "b/h.yml")], out);
  expect(await Bun.file(join(out, "g/1.png")).text()).toBe("A");
  expect(await Bun.file(join(out, "h/1.png")).text()).toBe("B");
  expect(await Bun.file(join(out, "slideguide.js")).exists()).toBe(true);
  await rm(src, { recursive: true });
});

test("guides with the same name or different configs are refused", async () => {
  const src = await folder({ "a/g.yml": "slides:\n  - image: 1.png\n", "b/g.yml": "slides:\n  - image: 1.png\n", "b/slideguide.config.ts": "export default {};" });
  await expect(build([join(src, "a/g.yml"), join(src, "b/g.yml")], join(src, "out"))).rejects.toThrow("overwrite");
  await Bun.write(join(src, "b/h.yml"), "slides:\n  - image: 1.png\n");
  await expect(build([join(src, "a/g.yml"), join(src, "b/h.yml")], join(src, "out"))).rejects.toThrow("different configs");
  await rm(src, { recursive: true });
});

test("the script has no zod in it: the guide was validated at build time", async () => {
  const src = await folder({ "g.yml": "slides:\n  - image: a.png\n", "a.png": "x" });
  await build([join(src, "g.yml")], join(src, "out"));
  const script = await Bun.file(join(src, "out/slideguide.js")).text();
  expect(script).not.toContain("ZodError");
  expect(script.length).toBeLessThan(60_000); // it was about 400 KB with zod
  await rm(src, { recursive: true });
});

test("writes a stylesheet to link: the player's layout and the CSS of the config's transitions", async () => {
  const src = await folder({
    "g.yml": "slides:\n  - image: a.png\n",
    "a.png": "x",
    "slideguide.config.ts": `export default { transitions: [{ name: "x", css: ".sg-from-config { color: red }" }] };`,
  });
  await build([join(src, "g.yml")], join(src, "out"));
  const css = await Bun.file(join(src, "out/slideguide.css")).text();
  expect(css).toContain(".sg-viewport");
  expect(css).toContain(".sg-from-config");
  await rm(src, { recursive: true });
});

test("the built JSON has the size of each local image", async () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const src = await folder({ "g.yml": "slides:\n  - image: a.png\n  - image: https://example.com/b.png\n" });
  await Bun.write(join(src, "a.png"), Buffer.from(png, "base64"));
  await build([join(src, "g.yml")], join(src, "out"));
  const { slides } = await Bun.file(join(src, "out/g.json")).json();
  expect(slides.map((s: { size?: number[] }) => s.size)).toEqual([[1, 1], undefined]);
  await rm(src, { recursive: true });
});
