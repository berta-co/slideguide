import { z } from "zod";
import type { Transition } from "./config.ts";
import { createGuideSchema } from "./schema.ts";

/** JSON Schema for the guide file, generated from the zod schema. Published as schema.json for editor autocomplete. */
export const guideJsonSchema = (transitions: Pick<Transition, "name" | "params">[] = []) => ({
  ...z.toJSONSchema(createGuideSchema(transitions), { io: "input" }),
  // The published schema has an id; one that includes a project's own transitions is that project's.
  ...(transitions.length ? {} : { $id: "https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json" }),
  title: "slideguide guide",
});

if (import.meta.main) {
  await Bun.write(new URL("../schema.json", import.meta.url), JSON.stringify(guideJsonSchema(), null, 2) + "\n");
}
