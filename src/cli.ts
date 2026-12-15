#!/usr/bin/env bun
import { dirname, resolve } from "node:path";
import { dev } from "./dev.ts";
import { writeGuideSchema } from "./json-schema.ts";

const [command, file] = process.argv.slice(2);
if (command === "dev" && file) {
  const server = dev(file, Number(process.env.PORT) || 3000);
  console.log(`Preview: ${server.url}`);
} else if (command === "schema" && file) {
  // A JSON Schema for this guide's folder: the published one plus the transitions its slideguide.config.* registers.
  console.log(`Wrote ${(await writeGuideSchema(dirname(resolve(file)))).path}`);
} else {
  console.error("Usage: slideguide dev <guide.yml|guide.json>\n       slideguide schema <guide.yml|guide.json>");
  process.exit(1);
}
