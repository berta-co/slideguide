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

3. Read `schema.json` in the package (`@berta.co/slideguide/schema.json`) for the exact fields of each step: zoom, circle, arrow, type. Coordinates are fractions 0..1 of the image; times are milliseconds from when the slide appears.
4. Preview with `bunx @berta.co/slideguide dev guide.yml` (needs Bun 1.2.21+). It reloads on every change, and errors name the field that is wrong.
5. Fix every error before reporting the guide as done.

## Rules

- Keep captions short; HTML such as `<b>` is allowed.
- Do not invent coordinates: look at the screenshot and measure where the element is.
- Use real screenshots only. If one is missing, say so instead of guessing.
