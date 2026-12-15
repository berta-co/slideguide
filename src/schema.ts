import { z } from "zod";
import type { Config } from "./config.ts";
import { defaultConfig } from "./defaults.ts";

export const Slide = z.object({
  image: z.string().min(1).describe("Path to the screenshot, relative to this file."),
  caption: z.string().optional().describe("Text shown under the screenshot. May contain <b> and <code>."),
});

/** A transition in a guide: its name, or `{ type: <name>, ...params }` for one that takes parameters. */
export type TransitionRef = string | ({ type: string } & Record<string, unknown>);

export type Guide = { title?: string; transition?: TransitionRef; slides: Slide[] };

/**
 * The guide schema for a config: `transition` accepts exactly the transitions it registers. Nothing is built in;
 * `defaultConfig` (src/defaults.ts) is what a guide gets when its folder has no config.
 */
export function createGuideSchema(config: Pick<Config, "transitions" | "defaultTransition"> = defaultConfig): z.ZodType<Guide> {
  const transitions = config.transitions ?? [];
  const names = transitions.map((t) => t.name);
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) throw new Error(`Transition "${dup}" is registered twice`);
  const withParams = transitions.flatMap((t) => (t.params ? [z.object({ type: z.literal(t.name), ...t.params.shape })] : []));
  const nameOf = (input: unknown) => (typeof input === "string" ? input : (input as { type?: unknown } | null)?.type);
  // Say what to do about an unknown name, instead of a bare "Invalid input".
  const error = (iss: { input?: unknown }) => {
    const name = nameOf(iss.input);
    if (name === undefined) return undefined;
    return names.includes(String(name))
      ? `Invalid options for transition ${JSON.stringify(name)}`
      : `Unknown transition ${JSON.stringify(name)}. Registered: ${names.join(", ") || "(none)"}. ` +
          `Register it in slideguide.config.ts (fade, slide, none and flip are in "slideguide/transitions"; defaultConfig has the first three).`;
  };
  const ref: z.ZodType = !names.length
    ? z.never({ error })
    : withParams.length
      ? z.union([z.enum(names as [string, ...string[]], { error }), ...withParams], { error })
      : z.enum(names as [string, ...string[]], { error });
  const fallback = config.defaultTransition ? ` Default: ${config.defaultTransition}.` : " Default: none.";
  return z.object({
    title: z.string().optional().describe("Name of the guide."),
    transition: ref.optional().describe(`How one slide gives way to the next: ${names.join(", ") || "(none registered)"}.${fallback}`),
    slides: z.array(Slide).min(1).describe("The screenshots, in the order they are shown."),
  }) as unknown as z.ZodType<Guide>;
}

/** The guide schema for the default config. */
export const Guide = createGuideSchema();

export type Slide = z.infer<typeof Slide>;
