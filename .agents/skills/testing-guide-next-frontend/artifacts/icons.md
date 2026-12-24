> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Icons (`components/icons/*.tsx`)

Per `next-frontend/AGENTS.md`, `next-frontend` uses **zero external icon libraries** — every UI icon is authored in `components/icons/<name>.tsx` from exact Figma-exported SVG geometry (`ComponentPropsWithRef<"svg">`, original `viewBox` and root `width`/`height`, default `aria-hidden="true"`, and `currentColor` fills/strokes).

## What to test

**Nothing in isolation.** Asserting that an icon component renders an `<svg>` or `<path d="...">` is a pure mirror test that duplicates the JSX literal without catching functional regressions.

## Layer assignment

| Icon component shape | Unit (`*.spec.tsx`) | Integration | Browser E2E |
| --- | --- | --- | --- |
| Standard Figma SVG icon (`ComponentPropsWithRef<"svg">`, `aria-hidden="true"`) | ❌ skip | ❌ skip | Exercised transitively inside buttons, alerts, and controls |

## Setup pattern

None — `components/icons/` intentionally has **no** `__tests__/` directory.

If an icon-only `<Button size="icon" aria-label="Mute">` is rendered in a feature component, test the **button's accessible name** (`screen.getByRole("button", { name: "Mute" })`) in the consuming component's test — ensuring the decorative icon stays `aria-hidden="true"` and the control itself exposes an accessible label.

## When to skip

Always for static SVG icon components. Visual geometry is verified against Figma screenshots during implementation, not via Vitest DOM assertions.

## Examples from project

- `components/icons/` will hold custom StreamTube Figma SVG components as features add icons (play/pause, volume, upload, like/dislike, visibility, eye toggle). **Skip** unit tests for all of them. (Note: static multi-color brand/spinner SVG files such as `public/streamtube-logo.svg` and `public/button-spinner.svg` live in `public/` and render via `next/image`.)
