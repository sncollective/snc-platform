---
id: "nsxq9b56-timeline-view-task-checkbox-doesn-t-update-live-needs-refresh"
title: "Timeline view task checkbox doesn't update live (needs refresh)"
created: "2026-12-01T01:08:52Z"
updated: "2026-12-09T22:07:35Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
domain: ["calendar","design-system"]
kind: "feature"
surfaces: ["ui", "code"]
---
Found 2026-06-20 during the fix-verify of `calendar-task-checkbox-bug`. Clicking a task event's
completion checkbox in a **timeline** view persists correctly (DB write succeeds; after a page
reload the checkbox shows the new state) but does **not** update live — the checkbox visibly
flips only after a manual refresh.

**Not a regression from the calendar-task-checkbox-bug fix** — that fix's
`handleToggleComplete` and client/server response shapes are all correct (verified). This is a
pre-existing state-architecture bug in the shared `TimelineView` component, independent of the
creator-vs-global path.

## Scope (verified in code)

`TimelineView` renders from its **own** `useCursorPagination` hook, not from the
`useCalendarEvents` state that the toggle updates:

- `apps/web/src/components/calendar/timeline-view.tsx:36-52` — calls `useCursorPagination`
  directly, building its own fetch URL and owning its own `items`.
- The toggle handler updates a **different** hook's state:
  `apps/web/src/hooks/use-calendar-events.ts:127-139` — `handleToggleComplete` does
  `setEvents((prev) => prev.map(...))` on `useCalendarEvents`.
- The two hooks are unconnected, so the timeline's `items` stay stale until a refetch.

Why the **month grid** works live: `CalendarGrid` receives `events={cal.events}` from
`useCalendarEvents` (`manage/calendar.tsx:113-118`), so it re-renders on toggle. The timeline
does not consume `cal.events`.

**Affects all timeline surfaces, not just creator manage** — the same `TimelineView` +
`cal.handleToggleComplete` pattern is used by the governance calendar
(`governance/calendar.tsx:159-165`) and the project-detail timelines
(`manage/projects/$projectSlug.tsx`, `governance/projects_.$projectSlug.tsx`). The original
checkbox-bug story's "works in the governance/project timeline" note was about the month grid,
not the timeline checkbox.

## Fix direction

Two options (decide at design):

- **A (local merge):** after a successful toggle, merge the returned event into `TimelineView`'s
  `useCursorPagination` items. Requires `useCursorPagination` to expose a patch/setItems
  affordance, or `TimelineView` to own its toggle handler and merge there. Smallest change.
- **B (single source of truth, preferred long-term):** have `TimelineView` consume events from
  the parent's `useCalendarEvents` rather than running its own pagination, unifying the two
  state sources. Larger; aligns with the single-source-of-truth principle. Note the pagination
  responsibility would move to the parent.

## Verification

- [ ] In a timeline view, toggling a task checkbox flips it **live** (no refresh) and persists.
- [ ] Verify on creator-manage, governance, and project-detail timelines (shared component).
- [ ] Toggling off also updates live.
- [ ] Web unit/integration test that the timeline reflects a toggle without a refetch.

## Fix-verify loopback

In the running app, toggle a task checkbox in a timeline view and confirm the checkmark appears
immediately without reloading.

## Triage note

Returned from bundle 1 on 2026-12-01 without being worked: the fix has two candidate mechanisms (merge the toggled event into the timeline's own pagination, or make the timeline consume the parent's calendar state) and the item says to decide at design. That makes it a feature to design, not a quick story.

## Acceptance

- A1. Toggling a task event's completion checkbox in `TimelineView` (both marking complete and unchecking back to incomplete) updates the rendered checkbox and item state live without a page reload or refetch, across all `TimelineView` consumers (`apps/web/src/routes/creators/$creatorId/manage/calendar.tsx` and `apps/web/src/routes/governance/calendar.tsx`), while leaving items unchanged if the API call fails.
- A2. Deleting an event from `TimelineView` removes it live from the rendered timeline list without a page reload, while leaving items unchanged if the delete fails.
- A3. Web unit tests verify live checkbox toggle (on and off), failure-path non-mutation, and live delete in `TimelineView` without triggering a refetch.

