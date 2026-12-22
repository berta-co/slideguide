# slideguide

[![GitHub stars](https://img.shields.io/github/stars/berta-co/slideguide?style=social)](https://github.com/berta-co/slideguide)

If slideguide is useful to you, please [star it on GitHub](https://github.com/berta-co/slideguide). It helps others find it.

Turn screenshots and a small `.yml` (or `.json`) file into an animated, annotated guide.

## Quickstart with your coding agent

1. In your project, run `bunx @berta.co/slideguide@latest skill --project` (a skill for Claude Code; point other agents at https://berta-co.github.io/slideguide/#guide).
2. Ask: "Write a slideguide for signing up. The app runs at http://localhost:8080. Take the screenshots with a script, so we can retake them later."
3. Watch it with `bunx @berta.co/slideguide dev guide.yml` and ask for changes.
4. Ask the agent to add it to your page.

## Install

**Requires [Bun](https://bun.sh) (1.2.21 or later).** The package ships TypeScript source and its CLI uses Bun's YAML parser, file API and server.

Run it without installing, install it globally, or add it to a project:

```sh
bunx @berta.co/slideguide dev guide.yml      # no install

bun add -g @berta.co/slideguide              # global: then just `slideguide dev guide.yml`
slideguide dev guide.yml                     #   (needs ~/.bun/bin on your PATH, which the Bun installer sets up)

bun add -d @berta.co/slideguide              # in a project: `bunx slideguide dev guide.yml`
```

`npm install -g @berta.co/slideguide` works too, as long as Bun is installed: the command starts with `#!/usr/bin/env bun`.

Work in progress. The guide file today:

```yaml
title: My guide
transition: slide         # fade (default), slide, none; more from slideguide.config.ts. Speed: CSS variable --sg-duration
slides:
  - image: screenshot.png   # a path relative to this file, or an https:// URL
    caption: Click <b>Add</b>.
    view: [0.2, 0.3, 0.5, 0.4]  # optional: start already zoomed on this box [x, y, width, height], or a point [x, y]
```

`view` frames the slide from the first moment, with no animation, and later `zoom` and `pan` steps carry on from it. The box is fitted like `zoom` does (the whole box in the frame, with a little margin); a point `[x, y]` is centered at the image's full size.

A picture is never enlarged: `zoom` stops where one image pixel is one CSS pixel. Use screenshots larger than they will be shown (device scale factor 2), so there is room to zoom in. Leave `view` out to start on the whole image.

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

## Put a guide on your website

`slideguide build` turns a guide into plain files for a web page. No framework or bundler is needed on your side.

```sh
slideguide build guide.yml --out public/guide     # --out defaults to slideguide-dist
slideguide build signup.yml billing.yml --out public/guides   # several guides, one script
```

It checks each guide, then writes into the folder:

- `slideguide.js`: the player plus your `slideguide.config.*` (or the default one), as one script (about 22 KB, 9 KB gzipped: zod stays out of it, since `build` has already validated the guides; a config's own code must not call `.parse()` in the browser).
- `<name>.json` for each guide, named after its file.
- a copy of each local image a guide uses, in a folder named after the guide (`signup/shots/1.png`), so two guides with an image of the same name never overwrite each other. `https://` images stay as they are.

Guides built together must use the same config (the one next to them, or the default); `build` stops and says so when they differ, and two guides may not share a file name. Build guides with different configs into different folders, on different pages.

On the page, add an element with a height, and the script:

```html
<div class="guide" data-slideguide="guide/guide.json"></div>
<script src="guide/slideguide.js" defer></script>
```

Every `[data-slideguide]` element gets its own slideshow, so several guides share one script (list them in one `build`, or run `build` again into the same folder).
Images load from the folder the JSON is in. Add `data-play-when-visible` to hold the steps until the reader scrolls to it. It has a default look; match it to your site by setting
`--sg-accent`, `--sg-font`, `--sg-radius`, `--sg-surface`, `--sg-ink` and `--sg-type-color` on `.sg`, or restyle the `.sg-*` classes below. Upload the folder anywhere that serves static files.

From your own code, the script sets `window.slideguide = { mount, config }`, and `mount(element, guide, { base, config })` works as described under Replay.
There is no React component yet. The package's `/render`, `/player` and `/element` entries are TypeScript sources for Bun; elsewhere, use the script.

### Rendering on the server

With `mount`, the slideshow is built in the browser. To have it (captions and alt text included) in your server's HTML, use `toHtml`, which
needs no DOM. Build the guide as above for the script, the stylesheet and the images, then:

```ts
import { toHtml } from "@berta.co/slideguide/render";

const guide = await Bun.file("public/guide/guide.json").json(); // the built JSON: it has each image's size
const html = `<link rel="stylesheet" href="/guide/slideguide.css">
<div class="guide">${toHtml(guide, { base: "/guide/" })}</div>
<script src="/guide/slideguide.js" defer></script>`;
```

- `toHtml` wraps the markup in `<slide-guide>`, which adds the behavior when the script loads and removes it when the element is removed.
  The slideshow starts once it is near the screen. It does not validate: pass it a built JSON or the result of `loadGuide`.
- Link `slideguide.css`: with server HTML the script does not style the page for you.
- Options: `base`, `start`, `playWhenVisible`, and `labels` (`guide`, `previous`, `next`, `replay`, `slide(number, total)`, `dot(number)`).
- Captions may use `<b>` and `<code>`; other markup is shown as text.

`bun example/plain/server.ts` runs a working example. In the browser, `attach(element, { config })` (from `@berta.co/slideguide/player`, or
`window.slideguide.attach`) does what `<slide-guide>` does for markup you place yourself, and returns the same controller as `mount`.

## Make a video

```sh
slideguide video guide.yml                      # writes guide.mp4 where you run it
slideguide video guide.yml --out public/demo.mp4
```

Plays the guide in headless Chrome, one slide after the other (each stays 3 seconds after its steps are done), and encodes it as a silent H.264 MP4.
The frame takes the first picture's shape, plus the caption under it, at up to 1920 pixels wide. A `style.css` next to the guide applies, as in the preview.
The guide's `slideguide.config.*` applies too.

This one command needs [Chrome](https://www.google.com/chrome/) or Chromium (set `CHROME_PATH` if it is not found) and [ffmpeg](https://ffmpeg.org) on your machine. Nothing else in slideguide does.

## Steps

A slide can have `steps`: things that happen on its screenshot once the slide is revealed (after its transition). They run in the
order listed, each starting when the previous one ends. Coordinates are fractions (0..1) of the image.

```yaml
slides:
  - image: fill.png
    steps:
      - ellipse: { box: [0.32, 0.405, 0.40, 0.055] }   # [x, y, width, height]
      - type: { box: [0.35, 0.405, 0.17, 0.055], text: slideguide }
      - arrow: { from: [0.77, 0.58], to: [0.69, 0.47] }
```

| Step | Params | What it does |
|---|---|---|
| `zoom` | `box` (optional) | zooms in on the box; without one, zooms back out. Marks move with the image |
| `pan` | `to: [x, y]` | moves the view to a point, at the current zoom |
| `ellipse` | `box` | draws an ellipse around the box |
| `rectangle` | `box` | draws the outline of the box |
| `highlight` | `box` | marks the box like a highlighter, sweeping left to right |
| `underline` | `box` | draws a line under the box |
| `arrow` | `from`, `to` | draws an arrow, the head at `to` |
| `path` | `d` | any SVG path (one stroke), with x and y as fractions of the image |
| `type` | `box`, `text` | types the text into the box, a character at a time |
| `click` | `on: [x, y]` | a pulse where a click happens: a dot and two spreading rings |
| `wait` | `ms` | pauses before the next step |

Like transitions, steps are extensions: `@berta.co/slideguide/steps` has these, `defaultConfig` registers them, and your own go in the config's
`steps` list (`defineStep({ name, params, duration?, render })`, see `src/steps/ellipse.ts`). `render` adds elements to the overlay
`ctx.layer` (an SVG in the image's pixels) or animates `ctx.stage` (what zoom and pan do), and returns the Web Animations it started,
with `delay: ctx.at`. `ctx.state` is shared by the steps of a slide, in order. `duration` may be a number or a function of the params.

**Looks come from your CSS.** The marks take the text color of the slideshow by default; your CSS decides the rest, e.g.
`.sg-ellipse { stroke: red; stroke-width: 6px }` (widths are in image pixels), `.sg-highlight { fill: #ffe14d }`, `.sg-type { font-family: ... }`.
The classes are `.sg-ellipse .sg-rectangle .sg-highlight .sg-underline .sg-arrow-shaft .sg-arrow-head .sg-path .sg-type .sg-click .sg-click-dot`.
The player's own rules have no specificity, so yours win whatever the order of the stylesheets.

**When a slide is done** (its transition and all its steps have finished), the player sets `data-attention` on the next button, removes it
when the slide changes, and fires a `sg:done` event on the slideshow (`detail.index`). Give it any animation you like:

```css
.sg-next[data-attention] { animation: pulse 1.6s ease-out infinite; }
```

**Replay.** A button at the bottom right (`.sg-replay`) plays the current slide's steps again from the start; it is disabled on a slide with
no steps. `mount(root, guide, { playWhenVisible: true })` holds the steps until the whole slideshow is on screen, so a guide further down the page starts when the reader gets to it. From code, `mount(...)` returns a controller with `replay()` next to `go`, `next`, `previous` and `destroy`.

## Transitions

Nothing is built into the player: transitions are extensions. `@berta.co/slideguide/transitions` has `fade`, `slide`, `none` and `flip`,
and a guide folder with no `slideguide.config.ts` gets `defaultConfig` (`@berta.co/slideguide/defaults`): fade, slide and none, with fade as the
default for a guide that names none. A config of your own *replaces* that. `defineConfig` merges the fragments you give it, left to right, so
pass `defaultConfig` first to keep those and add yours (leave it out to have only your own):

```ts
import { z } from "zod";
import { defineConfig, defineTransition } from "@berta.co/slideguide/config";
import { defaultConfig } from "@berta.co/slideguide/defaults";
import { flip } from "@berta.co/slideguide/transitions";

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

## Agent skill

`skills/slideguide/SKILL.md` teaches a coding agent to write and preview a guide. For Claude Code, one command installs it:

```sh
bunx @berta.co/slideguide@latest skill              # all your projects (~/.claude/skills)
bunx @berta.co/slideguide@latest skill --project    # this project only (.claude/skills)
```

`slideguide dev` and `build` keep an installed skill up to date: when their version is newer, they replace it and say so. A skill you edited is left as is, and they never install one where there was none. A skill installed by 0.0.6 or earlier updates this way only after you run the `skill` command once more.

Other agents can read the file as plain instructions.

## License

MIT

## Web page

The example guide, `example/guide.yml`, walks through a small mock sign-up form (`example/mock-form/`, four plain HTML pages).
`bun example/mock-form/shoot.ts` screenshots the pages with headless Chrome, writes them as AVIF (`form-1.avif`...; set `AVIF_QUALITY` to tune,
needs ImageMagick) and prints where each form field is, as the fractions a guide's steps use. The four screenshots, taken at device scale factor 2, come to 38 KB, because a
screenshot of a UI is flat colors and text. Any format a browser shows works as an `image`.

`bun run site` builds the project page (`site/`) into `site/dist`: the real player running the example guides in `example/` (`guide.yml` at the top, `paintings.yml` further down), each beside an editor with two tabs: the guide and a stylesheet (`site/demo.css`, plus `site/demo-<name>.css` for a guide that needs more). Editing either updates that demo only. The `Pages` workflow deploys it to GitHub Pages on every push to `main`.
