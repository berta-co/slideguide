#!/usr/bin/env bun
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { build } from "./build.ts";
import { dev } from "./dev.ts";
import { writeGuideSchema } from "./json-schema.ts";
import { defaultOut, video } from "./video.ts";
import { installSkill, refreshSkills } from "./skill-install.ts";

const [command, file] = process.argv.slice(2);
// A skill installed earlier follows the CLI's version: the commands its instructions use bring it up to date.
if ((command === "dev" || command === "build" || command === "video") && file) for (const message of await refreshSkills([process.cwd(), homedir()])) console.log(message);
if (command === "dev" && file) {
  const server = dev(file, Number(process.env.PORT) || 3000);
  console.log(`Preview: ${server.url}`);
} else if (command === "schema" && file) {
  // A JSON Schema for this guide's folder: the published one plus the transitions its slideguide.config.* registers.
  console.log(`Wrote ${(await writeGuideSchema(dirname(resolve(file)))).path}`);
} else if (command === "build" && file) {
  // For a web page: the player (with the guides' config), each guide as JSON and its images, in --out (default: slideguide-dist).
  const args = process.argv.slice(3);
  const at = args.indexOf("--out");
  const out = at >= 0 ? args[at + 1] : "slideguide-dist";
  if (!out) {
    console.error("--out needs a folder");
    process.exit(1);
  }
  const files = args.filter((a, i) => a !== "--out" && (at < 0 || i !== at + 1));
  const r = await build(files, out);
  const tags = r.guides.map((g) => `  <div data-slideguide="${g.guide}"></div>`).join("\n");
  console.log(`Built ${r.guides.map((g) => g.guide).join(", ")} and ${r.script} in ${out}\n\nOn your page:\n${tags}\n  <script src="${r.script}" defer></script>\n\nRendering on the server with toHtml() instead? Link slideguide.css and keep the script.`);
} else if (command === "video" && file) {
  // The guide as an MP4, recorded in headless Chrome: needs Chrome (or CHROME_PATH) and ffmpeg.
  const args = process.argv.slice(3);
  const at = args.indexOf("--out");
  const out = at >= 0 ? args[at + 1] : defaultOut(file);
  if (!out) {
    console.error("--out needs a file name");
    process.exit(1);
  }
  const guides = args.filter((a, i) => a !== "--out" && (at < 0 || i !== at + 1));
  if (guides.length !== 1) {
    console.error("slideguide video takes one guide");
    process.exit(1);
  }
  const { slides } = await video(guides[0]!, out);
  console.log(`Wrote ${out} (${slides} slides)`);
} else if (command === "skill") {
  // Installs the agent skill (skills/slideguide) for Claude Code: all projects by default, or this project with --project.
  const target = join(file === "--project" ? join(process.cwd(), ".claude") : join(homedir(), ".claude"), "skills", "slideguide");
  await installSkill(target);
  console.log(`Installed the slideguide skill in ${target}

Next:
  1. Start Claude Code ${file === "--project" ? "in this folder" : "in your project"} (restart it if it is already running).
  2. Ask: "Show me a first slideguide of my app"
  3. Open the preview link it gives you, then say what to change or which other screens to add.`);
} else {
  console.error("Usage: slideguide dev <guide.yml|guide.json>\n       slideguide build <guide.yml|guide.json>... [--out <folder>]\n       slideguide schema <guide.yml|guide.json>\n       slideguide video <guide.yml|guide.json> [--out <file.mp4>]\n       slideguide skill [--project]");
  process.exit(1);
}
