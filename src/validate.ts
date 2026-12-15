import type { Config } from "./config.ts";
import { defaultConfig } from "./defaults.ts";
import { createGuideSchema, type Guide } from "./schema.ts";

type Issue = { path: PropertyKey[]; message: string; code?: string; errors?: Issue[][] };

/**
 * One line per problem, as `path: message`. A union (a transition or a step, which can be any of the registered ones) reports one
 * list of problems per variant. When the schema has no message of its own for it (the name is known, so it is a parameter that is
 * wrong) and one variant fits the input except for something deeper, show that variant's list: the parameter, not "Invalid input".
 */
export function describe(issues: Issue[], base: PropertyKey[] = []): string[] {
  return issues.flatMap((i) => {
    const path = [...base, ...i.path];
    if (i.code === "invalid_union" && i.message === "Invalid input" && i.errors?.length) {
      const rank = (v: Issue[]) => [v.filter((x) => x.path.length === 0).length, v.length];
      const best = [...i.errors].sort((a, b) => rank(a)[0]! - rank(b)[0]! || rank(a)[1]! - rank(b)[1]!)[0]!;
      if (best.every((x) => x.path.length > 0)) return describe(best, path);
    }
    return [`${path.join(".") || "(root)"}: ${i.message}`];
  });
}

/** Checks parsed guide data against the schema for `config`. Throws one line per problem, as `path: message`. Runs in the browser too. */
export function validateGuide(data: unknown, config: Config = defaultConfig): Guide {
  const result = createGuideSchema(config).safeParse(data);
  if (!result.success) throw new Error(describe(result.error.issues).join("\n"));
  return result.data;
}
