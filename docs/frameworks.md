# Server rendering and framework support (spec)

Status: step 1 (core and no framework) built; Hono and Next.js not started. See also `docs/design.md`.

## Goal

The same guide works on the server and in the client, with no framework, Next.js and Hono.

| | Server rendered | Client only |
|---|---|---|
| No framework | `toHtml()` plus a script tag | `mount()` |
| Next.js | `<Guide>` | `<Guide>` |
| Hono | `<Guide>` (`hono/jsx`) plus a script tag | `<Guide>` (`hono/jsx/dom`) plus `import ".../element"` |

`slideguide build` with `<div data-slideguide>` keeps working.

## Why

`mount()` starts with `root.replaceChildren()` and builds everything in the browser, so captions and alt text
are not in the server's HTML, and a framework cannot own the markup.

## Design

Split `src/player.ts`:

- `render(guide, { base, labels })`: pure, no DOM. Returns a tree of `{ tag, attrs, children }`.
  The only source of markup. Caption `<b>` and `<code>` become nodes; anything else stays text.
- `toHtml(guide, options)`: the tree as an escaped string.
- `attach(root)`: browser only. Adds behavior to rendered markup. Its cleanup removes only what it added
  (listeners, observers, marks), never the rendered nodes. Attach, destroy and attach again must be safe.
  It should wait until the slideshow is near the screen.
- `mount()`: stays, as render into the DOM then attach.
- `<slide-guide>` custom element: wraps the markup, carries the guide data in an attribute, attaches when
  connected and cleans up when removed.

Framework entries: `createGuide(createElement)` turns the tree into elements. `/react` passes React's,
`/hono` passes Hono's. Same props and usage in both.

- `/react` is a `"use client"` component that registers the element in an effect, after hydration.
  Changing the DOM before React hydrates causes mismatch errors. This is the riskiest part: prototype it first.
- React needs `className` and style objects: the adapter converts them.
- Custom steps are functions and cannot be passed from server to client components: the client side imports the config.

## Also needed

- `build` writes `slideguide.css`, linked by the page (CSS injected by JavaScript leaves server HTML unstyled).
- Image width and height in the output, to avoid layout shift.
- Publish compiled JavaScript and types (Next.js and Node cannot rely on Bun or on TypeScript in `node_modules`).
  The CLI may stay Bun only.
- React and Hono as optional peer dependencies.
- A small example app per framework, with a test of the server HTML and the behavior in a browser.

## Order

1. Core (`render`, `toHtml`, `attach`, element) and the no-framework case.
2. Hono (berta.co is the first real user).
3. Next.js.

## Later: what berta.co needs before it can switch (not part of this work unless cheap)

- `type` in right-to-left, with size and color per step.
- Translatable control labels (today "Previous", "Next", "Replay", "1 of 5").
- Slide ids and a single-slide mode.
- A hidden guide (phone or desktop copy) should not download its images.
