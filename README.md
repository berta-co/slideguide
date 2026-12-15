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

## License

MIT
