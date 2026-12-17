import type { Config } from "./config.ts";
import { defineSlideGuide } from "./define-element.ts";
import { attach, mount, type AttachOptions } from "./player.ts";
import type { Guide } from "./schema.ts";

/**
 * The browser side of `slideguide build`: mounts a slideshow into every `<div data-slideguide="guide.json">` on the page.
 * Images are fetched from the folder the guide's JSON is in. `data-play-when-visible` holds the steps until the reader scrolls to it.
 * It also registers `<slide-guide>`, which adds the behavior to server-rendered guides (`toHtml`).
 */
export function embed(config: Config) {
  async function run(root: HTMLElement) {
    const url = new URL(root.dataset.slideguide!, document.baseURI);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      const guide = (await res.json()) as Guide;
      mount(root, guide, { base: new URL(".", url).href, config, playWhenVisible: "playWhenVisible" in root.dataset });
    } catch (e) {
      console.error(`slideguide: could not show ${url}`, e);
    }
  }
  const all = () => document.querySelectorAll<HTMLElement>("[data-slideguide]").forEach((root) => void run(root));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all);
  else all();
  defineSlideGuide(config);
  return { mount, attach: (root: Element, options?: AttachOptions) => attach(root, { config, ...options }), config };
}
