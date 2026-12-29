---
trigger: glob
globs: "next-frontend/components/**/*.tsx, next-frontend/app/**/*.tsx, next-frontend/app/**/*.css"
paths:
  - "next-frontend/components/**/*.tsx"
  - "next-frontend/app/**/*.tsx"
  - "next-frontend/app/**/*.css"
description: "UI design tokens (app/globals.css + createCn), shadcn primitive conventions (components/ui), and custom SVG icons (components/icons)"
---

# next-frontend — UI, Design Tokens & Primitives Rules

These rules govern styling, shadcn primitives, and custom SVG icons across `next-frontend/app/` and `next-frontend/components/`.

## Design Tokens (`app/globals.css` & `lib/utils.ts`)

`app/globals.css` is the single token registry (`:root`, `@media (prefers-color-scheme: dark)`, and `@theme inline` — Tailwind v4 CSS-first, no `tailwind.config.*`, CSS Modules, or inline styles). Raw values belong **only** inside `app/globals.css`, never hardcoded in components.

- **Semantic colors first:** use semantic utilities (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `bg-primary`, `bg-secondary`, `border-border`, `bg-input-background`, `border-ring`, `text-link`, `bg-overlay`, `bg-destructive`, `text-destructive-text`, `bg-success`, `text-success-text`, `bg-warning`, `text-warning-text`, `bg-sidebar`, `bg-progress-track`) instead of raw hex/RGB or stock Tailwind palette classes (`bg-white`, `text-black`, `bg-zinc-*`). Fall back to `@theme inline` scales (`red-*`, `blue-*`, `almost-black-*`, `neutral-*`) only when no semantic token fits. Avoid `dark:` hex/mode overrides where semantic tokens already adapt via cascade.
- **Composite typography:** always use `@theme inline` composite utilities (`text-display`, `text-h1`..`text-h3`, `text-body-lg`, `text-body-md`, `text-caption`, `text-label-md`..`text-label-2xl`, `text-helper`, `text-overlay`) instead of `text-sm` / `text-base` / `text-[14px]`. Do not combine them with redundant `leading-*` or `font-*` classes unless Figma explicitly overrides.
- **Spacing, radius & shadows:** use hyphenated fractional steps (`0-5`, `1-5`, `2-5`, `3-5`, e.g., `gap-0-5`, `py-1-5`), named radii (`rounded-0-5`, `rounded-1`, `rounded-1-5`, `rounded-2`..`rounded-6`, `rounded-full`), and named shadows (`shadow-card`, `shadow-drawer-left`, `shadow-button-focus`, `shadow-showcase-card`, `shadow-focus-ring`).
- **`createCn` sync (`lib/utils.ts`):** whenever adding a custom `@theme inline` token under `text`, `radius`, `spacing`, `shadow`, or `font-weight` in `app/globals.css`, register its suffix in `createCn` (`lib/utils.ts`) so `cn()` deduplicates conflicting classes accurately.

## UI Primitives (`components/ui/*.tsx`)

Follow `components/ui/button.tsx` as the canonical primitive pattern:

1. Inspect `components/ui/` before writing raw `<button>`, `<input>`, or `<label>` markup; never place domain/feature composites in `components/ui/` (those belong in `components/<feature>/`).
2. Define variants with `cva([...base], { variants, defaultVariants })`, type props with `ComponentPropsWithRef<"..."> & VariantProps<typeof xVariants>` (no `forwardRef`), support `asChild` via `Slot` from unified `"radix-ui"` (never `@radix-ui/react-*`), set `data-slot` / `data-variant` / `data-size`, compose classes with `cn(...)`, and export both the component and `*Variants`.
3. Install new shadcn primitives inside the container via `npx shadcn@latest add <component>`, then immediately align the primitive with the StreamTube Figma specification (tokens, composite typography, radii, interactive `:hover` / `:focus-visible` / `:disabled` / `aria-invalid` states, and custom icons — removing any external icon imports and stock `dark:` overrides) before consuming it.

## Custom SVG Icons (`components/icons/*.tsx`)

- **Never install or import any external icon library** (e.g., `lucide-react`).
- Author every UI icon in `components/icons/<kebab-name>.tsx` with a named `PascalCase` export typed as `ComponentPropsWithRef<"svg">`, preserving the Figma-exported `viewBox` and root `width`/`height`, defaulting `aria-hidden="true"`, merging `className` via `cn(...)`, and using `currentColor` for monochromatic fills/strokes so parent text colors and `[&_svg:not([class*='size-'])]:size-*` selectors work uniformly.
