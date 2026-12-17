import { expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installSkill, refreshSkills } from "./skill-install.ts";

const temp = () => mkdtemp(join(tmpdir(), "sg-"));
/** A package holding a skill with this text, at this version. */
async function pack(version: string, text: string) {
  const dir = await temp();
  await Bun.write(join(dir, "package.json"), JSON.stringify({ version }));
  await Bun.write(join(dir, "skills/slideguide/SKILL.md"), text);
  return dir;
}
const skillIn = (root: string) => join(root, ".claude/skills/slideguide");
const read = (root: string) => Bun.file(join(skillIn(root), "SKILL.md")).text();

test("a newer version replaces an untouched installed skill, in the project and in the home folder", async () => {
  const [project, home] = [await temp(), await temp()];
  const old = await pack("0.0.9", "old");
  await installSkill(skillIn(project), old);
  await installSkill(skillIn(home), old);
  const messages = await refreshSkills([project, home], await pack("0.0.10", "new"));
  expect(await read(project)).toBe("new");
  expect(await read(home)).toBe("new");
  expect(messages).toHaveLength(2);
  expect(messages[0]).toContain("Updated");
  // and the update is itself recorded as installed, so the next one applies too
  await refreshSkills([project], await pack("0.0.11", "newer"));
  expect(await read(project)).toBe("newer");
});

test("an edited skill is left alone, and the user is told a newer one exists", async () => {
  const project = await temp();
  await installSkill(skillIn(project), await pack("1.0.0", "old"));
  await Bun.write(join(skillIn(project), "SKILL.md"), "old, with my notes");
  const messages = await refreshSkills([project], await pack("1.1.0", "new"));
  expect(await read(project)).toBe("old, with my notes");
  expect(messages.join()).toContain("skill --project");
});

test("an older or equal version changes nothing", async () => {
  const project = await temp();
  await installSkill(skillIn(project), await pack("2.0.0", "current"));
  for (const version of ["1.9.0", "2.0.0"]) expect(await refreshSkills([project], await pack(version, "other"))).toEqual([]);
  expect(await read(project)).toBe("current");
});

test("nothing is installed where there was no skill, and one without a record is left alone", async () => {
  const [none, manual] = [await temp(), await temp()];
  await Bun.write(join(skillIn(manual), "SKILL.md"), "copied by hand");
  expect(await refreshSkills([none, manual], await pack("9.0.0", "new"))).toEqual([]);
  expect(await Bun.file(join(skillIn(none), "SKILL.md")).exists()).toBe(false);
  expect(await read(manual)).toBe("copied by hand");
});

test("a broken record never stops the command", async () => {
  const project = await temp();
  await installSkill(skillIn(project), await pack("1.0.0", "old"));
  await Bun.write(join(skillIn(project), ".installed.json"), "{ not json");
  expect(await refreshSkills([project], await pack("2.0.0", "new"))).toEqual([]);
});

test("build refreshes the installed skill", async () => {
  const project = await temp();
  await installSkill(skillIn(project), await pack("0.0.0", "old"));
  await Bun.write(join(project, "guide.yml"), "slides:\n  - image: https://example.com/a.png\n");
  const run = Bun.spawn(["bun", join(import.meta.dir, "cli.ts"), "build", "guide.yml", "--out", "out"], { cwd: project, env: { ...process.env, HOME: project }, stdout: "pipe" });
  const out = await new Response(run.stdout).text();
  expect(await run.exited).toBe(0);
  expect(out).toContain("Updated the slideguide skill");
  expect(await read(project)).toContain("name: slideguide");
});
