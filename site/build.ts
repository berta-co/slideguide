import { copyFile, mkdir, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { loadGuide } from "../src/load.ts";
import { loadConfig } from "../src/load-config.ts";

/** Builds the web page into site/dist: the page, its styles, the real player bundled with the example's config, and the example guide. */
const root = new URL("../", import.meta.url).pathname;
const dist = join(root, "site/dist");
const example = join(root, "example");

await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, "assets"), { recursive: true });

// The example guide, validated against its own config, as JSON for the player; its images next to it.
const guide = await loadGuide(join(example, "guide.yml"));
await Bun.write(join(dist, "guide.json"), JSON.stringify(guide));
for (const slide of guide.slides) {
  if (!/^https:\/\//.test(slide.image)) await copyFile(join(example, slide.image), join(dist, "assets", basename(slide.image)));
}

// The player and the example's config (its transitions), as one script.
const bundle = await Bun.build({ entrypoints: [join(root, "site/main.ts")], outdir: dist, target: "browser", minify: true, naming: "main.js" });
if (!bundle.success) throw new Error(bundle.logs.join("\n"));

// The guide's source, shown beside the demo: step names in the marker color, comments muted.
const stepNames = new Set((await loadConfig(example)).steps?.map((s) => s.name));
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const yaml = (await Bun.file(join(example, "guide.yml")).text())
  .split("\n")
  .filter((line) => !line.startsWith("# yaml-language-server"))
  .map((line) => {
    const [code = "", ...comment] = line.split(/(?<=\S)\s+(?=#)/);
    const marked = escape(code).replace(/^(\s*- )(\w+)(:)/, (m, a, name, b) => (stepNames.has(name) ? `${a}<span class="step">${name}</span>${b}` : m));
    return comment.length ? `${marked}  <span class="comment">${escape(comment.join(" "))}</span>` : marked;
  })
  .join("\n")
  .trim();

const html = (await Bun.file(join(root, "site/index.html")).text()).replace("<!--GUIDE_YAML-->", yaml);
await Bun.write(join(dist, "index.html"), html);
await copyFile(join(root, "site/site.css"), join(dist, "site.css"));
await Bun.write(join(dist, ".nojekyll"), "");
console.log(`Built ${dist}`);
