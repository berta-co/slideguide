import { copyFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { loadGuide } from "../src/load.ts";

/** Builds the web page into site/dist: the page, its styles, the real player bundled with the example's config, and the example guide. */
const root = new URL("../", import.meta.url).pathname;
const dist = join(root, "site/dist");
const example = join(root, "example");

await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, "assets"), { recursive: true });

// The example guide, validated against its own config, as JSON for the player; its images next to it.
const guide = await loadGuide(join(example, "guide.yml"));
await Bun.write(join(dist, "guide.json"), JSON.stringify(guide));
// Every image in the example folder is served, and listed so the editor can tell what a guide may use.
const images = [...new Bun.Glob("*.{png,jpg,jpeg,webp,gif,svg}").scanSync(example)].sort();
for (const image of images) await copyFile(join(example, image), join(dist, "assets", image));
await Bun.write(join(dist, "assets", "images.json"), JSON.stringify(images));

// The player and the example's config (its transitions), as one script.
const bundle = await Bun.build({ entrypoints: [join(root, "site/main.ts")], outdir: dist, target: "browser", minify: true, naming: "main.js" });
if (!bundle.success) throw new Error(bundle.logs.join("\n"));

// Every example guide is offered in the editor (guide.yml first). The schema comment is for editors, not for the page.
const files = [...new Bun.Glob("*.yml").scanSync(example)].sort((a, b) => (a === "guide.yml" ? -1 : b === "guide.yml" ? 1 : a.localeCompare(b)));
const examples = await Promise.all(
  files.map(async (file) => {
    const text = (await Bun.file(join(example, file)).text()).split("\n").filter((l) => !l.startsWith("# yaml-language-server")).join("\n").trim();
    return { file, title: (await loadGuide(join(example, file))).title ?? file, yaml: text };
  }),
);
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const yaml = escape(examples[0]!.yaml);
const data = JSON.stringify(examples).replace(/</g, "\\u003c");

const html = (await Bun.file(join(root, "site/index.html")).text()).replace("<!--GUIDE_YAML-->", yaml).replace("<!--EXAMPLES-->", data);
await Bun.write(join(dist, "index.html"), html);
await copyFile(join(root, "site/site.css"), join(dist, "site.css"));
await Bun.write(join(dist, ".nojekyll"), "");
console.log(`Built ${dist}`);