## Design

### Outcome & Constraints
Keep `TimelineView` cursor-paginated (`from=now, limit=50, cursor`) while reflecting task completion toggles and deletions immediately in the rendered list without resetting pagination or issuing a redundant refetch.

### Alternatives Considered
1. **Option A — Local merge into `useCursorPagination` (chosen):** Expose `setItems` from `useCursorPagination<T>` (`apps/web/src/hooks/use-cursor-pagination.ts`). Have `useCalendarEvents.handleToggleComplete(id)` return `Promise<CalendarEvent | null>` (returning the server's updated `CalendarEvent` on success, `null` on error) and `handleDelete(id)` return `Promise<boolean>` (`true` on success, `false` on error). In `TimelineView` (`apps/web/src/components/calendar/timeline-view.tsx`), wrap `onToggleComplete` and `onDelete` so that when `onToggleComplete(id)` resolves to a `CalendarEvent`, `setItems((prev) => prev.map((e) => (e.id === id ? updated : e)))` updates the matching entry in place; and when `onDelete(id)` resolves to `true`, `setItems((prev) => prev.filter((e) => e.id !== id))` removes it.
2. **Option B — Move cursor pagination into `useCalendarEvents`:** Rejected because `useCalendarEvents` manages bounded month-range fetches (`from..to`) for the month grid, whereas `TimelineView` manages open-ended forward cursor pagination (`from=now`, `loadMore`). Merging both fetch lifecycles into one hook adds complexity and coupling without eliminating the need to patch paginated items in place.

### Interfaces & Artifact Homes
- `apps/web/src/hooks/use-cursor-pagination.ts`: add `setItems: React.Dispatch<React.SetStateAction<T[]>>` to the return object of `useCursorPagination<T>`. Existing destructuring callers are unaffected.
- `apps/web/src/hooks/use-calendar-events.ts`: update `handleToggleComplete: (id: string) => Promise<CalendarEvent | null>` (return `updated` on success, `null` in `catch`) and `handleDelete: (id: string) => Promise<boolean>` (return `true` on success, `false` in `catch`).
- `apps/web/src/components/calendar/timeline-view.tsx`: widen prop types to `onToggleComplete?: (id: string) => Promise<CalendarEvent | null> | void` and `onDelete?: (id: string) => Promise<boolean> | void` (backwards-compatible with void callbacks), wrapping each handler to merge/filter `items` via `setItems` when a `CalendarEvent` / `true` result resolves. Note: verified via `git grep TimelineView` that `TimelineView` has two callers (`apps/web/src/routes/creators/$creatorId/manage/calendar.tsx` and `apps/web/src/routes/governance/calendar.tsx`), both passing `cal.handleToggleComplete` and `cal.handleDelete` directly from `useCalendarEvents`.
- `apps/web/tests/unit/components/calendar/timeline-view.test.tsx` (and/or existing calendar hook tests): unit tests asserting toggle-on updates `isCompleted` live with zero extra `fetch` calls, toggle-off flips back live, failed toggle (`null`) leaves `items` unchanged, and delete (`true`) removes the item live while failed delete (`false`) keeps it.

### Edge Cases & Failure Paths
- API toggle or delete fails: `useCalendarEvents` sets `error` and returns `null`/`false`; `TimelineView` performs no state mutation.
- Stale/unmounted component or race with `loadMore`: functional updater `setItems((prev) => ...)` preserves concurrently appended pages.
- Void callback passed by a custom caller: checking `if (updated && typeof updated === "object")` / `if (deleted === true)` safely no-ops without crashing.
