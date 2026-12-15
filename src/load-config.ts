import { join } from "node:path";
import type { Config } from "./config.ts";
import { defaultConfig } from "./defaults.ts";

const NAMES = ["slideguide.config.ts", "slideguide.config.js", "slideguide.config.mjs"];

/** Path of the config next to the guide (its folder), if there is one. */
export async function findConfig(dir: string): Promise<string | undefined> {
  for (const name of NAMES) {
    const path = join(dir, name);
    if (await Bun.file(path).exists()) return path;
  }
}

/** Loads `slideguide.config.*` from the guide's folder; `defaultConfig` when there is none. Re-reads it after its content changes (the module cache is keyed by a hash of the text, as a modified time can repeat within a millisecond). */
export async function loadConfig(dir: string): Promise<Config> {
  const path = await findConfig(dir);
  if (!path) return defaultConfig;
  let config: unknown;
  try {
    config = (await import(`${path}?v=${Bun.hash(await Bun.file(path).text())}`)).default;
  } catch (e) {
    throw new Error(`Could not load ${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!config || typeof config !== "object") throw new Error(`${path}: export a config as the default export (defineConfig({ ... }))`);
  const { transitions = [], steps = [], defaultTransition } = config as Config;
  for (const t of transitions) {
    if (!t || typeof t.name !== "string" || !t.name) throw new Error(`${path}: every transition needs a name`);
  }
  for (const t of steps) {
    if (!t || typeof t.name !== "string" || !t.name) throw new Error(`${path}: every step needs a name`);
    if (!t.params || typeof t.render !== "function") throw new Error(`${path}: step "${t.name}" needs params (a zod schema) and render`);
  }
  if (defaultTransition !== undefined && !transitions.some((t) => t.name === defaultTransition)) {
    throw new Error(`${path}: defaultTransition "${defaultTransition}" is not one of its transitions (${transitions.map((t) => t.name).join(", ") || "none"})`);
  }
  return { ...(config as Config), transitions, steps };
}
