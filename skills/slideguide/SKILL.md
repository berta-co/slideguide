---
name: slideguide
description: Write an animated, annotated screenshot guide (zoom, circle, arrow, typing) as a slideguide .yml file, and preview it. Use when asked for a how-to guide, walkthrough or tutorial made from screenshots.
---

# slideguide

slideguide turns screenshots plus a `.yml` (or `.json`) file into an animated guide. It never takes screenshots: you bring them (for example from Playwright or the user's own capture).

## Steps

1. Get the screenshots into one folder, with the guide file beside them.
2. Write `guide.yml`. Start it with the schema line so editors and errors are precise:

   ```yaml
   # yaml-language-server: $schema=https://raw.githubusercontent.com/berta-co/slideguide/main/schema.json
   title: Sign up
   transition: fade
   slides:
     - image: step-1.png          # path relative to the guide, or an https:// URL
       caption: Click <b>Sign up</b>.
   ```

3. Read `schema.json` in the package (`@berta.co/slideguide/schema.json`) for the exact fields of each step: zoom, pan, ellipse, rectangle, highlight, underline, arrow, path, type, click, wait. Coordinates are fractions 0..1 of the image; times are milliseconds from when the slide appears.
4. Preview with `bunx @berta.co/slideguide dev guide.yml` (needs Bun 1.2.21+). It reloads on every change, and errors name the field that is wrong.
5. Fix every error before reporting the guide as done.
6. To put the guide on a website: `bunx @berta.co/slideguide build guide.yml --out public/guide`, then add `<div data-slideguide="guide/guide.json" style="height: 560px"></div>` and `<script src="guide/slideguide.js" defer></script>` to the page.

## Taking screenshots and measuring positions

Do not eyeball coordinates. Record the screens with a script, and have the script measure every element a step points at, in the same moment as the screenshot. Numbers measured this way stay right when the product changes: re-run the script and paste the new numbers. A working example is `example/mock-form/shoot.ts` in the slideguide repository.

1. **Fix the viewport.** Use one size for every screenshot of a guide (for example 1024x680 or 1280x800) and a device scale factor of 1. Different sizes make the slides jump, and 2x only makes the files bigger. Emulate it, for example with Playwright `page.setViewportSize` or Chrome's `Emulation.setDeviceMetricsOverride`.
2. **Script the flow.** One screenshot per slide, in the order a person would see them. Click and type for real *after* the screenshot, so the next slide shows the result.
3. **Show fields empty.** For a `type` step, screenshot the input empty and without its placeholder. slideguide draws the typing over it. Then really type the value in the script so the following screenshots show it filled in.
4. **Make the page calm.** Wait for the element you care about to appear, rest the mouse on an empty area (no hover highlight), blur the focused field (no caret), and turn off CSS animations and transitions. Scroll the element into view, ideally to the middle, before measuring.
5. **Measure right before the screenshot.** Select elements by something stable (`data-*`, `name`, `id`, role), never by visible text, which changes with copy and language. Then read each element's box and divide by the viewport:

   ```js
   const r = el.getBoundingClientRect();
   [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight].map((v) => +v.toFixed(4));
   ```

   That is exactly a slideguide `box`. A point for `click`, `pan` or an arrow end is the box's middle: `[x + w / 2, y + h / 2]`. Print the numbers, then write them into the guide.
6. **Keep the pictures small.** UI screenshots are flat colors and text, so AVIF (or WebP) at a moderate quality is a fraction of the PNG's size. For example `magick shot.png -quality 45 step-1.avif`. Look at the result, and use a PNG only if the text gets blurry.
7. **Check the result.** Run the preview and watch each slide. Marks should land on their element; if one is off, re-measure instead of nudging the number.
8. **Screenshots you cannot script** (a third-party site behind a login, a native app): take them by hand at one fixed size, and measure the box from the picture's pixel size (`x / imageWidth`, `y / imageHeight`). Say in a README next to them how they were taken, so they can be retaken the same way.

## Rules

- Keep captions short; `<b>` and `<code>` are the only markup.
- The full guide is at https://berta-co.github.io/slideguide/#guide.
- Do not invent coordinates: measure them (see above).
- Use real screenshots only. If one is missing, say so instead of guessing.
