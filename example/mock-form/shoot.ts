// Takes a screenshot of each page of the mock form with headless Chrome, encodes it as AVIF (ImageMagick) into ../, and prints where
// the marked elements (data-sg="...") are, as fractions of the screenshot: the numbers a guide's steps use.
//   bun example/mock-form/shoot.ts            (CHROME=/path/to/chrome to choose the browser; AVIF_QUALITY=45 to tune)
import { join } from "node:path";

const dir = import.meta.dir;
const [W, H] = [1024, 680];
const quality = process.env.AVIF_QUALITY ?? "45";
const pages = ["index.html", "2.html", "3.html", "4.html"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const port = 9400 + Math.floor(Math.random() * 500);
const profile = await Bun.$`mktemp -d`.text();
const chrome = Bun.spawn([process.env.CHROME ?? "google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile.trim()}`, "about:blank"], { stdout: "ignore", stderr: "ignore" });
try {
  let tabs: any[] = [];
  for (let i = 0; i < 40 && !tabs.length; i++) { try { tabs = await (await fetch(`http://localhost:${port}/json`)).json(); } catch {} await sleep(250); }
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map<number, (v: any) => void>();
  ws.onmessage = (m) => { const d = JSON.parse(String(m.data)); pending.get(d.id)?.(d); };
  const send = (method: string, params = {}) => new Promise<any>((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });

  for (const [n, page] of pages.entries()) {
    await send("Page.navigate", { url: `file://${join(dir, page)}` });
    await sleep(500);
    const png = join(dir, `shot-${n + 1}.png`);
    await Bun.write(png, Buffer.from((await send("Page.captureScreenshot")).result.data, "base64"));
    const avif = join(dir, "..", `form-${n + 1}.avif`);
    await Bun.$`magick ${png} -quality ${quality} ${avif}`;
    await Bun.file(png).delete();
    const boxes = (await send("Runtime.evaluate", { returnByValue: true, expression: `JSON.stringify(Object.fromEntries([...document.querySelectorAll("[data-sg]")].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.sg, [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight].map(v => +v.toFixed(4))]; })))` })).result.result.value;
    console.log(`form-${n + 1}.avif  ${(Bun.file(avif).size / 1024).toFixed(1)} KB  ${boxes}`);
  }
} finally {
  chrome.kill();
}
