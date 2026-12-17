import { expect, test } from "bun:test";
import { defaultConfig } from "./defaults.ts";
import { validateGuide } from "./validate.ts";

// The skill is all an agent reads: it has to list everything a guide can use, and its example has to be valid.
const skill = await Bun.file(new URL("../skills/slideguide/SKILL.md", import.meta.url)).text();

test("the skill lists every step with its parameters, and every transition", () => {
  for (const step of defaultConfig.steps!) {
    const row = skill.split("\n").find((l) => l.startsWith(`| \`${step.name}\` |`));
    expect(row, step.name).toBeDefined();
    for (const param of Object.keys((step.params as unknown as { shape: object }).shape)) expect(row, step.name).toContain(`\`${param}`);
  }
  for (const t of defaultConfig.transitions!) expect(skill).toContain(`\`${t.name}\``);
});

test("the skill's example guides are valid", () => {
  const blocks = [...skill.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]!);
  expect(blocks.length).toBeGreaterThan(0);
  for (const block of blocks) validateGuide(Bun.YAML.parse(block));
});
