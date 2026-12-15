# slideguide

Turn screenshots and a small `.yml` (or `.json`) file into an animated, annotated guide.

Work in progress. The guide file today:

```yaml
title: My guide
slides:
  - image: screenshot.png   # relative to this file
    caption: Click <b>Add</b>.
```

Live preview, reloads when the file or an image changes:

```sh
bun install
bun src/cli.ts dev guide.yml
```

See `docs/design.md` for where this is going.

## License

MIT
