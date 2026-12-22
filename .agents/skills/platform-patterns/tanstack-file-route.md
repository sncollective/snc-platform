# Pattern: TanStack File Route

Each route file exports a `Route` constant created via `createFileRoute(path)(options)`, with `beforeLoad` for access control and a component function defined in the same file.

## Rationale

TanStack Router requires every route to declare itself via `createFileRoute()` so the router can statically type the route tree. Co-locating the guard logic (`beforeLoad`) with the component keeps auth requirements and UI together. Throwing `redirect()` from `beforeLoad` aborts rendering before the component mounts — no flicker, no double-fetch.

## Examples

### Example 1: Protected route with role-based access
**File**: `apps/web/src/routes/admin.tsx:14`
```typescript
import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { AccessDeniedError } from "../lib/errors.js";
import { buildLoginRedirect } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";

export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ context, location }) => {
    // Reads the root route's server-rendered auth state; fetches `GET /api/me` itself only when
    // no root context reaches the call.
    const { user, roles } = await resolveRouteAuthState(context);

    if (!user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }

    if (!roles.includes("admin")) {
      throw new AccessDeniedError();
    }
  },
  errorComponent: RouteErrorBoundary,
  // ...
});
```

An `isFeatureEnabled("merch")` check in a `beforeLoad` with `redirect` is the same gate
for routes that must not render at all when the flag is off.

> **Note:** Feature flag checks are only needed for unshipped features. Shipped features mount unconditionally — no `isFeatureEnabled` guard. See `docs/feature-flags.md` for the full flag lifecycle.

### Example 2: Guest-only route with returnTo support
**File**: `apps/web/src/routes/register.tsx:10`
```typescript
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useGuestRedirect } from "../hooks/use-guest-redirect.js";
import { parseReturnToTarget } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";

export const Route = createFileRoute("/register")({
  validateSearch: z.object({
    returnTo: z.optional(z.string()),
  }),
  // A signed-in visitor is sent on before anything renders — on the server, so no form flashes.
  beforeLoad: async ({ context, search }) => {
    const authState = await resolveRouteAuthState(context);
    if (authState.user) {
      throw redirect(parseReturnToTarget(search === undefined ? undefined : search.returnTo));
    }
  },
  component: RegisterPage,
});

function RegisterPage(): React.ReactElement {
  const { returnTo } = Route.useSearch();
  // Covers a session that appears while the page is open (a sign-in in another tab): re-runs the
  // guard above through `router.invalidate()`. It never hides the page.
  useGuestRedirect();

  // The form renders unconditionally: nothing keys on `session.isPending`, so a background session
  // refetch cannot unmount it and clear what the visitor typed.
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Create your S/NC account</h1>
      <RegisterForm returnTo={returnTo} />
    </div>
  );
}
```

### Example 3: Root layout route
**File**: `apps/web/src/routes/__root.tsx:44,120-150`
```typescript
export const Route = createRootRoute({
  // Resolved once per navigation, ahead of every child guard and loader, which read it as
  // `context.authState` instead of fetching `GET /api/me` again.
  beforeLoad: async (): Promise<{ authState: AuthState }> => {
    const authState = await fetchAuthStateServer();
    return { authState };
  },
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <RootLayout />
    </RootDocument>
  );
}

export function RootLayout(): ReactElement {
  // `beforeLoad` results are read back as route context.
  const { authState } = Route.useRouteContext();
  return (
    <NotificationProvider serverUserId={authState?.user?.id ?? null}>
      <GlobalPlayerProvider>
        <UploadProvider>
          <AppShell serverAuth={authState} />
        </UploadProvider>
      </GlobalPlayerProvider>
    </NotificationProvider>
  );
}

function AppShell({ serverAuth }: { readonly serverAuth?: AuthState }) {
  return (
    // Seeds one shell-wide resolution of roles and Founder / Patron status from the SSR state.
    <AuthExtrasProvider {...(serverAuth !== undefined && { serverAuth })}>
      <NavBar {...(serverAuth !== undefined && { serverAuth })} />
      <main id="main-content" className="main-content">
        <GlobalPlayer />
        <Outlet />
      </main>
    </AuthExtrasProvider>
  );
}
```

