import { watch } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { loadGuide } from "./load.ts";

const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>slideguide</title>
<link id="user-css" rel="stylesheet" href="/style.css">
<style>:where(#guide){width:min(960px,100%);height:70vh}</style>
<h1 id="t"></h1><div id="guide"></div>
<script type="module">
import { mount } from "/player.js";
const app = document.getElementById("guide");
let ctl;
async function render() {
  document.getElementById("user-css").href = "/style.css?t=" + Date.now();
  const d = await (await fetch("/guide.json")).json();
  if (d.error) { ctl = undefined; const e = document.createElement("div"); e.className = "err"; e.textContent = d.error; app.replaceChildren(e); return; }
  document.getElementById("t").textContent = d.guide.title ?? "";
  ctl = mount(app, d.guide, { base: "/files/", bust: "?t=" + Date.now(), start: ctl?.index ?? 0 });
}
await render();
// The guide or an image changed ("message"), or the server itself restarted after a code change (a reconnect).
const events = new EventSource("/events");
let opened = false;
events.onmessage = render;
events.onopen = () => { if (opened) location.reload(); opened = true; };
</script>`;

const srcDir = new URL(".", import.meta.url).pathname;
/** The player, bundled for the browser on every request, so an edit to player.ts or player.css shows on the next reload. */
const player = () =>
  Bun.build({ entrypoints: [srcDir + "player.ts"], target: "browser" }).then((r) => {
    if (!r.success) throw new Error(r.logs.join("\n"));
    return r.outputs[0]!.text();
  });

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
  watch(root, { recursive: true }, reload); // the guide, its images and its style.css
  watch(srcDir, (_, name) => /^player\./.test(name ?? "") && reload()); // the player itself, while working on slideguide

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
      if (url.pathname === "/player.js") return new Response(await player(), { headers: { "content-type": "text/javascript; charset=utf-8" } });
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
