import { join } from "node:path";
import { z } from "zod";
import type { Config } from "./config.ts";
import { defaultConfig } from "./defaults.ts";
import { loadConfig } from "./load-config.ts";
import { createGuideSchema } from "./schema.ts";

/** JSON Schema for the guide file, generated from the zod schema. Published as schema.json for editor autocomplete. */
export const guideJsonSchema = (config?: Pick<Config, "transitions" | "defaultTransition">) => ({
  ...z.toJSONSchema(createGuideSchema(config ?? defaultConfig), { io: "input" }),
  // The published schema (the default config's) has an id; one made for a project's own config is that project's.
  ...(config ? {} : { $id: "https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json" }),
  title: "slideguide guide",
});

/** Writes `schema.json` in `dir`: the published schema plus the transitions of the `slideguide.config.*` there. Skips an identical file. */
export async function writeGuideSchema(dir: string): Promise<{ path: string; changed: boolean }> {
  const path = join(dir, "schema.json");
  const text = JSON.stringify(guideJsonSchema(await loadConfig(dir)), null, 2) + "\n";
  const file = Bun.file(path);
  if ((await file.exists()) && (await file.text()) === text) return { path, changed: false };
  await Bun.write(path, text);
  return { path, changed: true };
}

if (import.meta.main) {
  await Bun.write(new URL("../schema.json", import.meta.url), JSON.stringify(guideJsonSchema(), null, 2) + "\n");
}
