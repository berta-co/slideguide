import { expect, test } from "bun:test";
import { render, toHtml, type Node } from "./render.ts";

const guide = {
  title: 'Add "a" <contact>',
  slides: [
    { image: "a b.png", caption: "Type <b>Dana &amp; <code>x</code></b> <img src=x onerror=alert(1)>", steps: [{ wait: {} }] },
    { image: "https://example.com/b.png", view: [0.5, 0.5] as [number, number], size: [800, 400] as [number, number] },
  ],
};

const all = (n: Node | string, tag: string): Node[] =>
  typeof n === "string" ? [] : [...(n.tag === tag ? [n] : []), ...n.children.flatMap((c) => all(c, tag))];
const text = (n: Node | string): string => (typeof n === "string" ? n : n.children.map(text).join(""));

test("renders a carousel of slides with the first one current", () => {
  const tree = render(guide);
  expect(tree.attrs).toMatchObject({ class: "sg", "aria-roledescription": "carousel", "aria-label": 'Add "a" <contact>' });
  const slides = all(tree, "div").filter((d) => String(d.attrs.class).startsWith("sg-slide"));
  expect(slides.map((s) => s.attrs.class)).toEqual(["sg-slide sg-current", "sg-slide sg-after"]);
  expect(slides.map((s) => s.attrs.inert)).toEqual([undefined, true]);
  expect(slides[1]!.attrs["aria-label"]).toBe("2 of 2");
});

test("start picks the slide shown first", () => {
  const html = toHtml(guide, { start: 1 });
  expect(html).toContain('class="sg-slide sg-before"');
  expect(html).toContain('class="sg-slide sg-current"');
});

test("captions keep <b> and <code> as nodes; anything else is text", () => {
  const tree = render(guide);
  const caption = all(tree, "p")[0]!;
  expect(all(caption, "b")).toHaveLength(1);
  expect(all(caption, "code")).toHaveLength(1);
  expect(all(caption, "img")).toHaveLength(0);
  expect(text(caption)).toBe("1Type Dana & x <img src=x onerror=alert(1)>");
  expect(all(tree, "img")[0]!.attrs.alt).toBe("Type Dana & x <img src=x onerror=alert(1)>");
});

test("image paths are resolved against base, URLs are left alone, and known sizes are written", () => {
  const [a, b] = all(render(guide, { base: "/g/" }), "img");
  expect(a!.attrs).toMatchObject({ src: "/g/a%20b.png", loading: "lazy" });
  expect(a!.attrs.width).toBeUndefined();
  expect(b!.attrs).toMatchObject({ src: "https://example.com/b.png", width: 800, height: 400 });
  expect(toHtml(guide)).toContain('style="--sg-ar:2;--sg-w:800px"');
});

test("labels can be replaced", () => {
  const html = toHtml(guide, { labels: { previous: "Zurück", slide: (i, n) => `${i} von ${n}` } });
  expect(html).toContain('aria-label="Zurück"');
  expect(html).toContain('aria-label="1 von 2"');
  expect(html).toContain('aria-label="Next"');
});

test("toHtml escapes everything and wraps the slideshow in <slide-guide> with what attach needs", () => {
  const html = toHtml(guide, { playWhenVisible: true });
  expect(html).toStartWith("<slide-guide ");
  expect(html).toEndWith("</slide-guide>");
  expect(html).toContain(" play-when-visible");
  expect(html).not.toContain("<img src=x");
  expect(html).toContain("aria-label=\"Add &quot;a&quot; &lt;contact>\"");
  const data = html.match(/ guide="([^"]*)"/)![1]!.replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  // Only what the behavior needs: captions and images are already in the markup.
  expect(JSON.parse(data)).toEqual({ slides: [{ steps: [{ wait: {} }] }, { view: [0.5, 0.5] }] });
});

test("an SVG element closes properly and void elements have no end tag", () => {
  const html = toHtml(guide);
  expect(html).toContain("</path></svg>");
  expect(html).not.toContain("</img>");
});
