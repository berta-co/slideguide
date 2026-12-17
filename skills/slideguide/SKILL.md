---
name: slideguide
description: Write an animated, annotated screenshot guide (zoom, ellipse, arrow, typing, click) as a slideguide .yml file, check it, preview it and put it on a website. Use when asked for a how-to guide, walkthrough, product tour or tutorial made from screenshots, or to update one.
---

# slideguide

slideguide turns screenshots plus a `.yml` (or `.json`) file into an animated slideshow. It never takes screenshots: you bring them (for example with Playwright, or from the user's own captures). It needs [Bun](https://bun.sh) 1.2.21 or later.

The full guide, with more detail than this file: https://berta-co.github.io/slideguide/#guide

## Workflow

1. Agree on the flow: which screens, in which order, and what the reader should do on each.
2. Take one screenshot per slide and measure the positions (see "Screenshots and positions").
3. Write `guide.yml` in the same folder as the screenshots.
4. Check it: `bunx @berta.co/slideguide build guide.yml --out /tmp/slideguide-check`. A mistake exits non-zero and names the field (`slides.0.steps.2.arrow.to.0`). Fix every one.
5. Look at it: `bunx @berta.co/slideguide dev guide.yml` serves a live preview at `http://localhost:3000` (`PORT` changes it). It keeps running, so start it in the background. Open it in a browser, watch every slide and check that each mark lands on its element. If you cannot open a browser, give the user the URL and say the marks are not checked.
6. Report what you made, where it is, and anything you could not verify.

## The guide file

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json
title: Add a contact
transition: slide
slides:
  - image: form.avif
    caption: Type a <b>name</b>, then click <b>Add</b>.
    steps:
      - zoom: { box: [0.20, 0.30, 0.60, 0.40] }
      - type: { box: [0.25, 0.39, 0.30, 0.06], text: Dana }
      - click: { on: [0.70, 0.60] }
      - zoom: {}
  - image: done.avif
    caption: Dana is in your list.
    view: [0.10, 0.10, 0.50, 0.50]
    steps:
      - ellipse: { box: [0.20, 0.22, 0.25, 0.08] }
```

| Field | Meaning |
|---|---|
| `title` | Optional. The name of the guide. |
| `transition` | Optional. `fade` (default), `slide` or `none`. `flip` and your own need a config (below). |
| `slides` | Required, at least one, shown in order. |
| `image` | Required. A path relative to the guide, inside its folder, or an `https://` URL. |
| `caption` | Optional. Text under the picture, also its alt text. Only `<b>` and `<code>` are markup; other tags show as text. |
| `view` | Optional. Start already zoomed, with no animation: a box `[x, y, width, height]`, or a point `[x, y]` at the image's own scale. |
| `steps` | Optional. What happens on the picture, in order. |

A misspelled field in a slide is ignored without an error, so check the spelling. These are all the fields: there is no per-step timing or color (colors come from CSS).

## Steps

Each step is one key with its parameters. Steps run in the order listed, each starting when the previous one ends. A box is `[x, y, width, height]` and a point is `[x, y]`, all fractions 0..1 of the image (width and height above 0).

| Step | Parameters | What it does | Time |
|---|---|---|---|
| `zoom` | `box` (optional) | Zooms in on the box; without one, zooms back out. Earlier marks move with the image. | 900 ms |
| `pan` | `to` | Moves the view to a point, keeping the zoom. Zoom in first. | 900 ms |
| `ellipse` | `box` | Draws an ellipse around the box. | 800 ms |
| `rectangle` | `box` | Draws the outline of the box. | 700 ms |
| `highlight` | `box` | Marks the box like a highlighter. | 600 ms |
| `underline` | `box` | Draws a line under the box. | 500 ms |
| `arrow` | `from`, `to` | Draws an arrow with its head at `to`. | 700 ms |
| `path` | `d` | One continuous SVG path (a single `M`), x and y as fractions of the image. | 900 ms |
| `type` | `box`, `text` | Types the text into the box, a character at a time. | by length, up to 4 s |
| `click` | `on` | A pulse where a click happens. | 900 ms |
| `wait` | `ms` | Pauses before the next step (up to 60000). | `ms` |

A typical slide: `zoom` in, mark or `type`, `click`, then `zoom: {}` to show the whole screen again. A few steps per slide are enough.

## Screenshots and positions

Do not eyeball coordinates. Record the screens with a script that measures every element a step points at, in the same moment as the screenshot. Re-run it when the product changes. A working example: https://github.com/berta-co/slideguide/blob/main/example/mock-form/shoot.ts

1. **One viewport size** for all screenshots of a guide (for example 1024x680 or 1280x800), device scale factor 1.
2. **Script the flow.** One screenshot per slide. Click and type for real *after* the screenshot, so the next slide shows the result.
3. **Show fields empty** before a `type` step, without placeholder text. slideguide draws the typing.
4. **Calm the page:** wait for the element, move the mouse away, blur the focused field, turn off CSS animations and transitions.
5. **Measure right before the screenshot.** Select by something stable (`data-*`, `name`, `id`, role), never by visible text:

   ```js
   const r = el.getBoundingClientRect();
   const box = [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight].map((v) => +v.toFixed(4));
   const point = [box[0] + box[2] / 2, box[1] + box[3] / 2]; // the middle, for click, pan and arrow
   ```

6. **Keep pictures small:** AVIF or WebP, for example `magick shot.png -quality 45 step-1.avif`. PNG, JPEG, GIF and SVG work too.
7. **Screens you cannot script** (behind a login, a native app): ask the user for captures at one size, divide pixel positions by the image's size, and note next to them how they were taken.

## Put it on a website

```sh
bunx @berta.co/slideguide build guide.yml --out public/guide
```

It writes `slideguide.js`, `slideguide.css`, `guide.json` and the images in `guide/`. They are static files. Add to a page, with a height on the element:

```html
<div data-slideguide="guide/guide.json" style="height: 560px"></div>
<script src="guide/slideguide.js" defer></script>
```

- `data-play-when-visible` holds the steps until the whole slideshow is on screen.
- Several guides share one script: `build a.yml b.yml --out public/guides` (different file names, same config).
- Phones or other languages: one guide file each, and let the page pick the JSON before the script runs.

**Server rendering** (captions in the server's HTML; needs Bun and `bun add @berta.co/slideguide`): run `build`, then

```ts
import { toHtml } from "@berta.co/slideguide/render";
const guide = await Bun.file("public/guide/guide.json").json(); // the built JSON
const html = `<link rel="stylesheet" href="/guide/slideguide.css">
<div style="height: 560px">${toHtml(guide, { base: "/guide/" })}</div>
<script src="/guide/slideguide.js" defer></script>`;
```

Options: `base`, `start`, `playWhenVisible`, `labels` (to translate the controls). There are no React, Next.js or Hono components yet.

## Looks

slideguide only lays things out. Style it with CSS: `style.css` next to the guide in the preview, the site's stylesheet when published. Ask for, or match, the product's colors and font.

```css
.sg-layer     { color: #e5322d; }              /* all marks */
.sg-ellipse   { stroke-width: 6px; }           /* in image pixels */
.sg-highlight { fill: #ffe14d; fill-opacity: .45; }
.sg-type      { font-family: system-ui; }
.sg           { --sg-duration: .6s; }          /* transition time */
```

Other hooks: `.sg-caption .sg-n .sg-arrow .sg-prev .sg-next[data-attention] .sg-replay .sg-dots .sg-dot[aria-current]`, and a class per mark (`.sg-rectangle`, `.sg-underline`, `.sg-arrow-shaft`, `.sg-arrow-head`, `.sg-path`, `.sg-click`).

## Your own steps and transitions

Only when the built-in ones are not enough: a `slideguide.config.ts` next to the guide, using `defineConfig`, `defineStep` and `defineTransition` from `@berta.co/slideguide/config` (install it with `bun add -d @berta.co/slideguide zod`). See https://berta-co.github.io/slideguide/#extend

## Rules

- Keep captions short and say what the reader should do.
- Do not invent coordinates: measure them.
- Use real, current screenshots only. If one is missing, say so instead of guessing.
