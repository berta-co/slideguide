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

/** The shape of `slideguide.config.ts` (default export). */
export type Config = {
  transitions?: Transition<any>[];
  /** The transition of a guide that does not name one. Must be one of `transitions`. Without it such a guide switches at once. */
  defaultTransition?: string;
};

/** Gives a transition its types: `params` flows into `animate`'s `ctx.params`. */
export const defineTransition = <S extends z.ZodObject = z.ZodObject<{}>>(t: Transition<S>): Transition<S> => t;

/** Wraps the default export of `slideguide.config.ts` so editors can check it. */
export const defineConfig = (config: Config): Config => config;
