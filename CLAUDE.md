# slideguide

Open-source package that turns screenshots plus a `.yml` or `.json` file into an animated, annotated guide (zoom, circle, arrow, typing). It owns **presentation only**: no screenshot capture, no browser automation of anyone's app, no content. Authors (usually a coding agent) bring the images and the guide file. Design and build order: `docs/design.md`; read it before changing scope.

Use Bun, not Node.js: `bun`, `bun test`, `bun run`, `bun add`. Bun loads `.env` itself. `Bun.serve()` for servers, `Bun.file` over `node:fs` reads, `Bun.YAML` for YAML.

## Commands

- `bun run dev`: live preview of `example/guide.yml` (set `PORT` to change the port, default 3000).
- `bun src/cli.ts dev <guide.yml|guide.json>`: preview any guide.
- `bun test`, `bun run typecheck`.

## Layout

- `src/schema.ts`: zod schema, the source of truth for the format (`Guide`, `Slide`).
- `src/load.ts`: reads `.yml`/`.yaml`/`.json` by extension, validates, readable errors.
- `src/dev.ts`: live-preview server (reloads on any change in the guide's folder; serves only files inside it).
- `src/cli.ts`: the `slideguide` bin.
- `src/video.ts`: `slideguide video`, the built guide played in headless Chrome and encoded with ffmpeg.
- `example/`: a sample guide and screenshot.

## Rules

- The package never knows what a screenshot shows or how it was made. No Playwright, no app-specific code (`video` drives Chrome over its own protocol, only to play the guide).
- Coordinates are fractions 0..1 of the image; times are milliseconds from when a slide is revealed.
- Transitions are extensions too: nothing is built into the player. `fade`, `slide`, `none` and `flip` are ordinary `defineTransition`s in `src/transitions/`; `src/defaults.ts` is the config used when a guide folder has none.
- Actions (zoom, circle, arrow, type, user-defined) are the extension point: each is a params schema, a `plan` to timeline events and a player renderer. Keep new features in that shape.
- The format must stay easy for an agent to write without reading the code. Grow the schema one step at a time, with a test for each field.
- Player core is vanilla DOM; the React component is a thin wrapper. React users must not install dev-server tooling.
- This repository is public: no business notes or secrets.
- Commit or push only when asked.
