import css from "./player.css" with { type: "text" };
import type { Config } from "./config.ts";
import { planSteps } from "./plan.ts";
import type { Guide } from "./schema.ts";
import { showView, viewOf } from "./steps/camera.ts";

export type Controller = { readonly index: number; go(i: number): void; next(): void; previous(): void; replay(): void; destroy(): void };

const SVG = "http://www.w3.org/2000/svg";
const CHEVRON = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const REPLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`;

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
  options: {
    base?: string;
    bust?: string;
    start?: number;
    config?: Config;
    /** Hold the steps of the first slide until the whole slideshow is in view (a slideshow taller than the screen counts once it fills it). */
    playWhenVisible?: boolean;
  } = {},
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

  const images: HTMLImageElement[] = [];
  const layers: SVGSVGElement[] = [];
  const stages: HTMLElement[] = [];
  const fits: (() => void)[] = [];
  const slides = guide.slides.map((s, i) => {
    const slide = el("div", "sg-slide", track);
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-roledescription", "slide");
    slide.setAttribute("aria-label", `${i + 1} of ${n}`);
    const shot = el("div", "sg-shot", slide);
    // The stage is the screenshot's own box (it covers the frame, clipped), with the layer that steps draw on laid over it.
    const stage = el("div", "sg-stage", shot);
    const img = el("img", "", stage);
    // A remote image is used as it is; a path is resolved against `base` (the guide's folder) and cache-busted.
    img.src = /^https:\/\//.test(s.image) ? s.image : base + encodeURI(s.image) + bust;
    img.alt = (s.caption ?? "").replace(/<[^>]*>/g, "");
    img.loading = "lazy";
    img.decoding = "async";
    const layer = document.createElementNS(SVG, "svg");
    layer.setAttribute("class", "sg-layer");
    layer.setAttribute("aria-hidden", "true");
    stage.append(layer);
    const fit = () => {
      if (!img.naturalWidth) return;
      stage.style.setProperty("--sg-ar", String(img.naturalWidth / img.naturalHeight));
      layer.setAttribute("viewBox", `0 0 ${img.naturalWidth} ${img.naturalHeight}`);
      if (s.view && stage.parentElement!.clientWidth) showView(stage, viewOf(stage, s.view)); // the slide starts framed, with no move
    };
    img.addEventListener("load", fit);
    fit();
    fits.push(fit);
    images.push(img);
    layers.push(layer);
    stages.push(stage);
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
  // Bottom right: plays this slide's steps again. It does nothing on a slide that has none, so it is disabled there.
  const replayButton = el("button", "sg-replay", box);
  replayButton.type = "button";
  replayButton.ariaLabel = "Replay";
  replayButton.innerHTML = REPLAY;
  const dotsBox = el("div", "sg-dots", box);
  const dots = guide.slides.map((_, i) => {
    const d = el("button", "sg-dot", dotsBox);
    d.type = "button";
    d.ariaLabel = `Step ${i + 1}`;
    d.addEventListener("click", () => go(i));
    return d;
  });

  // playWhenVisible: steps wait here until the slideshow is fully on screen, once.
  let opened!: () => void;
  const inView = options.playWhenVisible ? new Promise<void>((r) => (opened = r)) : undefined;
  const watcher = inView && typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver(
        ([entry]) => {
          const fully = entry!.intersectionRatio >= 0.99 || entry!.intersectionRect.height >= innerHeight * 0.99;
          if (!entry!.isIntersecting || !fully) return;
          watcher!.disconnect();
          opened();
        },
        { threshold: [0, 0.25, 0.5, 0.75, 0.99, 1] },
      )
    : undefined;
  if (watcher) watcher.observe(box);
  else opened?.(); // no IntersectionObserver: play at once

  let index = 0;
  let started = false; // the first slide is shown without a transition
  let token = 0;
  let running: Animation[] = [];
  let leaving: HTMLElement | undefined;

  // Steps: played when a slide has been revealed (after its transition), removed when it is left.
  const stepAnimations: Animation[][] = slides.map(() => []);
  let stepsToken = 0;
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clearSteps(i: number) {
    stepAnimations[i]!.forEach((a) => a.cancel());
    stepAnimations[i] = [];
    layers[i]!.replaceChildren();
  }

  async function playSteps(i: number) {
    const mine = ++stepsToken;
    if (inView) {
      await inView;
      if (mine !== stepsToken) return; // the reader moved on while it waited
    }
    const plan = planSteps(guide.slides[i]!.steps, config.steps, reduceMotion());
    if (plan.length) {
      const img = images[i]!;
      try {
        await img.decode(); // the steps are laid out in the image's pixels, so wait until it has a size
      } catch {
        return;
      }
      if (mine !== stepsToken) return; // the reader moved on while it loaded
      fits[i]!(); // size the stage now: decode() can resolve before the load event has
      clearSteps(i);
      const state: Record<string, unknown> = {}; // shared by this slide's steps, in order
      const start = guide.slides[i]!.view;
      if (start && stages[i]!.parentElement!.clientWidth) state.view = viewOf(stages[i]!, start); // the camera's first move starts from it
      for (const { step, params, at, duration } of plan) {
        try {
          const out = step.render({
            layer: layers[i]!, stage: stages[i]!, state, params, at, duration,
            width: img.naturalWidth, height: img.naturalHeight, slide: slides[i]!, root: box,
          });
          if (out) stepAnimations[i]!.push(...[out].flat());
        } catch (e) {
          console.error(`slideguide: step "${step.name}" failed`, e);
        }
      }
      // A step that draws nothing (wait) still takes its time: this animation lasts as long as the whole plan.
      stepAnimations[i]!.push(layers[i]!.animate([], { duration: Math.max(...plan.map((p) => p.at + p.duration)) }));
    }
    await Promise.allSettled(stepAnimations[i]!.map((a) => a.finished));
    if (mine !== stepsToken) return; // cancelled: the reader moved on
    // The slide is done: say so on the next button (style it, e.g. a pulse, in your CSS) and on the root.
    next.toggleAttribute("data-attention", !next.disabled);
    box.dispatchEvent(new CustomEvent("sg:done", { detail: { index: i }, bubbles: true }));
  }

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
    replayButton.disabled = !guide.slides[index]!.steps?.length;
    next.removeAttribute("data-attention"); // the slide being left was done; the new one is not yet
    const animate = started && index !== was ? transition?.animate : undefined;
    const animated = !!animate;
    stepsToken++; // a step run still waiting for its image is stale now
    // The marks of every slide but this one go. The one being left keeps its marks while its transition plays.
    slides.forEach((_, j) => j !== index && !(animated && j === was) && clearSteps(j));
    if (animated) {
      const from = slides[was]!;
      from.classList.add("sg-leaving"); // stays visible, under the new slide, while it animates
      leaving = from;
      try {
        const out = animate!({ from, to: slides[index]!, direction: index > was ? 1 : -1, duration: durationMs(box), params, root: box });
        running = out ? [out].flat() : [];
      } catch (e) {
        console.error(`slideguide: transition "${transitionName}" failed`, e);
      }
      const mine = token;
      void Promise.allSettled(running.map((a) => a.finished)).then(() => {
        if (mine !== token) return;
        settle();
        clearSteps(was);
        void playSteps(index);
      });
    } else void playSteps(index);
    started = true;
  }

  /** Plays the current slide's steps again from the start: the marks and the camera go back to how the slide began. */
  function replay() {
    if (!guide.slides[index]!.steps?.length) return;
    settle(); // a transition in progress ends here, with the new slide shown
    next.removeAttribute("data-attention");
    slides.forEach((_, j) => clearSteps(j));
    void playSteps(index);
  }

  replayButton.addEventListener("click", replay);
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
  return { get index() { return index; }, go, next: () => go(index + 1), previous: () => go(index - 1), replay, destroy: () => { watcher?.disconnect(); root.replaceChildren(); } };
}
