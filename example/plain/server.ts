// Server rendering with no framework: `toHtml()` puts the slideshow in the page's HTML, and slideguide.js (from `slideguide build`)
// adds the behavior.   bun example/plain/server.ts
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { build } from "../../src/build.ts";
import { toHtml } from "../../src/render.ts";

export async function serve(port = 3000) {
  // What `slideguide build example/guide.yml --out <dir>` writes: the script, the stylesheet, the guide as JSON and its images.
  const dir = await mkdtemp(join(tmpdir(), "sg-plain-"));
  await build([join(import.meta.dir, "../guide.yml")], dir);
  const guide = await Bun.file(join(dir, "guide.json")).json();
  const script = `<script src="/slideguide.js" defer></script>`;

  const page = (query: URLSearchParams) => {
    const body = query.has("client")
      ? `<div id="box" data-slideguide="guide.json"></div>` // no server HTML: the script builds it all
      : `<div id="box">${toHtml(guide, { base: "/" })}</div>`;
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>slideguide</title>
${query.has("client") ? "" : `<link rel="stylesheet" href="/slideguide.css">`}
<style>#box { height: 500px; max-width: 800px }${query.has("far") ? " #box { margin-top: 300vh }" : ""}</style>
${body}
${query.has("late") ? "" : script}`;
  };

  return Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/") return new Response(page(url.searchParams), { headers: { "content-type": "text/html; charset=utf-8" } });
      // The script, the stylesheet and the images come from the build folder; nothing outside it is served.
      const path = resolve(dir, "." + decodeURIComponent(url.pathname));
      const file = path.startsWith(dir + sep) ? Bun.file(path) : undefined;
      return file && (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
    },
  });
}

if (import.meta.main) console.log(`http://localhost:${(await serve(Number(process.env.PORT) || 3000)).port}`);
