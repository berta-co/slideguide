#!/usr/bin/env bun
import { dev } from "./dev.ts";

const [command, file] = process.argv.slice(2);
if (command === "dev" && file) {
  const server = dev(file, Number(process.env.PORT) || 3000);
  console.log(`Preview: ${server.url}`);
} else {
  console.error("Usage: slideguide dev <guide.yml|guide.json>");
  process.exit(1);
}
