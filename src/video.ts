// `slideguide video`: plays the built guide in headless Chrome, one slide after the other, and encodes what it shows with ffmpeg.
// Chrome is driven over its own debugging protocol, so this needs no browser automation library. Chrome and ffmpeg are needed only here.
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { build } from "./build.ts";

/** Seconds a slide stays after its steps are done. */
const HOLD_S = 3;
/** Output pixels per CSS pixel. */
const SCALE = 1.5;
const CAPTION = 90; // CSS pixels under the picture

/** The frame in CSS pixels: the first picture's shape plus the caption. Multiples of 4, so the output's sides are even. */
export function frameSize(image: [number, number] | undefined) {
  const even = (n: number) => Math.floor(n / 4) * 4;
  if (!image) return { width: 1280, height: 720, scale: SCALE };
  const width = even(Math.min(1280, Math.max(640, image[0])));
  const shot = Math.min(width * 1.25, Math.max(width * 0.4, (width * image[1]) / image[0]));
  return { width, height: even(Math.round(shot) + CAPTION), scale: SCALE };
}

/** ffmpeg's concat list: each frame lasts until the next one, the last until `end` (seconds). The demuxer ignores the last
 * duration unless its file is repeated. */
export function concatList(frames: { file: string; at: number }[], end: number): string {
  const lines = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.at ?? end) - f.at).toFixed(3)}\n`);
  return `ffconcat version 1.0\n${lines.join("")}file '${frames.at(-1)!.file}'\n`;
}

export function findChrome(): string | undefined {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const found = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"].map((n) => Bun.which(n)).find(Boolean);
  return found ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p) => existsSync(p));
}

type Event = (params: any) => void;

/** Starts headless Chrome with one tab, and returns how to send it protocol commands. */
async function openTab(chrome: string, profile: string) {
  const root = process.getuid?.() === 0 ? ["--no-sandbox"] : []; // Chrome refuses to sandbox as root (containers, CI)
  const proc = Bun.spawn([chrome, "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--mute-audio", "--no-first-run", ...root, "about:blank"], { stdout: "ignore", stderr: "ignore" });
  const portFile = join(profile, "DevToolsActivePort"); // Chrome writes its port here once it listens
  let port = "";
  for (let i = 0; i < 300 && !port; i++) {
    port = await Bun.file(portFile).text().then((t) => t.split("\n")[0]!, () => "");
    if (!port) {
      if (proc.exitCode !== null) break;
      await Bun.sleep(100);
    }
  }
  const close = async () => {
    proc.kill();
    await proc.exited;
  };
  try {
    if (!port) throw new Error(`Chrome did not start: ${chrome}`);
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    const ws = new WebSocket(targets.find((t) => t.type === "page")!.webSocketDebuggerUrl);
    await new Promise((ok, fail) => ((ws.onopen = ok), (ws.onerror = () => fail(new Error("Could not connect to Chrome")))));
    let id = 0;
    const waiting = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>();
    const events = new Map<string, Event>();
    ws.onmessage = (m) => {
      const data = JSON.parse(String(m.data));
      if (data.method) return events.get(data.method)?.(data.params);
      const call = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) call?.fail(new Error(data.error.message));
      else call?.ok(data.result);
    };
    ws.onclose = () => waiting.forEach((c) => c.fail(new Error("Chrome closed")));
    const send = (method: string, params: object = {}) =>
      new Promise<any>((ok, fail) => {
        waiting.set(++id, { ok, fail });
        ws.send(JSON.stringify({ id, method, params }));
      });
    /** Runs an expression in the page, waiting for its promise. */
    const run = async (expression: string) => {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    return { send, run, on: (method: string, fn: Event) => events.set(method, fn), close };
  } catch (e) {
    await close();
    throw e;
  }
}

// In the page: mount the guide, and resolve when a slide says its steps are done.
const page = (css: boolean) => `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<link rel="stylesheet" href="/slideguide.css">${css ? '<link rel="stylesheet" href="/style.css">' : ""}
<style>
html,body{margin:0;width:100vw;height:100vh;overflow:hidden;background:#fff;font-family:system-ui,sans-serif}
#guide{width:100%;height:100%}
.sg .sg-viewport{border:0;border-radius:0}
.sg .sg-caption{height:${CAPTION}px;min-height:0;padding:0 32px;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:22px}
.sg .sg-arrow,.sg .sg-dots,.sg .sg-replay{display:none}
</style>
<div id="guide"></div><script src="/slideguide.js"></script>
<script>
const el = document.getElementById("guide");
let wake, done = 0, seen = 0;
el.addEventListener("sg:done", () => { done++; wake?.(); });
const slideDone = () => new Promise((ok, fail) => {
  const timer = setTimeout(() => fail(new Error("a slide never finished: does its image load?")), 300000);
  wake = () => { if (done > seen) { seen = done; clearTimeout(timer); ok(); } };
  wake();
});
let guide;
const load = async () => {
  guide = await (await fetch("/guide.json")).json();
  const images = await Promise.all(guide.slides.map(async (s) => {
    const i = new Image();
    i.src = s.image;
    await i.decode().catch(() => { throw new Error("could not load " + s.image); });
    return i;
  }));
  return [images[0].naturalWidth, images[0].naturalHeight]; // the frame's shape, for any format or an https:// picture
};
const start = () => {
  window.slideguide.mount(el, guide, { base: "", config: window.slideguide.config });
  for (const i of el.querySelectorAll("img")) i.loading = "eager";
};
const next = () => el.querySelector(".sg-next").click();
</script>`;

/** Records the guide in `file` as an H.264 MP4 at `out`. */
export async function video(file: string, out: string): Promise<{ slides: number }> {
  const chrome = findChrome();
  if (!chrome) throw new Error("slideguide video needs Chrome or Chromium: install it, or set CHROME_PATH to its program");
  if (!Bun.which("ffmpeg")) throw new Error("slideguide video needs ffmpeg on your PATH");
  const tmp = await mkdtemp(join(tmpdir(), "slideguide-video-"));
  let server: ReturnType<typeof Bun.serve> | undefined;
  let tab: Awaited<ReturnType<typeof openTab>> | undefined;
  try {
    const site = join(tmp, "site");
    const source = dirname(resolve(file));
    const json = (await build([file], site)).guides[0]!.guide;
    const guide = (await Bun.file(join(site, json)).json()) as { slides: unknown[] };
    await Bun.write(join(site, "guide.json"), JSON.stringify(guide));
    const style = join(source, "style.css"); // the preview loads it, so the video looks the same
    const css = await Bun.file(style).exists();
    await Bun.write(join(site, "index.html"), page(css));
    server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(req) {
        const path = decodeURIComponent(new URL(req.url).pathname);
        // The built files first, then the guide's folder (what style.css points at); nothing outside them.
        for (const root of [site, source]) {
          const at = resolve(root, "." + (path === "/" ? "/index.html" : path));
          if (at.startsWith(root + sep) && (await Bun.file(at).exists())) return new Response(Bun.file(at));
        }
        return new Response("Not found", { status: 404 });
      },
    });

    tab = await openTab(chrome, join(tmp, "profile"));
    const { send, run, on } = tab;
    await send("Page.enable");
    const loaded = new Promise<void>((ok) => on("Page.loadEventFired", () => ok()));
    await send("Page.navigate", { url: `http://127.0.0.1:${server.port}/` });
    await loaded;
    const size = frameSize(await run("load()"));
    await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: false });

    const frames: { file: string; at: number }[] = [];
    const writes: Promise<unknown>[] = [];
    let first: number | undefined;
    on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      first ??= metadata.timestamp as number;
      const frame = join(tmp, `${String(frames.length).padStart(6, "0")}.jpg`);
      frames.push({ file: frame, at: metadata.timestamp - first });
      writes.push(Bun.write(frame, Buffer.from(data, "base64")));
      send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    const width = size.width * size.scale;
    const height = size.height * size.scale;
    await send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width, maxHeight: height });
    await run("start()");
    for (let i = 0; i < guide.slides.length; i++) {
      if (i) await run("next()");
      await run("slideDone()");
      await Bun.sleep(HOLD_S * 1000);
    }
    await send("Page.stopScreencast");
    if (!frames.length) throw new Error("Chrome sent no picture to record");
    const end = Math.max(Date.now() / 1000 - first!, frames.at(-1)!.at + 0.1);
    await Promise.all(writes);

    await Bun.write(join(tmp, "list.txt"), concatList(frames, end));
    await mkdir(dirname(resolve(out)), { recursive: true });
    const filter = `scale=${width}:${height}:flags=lanczos,fps=30,format=yuv420p`;
    await Bun.$`ffmpeg -y -loglevel error -f concat -safe 0 -i ${join(tmp, "list.txt")} -vf ${filter} -c:v libx264 -crf 18 -movflags +faststart ${resolve(out)}`.quiet();
    return { slides: guide.slides.length };
  } finally {
    await tab?.close();
    await server?.stop(true);
    await rm(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Where the video goes without --out: next to where the command runs, named after the guide. */
export const defaultOut = (file: string) => basename(file, extname(file)) + ".mp4";
