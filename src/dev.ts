import { watch } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { loadGuide } from "./load.ts";

const page = `<!doctype html><meta charset="utf-8"><title>slideguide</title>
<style>body{font:16px system-ui;margin:0;padding:2rem;background:#f4f4f5}
.slide{max-width:960px;margin:0 auto 2rem}.slide img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 12px #0003}
.slide p{margin:.75rem 0 0}.err{white-space:pre-wrap;color:#b00020;background:#fee;padding:1rem;border-radius:8px}</style>
<h1 id="t"></h1><div id="app"></div>
<script>
const app = document.getElementById("app");
async function render() {
  const r = await fetch("/guide.json"), d = await r.json();
  app.replaceChildren();
  if (d.error) { const e = document.createElement("div"); e.className = "err"; e.textContent = d.error; app.append(e); return; }
  document.getElementById("t").textContent = d.guide.title ?? "";
  for (const s of d.guide.slides) {
    const el = document.createElement("div"); el.className = "slide";
    const img = document.createElement("img"); img.src = "/files/" + encodeURI(s.image) + "?t=" + Date.now();
    const p = document.createElement("p"); p.innerHTML = s.caption ?? "";
    el.append(img, p); app.append(el);
  }
}
render();
new EventSource("/events").onmessage = render;
</script>`;

/** Live preview: serves the guide and reloads the page when the file or an image changes. */
export function dev(file: string, port = 3000) {
  const path = resolve(file);
  const root = dirname(path);
  const clients = new Set<ReadableStreamDefaultController>();
  const enc = new TextEncoder();
  let timer: Timer | undefined;
  watch(root, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((c) => c.enqueue(enc.encode("data: reload\n\n"))), 50);
  });

  const server = Bun.serve({
    port,
    idleTimeout: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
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
