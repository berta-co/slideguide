import css from "./player.css" with { type: "text" };
import type { Config } from "./config.ts";
import { planSteps } from "./plan.ts";
import { render, type Node, type RenderGuide, type RenderOptions } from "./render.ts";
import type { Guide } from "./schema.ts";
import { showView, viewOf } from "./steps/camera.ts";

export type Controller = { readonly index: number; go(i: number): void; next(): void; previous(): void; replay(): void; destroy(): void };

const SVG = "http://www.w3.org/2000/svg";

/** `--sg-duration` in milliseconds (the CSS value may be in s or ms). */
function durationMs(el: Element): number {
  const v = getComputedStyle(el).getPropertyValue("--sg-duration").trim();
  const n = parseFloat(v);
  return n >= 0 ? (v.endsWith("ms") ? n : n * 1000) : 450;
}

function toDom(node: Node, svg = false): Element {
  svg ||= node.tag === "svg";
  const e = svg ? document.createElementNS(SVG, node.tag) : document.createElement(node.tag);
  for (const [name, value] of Object.entries(node.attrs)) if (value !== undefined) e.setAttribute(name, value === true ? "" : String(value));
  e.append(...node.children.map((c) => (typeof c === "string" ? c : toDom(c, svg))));
  return e;
}

/** What the behavior needs of a guide; the rest is already in the markup. `toHtml` puts this in `<slide-guide guide="...">`. */
export type BehaviorGuide = Pick<Guide, "transition"> & { slides: Pick<Guide["slides"][number], "view" | "steps">[] };

export type AttachOptions = {
  /** Left out, it is read from the `<slide-guide>` around the markup. */
  guide?: BehaviorGuide;
  /** The steps and transitions. Without it nothing is drawn and slides switch at once. */
  config?: Config;
  /** The slide to show; by default the one the markup shows. */
  start?: number;
  /** Hold the steps of the first slide until the whole slideshow is in view (a slideshow taller than the screen counts once it fills it). */
  playWhenVisible?: boolean;
};

/** Mounts a slideshow of `guide` into `root`, replacing what is there. Image paths are resolved against `base`. Vanilla DOM, no dependencies. */
export function mount(root: HTMLElement, guide: RenderGuide, options: Omit<AttachOptions, "guide"> & RenderOptions = {}): Controller {
  if (!document.getElementById("sg-style")) {
    const style = document.createElement("style");
    style.id = "sg-style";
    style.textContent = css;
    document.head.append(style);
  }
  const box = toDom(render(guide, options)) as HTMLElement;
  root.replaceChildren(box);
  const controller = attach(box, { ...options, guide });
  const { destroy } = controller;
  controller.destroy = () => {
    destroy();
    root.replaceChildren();
  };
  return controller;
}

const attached = new WeakMap<Element, Controller>();

/**
 * Adds the behavior to markup made by `render` (`root` is its `.sg` element, or an element around it). The first slide is played
 * once the slideshow is near the screen. `destroy()` takes away what was added and leaves the markup; attaching again is safe,
 * and attaching twice gives the same controller.
 */
