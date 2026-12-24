> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Feature Components (`components/<feature>/*.tsx`, server, stateless)

Server/presentational feature components live under `components/<feature>/` without `"use client"`. They receive typed props and compose `components/ui/*` primitives and `components/icons/*` SVGs into domain sections (e.g., a static video metadata header, channel banner summary, or empty-state card) without local state, event handlers, or `fetch` calls.

## What to test

- **Almost nothing in isolation.** Stateless composition is exercised automatically when parent interactive components render it in Vitest or when Playwright visits the page.
- **Non-trivial domain formatting or conditional visibility** — only when a server feature component encodes genuine product rules (e.g., rendering `"Unlisted"` badge vs public publish timestamp, or pluralizing subscriber/view counts when not already extracted to `lib/`). Prefer extracting formatting logic to `lib/` (`artifacts/utilities.md`) and unit-testing the pure function directly.

## Layer assignment

| Feature component shape | Unit (`*.spec.tsx`) | Integration (`*.integration-spec.tsx`) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| Pure presentational composition (no branching) | ❌ skip | ❌ skip | Covered transitively via page E2E |
| Trivial visual prop switch (`size`, layout direction) | ❌ skip | ❌ skip | Covered transitively via page E2E |
| Encodes domain conditional rules not extracted to `lib/` | ✅ test visible semantic output per branch (never CSS classes) | — | Covered transitively via page E2E |
| Holds state, hooks, or event handlers | Wrong category — requires `"use client"` (`artifacts/client-components.md`) | — | — |

## Setup pattern

When a synchronous server feature component genuinely owns domain conditional rendering that cannot be extracted to `lib/`, `components/<feature>/__tests__/<name>.spec.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
// Example hypothetical stateless server component with visibility badge rules:
// import { VideoVisibilityBadge } from "@/components/videos/video-visibility-badge";

describe("Stateless feature component with domain branching", () => {
  it("renders accessible status text for unlisted videos", () => {
    // render(<VideoVisibilityBadge visibility="unlisted" />);
    // expect(screen.getByText("Unlisted")).toBeInTheDocument();
    expect(true).toBe(true);
  });
});
```

In the standard stateless case (no domain branching), **create no test file**.

## When to skip

- Always skip when the component merely arranges props into JSX, forwards `className`, or switches Tailwind tokens. If the only assertion you could write is `expect(container).toHaveTextContent(props.title)` or `toHaveClass(...)`, it is a mirror test — skip it.

## Examples from project

- No stateless server feature components exist under `components/<feature>/` yet (`components/auth/login-form.tsx` is a `"use client"` form covered by `artifacts/client-components.md`, and `BrandLogo` / `AuthFooter` live in `components/ui/`).
- Future candidates (Phases 04–07): presentational video cards, channel header summaries, and empty-state banners — skip isolated unit tests unless they embed non-trivial domain branching (and prefer extracting formatters like view/duration helpers to `lib/`).
