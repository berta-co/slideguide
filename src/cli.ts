#!/usr/bin/env bun
import { dirname, join, resolve } from "node:path";
import { dev } from "./dev.ts";
import { guideJsonSchema } from "./json-schema.ts";
import { loadConfig } from "./load-config.ts";

const [command, file] = process.argv.slice(2);
if (command === "dev" && file) {
  const server = dev(file, Number(process.env.PORT) || 3000);
  console.log(`Preview: ${server.url}`);
} else if (command === "schema" && file) {
  // A JSON Schema for this guide's folder: the published one plus the transitions its slideguide.config.* registers.
  const dir = dirname(resolve(file));
  const out = join(dir, "schema.json");
  await Bun.write(out, JSON.stringify(guideJsonSchema((await loadConfig(dir)).transitions), null, 2) + "\n");
  console.log(`Wrote ${out}`);
} else {
  console.error("Usage: slideguide dev <guide.yml|guide.json>\n       slideguide schema <guide.yml|guide.json>");
  process.exit(1);
}
