> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Custom Hooks (`hooks/*.ts` or `components/**/use-*.ts`)

Custom React hooks encapsulate reusable client-side state machines, media/upload lifecycle logic, timers, and DOM subscriptions across Client Components.

## What to test

- **State transitions & branching** — `idle → uploading → processing → completed / error` (e.g., chunked/resumable video uploads up to 10GB), retry/cancel transitions, and derived flags.
- **Async HTTP interactions via MSW** — hooks that call BFF endpoints or presigned Object Storage URLs, verifying progress, success state, and `ErrorResponseDto` handling.
- **Effect cleanup & `<Activity>` safety** — clearing timers (`clearInterval` / `clearTimeout`), aborting in-flight `AbortController` requests, removing event listeners, and pausing media when a route enters `<Activity mode="hidden">` or unmounts.

## Layer assignment

| Custom hook shape | Unit (`*.spec.ts(x)`) | Integration (`*.integration-spec.ts(x)`) | Browser E2E |
| --- | --- | --- | --- |
| Pure client state machine / timer / media cleanup (no `fetch`) | ✅ `renderHook` + `act` (`vi.useFakeTimers()` if timer-driven) | — | Covered via consuming UI |
| Hook performing `fetch` / XHR to BFF or Object Storage | — (never mock `global.fetch` with `vi.fn()`) | ✅ `renderHook` + `act` + MSW (`server.use(...)`) | Covered via critical page flow |
| Single-line alias/passthrough around React context or stock hook | ❌ skip (mirror/framework test) | ❌ skip | — |

## Setup pattern

`hooks/__tests__/use-video-upload.integration-spec.ts` (or `*.spec.ts` when no HTTP boundary is crossed):

```ts
import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";
// import { useVideoUpload } from "@/hooks/use-video-upload";

describe("useVideoUpload", () => {
  it("transitions idle -> success and aborts cleanly on unmount", async () => {
    server.use(
      http.post("http://localhost:3000/api/videos/uploads", () =>
        HttpResponse.json({ videoId: "vid-1", status: "draft" }, { status: 201 }),
      ),
    );

    // const { result, unmount } = renderHook(() => useVideoUpload());
    // expect(result.current.status).toBe("idle");
    //
    // await act(async () => {
    //   await result.current.startUpload(new File(["chunk"], "demo.mp4", { type: "video/mp4" }));
    // });
    //
    // await waitFor(() => expect(result.current.status).toBe("success"));
    // unmount(); // verify AbortController / timer cleanup throws no unhandled errors
    expect(true).toBe(true);
  });
});
```

> **React 19 reminder:** Always import `act` from `@testing-library/react` (or `react`), never from `react-dom/test-utils` (removed in React 19). When using `vi.useFakeTimers()`, restore real timers via `afterEach(() => vi.useRealTimers())`.

## When to skip

- Trivial context accessors (`export const useAuth = () => useContext(AuthContext)`) that contain no guard/fallback logic — they are exercised automatically by every component test wrapped in `<AuthProvider>`.
- Single-line wrappers around `useState` or browser storage with no branching or error recovery.

## Examples from project

- No custom hooks exist in `next-frontend/` yet.
- Upcoming StreamTube hooks (Phases 02–07) that **must** have `renderHook` tests:
  - Resumable/chunked large video upload state & `AbortController` cleanup (`Phase 03`).
  - Video player controls, keyboard shortcuts, and `<Activity>` hide auto-pause cleanup (`Phase 05`).
  - Debounced search query & optimistic like/subscription toggles with rollback on error (`Phases 06–07`).
