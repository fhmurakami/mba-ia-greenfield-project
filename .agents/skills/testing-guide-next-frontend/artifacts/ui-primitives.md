> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# UI Primitives (`components/ui/*.tsx`)

`components/ui/` houses reusable, domain-agnostic StreamTube design-system primitives aligned with Figma (`cva`, `cn()`, `data-slot` / `data-variant` / `data-size`, `ComponentPropsWithRef<Element>`, and unified `radix-ui` `Slot` — zero API calls or domain logic).

## What to test

- **Stock stateless `cva` / markup wrappers:** **Nothing.** Do not unit-test `cva` class strings, Radix internals, or prop passthrough.
- **Custom behavioral & accessibility branching added by StreamTube:** When a primitive computes ARIA attributes, interaction locks, polymorphic `asChild` semantics, or conditional elements based on props, unit-test **only** those behavioral/accessibility branches (`*.spec.tsx`):
  - Conditional `aria-invalid`, `aria-describedby` ID merging, and `role="alert"` vs neutral helper text.
  - Interaction disabling (`disabled` vs `loading`), `aria-busy`, polymorphic `asChild` `aria-disabled` + `tabIndex={-1}`, and default `type="button"` (preventing accidental form submission).
  - Polymorphic rendering (`href` rendering an accessible `<Link>` vs static `<div>`).

## Layer assignment

| UI primitive shape | Unit (`components/ui/__tests__/*.spec.tsx`) | Integration | Browser E2E |
| --- | --- | --- | --- |
| Stateless `cva` / layout / prop-forwarding wrapper | ❌ skip (mirror test; covered via consumers) | ❌ skip | Covered via consuming pages |
| Primitive with custom ARIA / `loading` / `asChild` / conditional element logic | ✅ test behavioral & a11y contracts only (never Tailwind classes) | ❌ skip | Covered via consuming pages |

## Setup pattern

`components/ui/__tests__/text-field.spec.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TextField } from "@/components/ui/text-field";

describe("TextField", () => {
  it("wires error message as role='alert', marks aria-invalid, and merges aria-describedby", () => {
    render(
      <TextField
        id="email"
        aria-label="Email"
        aria-describedby="external-hint"
        supportingText="Use your work email"
        error="Email address is required."
      />,
    );

    const input = screen.getByRole("textbox", { name: "Email" });
    const alert = screen.getByRole("alert");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "external-hint email-helper-text",
    );
    expect(alert).toHaveAttribute("id", "email-helper-text");
    expect(alert).toHaveTextContent("Email address is required.");
  });

  it("renders supportingText without role='alert' or aria-invalid when valid", () => {
    render(
      <TextField
        id="nickname"
        aria-label="Nickname"
        supportingText="Visible on your channel URL"
      />,
    );

    expect(screen.getByRole("textbox", { name: "Nickname" })).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Visible on your channel URL")).toHaveAttribute(
      "id",
      "nickname-helper-text",
    );
  });
});
```

## When to skip

- Stateless wrappers (`Card`, `AuthFooter`, stock shadcn layout containers) where every prop maps straight to JSX text or `cn(...)` class strings.
- Variant appearance assertions (`expect(button).toHaveClass("bg-destructive")`) — `cva` string matching is a mirror test that breaks refactors without catching real bugs.

## Examples from project

- **Skip isolated unit tests (stateless wrappers, covered via consumers):**
  - `components/ui/card.tsx` (`Card`) — forwards `div` props + `cn(...)`.
  - `components/ui/auth-footer.tsx` (`AuthFooter`) — renders question `<p>` and `<Link href={href}>`.
  - `components/ui/form-label.tsx` (`FormLabel`) — `<label>` wrapper with optional decorative `*` (`aria-hidden="true"`), already exercised by form tests.
- **Eligible for targeted behavioral unit tests (`components/ui/__tests__/*.spec.tsx`):**
  - `components/ui/text-field.tsx` (`TextField`) — `error` vs `supportingText` precedence, `aria-invalid`, `role="alert"`, and `aria-describedby` concatenation.
  - `components/ui/button.tsx` (`Button`) — `loading` (`aria-busy`, native `disabled`), `asChild` + `loading`/`disabled` (`aria-disabled="true"`, `tabIndex={-1}`), and default `type="button"`.
  - `components/ui/brand-logo.tsx` (`BrandLogo`) — conditional `<Link aria-label="StreamTube home">` when `href` is passed vs non-interactive `<div>` when omitted.
