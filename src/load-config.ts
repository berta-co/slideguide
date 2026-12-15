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

/** Loads `slideguide.config.*` from the guide's folder; `defaultConfig` when there is none. Re-reads it after it changes. */
export async function loadConfig(dir: string): Promise<Config> {
  const path = await findConfig(dir);
  if (!path) return defaultConfig;
  let config: unknown;
  try {
    config = (await import(`${path}?t=${Bun.file(path).lastModified}`)).default;
  } catch (e) {
    throw new Error(`Could not load ${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!config || typeof config !== "object") throw new Error(`${path}: export a config as the default export (defineConfig({ ... }))`);
  const { transitions = [], defaultTransition } = config as Config;
  for (const t of transitions) {
    if (!t || typeof t.name !== "string" || !t.name) throw new Error(`${path}: every transition needs a name`);
  }
  if (defaultTransition !== undefined && !transitions.some((t) => t.name === defaultTransition)) {
    throw new Error(`${path}: defaultTransition "${defaultTransition}" is not one of its transitions (${transitions.map((t) => t.name).join(", ") || "none"})`);
  }
  return { ...(config as Config), transitions };
}
