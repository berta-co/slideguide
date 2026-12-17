import { copyFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHighlighter } from "shiki";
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
const images = [...new Bun.Glob("*.{avif,png,jpg,jpeg,webp,gif,svg}").scanSync(example)].sort();
for (const image of images) await copyFile(join(example, image), join(dist, "assets", image));
await Bun.write(join(dist, "assets", "images.json"), JSON.stringify(images));

// The player and the example's config (its transitions), as one script.
const bundle = await Bun.build({ entrypoints: [join(root, "site/main.ts")], outdir: dist, target: "browser", minify: true, naming: "main.js" });
if (!bundle.success) throw new Error(bundle.logs.join("\n"));

// Each example guide becomes one demo block: an editor (the guide and the stylesheet, as tabs) beside the real player.
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const baseCss = (await Bun.file(join(root, "site/demo.css")).text()).trim();
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)}\u00a0KB` : `${(bytes / 1024 / 1024).toFixed(1)}\u00a0MB`);
let n = 0;
async function demo(file: string): Promise<string> {
  const id = `demo-${++n}`;
  // A guide may add to the stylesheet: site/demo-<name>.css.
  const extra = Bun.file(join(root, `site/demo-${file.replace(/\.yml$/, "")}.css`));
  const css = baseCss + ((await extra.exists()) ? "\n" + (await extra.text()).trimEnd() : "");
  // The schema comment is for editors, not for the page.
  const yaml = (await Bun.file(join(example, file)).text()).split("\n").filter((l) => !l.startsWith("# yaml-language-server")).join("\n").trim();
  const guide = await loadGuide(join(example, file));
  const title = guide.title ?? file;
  // What the demo takes: the guide file plus each image it uses once (a remote image is not ours to count).
  const local = [...new Set(guide.slides.map((s) => s.image).filter((i) => !/^https:\/\//.test(i)))];
  const imageBytes = (await Promise.all(local.map((i) => Bun.file(join(example, i)).size))).reduce((a, b) => a + b, 0);
  const fileBytes = Bun.file(join(example, file)).size;
  const kinds = [...new Set(local.map((i) => i.split(".").pop()!.toUpperCase()))].join(" and ");
  const taking = `<p class="size"><strong>${size(imageBytes + fileBytes)}</strong><span>${local.length}\u00a0\u00d7\u00a0${kinds} + ${file}</span></p>`;
  const field = (kind: string, name: string, text: string, hidden: boolean) =>
    `<textarea id="${id}-${kind}" data-kind="${kind}" aria-labelledby="${id}-tab-${kind}" aria-describedby="${id}-status" spellcheck="false" autocomplete="off" autocapitalize="off"${hidden ? " hidden" : ""}>${escape(text)}</textarea>`;
  return `<section class="hero" data-demo="${id}"${n > 1 ? " data-play-when-visible" : ""} aria-label="${escape(title)}">
    <div class="editor">
      <div class="editor-bar">
        <div class="tabs" role="tablist" aria-label="Files">
          <button type="button" role="tab" class="tab" id="${id}-tab-yaml" aria-controls="${id}-yaml" aria-selected="true">${file}</button>
          <button type="button" role="tab" class="tab" id="${id}-tab-css" aria-controls="${id}-css" aria-selected="false" tabindex="-1">style.css</button>
        </div>
        <button type="button" class="reset">Reset</button>
      </div>
      ${field("yaml", file, yaml, false)}
      ${field("css", "style.css", css, true)}
      <p class="status" id="${id}-status" role="status">Edit the file and the slideshow follows.</p>
    </div>
    <div class="stage">
      <div class="demo" id="${id}-demo" aria-label="${escape(title)}, playing"></div>
      ${taking}
      <p class="caption">Plays the ${file} you see, and updates as you type. Images: <code class="images"></code>, or any <code>https://</code> URL.</p>
    </div>
  </section>`;
}

let html = await Bun.file(join(root, "site/index.html")).text();
for (const m of [...html.matchAll(/<!--DEMO:([\w.-]+)-->/g)]) html = html.replace(m[0], await demo(m[1]!));

// Code blocks: `<pre><code class="language-x">` becomes highlighted at build time (no script on the page for it) and gets a copy button.
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const highlighter = await createHighlighter({ themes: ["github-dark"], langs: ["sh", "html", "yaml", "css", "ts"] });
let blocks = 0;
html = html.replace(/<pre><code class="language-(\w+)">([\s\S]*?)<\/code><\/pre>/g, (_, lang: string, code: string) => {
  const id = `code-${++blocks}`;
  // Shiki's own <pre> carries a background and fonts; the page's CSS decides those, so only its colored tokens are kept.
  const tokens = highlighter.codeToHtml(unescape(code), { lang, theme: "github-dark" }).match(/<code>([\s\S]*)<\/code>/)![1]!;
  return `<div class="code" data-lang="${lang}"><pre><code id="${id}">${tokens}</code></pre><button type="button" class="copy" data-copy="#${id}" aria-label="Copy code">Copy</button></div>`;
});
await Bun.write(join(dist, "index.html"), html);
await copyFile(join(root, "site/site.css"), join(dist, "site.css"));
await copyFile(join(root, "site/berta-logo.svg"), join(dist, "berta-logo.svg"));
await copyFile(join(root, "site/og.png"), join(dist, "og.png"));
await mkdir(join(dist, "art"), { recursive: true });
for (const file of new Bun.Glob("*.svg").scanSync(join(root, "site/art"))) await copyFile(join(root, "site/art", file), join(dist, "art", file));
await Bun.write(join(dist, "robots.txt"), "User-agent: *\nAllow: /\n\nSitemap: https://berta-co.github.io/slideguide/sitemap.xml\n");
await Bun.write(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://berta-co.github.io/slideguide/</loc></url></urlset>\n`);
await Bun.write(join(dist, ".nojekyll"), "");
console.log(`Built ${dist}`);
