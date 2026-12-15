# slideguide

Turn screenshots and a small `.yml` (or `.json`) file into an animated, annotated guide.

Work in progress. The guide file today:

```yaml
title: My guide
transition: slide         # fade (default), slide, none; more from slideguide.config.ts. Speed: CSS variable --sg-duration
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

## Steps

A slide can have `steps`: things that happen on its screenshot once the slide is revealed (after its transition). They run in the
order listed, each starting when the previous one ends. Coordinates are fractions (0..1) of the image.

```yaml
slides:
  - image: fill.png
    steps:
      - ellipse: { box: [0.32, 0.395, 0.41, 0.075] }   # [x, y, width, height]: draws an ellipse around it
```

Like transitions, steps are extensions: `slideguide/steps` has `ellipse`, `defaultConfig` registers it, and your own go in the config's
`steps` list (`defineStep({ name, params, duration?, render })`, see `src/steps/ellipse.ts`). `render` adds elements to the overlay
`ctx.layer` (an SVG in the image's pixels) and returns the Web Animations it started, with `delay: ctx.at`. The marks take the text
color of the slideshow by default; your CSS decides the rest, e.g. `.sg-ellipse { stroke: red; stroke-width: 6px }` (widths are in image
pixels). The player's own rules have no specificity, so yours win whatever the order of the stylesheets.

## Transitions

Nothing is built into the player: transitions are extensions. `slideguide/transitions` has `fade`, `slide`, `none` and `flip`,
and a guide folder with no `slideguide.config.ts` gets `defaultConfig` (`slideguide/defaults`): fade, slide and none, with fade as the
default for a guide that names none. A config of your own *replaces* that. `defineConfig` merges the fragments you give it, left to right, so
pass `defaultConfig` first to keep those and add yours (leave it out to have only your own):

```ts
import { z } from "zod";
import { defineConfig, defineTransition } from "slideguide/config";
import { defaultConfig } from "slideguide/defaults";
import { flip } from "slideguide/transitions";

const drop = defineTransition({
  name: "drop",
  params: z.object({ distance: z.number().default(50) }), // optional; becomes `transition: { type: drop, distance: 30 }`
  css: `...`,                                              // optional; injected once
  animate({ from, to, direction, duration, params }) {     // optional; runs on every slide change
    return [to.animate([{ transform: `translateY(${-params.distance * direction}%)` }, { transform: "none" }], { duration })];
  },
});

export default defineConfig(defaultConfig, { transitions: [flip, drop] });
```

Merging: `transitions` add up (a later fragment that registers an existing name replaces it, so you can swap `fade` for your own), and
`defaultTransition` is the last one given, e.g. `defineConfig(defaultConfig, { defaultTransition: "slide" })`.

Then `transition: drop` (or the object form) is valid in the guide. `animate` returns the Web Animations it started; the outgoing slide
stays visible (`.sg-leaving`) until they finish, and they are cancelled if the reader moves on early. `--sg-duration` sets the time.
A guide that uses a transition the config does not register fails with the list of those it does.

`slideguide dev` keeps a `schema.json` next to the guide in step with the config (at start and whenever it changes), so point the guide at it
for editor autocomplete: `# yaml-language-server: $schema=schema.json`. `slideguide schema guide.yml` writes it once without the preview.

## License

MIT
