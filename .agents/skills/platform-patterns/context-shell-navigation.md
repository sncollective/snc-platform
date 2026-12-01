# context-shell-navigation

Internal contexts (admin, creator manage, co-op governance) replace the public nav with a
config-driven `ContextShell` composed by the context's own layout route.

## When to use
When a user enters an internal context with several unrelated sections. Do not add a fourth
horizontal tab strip, a modal, or shell-mode state propagated through router context.

## Instances
- `apps/web/src/components/layout/context-shell.tsx` — the shared shell: desktop left sidebar
  (`role="navigation"`), a "back to site" link from `config.backTo` / `backLabel`, an optional
  `headerSlot`, and a mobile chip bar that renders the same items as the sidebar.
- `apps/web/src/config/context-nav.ts` — `ContextNavConfig` (`label`, `basePath`, `backTo`,
  `backLabel`, `items`) with `ADMIN_NAV` and `GOVERNANCE_NAV`; items gate on `role`,
  `creatorPermission` and `featureFlag`, so disclosure is conditional inside one layout rather
  than a per-role UI.
- `apps/web/src/routes/admin.tsx`, `governance.tsx`, `creators/$creatorId/manage.tsx` — each
  layout route wraps `<Outlet />` in `<ContextShell config={...}>` after its `beforeLoad`
  auth guard. Adding a context is one layout route plus one config object.

## Rationale
Sections in one context are unrelated parallel destinations, not parallel views of one data set.
A vertical sidebar scales from 5 to 15+ items (tabs are for ≤5) and makes the mode switch
unmistakable. Composing the shell in the layout route keeps the mechanism local and explicit.

## Rejected alternatives (load-bearing)
- **Keep horizontal tabs** — creator manage hit the scaling threshold at 7 tabs; tabs that
  require horizontal scroll measurably underperform (Miller's law; Baymard tab-scrolling
  studies). Tabs are for parallel views of the same data. *Reconsider if the number of sections
  collapses to ≤5 across all internal contexts.*
- **Overlay / modal for internal contexts** (Notion / Discord pattern) — fine for
  settings-as-modal, but sidebars scale better with growing nav (tabs <5 → sidebar 5–7 →
  collapsible groups 15+ → command palette) and mode switches must be visually obvious.
  *Reconsider if a fourth context emerges that does not fit the sidebar shape (full-bleed
  monitoring, spatial / map interface).*
- **Shell mode propagated through router context** (set in `beforeLoad`, read by the root
  layout) — rejected for per-layout-route composition: simpler, touches no root layout, and a
  context is added in one file.

## Revisit if
- A fourth internal context emerges that does not fit the sidebar shape.
- The mobile chip bar proves unworkable with the global player or bottom tab bar.
- Growth beyond 15+ items in one context forces collapsible groups or a command palette.
- Public nav redesign wants visual continuity with internal nav.

## Anti-patterns
Per-role nav trees (keep one structure; disclose items by role); clickable `div` sections
instead of real links; adding a context whose sections outgrow the mobile chip bar at narrow
widths.
