import { watch } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { loadGuide } from "./load.ts";
import { writeGuideSchema } from "./json-schema.ts";
import { findConfig } from "./load-config.ts";

const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>slideguide</title>
<link id="user-css" rel="stylesheet" href="/style.css">
<style>
:where(body){margin:0;padding:1.5rem;background:#f4f5f7;color:#17202e;font-family:system-ui,sans-serif}
:where(h1){margin:0 0 1rem;font-size:1.25rem;text-align:center}
/* The frame takes the first screenshot's shape (--ar), so nothing is cropped, as large as the window allows. */
:where(#guide){--w:min(960px,var(--nw,960px),100vw - 3rem,(100vh - 13rem) * var(--ar,1.6));width:var(--w);height:calc(var(--w) / var(--ar,1.6) + 5.25rem);margin:0 auto}
</style>
<h1 id="t"></h1><div id="guide"></div>
<script type="module">
import * as sg from "/player.js";
const app = document.getElementById("guide");
let ctl;
const fail = (message) => { ctl = undefined; const e = document.createElement("div"); e.className = "err"; e.textContent = message; app.replaceChildren(e); };
async function render() {
  document.getElementById("user-css").href = "/style.css?t=" + Date.now();
  const d = await (await fetch("/guide.json")).json();
  if (sg.error) return fail(sg.error);
  if (d.error) return fail(d.error);
  document.getElementById("t").textContent = d.guide.title ?? "";
  const first = new Image();
  first.src = new URL(d.guide.slides[0].image, location.origin + "/files/").href;
  await first.decode().then(() => { app.style.setProperty("--ar", first.naturalWidth / first.naturalHeight); app.style.setProperty("--nw", first.naturalWidth + "px"); }, () => {});
  ctl = sg.mount(app, d.guide, { base: "/files/", bust: "?t=" + Date.now(), start: ctl?.index ?? 0, config: sg.config });
}
await render();
// The guide or an image changed ("message"), or the server itself restarted after a code change (a reconnect).
const events = new EventSource("/events");
let opened = false;
events.onmessage = render;
events.onopen = () => { if (opened) location.reload(); opened = true; };
</script>`;

const srcDir = new URL(".", import.meta.url).pathname;
/**
 * The player and the guide folder's slideguide.config.* (if any), bundled for the browser on every request, so an edit to either
 * shows on the next reload. A config that does not build is reported in the page instead of leaving it blank.
 */
async function player(root: string): Promise<string> {
  const config = await findConfig(root);
  const entry =
    `export { mount } from ${JSON.stringify(srcDir + "player.ts")};\n` +
    `import config from ${JSON.stringify(config ?? srcDir + "defaults.ts")};\nexport { config };`; // no config of its own: the default one
  try {
    const r = await Bun.build({ entrypoints: ["slideguide-entry.ts"], files: { "slideguide-entry.ts": entry }, target: "browser" });
    if (!r.success) throw new Error(r.logs.join("\n"));
    return await r.outputs[0]!.text();
  } catch (e) {
    // Bun reports a failed build as an AggregateError whose own message says nothing; the reasons are in `errors`.
    const reasons = e instanceof AggregateError ? e.errors.map((x) => x?.message ?? String(x)) : [e instanceof Error ? e.message : String(e)];
    return `export const error = ${JSON.stringify(reasons.join("\n"))}; export const mount = null; export const config = {};`;
  }
}

/** Live preview: serves the guide and reloads the page when the file or an image changes. */
export function dev(file: string, port = 3000) {
  const path = resolve(file);
  const root = dirname(path);
  const clients = new Set<ReadableStreamDefaultController>();
  const enc = new TextEncoder();
  let timer: Timer | undefined;
  const reload = () => {
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((c) => c.enqueue(enc.encode("data: reload\n\n"))), 50);
  };
  // With a config, keep schema.json (the editor's schema) in step with its transitions: at start and when the config changes.
  const syncSchema = async () => {
    if (!(await findConfig(root))) return;
    try {
      const { path, changed } = await writeGuideSchema(root);
      if (changed) console.log(`Updated ${path}`);
    } catch (e) {
      console.error(`schema.json not updated: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  void syncSchema();
  watch(root, { recursive: true }, (_, name) => {
    if (/^slideguide\.config\./.test(name ?? "")) void syncSchema();
    reload();
  }); // the guide, its images, its style.css and its config
  watch(srcDir, { recursive: true }, (_, name) => /(^|\/)(player|render|config|defaults|plan|transitions\/|steps\/)/.test(name ?? "") && reload()); // the player itself, while working on slideguide

  const server = Bun.serve({
    port,
    idleTimeout: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
      // The author's styles: style.css next to the guide, if there is one. The player brings none of its own look.
      if (url.pathname === "/style.css") {
        const css = Bun.file(resolve(root, "style.css"));
        return new Response((await css.exists()) ? css : "", { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "no-store" } });
      }
      if (url.pathname === "/player.js") return new Response(await player(root), { headers: { "content-type": "text/javascript; charset=utf-8" } });
      if (url.pathname === "/guide.json") {
        try {
          return Response.json({ guide: await loadGuide(path) });
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : String(e) });
        }
      }
      if (url.pathname === "/events") {
        let ctl: ReadableStreamDefaultController;
        const stream = new ReadableStream({
          start(c) { ctl = c; clients.add(c); c.enqueue(enc.encode(": ok\n\n")); },
          cancel() { clients.delete(ctl); },
        });
        return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
      }
      if (url.pathname.startsWith("/files/")) {
        const file = resolve(root, decodeURIComponent(url.pathname.slice(7)));
        if (!file.startsWith(root + sep)) return new Response("Forbidden", { status: 403 });
        const f = Bun.file(file);
        return (await f.exists()) ? new Response(f, { headers: { "cache-control": "no-store" } }) : new Response("Not found", { status: 404 });
      }
      return new Response("Not found", { status: 404 });
    },
  });
  return server;
}