export function attach(root: Element, options: AttachOptions = {}): Controller {
  const found = root.matches(".sg") ? root : root.querySelector(".sg");
  if (!found) throw new Error("slideguide: nothing to attach to: no .sg element (render it with toHtml or mount)");
  const box = found as HTMLElement;
  const existing = attached.get(box);
  if (existing) return existing;
  const data = box.closest("slide-guide")?.getAttribute("guide");
  const given = options.guide ?? (data ? (JSON.parse(data) as BehaviorGuide) : undefined);
  if (!given) throw new Error("slideguide: no guide: pass { guide }, or wrap the markup in <slide-guide guide=...> as toHtml does");
  const guide: BehaviorGuide = given;
  const { config = {} } = options;
  const listeners = new AbortController();
  const listen = <K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    target.addEventListener(type, fn, { signal: listeners.signal, passive: type.startsWith("touch") });

  // The transition: one the config registers (the player has none of its own), with its parameters when the guide gives them.
  // A guide with none of its own gets the config's default, and without one the slides switch at once.
  const ref = guide.transition ?? config.defaultTransition;
  const { type: transitionName, ...params } = typeof ref === "string" ? { type: ref } : (ref ?? { type: undefined });
  const transition = config.transitions?.find((t) => t.name === transitionName);
  const namedHere = !!transitionName && !box.dataset.transition;
  if (namedHere) box.dataset.transition = transitionName;
  if (transition?.css && !document.querySelector(`style[data-sg-transition="${transitionName}"]`)) {
    const style = document.createElement("style");
    style.dataset.sgTransition = transitionName;
    style.textContent = transition.css;
    document.head.append(style);
  }

  const one = <T extends Element = HTMLElement>(of: Element, selector: string) => of.querySelector(`:scope ${selector}`) as unknown as T;
  const viewport = one(box, "> .sg-viewport");
  const slides = [...box.querySelectorAll<HTMLElement>(":scope > .sg-viewport > .sg-track > .sg-slide")];
  const n = slides.length;
  const stages = slides.map((s) => one(s, "> .sg-shot > .sg-stage"));
  const images = stages.map((s) => one<HTMLImageElement>(s, "> img"));
  const layers = stages.map((s) => one<SVGSVGElement>(s, "> .sg-layer"));
  const fits = stages.map((stage, i) => {
    const img = images[i]!;
    const view = guide.slides[i]?.view;
    const fit = () => {
      if (!img.naturalWidth) return;
      stage.style.setProperty("--sg-ar", String(img.naturalWidth / img.naturalHeight));
      stage.style.setProperty("--sg-w", `${img.naturalWidth}px`);
      layers[i]!.setAttribute("viewBox", `0 0 ${img.naturalWidth} ${img.naturalHeight}`);
      if (view && stage.parentElement!.clientWidth) showView(stage, viewOf(stage, view)); // the slide starts framed, with no move
    };
    listen(img, "load", fit);
    fit();
    return fit;
  });

  const prev = one<HTMLButtonElement>(box, "> .sg-prev");
  const next = one<HTMLButtonElement>(box, "> .sg-next");
  const replayButton = one<HTMLButtonElement>(box, "> .sg-replay");
  const dots = [...box.querySelectorAll<HTMLElement>(":scope > .sg-dots > .sg-dot")];
  dots.forEach((d, i) => listen(d, "click", () => go(i)));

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

  let index = Math.max(0, options.start ?? slides.findIndex((s) => s.classList.contains("sg-current")));
  let token = 0;
  let near: IntersectionObserver | undefined;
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
    near?.disconnect(); // whoever moves the slideshow has no need to wait for it to come near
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
    const animate = index !== was ? transition?.animate : undefined;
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
  }

  /** Plays the current slide's steps again from the start: the marks and the camera go back to how the slide began. */
  function replay() {
    near?.disconnect();
    if (!guide.slides[index]!.steps?.length) return;
    settle(); // a transition in progress ends here, with the new slide shown
    next.removeAttribute("data-attention");
    slides.forEach((_, j) => clearSteps(j));
    void playSteps(index);
  }

  listen(replayButton, "click", replay);
  listen(prev, "click", () => go(index - 1));
  listen(next, "click", () => go(index + 1));
  listen(viewport, "keydown", (e) => {
    if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "ArrowRight") go(index + 1);
  });
  let startX: number | null = null;
  listen(viewport, "touchstart", (e) => (startX = e.touches[0]!.clientX));
  listen(viewport, "touchend", (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0]!.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
  });

  function destroy() {
    listeners.abort();
    near?.disconnect();
    watcher?.disconnect();
    settle();
    stepsToken++;
    slides.forEach((_, i) => clearSteps(i));
    stages.forEach((s) => s.style.removeProperty("transform"));
    next.removeAttribute("data-attention");
    if (namedHere) delete box.dataset.transition;
    attached.delete(box);
  }

  // Nothing is loaded or played until the slideshow is near the screen.
  near = typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && go(index), { rootMargin: "50% 0px" })
    : undefined;
  if (near) near.observe(box);
  else go(index);

  const controller: Controller = { get index() { return index; }, go, next: () => go(index + 1), previous: () => go(index - 1), replay, destroy };
  attached.set(box, controller);
  return controller;
}
