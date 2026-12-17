import { expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("installing the skill says where it went and what to do next", async () => {
  for (const args of [["--project"], []]) {
    const dir = await mkdtemp(join(tmpdir(), "sg-"));
    const run = Bun.spawn(["bun", join(import.meta.dir, "cli.ts"), "skill", ...args], { cwd: dir, env: { ...process.env, HOME: dir } });
    const out = await new Response(run.stdout).text();
    expect(await run.exited).toBe(0);
    expect(await Bun.file(join(dir, ".claude/skills/slideguide/SKILL.md")).exists()).toBe(true);
    expect(out).toContain("Installed");
    expect(out).toContain("Next:");
    expect(out).toContain("Claude Code");
    expect(out).toContain("first slideguide");
  }
});
