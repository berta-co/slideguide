import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { serve } from "./server.ts";

setDefaultTimeout(30_000); // a browser starting on a CI machine can be slow
const chrome = Bun.which(process.env.CHROME ?? "google-chrome") ?? Bun.which("chromium");

let server: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => (server = await serve(0)));
afterAll(() => server?.stop(true));

test("the server's HTML has the captions, alt text, image sizes and stylesheet before any script runs", async () => {
  const html = await (await fetch(server.url)).text();
  expect(html).toContain('<link rel="stylesheet" href="/slideguide.css">');
  expect(html).toContain("<slide-guide ");
  expect(html).toMatch(/<img src="\/guide\/form-1\.avif" alt="[^"<]+" width="2048" height="1360"/);
  expect(html).toContain('class="sg-caption"');
});

describe.skipIf(!chrome)("in a browser", () => {
  let view: Bun.WebView;
  const js = <T>(code: string) => view.evaluate(code) as Promise<T>;
  /** Waits until the page-side expression is truthy. */
  async function until(code: string) {
    for (let i = 0; i < 100; i++) {
      if (await js(code)) return;
      await Bun.sleep(50);
    }
    throw new Error(`never true: ${code}`);
  }
  async function open(path = "/") {
    await view.navigate(new URL(path, server.url).href);
    await until("customElements.get('slide-guide') && document.querySelector('.sg')");
  }
  const current = "[...document.querySelectorAll('.sg-slide')].findIndex(s => s.classList.contains('sg-current'))";
  const marks = "document.querySelectorAll('.sg-current .sg-layer *').length";

  beforeAll(() => {
    view = new Bun.WebView({ backend: { type: "chrome", ...(chrome && { path: chrome }), ...(process.env.CI && { argv: ["--no-sandbox"] }) }, width: 900, height: 700 });
  });
  afterAll(() => view?.close());

  test("the server's nodes are kept and get the behavior: steps play, controls work", async () => {
    await view.navigate(new URL("/?late", server.url).href); // the script is added by hand, after the nodes are marked
    await js("document.querySelectorAll('.sg, .sg img').forEach(n => n.dataset.server = '')");
    await js("new Promise(r => { const s = document.createElement('script'); s.src = '/slideguide.js'; s.onload = () => r(1); document.head.append(s); })");
    await until(`${marks} > 0`);
    expect(await js("document.querySelectorAll('.sg[data-server]').length")).toBe(1);
    expect(await js("document.querySelectorAll('.sg img[data-server]').length")).toBe(4);
    await js("document.querySelector('.sg-next').click()");
    expect(await js(current)).toBe(1);
    expect(await js("document.querySelector('.sg-prev').disabled")).toBe(false);
  });

  test("the slideshow fills the element around it and the stylesheet comes from the link alone", async () => {
    await open();
    expect(await js("document.querySelector('.sg').getBoundingClientRect().height")).toBe(500);
    expect(await js("document.getElementById('sg-style')")).toBeNull();
  });

  test("removing the element removes what was added, keeps the markup, and adding it back works again", async () => {
    await open();
    await until(`${marks} > 0`);
    await js("(window.el = document.querySelector('slide-guide'), window.nodes = el.querySelectorAll('*').length - el.querySelectorAll('.sg-layer *').length, el.remove())");
    expect(await js("el.querySelectorAll('.sg-layer *').length")).toBe(0);
    expect(await js("el.querySelectorAll('*').length === nodes")).toBe(true);
    await js("el.querySelector('.sg-next').click()"); // the listener is gone
    expect(await js(current.replace("document", "el"))).toBe(0);
    await js("document.getElementById('box').append(el)");
    await until(`${marks} > 0`);
    await js("el.querySelector('.sg-next').click()");
    expect(await js(current)).toBe(1); // one listener, not two
  });

  test("attaching twice adds the behavior once", async () => {
    await open();
    expect(await js("window.slideguide.attach(document.querySelector('slide-guide')) === document.querySelector('slide-guide').controller")).toBe(true);
    await js("document.querySelector('.sg-next').click()");
    expect(await js(current)).toBe(1);
  });

  test("a slideshow far below the screen waits until the reader gets near it", async () => {
    await open("/?far");
    await Bun.sleep(400);
    expect(await js(marks)).toBe(0);
    expect(await js("document.querySelectorAll('img[loading=eager]').length")).toBe(0);
    await js("document.querySelector('slide-guide').scrollIntoView()");
    await until(`${marks} > 0`);
  });

  test("mount() in an empty element still works on its own, with no stylesheet linked", async () => {
    await open("/?client");
    await until(`${marks} > 0`);
    expect(await js("!!document.getElementById('sg-style')")).toBe(true);
    await js("document.querySelector('.sg-next').click()");
    expect(await js(current)).toBe(1);
  });
});
