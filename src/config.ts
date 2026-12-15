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

/**
 * Builds the config from one or more fragments, merged left to right (the default export of `slideguide.config.ts`):
 *   defineConfig(defaultConfig, { transitions: [flip] })
 * - `transitions` are added up; a later fragment can redefine a name registered by an earlier one (it replaces it in place);
 * - `defaultTransition` is the last one given;
 * - one fragment registering a name twice is a mistake and throws.
 * Leave `defaultConfig` out to get only the transitions you list.
 */
export function defineConfig(...fragments: Config[]): Config {
  const byName = new Map<string, Transition<any>>();
  let defaultTransition: string | undefined;
  for (const fragment of fragments) {
    const seen = new Set<string>();
    for (const t of fragment.transitions ?? []) {
      if (seen.has(t.name)) throw new Error(`Transition "${t.name}" is registered twice in one config`);
      seen.add(t.name);
      byName.set(t.name, t);
    }
    if (fragment.defaultTransition !== undefined) defaultTransition = fragment.defaultTransition;
  }
  return { transitions: [...byName.values()], ...(defaultTransition !== undefined && { defaultTransition }) };
}
