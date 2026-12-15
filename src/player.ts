import css from "./player.css" with { type: "text" };
import type { Config } from "./config.ts";
import type { Guide } from "./schema.ts";

export type Controller = { readonly index: number; go(i: number): void; next(): void; previous(): void; destroy(): void };

const CHEVRON = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** `--sg-duration` in milliseconds (the CSS value may be in s or ms). */
function durationMs(el: Element): number {
  const v = getComputedStyle(el).getPropertyValue("--sg-duration").trim();
  const n = parseFloat(v);
  return n >= 0 ? (v.endsWith("ms") ? n : n * 1000) : 450;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: Element): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.append(e);
  return e;
}

/** Mounts a slideshow of `guide` into `root`. Image paths are resolved against `base`. Vanilla DOM, no dependencies. */
export function mount(
  root: HTMLElement,
  guide: Guide,
  options: { base?: string; bust?: string; start?: number; config?: Config } = {},
): Controller {
  const { base = "", bust = "", config = {} } = options;
  if (!document.getElementById("sg-style")) {
    const style = document.createElement("style");
    style.id = "sg-style";
    style.textContent = css;
    document.head.append(style);
  }
  root.replaceChildren();
  const box = el("section", "sg", root);
  box.setAttribute("aria-roledescription", "carousel");
  box.setAttribute("aria-label", guide.title ?? "Guide");
  // The transition: one the config registers (the player has none of its own), with its parameters when the guide gives them.
  // A guide with none of its own gets the config's default, and without one the slides switch at once.
  const ref = guide.transition ?? config.defaultTransition;
  const { type: transitionName, ...params } = typeof ref === "string" ? { type: ref } : (ref ?? { type: undefined });
  const transition = config.transitions?.find((t) => t.name === transitionName);
  if (transitionName) box.dataset.transition = transitionName;
  if (transition?.css && !document.querySelector(`style[data-sg-transition="${transitionName}"]`)) {
    const style = document.createElement("style");
    style.dataset.sgTransition = transitionName;
    style.textContent = transition.css;
    document.head.append(style);
  }
  const viewport = el("div", "sg-viewport", box);
  viewport.tabIndex = 0;
  const track = el("div", "sg-track", viewport);
  const n = guide.slides.length;

  const slides = guide.slides.map((s, i) => {
    const slide = el("div", "sg-slide", track);
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-roledescription", "slide");
    slide.setAttribute("aria-label", `${i + 1} of ${n}`);
    const shot = el("div", "sg-shot", slide);
    const img = el("img", "", shot);
    img.src = base + encodeURI(s.image) + bust;
    img.alt = (s.caption ?? "").replace(/<[^>]*>/g, "");
    img.loading = "lazy";
    img.decoding = "async";
    const p = el("p", "sg-caption", slide);
    el("span", "sg-n", p).textContent = String(i + 1);
    const text = el("span", "", p);
    text.innerHTML = s.caption ?? "";
    return slide;
  });

  const prev = el("button", "sg-arrow sg-prev", box);
  prev.type = "button";
  prev.ariaLabel = "Previous";
  prev.innerHTML = CHEVRON("m15 18-6-6 6-6");
  const next = el("button", "sg-arrow sg-next", box);
  next.type = "button";
  next.ariaLabel = "Next";
  next.innerHTML = CHEVRON("m9 18 6-6-6-6");
  const dotsBox = el("div", "sg-dots", box);
  const dots = guide.slides.map((_, i) => {
    const d = el("button", "sg-dot", dotsBox);
    d.type = "button";
    d.ariaLabel = `Step ${i + 1}`;
    d.addEventListener("click", () => go(i));
    return d;
  });

  let index = 0;
  let started = false; // the first slide is shown without a transition
  let token = 0;
  let running: Animation[] = [];
  let leaving: HTMLElement | undefined;

  /** Ends the transition in progress: cancels its animations and lets the outgoing slide go. */
  function settle() {
    token++;
    running.forEach((a) => a.cancel());
    running = [];
    leaving?.classList.remove("sg-leaving");
    leaving = undefined;
  }

  function go(i: number) {
    const was = index;
    settle();
    index = Math.min(n - 1, Math.max(0, i));
    slides.forEach((s, j) => {
      s.classList.toggle("sg-current", j === index);
      s.classList.toggle("sg-before", j < index); // where a "slide" transition parks it: left of the current slide
      s.classList.toggle("sg-after", j > index);
      s.inert = j !== index;
      if (Math.abs(j - index) <= 1) s.querySelector("img")!.loading = "eager"; // slides are stacked: preload the neighbours only
    });
    dots.forEach((d, j) => (j === index ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
    prev.disabled = index === 0;
    next.disabled = index === n - 1;
    if (started && index !== was && transition?.animate) {
      const from = slides[was]!;
      from.classList.add("sg-leaving"); // stays visible, under the new slide, while it animates
      leaving = from;
      try {
        const out = transition.animate({ from, to: slides[index]!, direction: index > was ? 1 : -1, duration: durationMs(box), params, root: box });
        running = out ? [out].flat() : [];
      } catch (e) {
        console.error(`slideguide: transition "${transitionName}" failed`, e);
      }
      const mine = token;
      void Promise.allSettled(running.map((a) => a.finished)).then(() => mine === token && settle());
    }
    started = true;
  }

  prev.addEventListener("click", () => go(index - 1));
  next.addEventListener("click", () => go(index + 1));
  viewport.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "ArrowRight") go(index + 1);
  });
  let startX: number | null = null;
  viewport.addEventListener("touchstart", (e) => (startX = e.touches[0]!.clientX), { passive: true });
  viewport.addEventListener("touchend", (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0]!.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
  });

  go(options.start ?? 0);
  return { get index() { return index; }, go, next: () => go(index + 1), previous: () => go(index - 1), destroy: () => root.replaceChildren() };
}
