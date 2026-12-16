#!/usr/bin/env bun
import { cp, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { build } from "./build.ts";
import { dev } from "./dev.ts";
import { writeGuideSchema } from "./json-schema.ts";

const [command, file] = process.argv.slice(2);
if (command === "dev" && file) {
  const server = dev(file, Number(process.env.PORT) || 3000);
  console.log(`Preview: ${server.url}`);
} else if (command === "schema" && file) {
  // A JSON Schema for this guide's folder: the published one plus the transitions its slideguide.config.* registers.
  console.log(`Wrote ${(await writeGuideSchema(dirname(resolve(file)))).path}`);
} else if (command === "build" && file) {
  // For a web page: the player (with the guide folder's config), the guide as JSON and its images, in --out (default: slideguide-dist).
  const at = process.argv.indexOf("--out");
  const out = at > 0 ? process.argv[at + 1] : "slideguide-dist";
  if (!out) {
    console.error("--out needs a folder");
    process.exit(1);
  }
  const r = await build(file, out);
  console.log(`Built ${r.guide}, ${r.script} and ${r.images.length} image${r.images.length === 1 ? "" : "s"} in ${out}\n\nOn your page:\n  <div data-slideguide="${r.guide}"></div>\n  <script src="${r.script}" defer></script>`);
} else if (command === "skill") {
  // Installs the agent skill (skills/slideguide) for Claude Code: all projects by default, or this project with --project.
  const target = join(file === "--project" ? join(process.cwd(), ".claude") : join(homedir(), ".claude"), "skills", "slideguide");
  await mkdir(dirname(target), { recursive: true });
  await cp(new URL("../skills/slideguide", import.meta.url).pathname, target, { recursive: true });
  console.log(`Installed the slideguide skill in ${target}`);
} else {
  console.error("Usage: slideguide dev <guide.yml|guide.json>\n       slideguide build <guide.yml|guide.json> [--out <folder>]\n       slideguide schema <guide.yml|guide.json>\n       slideguide skill [--project]");
  process.exit(1);
}
