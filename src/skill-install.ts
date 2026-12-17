// The agent skill (skills/slideguide) as copied into a project or home folder, and keeping that copy up to date.
import { realpath } from "node:fs/promises";
import { join, resolve } from "node:path";

const PACKAGE = resolve(import.meta.dir, "..");
const RECORD = ".installed.json"; // next to the installed SKILL.md: what was put there, to tell an edit from an old copy

const hash = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");

async function bundled(root: string) {
  const text = await Bun.file(join(root, "skills/slideguide/SKILL.md")).text();
  const { version } = await Bun.file(join(root, "package.json")).json();
  return { text, version: String(version) };
}

/** Copies the skill of the package at `root` into `target`, and records what was copied. */
export async function installSkill(target: string, root = PACKAGE): Promise<void> {
  const { text, version } = await bundled(root);
  await Bun.write(join(target, "SKILL.md"), text);
  await Bun.write(join(target, RECORD), JSON.stringify({ version, hash: hash(text) }) + "\n");
}

/**
 * Brings the skills installed under these folders (a project, the home folder) up to this package's version, and says what it did.
 * Only copies with a record are touched, never an edited one, and never to an older version. It never throws: this is a side job
 * of `dev` and `build`.
 */
export async function refreshSkills(folders: string[], root = PACKAGE): Promise<string[]> {
  const messages: string[] = [];
  const seen = new Set<string>();
  for (const [i, folder] of folders.entries()) {
    try {
      const target = join(folder, ".claude/skills/slideguide");
      const file = Bun.file(join(target, "SKILL.md"));
      if (!(await file.exists())) continue;
      const real = await realpath(target);
      if (seen.has(real)) continue;
      seen.add(real);
      const record = await Bun.file(join(target, RECORD)).json();
      const next = await bundled(root);
      if (Bun.semver.order(next.version, record.version) <= 0) continue;
      if (hash(await file.text()) !== record.hash) {
        const flag = i === 0 ? " --project" : "";
        messages.push(`A newer slideguide skill (${next.version}) exists. ${target} has your changes, so it was left as is. To replace it: bunx @berta.co/slideguide@latest skill${flag}`);
        continue;
      }
      await installSkill(target, root);
      messages.push(`Updated the slideguide skill in ${target} to ${next.version} (used from your next agent session)`);
    } catch {
      // No record (copied by hand or by an older version), or one we can not read: leave that skill alone.
    }
  }
  return messages;
}
