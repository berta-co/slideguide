import { extname } from "node:path";
import { dirname } from "node:path";
import type { Transition } from "./config.ts";
import { loadConfig } from "./load-config.ts";
import { createGuideSchema, type Guide } from "./schema.ts";

/** Parse guide text; the format comes from the file extension (.json, .yml, .yaml). */
export function parseGuide(text: string, path: string, transitions: Pick<Transition, "name" | "params">[] = []): Guide {
  const ext = extname(path).toLowerCase();
  let data: unknown;
  if (ext === ".json") data = JSON.parse(text);
  else if (ext === ".yml" || ext === ".yaml") data = Bun.YAML.parse(text);
  else throw new Error(`Unsupported file type "${ext}" (use .yml, .yaml or .json)`);
  const result = createGuideSchema(transitions).safeParse(data);
  if (!result.success) {
    throw new Error(result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("\n"));
  }
  return result.data;
}

/** Reads and validates a guide, accepting the transitions from the `slideguide.config.*` in its folder. */
export async function loadGuide(path: string): Promise<Guide> {
  const { transitions } = await loadConfig(dirname(path));
  return parseGuide(await Bun.file(path).text(), path, transitions);
}
