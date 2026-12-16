import { copyFile, mkdir } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { findConfig, loadConfig } from "./load-config.ts";
import { loadGuide } from "./load.ts";

const srcDir = new URL(".", import.meta.url).pathname;

/**
 * Builds a guide for a web page into `out`: `slideguide.js` (the player plus the guide folder's config; the same for every
 * guide that shares the folder's config), `<name>.json` (the validated guide) and a copy of each local image it uses.
 * A page then needs `<div data-slideguide="<name>.json"></div>` and `<script src="slideguide.js" defer></script>`.
 */
export async function build(file: string, out: string): Promise<{ script: string; guide: string; images: string[] }> {
  const path = resolve(file);
  const root = dirname(path);
  const outDir = resolve(out);
  const guide = await loadGuide(path);
  await loadConfig(root); // fail with a clear message before bundling a config that does not load

  await mkdir(outDir, { recursive: true });
  const images = [...new Set(guide.slides.map((s) => s.image).filter((i) => !/^https:\/\//.test(i)))];
  for (const image of images) {
    const from = resolve(root, image);
    if (!from.startsWith(root + sep)) throw new Error(`${image}: an image must be inside the guide's folder`);
    if (!(await Bun.file(from).exists())) throw new Error(`${image}: no such file next to the guide`);
    const to = join(outDir, relative(root, from));
    await mkdir(dirname(to), { recursive: true });
    await copyFile(from, to);
  }
  const name = basename(path, extname(path)) + ".json";
  await Bun.write(join(outDir, name), JSON.stringify(guide));

  const config = await findConfig(root);
  const entry = `import { embed } from ${JSON.stringify(srcDir + "embed.ts")};\nimport config from ${JSON.stringify(config ?? srcDir + "defaults.ts")};\nwindow.slideguide = embed(config);`;
  const bundle = await Bun.build({ entrypoints: ["slideguide-entry.ts"], files: { "slideguide-entry.ts": entry }, target: "browser", format: "iife", minify: true });
  if (!bundle.success) throw new Error(bundle.logs.join("\n"));
  await Bun.write(join(outDir, "slideguide.js"), bundle.outputs[0]!);
  return { script: "slideguide.js", guide: name, images };
}
