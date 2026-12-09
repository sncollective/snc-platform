---
id: "t6c57dfd-creators-list-view-mode-hydration-flash"
title: "Creators list view-mode hydration flash"
created: "2026-12-01T01:07:29Z"
updated: "2026-12-09T22:07:45Z"
workflow: "dev"
stage: "implementing"
domain: ["design-system"]
tags: ["bug"]
kind: "feature"
surfaces: ["ui", "code"]
---
On `/creators` with `localStorage[snc-creators-view-mode] = "list"`, a hard refresh shows the grid view briefly before the list view takes over. The grid frame renders, then the DOM reflows into list rows once client hydration reads localStorage.

Root cause: `getInitialViewMode()` at [routes/creators/index.tsx:53-57](../../apps/web/src/routes/creators/index.tsx#L53-L57) returns `"grid"` on the server (no `window`) and reads localStorage only on the client. SSR renders grid; hydration triggers a re-render to list. Classic client-only-preference hydration flash.

The Manage button visibility is unrelated — that's `creator.canManage` (admin/owner-bit) and only appears to authorized users. Hydration flash happens for anyone who previously toggled the view to "list".

## Likely shapes

- **Cookie-backed preference** — write the view mode to a cookie alongside localStorage; SSR reads the cookie, picks the right mode for initial render. Most robust fix.
- **Hide the content until hydrated** — render a neutral skeleton or spinner during SSR and only paint the list/grid after hydration. Eliminates flash but adds blank-state flicker.
- **CSS-only reveal** — render both trees, toggle via a body-level class set by a synchronous inline script that reads localStorage before hydration. Fast, but pollutes the DOM with both trees.

Cookie approach scales to other client preferences (theme, density) if we pick it up as a pattern.

## Verification when picked up

- [ ] Reload `/creators` with `list` preference — no grid → list flash
- [ ] Reload with `grid` preference — no flash, grid stays grid
- [ ] Works for first-time visitors (default to grid, no flash since SSR default matches client default)
- [ ] No Lighthouse CLS regression

## Acceptance

- A1. `/creators` renders the persisted `"list"` or `"grid"` view mode directly from SSR on hard reload (with zero grid-to-list hydration flash or mismatch) by reading a `snc-creators-view-mode` cookie in the route loader, defaulting safely to `"grid"` when the cookie is absent or invalid.
- A2. Toggling view mode on `/creators` persists the choice to both the `snc-creators-view-mode` cookie (`path=/; max-age=31536000; samesite=lax`) and `localStorage`, and existing visitors who only have `localStorage["snc-creators-view-mode"] === "list"` are migrated to the cookie cleanly without triggering an SSR hydration mismatch.
- A3. Web unit tests cover cookie parsing (`"list"`, `"grid"`, missing, malformed, multi-cookie header), initial state resolution from loader data (no `window.localStorage` read during initial render), and cookie + `localStorage` persistence on view toggle.

## Design

### Outcome & Constraints
Eliminate the SSR-to-hydration grid → list flash on `/creators` when a user has selected `"list"` view, without hiding SSR content behind a blank skeleton or duplicating the creator DOM tree.

### Alternatives Considered
1. **Option A — Cookie-backed SSR preference via TanStack Start `createServerFn` (chosen):** Read the `snc-creators-view-mode` cookie on the server in `Route.loader` (using `@tanstack/react-start/server`'s `getRequestHeader("cookie")`, matching `apps/web/src/lib/api-server.ts`), return `initialViewMode` alongside `{ items, nextCursor }` from the loader, and initialize `useState<ViewMode>(loaderData.initialViewMode)` so server HTML and initial client render match 100%. On toggle, write both `document.cookie` and `localStorage`. On first visit for legacy `localStorage`-only users (cookie absent, `localStorage` is `"list"`), migrate in `useEffect` (setting cookie + state once so all subsequent reloads SSR directly as `"list"` with zero flash).
2. **Option B — Hide content until hydrated:** Rejected because it introduces a blank/spinner flash for every visitor and degrades SSR/LCP.
3. **Option C — Render both trees + inline script:** Rejected because it doubles creator card DOM nodes in HTML and harms accessibility/DOM cleanliness.

### Interfaces & Artifact Homes
- `apps/web/src/lib/creators-view-mode.ts`: pure, isomorphic helpers with JSDoc contracts:
  - `CREATORS_VIEW_MODE_COOKIE = "snc-creators-view-mode"`
  - `parseCreatorsViewModeCookie(cookieHeader: string | undefined): CreatorsViewMode` (parses cookie pairs strictly, returns `"list"` only on exact `"list"` value, else `"grid"`).
  - `serializeCreatorsViewModeCookie(mode: CreatorsViewMode): string` (`${CREATORS_VIEW_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`).
- `apps/web/src/lib/creators-view-mode.server.ts` (or a `createServerFn` in `apps/web/src/lib/api-server.ts` / `routes/creators/index.tsx` following the existing `fetchApiServer` pattern): `getCreatorsViewModeServer` reads `getRequestHeader("cookie")` inside a try/catch (returning `"grid"` outside SSR context) and passes it to `parseCreatorsViewModeCookie`. Note: check whether `apps/web/src/routes/creators/index.tsx` runs `Route.loader` on both SSR and client navigation; during client navigation `getCreatorsViewModeServer` runs via RPC (carrying browser cookies!) or reads `document.cookie` cleanly so client nav also preserves `"list"`.
- `apps/web/src/routes/creators/index.tsx`:
  - `Route.loader` fetches creators and `initialViewMode` in parallel (`Promise.all`), returning `{ items, nextCursor, initialViewMode }`.
  - Remove client-only `localStorage` read from `useState(...)` initializer (`useState<ViewMode>(loaderData.initialViewMode)`).
  - `handleViewModeChange` sets state, writes `document.cookie = serializeCreatorsViewModeCookie(mode)`, and updates `localStorage.setItem(VIEW_MODE_KEY, mode)`.
  - One-time legacy migration `useEffect`: if `loaderData.initialViewMode === "grid"` and `document.cookie` does not already set `snc-creators-view-mode`, check `localStorage.getItem(VIEW_MODE_KEY) === "list"` and if so persist the cookie and switch to `"list"`.
- `apps/web/tests/unit/lib/creators-view-mode.test.ts` + `apps/web/tests/unit/routes/creators-index.test.tsx`: unit tests covering cookie parsing edge cases, serialization, SSR-matched initial render from `loaderData.initialViewMode` (never reading `localStorage` during render), toggle persistence to cookie + `localStorage`, and legacy `localStorage`-only migration.

### Edge Cases & Failure Paths
- Missing or malformed cookie header (e.g. `foo=bar; snc-creators-view-mode=invalid` or prefix match `other-snc-creators-view-mode=list`): strictly match exact cookie name after trimming whitespace around `;`, defaulting to `"grid"`.
- `getRequestHeader("cookie")` throwing outside SSR context: caught and falls back to `"grid"`.
- API fetch error in `Route.loader`: still returns `initialViewMode` alongside `{ items: [], nextCursor: null }`.
