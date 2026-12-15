# slideguide

Turn screenshots and a small `.yml` (or `.json`) file into an animated, annotated guide.

Work in progress. The guide file today:

```yaml
title: My guide
transition: fade          # fade (default), slide or none; the speed is the CSS variable --sg-duration
slides:
  - image: screenshot.png   # relative to this file
    caption: Click <b>Add</b>.
```

Editor autocomplete and validation: start the file with

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json
```

(for `.json` files, add `"$schema": "<the same URL>"`). A local copy works too: use a path relative to the guide, such as `$schema=../schema.json`. The schema is generated from the zod schema with `bun run schema`.

Live preview, reloads when the file or an image changes:

```sh
bun install
bun src/cli.ts dev guide.yml
```

See `docs/design.md` for where this is going.

## Custom transitions

`fade`, `slide` and `none` are built in. To add your own, put a `slideguide.config.ts` next to the guide:

```ts
import { z } from "zod";
import { defineConfig, defineTransition } from "slideguide/config";

export default defineConfig({
  transitions: [
    defineTransition({
      name: "drop",
      params: z.object({ distance: z.number().default(50) }), // optional; becomes `transition: { type: drop, distance: 30 }`
      css: `...`,                                              // optional; injected once
      animate({ from, to, direction, duration, params }) {     // optional; runs on every slide change
        return [to.animate([{ transform: `translateY(${-params.distance * direction}%)` }, { transform: "none" }], { duration })];
      },
    }),
  ],
});
```

Then `transition: drop` (or the object form) is valid in the guide. `animate` returns the Web Animations it started; the outgoing slide stays visible (`.sg-leaving`) until they finish, and they are cancelled if the reader moves on early. `slideguide dev` keeps a `schema.json` next to the guide in step with your transitions (it writes it at start and whenever the config changes), so point the guide at it for editor autocomplete: `# yaml-language-server: $schema=schema.json`. `slideguide schema guide.yml` writes it once without the preview.

## License

MIT
