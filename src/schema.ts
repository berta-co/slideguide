import { z } from "zod";
import type { Transition } from "./config.ts";

export const Slide = z.object({
  image: z.string().min(1).describe("Path to the screenshot, relative to this file."),
  caption: z.string().optional().describe("Text shown under the screenshot. May contain <b> and <code>."),
});

/** Transitions that ship with the player. Others come from `slideguide.config.ts`. */
export const BUILTIN_TRANSITIONS = ["fade", "slide", "none"] as const;

/** A transition in a guide: its name, or `{ type: <name>, ...params }` for one that takes parameters. */
export type TransitionRef = string | ({ type: string } & Record<string, unknown>);

export type Guide = { title?: string; transition?: TransitionRef; slides: Slide[] };

/** The guide schema. Pass the transitions registered in `slideguide.config.ts` to accept them too. */
export function createGuideSchema(custom: Pick<Transition, "name" | "params">[] = []): z.ZodType<Guide> {
  const names = [...BUILTIN_TRANSITIONS, ...custom.map((t) => t.name)];
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) throw new Error(`Transition "${dup}" is defined twice (fade, slide and none are built in)`);
  const withParams = custom.flatMap((t) => (t.params ? [z.object({ type: z.literal(t.name), ...t.params.shape })] : []));
  const name = z.enum(names as [string, ...string[]]);
  const ref = withParams.length ? z.union([name, ...withParams]) : name;
  return z.object({
    title: z.string().optional().describe("Name of the guide."),
    transition: ref.optional().describe(`How one slide gives way to the next: ${names.join(", ")}. Default: fade.`),
    slides: z.array(Slide).min(1).describe("The screenshots, in the order they are shown."),
  }) as unknown as z.ZodType<Guide>;
}

/** The guide schema with the built-in transitions only. */
export const Guide = createGuideSchema();

export type Slide = z.infer<typeof Slide>;
