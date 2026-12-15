import type { z } from "zod";

/** What a transition's `animate` receives when the reader moves from one slide to another. */
export type TransitionContext<P = Record<string, unknown>> = {
  /** The slide being left. It is kept visible (class `sg-leaving`) until the animations end. */
  from: HTMLElement;
  /** The slide being shown (class `sg-current`, stacked above `from`). */
  to: HTMLElement;
  /** 1 when moving forward, -1 when moving back. */
  direction: 1 | -1;
  /** Milliseconds, from the CSS variable `--sg-duration` (0 under prefers-reduced-motion). */
  duration: number;
  /** The guide's parameters for this transition, validated and with defaults applied. */
  params: P;
  /** The `.sg` element the slideshow is mounted in. */
  root: HTMLElement;
};

/**
 * A transition between slides. Both `css` and `animate` are optional:
 * - `css` is injected once and can style `.sg[data-transition="<name>"] .sg-slide` (and `.sg-current`, `.sg-before`, `.sg-after`, `.sg-leaving`);
 * - `animate` runs in the browser on every slide change and returns the Web Animations it started (`el.animate(...)`).
 *   The player waits for them, then cleans up; they are cancelled if the reader moves on early.
 * `params` is a zod object: its keys become the extra keys of `transition: { type: <name>, ... }` in the guide.
 */
export type Transition<S extends z.ZodObject = z.ZodObject> = {
  name: string;
  params?: S;
  css?: string;
  animate?: (ctx: TransitionContext<z.output<S>>) => Animation | Animation[] | void;
};

/** What a step's `render` receives when its slide is revealed (after the slide transition). */
export type StepContext<P = Record<string, unknown>> = {
  /** The `<svg>` laid over the screenshot. Its viewBox is the image's size in pixels (`width` x `height`), so draw in image pixels. */
  layer: SVGSVGElement;
  /** The step's parameters from the guide, validated and with defaults applied. */
  params: P;
  /** Milliseconds from when the slide is revealed to when this step starts. Pass it as the animation's `delay`. */
  at: number;
  /** Milliseconds this step takes (the step's own `duration` default; 0 under prefers-reduced-motion). */
  duration: number;
  /** The image's size in pixels. Coordinates in the guide are fractions of these. */
  width: number;
  height: number;
  /** The element that holds the screenshot and `layer`. Camera steps (zoom, pan) animate its transform; the marks move with it. */
  stage: HTMLElement;
  /** An object shared by all the steps of one slide, in the order they render: how a step knows what the previous one left (e.g. the zoom). */
  state: Record<string, unknown>;
  /** The `.sg-slide` element and the `.sg` root. */
  slide: HTMLElement;
  root: HTMLElement;
};

/**
 * Something that happens on a slide's screenshot, listed in the slide's `steps:` as `- <name>: <params>`.
 * Steps run in the order they are listed, each starting when the previous one ends.
 * `render` adds its elements to `ctx.layer` and returns the Web Animations it started; give them `delay: ctx.at` and
 * `fill: "both"`, so the step is hidden until its time and stays once it has played. The player removes everything when the slide is left.
 */
export type Step<S extends z.ZodType = z.ZodType> = {
  name: string;
  /** Schema of the value after the name in the guide. */
  params: S;
  /** How long the step takes in ms (800 if not given), or a function of its params, for a step whose length depends on them. */
  duration?: number | ((params: z.output<S>) => number);
  render: (ctx: StepContext<z.output<S>>) => Animation | Animation[] | void;
};

/** The shape of `slideguide.config.ts` (default export). */
export type Config = {
  transitions?: Transition<any>[];
  /** The transition of a guide that does not name one. Must be one of `transitions`. Without it such a guide switches at once. */
  defaultTransition?: string;
  steps?: Step<any>[];
};

/** Gives a transition its types: `params` flows into `animate`'s `ctx.params`. */
export const defineTransition = <S extends z.ZodObject = z.ZodObject<{}>>(t: Transition<S>): Transition<S> => t;

/** Gives a step its types: `params` flows into `render`'s `ctx.params`. */
export const defineStep = <S extends z.ZodType>(step: Step<S>): Step<S> => step;

/** Adds up named lists left to right: a later list replaces an earlier entry of the same name in place; one list repeating a name throws. */
function mergeNamed<T extends { name: string }>(lists: (T[] | undefined)[], what: string): T[] {
  const byName = new Map<string, T>();
  for (const list of lists) {
    const seen = new Set<string>();
    for (const item of list ?? []) {
      if (seen.has(item.name)) throw new Error(`${what} "${item.name}" is registered twice in one config`);
      seen.add(item.name);
      byName.set(item.name, item);
    }
  }
  return [...byName.values()];
}

/**
 * Builds the config from one or more fragments, merged left to right (the default export of `slideguide.config.ts`):
 *   defineConfig(defaultConfig, { transitions: [flip], steps: [spotlight] })
 * - `transitions` and `steps` are added up; a later fragment can redefine a name registered by an earlier one (it replaces it in place);
 * - `defaultTransition` is the last one given;
 * - one fragment registering a name twice is a mistake and throws.
 * Leave `defaultConfig` out to get only what you list.
 */
export function defineConfig(...fragments: Config[]): Config {
  let defaultTransition: string | undefined;
  for (const f of fragments) if (f.defaultTransition !== undefined) defaultTransition = f.defaultTransition;
  return {
    transitions: mergeNamed(fragments.map((f) => f.transitions), "Transition"),
    steps: mergeNamed(fragments.map((f) => f.steps), "Step"),
    ...(defaultTransition !== undefined && { defaultTransition }),
  };
}