### Example 4: Async loader for data fetching + Route.useLoaderData()
**File**: `apps/web/src/routes/content/$contentId.tsx:10-28`
```typescript
// loader runs before the component mounts; fetched data is type-safe via generic
export const Route = createFileRoute("/content/$contentId")({
  loader: async ({ params }): Promise<FeedItem> => {
    const res = await fetch(`${API_BASE_URL}/api/content/${params.contentId}`);
    if (!res.ok) throw new Error("Content not found");
    return (await res.json()) as FeedItem;
  },
  component: ContentDetailPage,
});

function ContentDetailPage(): React.ReactElement {
  // Route.useLoaderData() is fully typed to the loader's return type
  const item = Route.useLoaderData();
  return <ContentDetail item={item} />;
}
```

## Key Supporting Modules

- **`lib/api-server.ts`**: `fetchAuthStateServer()` (server-side auth via `createServerFn`) and `fetchApiServer()` (server-side API fetch with cookie forwarding) — used in the root `beforeLoad` and in loaders for SSR
- **`lib/route-auth.ts`**: `resolveRouteAuthState(context)` — the auth state a guard reads: the root route's `context.authState` when the router supplies it, else its own server fetch
- **`contexts/auth-extras-context.tsx`**: `AuthExtrasProvider` / `useAuthExtras()` — one shell-wide resolution of roles and supporter status, seeded from the SSR auth state and fetched once per user-id transition
- **`lib/errors.ts`**: `AccessDeniedError` — thrown when a user lacks the required role; caught by `RouteErrorBoundary` to show a friendly error page instead of redirecting
- **`components/error/route-error-boundary.tsx`**: `RouteErrorBoundary` — renders a 403 page for `AccessDeniedError` and fixed 500 copy for every other error. The exception message is logged through `logClientError`, never rendered, because a loader or render error can carry internal hosts, paths and server detail; the root route's fallback (`RootErrorFallback` in `__root.tsx`) shares that fixed copy
- **`lib/return-to.ts`**: `buildLoginRedirect(currentPath)` — constructs redirect with `?returnTo=` param so users return to their original page after login; `getValidReturnTo(returnTo)` validates the param to prevent open redirects
- **`lib/config.ts`**: `isFeatureEnabled(flag)` — feature flag check; routes can gate on feature availability before auth

## Guest-Only Routes

Guest-only routes (login, register, forgot-password) guard in `beforeLoad` like every other route, sending an already-signed-in visitor on to the validated `returnTo` on the server. The root route has already resolved the auth state for the navigation, so the guard reads it from context at no extra cost. The component renders the form unconditionally — never `null` while `session.isPending` — so the server markup is never blank and a session refetch cannot unmount a half-filled form. The `returnTo` search param enables redirect-after-login flows: the sign-in and sign-up forms call `router.invalidate()` on success, which re-runs the guard to perform the redirect.

Rejected: hiding the form until the client session resolves. It rendered a blank `<main>` on the server, snapped the form in after hydration, and unmounted the form on every background session refetch.

## When to Use

- Every page/route in the app — this is mandatory for TanStack Router
- Auth-only pages: add `beforeLoad` that calls `resolveRouteAuthState(context)`, `buildLoginRedirect()` for unauthenticated, `AccessDeniedError` for wrong role, and `errorComponent: RouteErrorBoundary`
- Feature-gated pages (unshipped features only): check `isFeatureEnabled(flag)` before auth in `beforeLoad`; remove the guard when the feature ships
- Loaders that fetch API data: use `fetchApiServer({ data: endpoint })` for server-side fetch with cookie forwarding
- Guest-only pages (login, register, forgot-password): redirect signed-in visitors in `beforeLoad`, render the form unconditionally, and add `useGuestRedirect()` for a session that appears while the page is open

## When NOT to Use

- Non-page components — only route files export `Route` via `createFileRoute()`
- Soft redirects after user action (e.g. after sign-out) — use `navigate({ to: "..." })` instead of `throw redirect()`

## Common Violations

- Checking auth in the component body instead of `beforeLoad` — causes flash of protected content before redirect
- Not throwing `redirect()` (just calling `navigate()`) in `beforeLoad` — `navigate()` is async and won't stop rendering
- Defining the component function before the `Route` export — breaks TanStack Router's static analysis
