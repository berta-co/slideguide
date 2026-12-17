import { copyFile, mkdir } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { imageSize } from "./image-size.ts";
import { findConfig, loadConfig } from "./load-config.ts";
import { loadGuide } from "./load.ts";

/**
 * The page never validates: `build` has already checked each guide and written it with its defaults applied. Steps and transitions
 * only declare their params with zod (for the CLI and the editor schema), so in the script `zod` is replaced by this stand-in,
 * where every call just returns itself. That keeps most of the weight (zod) out of the script. A config's own code must not call
 * `.parse()` in the browser.
 */
const NO_ZOD = `const any = new Proxy(function () {}, { get: (_, k) => (k === "then" ? undefined : any), apply: () => any });\nexport const z = any;\nexport default any;`;
const withoutZod: Bun.BunPlugin = {
  name: "without-zod",
  setup(b) {
    b.onResolve({ filter: /^zod$/ }, () => ({ path: "zod", namespace: "no-zod" }));
    b.onLoad({ filter: /.*/, namespace: "no-zod" }, () => ({ contents: NO_ZOD, loader: "js" }));
  },
};

const srcDir = new URL(".", import.meta.url).pathname;

/**
 * Builds guides for a web page into `out`: `slideguide.js` (the player plus the guides' config), `slideguide.css` (to link from a
 * page with server-rendered guides), and for each guide `<name>.json` (the validated guide, with the size of each local image) with a copy of each local image it uses in the folder `<name>/`, so guides never overwrite each other's images.
 * All the guides must use the same `slideguide.config.*` (or none). A page then needs `<div data-slideguide="<name>.json"></div>` and
 * `<script src="slideguide.js" defer></script>`.
 */
export async function build(files: string[], out: string): Promise<{ script: string; guides: { guide: string; images: string[] }[] }> {
  if (!files.length) throw new Error("Give at least one guide to build");
  const outDir = resolve(out);
  const paths = files.map((f) => resolve(f));
  const names = paths.map((p) => basename(p, extname(p)));
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`Two guides are named "${twice}": their output would overwrite each other. Rename one`);

  // One script serves every guide, so they must agree on the config. Each is validated against it first.
  const configs = await Promise.all(paths.map((p) => findConfig(dirname(p))));
  const config = configs[0];
  const other = configs.findIndex((c) => c !== config);
  if (other > 0) {
    throw new Error(`${files[0]} and ${files[other]} use different configs (${config ?? "the default"} and ${configs[other] ?? "the default"}): build them separately into different folders`);
  }
  const { transitions = [] } = await loadConfig(dirname(paths[0]!)); // fail with a clear message before bundling a config that does not load
  const guides = await Promise.all(paths.map((p) => loadGuide(p)));

  await mkdir(outDir, { recursive: true });
  const built: { guide: string; images: string[] }[] = [];
  for (const [i, guide] of guides.entries()) {
    const root = dirname(paths[i]!);
    const images = [...new Set(guide.slides.map((s) => s.image).filter((img) => !/^https:\/\//.test(img)))];
    const sizes = new Map<string, [number, number] | undefined>();
    for (const image of images) {
      const from = resolve(root, image);
      if (!from.startsWith(root + sep)) throw new Error(`${image}: an image must be inside the guide's folder`);
      if (!(await Bun.file(from).exists())) throw new Error(`${image}: no such file next to ${files[i]}`);
      const to = join(outDir, names[i]!, relative(root, from));
      await mkdir(dirname(to), { recursive: true });
      await copyFile(from, to);
      sizes.set(image, imageSize(await Bun.file(from).bytes()));
    }
    // The JSON sits next to the folder of its images, so the player finds them from there.
    const json = { ...guide, slides: guide.slides.map((s) => (/^https:\/\//.test(s.image) ? s : { ...s, image: `${names[i]}/${s.image}`, size: sizes.get(s.image) })) };
    await Bun.write(join(outDir, names[i] + ".json"), JSON.stringify(json));
    built.push({ guide: names[i] + ".json", images });
  }

  const entry = `import { embed } from ${JSON.stringify(srcDir + "embed.ts")};\nimport config from ${JSON.stringify(config ?? srcDir + "defaults.ts")};\nwindow.slideguide = embed(config);`;
  const bundle = await Bun.build({ entrypoints: ["slideguide-entry.ts"], files: { "slideguide-entry.ts": entry }, target: "browser", format: "iife", minify: true, plugins: [withoutZod] });
  if (!bundle.success) throw new Error(bundle.logs.join("\n"));
  await Bun.write(join(outDir, "slideguide.js"), bundle.outputs[0]!);
  const css = [await Bun.file(srcDir + "player.css").text(), ...transitions.flatMap((t) => (t.css ? [t.css] : []))];
  await Bun.write(join(outDir, "slideguide.css"), css.join("\n"));
  return { script: "slideguide.js", guides: built };
}
