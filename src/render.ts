import type { Guide, Slide } from "./schema.ts";

/**
 * The slideshow's markup, with no DOM: the only place it is written. `toHtml` turns it into a string for a server,
 * `mount` into elements in the browser. `attach` (player.ts) then adds the behavior.
 */
export type Node = { tag: string; attrs: Record<string, string | number | true | undefined>; children: (Node | string)[] };

/** A guide to render: as authored, plus each image's size in pixels where it is known (`slideguide build` writes it). */
export type RenderGuide = Omit<Guide, "slides"> & { slides: (Slide & { size?: [number, number] })[] };

export type Labels = {
  /** The name of the slideshow, when the guide has no title. */
  guide: string;
  previous: string;
  next: string;
  replay: string;
  slide: (number: number, total: number) => string;
  dot: (number: number) => string;
};

export type RenderOptions = {
  /** Put before each image path that is not an https:// URL. */
  base?: string;
  /** Put after it (the preview's cache buster). */
  bust?: string;
  /** The slide shown first (0). */
  start?: number;
  labels?: Partial<Labels>;
};

const LABELS: Labels = { guide: "Guide", previous: "Previous", next: "Next", replay: "Replay", slide: (i, n) => `${i} of ${n}`, dot: (i) => `Step ${i}` };

const h = (tag: string, attrs: Node["attrs"], ...children: Node["children"]): Node => ({ tag, attrs, children });

const icon = (...paths: string[]) => h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, ...paths.map((d) => h("path", { d })));

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: "\u00a0" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e]!);

/** `<b>` and `<code>` (no attributes) become nodes; everything else is text. */
function inline(caption: string): Node["children"] {
  const root = h("span", {});
  const open = [root];
  for (const part of caption.split(/(<\/?(?:b|code)>)/)) {
    const tag = /^<(\/?)(b|code)>$/.exec(part);
    const top = open.at(-1)!;
    if (!tag) {
      if (part) top.children.push(decode(part));
    } else if (!tag[1]) {
      const node = h(tag[2]!, {});
      top.children.push(node);
      open.push(node);
    } else if (open.length > 1 && top.tag === tag[2]) open.pop();
  }
  return root.children;
}

const plain = (children: Node["children"]): string => children.map((c) => (typeof c === "string" ? c : plain(c.children))).join("");

export function render(guide: RenderGuide, options: RenderOptions = {}): Node {
  const { base = "", bust = "" } = options;
  const labels = { ...LABELS, ...options.labels };
  const n = guide.slides.length;
  const start = Math.min(n - 1, Math.max(0, options.start ?? 0));
  const transition = typeof guide.transition === "string" ? guide.transition : guide.transition?.type;

  const slides = guide.slides.map((s, i) => {
    const caption = inline(s.caption ?? "");
    const [width, height] = s.size ?? [];
    return h(
      "div",
      {
        class: `sg-slide ${i === start ? "sg-current" : i < start ? "sg-before" : "sg-after"}`,
        role: "group",
        "aria-roledescription": "slide",
        "aria-label": labels.slide(i + 1, n),
        inert: i === start ? undefined : true,
      },
      h(
        "div",
        { class: "sg-shot" },
        // The stage is the screenshot's own box (it covers the frame, clipped), with the layer that steps draw on laid over it.
        h(
          "div",
          { class: "sg-stage", style: width && height ? `--sg-ar:${width / height};--sg-w:${width}px` : undefined },
          h("img", {
            // A remote image is used as it is; a path is resolved against `base` and cache-busted.
            src: /^https:\/\//.test(s.image) ? s.image : base + encodeURI(s.image) + bust,
            alt: plain(caption),
            width,
            height,
            loading: "lazy",
            decoding: "async",
          }),
          h("svg", { class: "sg-layer", "aria-hidden": "true", viewBox: width && height ? `0 0 ${width} ${height}` : undefined }),
        ),
      ),
      h("p", { class: "sg-caption" }, h("span", { class: "sg-n" }, String(i + 1)), h("span", {}, ...caption)),
    );
  });

  const button = (cls: string, label: string, disabled: boolean, ...children: Node["children"]) =>
    h("button", { class: cls, type: "button", "aria-label": label, disabled: disabled || undefined }, ...children);

  return h(
    "section",
    { class: "sg", "aria-roledescription": "carousel", "aria-label": guide.title ?? labels.guide, "data-transition": transition },
    h("div", { class: "sg-viewport", tabindex: 0 }, h("div", { class: "sg-track" }, ...slides)),
    button("sg-arrow sg-prev", labels.previous, start === 0, icon("m15 18-6-6 6-6")),
    button("sg-arrow sg-next", labels.next, start === n - 1, icon("m9 18 6-6-6-6")),
    // Bottom right: plays this slide's steps again. It does nothing on a slide that has none, so it is disabled there.
    button("sg-replay", labels.replay, !guide.slides[start]?.steps?.length, icon("M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5")),
    h(
      "div",
      { class: "sg-dots" },
      ...guide.slides.map((_, i) => h("button", { class: "sg-dot", type: "button", "aria-label": labels.dot(i + 1), "aria-current": i === start ? "true" : undefined })),
    ),
  );
}

const VOID = new Set(["img"]);
const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

function serialize({ tag, attrs, children }: Node): string {
  const written = Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${escapeAttr(String(v))}"`))
    .join("");
  if (VOID.has(tag)) return `<${tag}${written}>`;
  return `<${tag}${written}>${children.map((c) => (typeof c === "string" ? escapeText(c) : serialize(c))).join("")}</${tag}>`;
}

/**
 * The slideshow as HTML, for a server: wrapped in `<slide-guide>`, which adds the behavior once the player's script has loaded
 * (`slideguide.js` from `slideguide build`, or `import "@berta.co/slideguide/element"`). Link `slideguide.css` in the page.
 * `playWhenVisible` holds the steps until the whole slideshow is on screen.
 */
export function toHtml(guide: RenderGuide, options: RenderOptions & { playWhenVisible?: boolean } = {}): string {
  // What the behavior needs and the markup does not already say.
  const data = { transition: guide.transition, slides: guide.slides.map(({ view, steps }) => ({ view, steps })) };
  return serialize(h("slide-guide", { guide: JSON.stringify(data), "play-when-visible": options.playWhenVisible || undefined }, render(guide, options)));
}
