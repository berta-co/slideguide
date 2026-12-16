import { z } from "zod";
import type { Config } from "./config.ts";
import { defaultConfig } from "./defaults.ts";
import { box, point } from "./steps/params.ts";

/** An https:// URL, or a path with no scheme. */
export const IMAGE_SOURCE = /^(https:\/\/\S|(?![a-zA-Z][a-zA-Z0-9+.-]*:))/;

const slideFields = {
  image: z
    .string()
    .min(1)
    // An https:// URL, or a path (anything that does not start with a scheme such as http:, ftp:, data: or javascript:).
    .regex(IMAGE_SOURCE, "Use a path relative to this file, or an https:// URL")
    .describe("The screenshot: a path relative to this file, or an https:// URL."),
  caption: z.string().optional().describe("Text shown under the screenshot. May contain <b> and <code>."),
  view: z.union([box, point]).optional().describe("Where the slide starts, with no animation (steps carry on from it). [x, y, width, height]: zoomed on that box. [x, y]: that point in the middle, at the image's own scale, which only shows something when the image is larger than the frame. Fractions (0..1) of the image. Leave it out to start on the whole image."),
};
export const Slide = z.object(slideFields);

/** A transition in a guide: its name, or `{ type: <name>, ...params }` for one that takes parameters. */
export type TransitionRef = string | ({ type: string } & Record<string, unknown>);

/** A step in a slide: one key, the step's name, with its parameters: `{ ellipse: { box: [...] } }`. */
export type StepRef = Record<string, unknown>;

export type Slide = { image: string; caption?: string; view?: [number, number, number, number] | [number, number]; steps?: StepRef[] };

export type Guide = { title?: string; transition?: TransitionRef; slides: Slide[] };

/**
 * The guide schema for a config: `transition` accepts exactly the transitions it registers. Nothing is built in;
 * `defaultConfig` (src/defaults.ts) is what a guide gets when its folder has no config.
 */
export function createGuideSchema(config: Pick<Config, "transitions" | "defaultTransition" | "steps"> = defaultConfig): z.ZodType<Guide> {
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
      ? undefined
      : `Unknown transition ${JSON.stringify(name)}. Registered: ${names.join(", ") || "(none)"}. ` +
          `Register it in slideguide.config.ts (fade, slide, none and flip are in "@berta.co/slideguide/transitions"; defaultConfig has the first three).`;
  };
  const ref: z.ZodType = !names.length
    ? z.never({ error })
    : withParams.length
      ? z.union([z.enum(names as [string, ...string[]], { error }), ...withParams], { error })
      : z.enum(names as [string, ...string[]], { error });
  // Steps: a list of one-key objects, one variant per registered step, so the editor can complete the names and check the params.
  const steps = config.steps ?? [];
  const stepNames = steps.map((t) => t.name);
  const dupStep = stepNames.find((n, i) => stepNames.indexOf(n) !== i);
  if (dupStep) throw new Error(`Step "${dupStep}" is registered twice`);
  const stepError = (iss: { input?: unknown }) => {
    const keys = iss.input && typeof iss.input === "object" ? Object.keys(iss.input) : [];
    if (keys.length !== 1) return "A step has exactly one key: its name, with its parameters (- ellipse: { box: [...] })";
    return stepNames.includes(keys[0]!)
      ? undefined
      : `Unknown step ${JSON.stringify(keys[0])}. Registered: ${stepNames.join(", ") || "(none)"}. Register it in slideguide.config.ts (the basic steps are in "@berta.co/slideguide/steps"; defaultConfig has them all).`;
  };
  const stepVariants = steps.map((t) => z.strictObject({ [t.name]: t.params }));
  const stepRef: z.ZodType = !stepVariants.length
    ? z.never({ error: stepError })
    : z.union(stepVariants.length > 1 ? (stepVariants as unknown as [z.ZodType, z.ZodType]) : [stepVariants[0]!, z.never()], { error: stepError });
  // (zod reports a union of one as that one variant, which would lose the "Unknown step" message; the never() is only for that)
  const slide = z.object({
    ...slideFields,
    steps: z.array(stepRef).optional().describe(`What happens on the screenshot, in order, each step starting when the previous one ends: ${stepNames.join(", ") || "(none registered)"}.`),
  });
  const fallback = config.defaultTransition ? ` Default: ${config.defaultTransition}.` : " Default: none.";
  return z.object({
    title: z.string().optional().describe("Name of the guide."),
    transition: ref.optional().describe(`How one slide gives way to the next: ${names.join(", ") || "(none registered)"}.${fallback}`),
    slides: z.array(slide).min(1).describe("The screenshots, in the order they are shown."),
  }) as unknown as z.ZodType<Guide>;
}

/** The guide schema for the default config. */
export const Guide = createGuideSchema();

