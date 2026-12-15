import { z } from "zod";
import { Guide } from "./schema.ts";

/** JSON Schema for the guide file, generated from the zod schema. Published as schema.json for editor autocomplete. */
export const guideJsonSchema = () => ({
  ...z.toJSONSchema(Guide, { io: "input" }),
  $id: "https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json",
  title: "slideguide guide",
});

if (import.meta.main) {
  await Bun.write(new URL("../schema.json", import.meta.url), JSON.stringify(guideJsonSchema(), null, 2) + "\n");
}
