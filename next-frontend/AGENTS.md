<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# StreamTube Frontend & Design System Rules

## Tech Stack & Commands

- **Stack:** Next.js App Router (RSC by default, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS v4 (`@tailwindcss/turbopack`), `tw-animate-css`, `shadcn` (`radix-nova`), unified `radix-ui`, `class-variance-authority` (`cva`), and `cn` (`cn/config`). Check `package.json` for exact versions.

Run from `next-frontend/`:

```bash
npm run dev         # Dev server (run in background/daemon mode only when explicitly requested)
npm run build       # Production build
npm run typecheck   # TypeScript check (tsc --noEmit) — MUST exit 0
npm run lint        # ESLint — MUST pass cleanly
```

## 1. Project Structure & Conventions

- `app/` — App Router layouts/pages (`globals.css` owns all CSS variables and `@theme inline` tokens; `layout.tsx` loads `Inter` and `Geist_Mono` via `next/font/google`). Keep `layout.tsx` and `page.tsx` as **Server Components** exporting `Metadata`; add `"use client"` only on interactive leaf/feature components that need state, hooks, or event handlers.
- `components/ui/` — Reusable design-system primitives (`Button`, `Card`, `TextField`, `FormLabel`, `BrandLogo`, `AuthFooter`, etc.).
- `components/icons/` — Custom SVG icon React components (zero external icon libraries).
- `components/<feature>/` — Domain compositions grouped by feature (e.g., `components/auth/login-form.tsx`).
- `lib/utils.ts` — Custom `cn()` configured via `createCn` (`"cn/config"`).
- `public/` — Static brand marks, spinners, illustrations, and raster images (`streamtube-logo.svg`, `button-spinner.svg`).
- **Imports & Naming:** Always use `@/*` path aliases (never deep relative paths). Use `kebab-case` for files/folders (`text-field.tsx`) and **named `PascalCase` exports** for components and prop types (`export function TextField`, `export interface TextFieldProps`; default exports only in App Router `page.tsx`/`layout.tsx`).

## 2. Design Tokens & Styling (`app/globals.css` & `lib/utils.ts`)

`app/globals.css` is the single source of truth (Tailwind v4 CSS-first — **no** `tailwind.config.*`, CSS Modules, or inline styles). Always read `app/globals.css` when mapping styles:

- **Semantic Colors & Dark Mode:** `:root` and `@media (prefers-color-scheme: dark)` adapt automatically. **IMPORTANT:** Never hardcode hex/RGB values or stock Tailwind colors (`bg-white`, `text-black`, `bg-zinc-*`) when a semantic token exists (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `bg-primary`, `bg-secondary`, `border-border`, `bg-input-background`, `border-ring`, `text-link`, `bg-overlay`, `bg-destructive`, `text-destructive-text`, `bg-success`, `text-success-text`, `bg-warning`, `text-warning-text`, `bg-sidebar`, `bg-progress-track`). Use primitive palettes in `@theme inline` (`red-*`, `blue-*`, `almost-black-*`, `neutral-*`) only when no semantic token fits.
- **Composite Typography:** **IMPORTANT:** Always use the composite utilities from `@theme inline` (which bundle size, line-height, and weight) instead of `text-sm`/`text-xl` or arbitrary `text-[14px]`: `text-display`, `text-h1`..`text-h3`, `text-body-lg`, `text-body-md`, `text-caption`, `text-label-md`..`text-label-2xl`, `text-helper`, `text-overlay`.
- **Spacing, Radius & Shadows:**
  - Fractional spacing steps use **hyphens** (`0-5` = 2px, `1-5` = 6px, `2-5` = 10px, `3-5` = 14px, e.g., `gap-0-5`, `py-1-5`) alongside standard `1` (4px)..`20` (80px).
  - Border radii use `rounded-none`, `rounded-0-5`, `rounded-1` (4px), `rounded-1-5` (6px), `rounded-2` (8px), `rounded-3` (12px), `rounded-4` (16px), `rounded-5` (5px), `rounded-6` (6px), `rounded-full` (or semantic aliases `rounded-xs`..`rounded-4xl`).
  - Elevation uses named tokens: `shadow-card`, `shadow-drawer-left`, `shadow-button-focus`, `shadow-showcase-card`, `shadow-focus-ring`.
- **`cn()` Theme Sync:** **IMPORTANT:** Whenever adding a custom `@theme inline` token under `text`, `radius`, `spacing`, `shadow`, or `font-weight` in `app/globals.css`, register its suffix in `lib/utils.ts` (`createCn`) so conflicting classes merge properly.

## 3. Components, Icons, Assets & Accessibility

- **Reuse First:** **IMPORTANT:** Inspect `components/ui/` and `components/icons/` before writing raw `<button>`, `<input>`, `<label>`, or `<svg>` markup. Follow `components/ui/button.tsx` as the canonical reference for multi-variant primitives (`cva`, `cn()`, `data-slot` / `data-variant` / `data-size`, and `Slot` from unified `"radix-ui"` — never `@radix-ui/react-*`).
- **shadcn Primitive Alignment with Figma:** **IMPORTANT:** Whenever a `shadcn` primitive is installed and has a corresponding component in the StreamTube Figma design system, you MUST update the installed primitive in `components/ui/` to match the Figma specification (variants, sizes, interactive states, spacing, radii, composite typography, semantic tokens, and `components/icons/*` SVGs — removing any default Lucide imports or unaligned stock styles) before using it.
- **React 19 & Accessibility:** Extend `ComponentPropsWithRef<Element>` directly (do **not** use `forwardRef`) and accept `className`. Pair inputs with `FormLabel` (`htmlFor` + `id`), expose errors with `aria-invalid` + `aria-describedby` + `role="alert"`, preserve visible keyboard focus (`focus-visible:outline-none` + `focus-visible:shadow-focus-ring` or `focus-visible:ring-[3px]`), and mark decorative graphics `alt=""` + `aria-hidden="true"`.
- **Custom SVG Icons (`components/icons/`):** **IMPORTANT:** Do **NOT** install or import any external icon library. Author all UI icons as custom React components in `components/icons/<name>.tsx` (`ComponentPropsWithRef<"svg">`, preserving original `viewBox` and root `width`/`height`, defaulting `aria-hidden="true"`, and using `currentColor` for monochromatic fills/strokes so parent text colors and `Button`'s `[&_svg]` sizing selectors apply).
- **Static Assets (`public/`):** Store non-icon assets (brand logos, spinners, illustrations, raster images) in `public/` (`kebab-case`) and render with `next/image` (`<Image>` with explicit intrinsic `width`/`height`; `priority` only above the fold) and `next/link` (`<Link>`).

## 4. Figma MCP Integration

- **Mandatory Skills:** Load `figma-design-to-code` **before** `get_design_context`, `figma-code-connect` for `.figma.ts` templates (parserless `figma.code` only — never `.figma.tsx`), and `figma-use` **before** `use_figma`. Pass `clientLanguages: "typescript"` and `clientFrameworks: "react"` where supported, and follow the loaded skill's session, screenshot, sparse-node, and asset verification workflow.
- **StreamTube Adaptation Rules:**
  - Treat `get_design_context` output as a visual/structural reference — replace absolute positioning with Flex/Grid layout and map all colors, typography, spacing, radii, and shadows to `app/globals.css` tokens (`get_variable_defs` / `get_code_connect_map`).
  - Reuse `components/ui/*` primitives and `components/icons/*` icons. Create new UI icons from the exact Figma-exported SVG geometry in `components/icons/` (never hand-draw paths, override root SVG `width`/`height`, or add icon packages) and download non-icon static media to `public/` (leaving **no** temporary Figma URLs in committed code; if a local desktop MCP server returns `localhost` sources during prototyping, use them directly instead of placeholders).
  - Verify 1:1 visual parity (including interactive states and dark-mode tokens) against the Figma screenshot, then pass `npm run typecheck` and `npm run lint`.

