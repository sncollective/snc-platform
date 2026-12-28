# Feature Flags

Feature flags gate the platform domains that are still unshipped — subscriptions, merch, booking (the studio), the emissions API and ActivityPub federation — so a deployed environment can keep each one off while development has all of them available. Flags are defined once in `@snc/shared`, read from environment variables on both the API and web sides, and enforced at the route level on both server and client.

Shipped domains have no flag. Content, creators, admin, the dashboard, the calendar and streaming mount unconditionally: when a domain ships, its flag is removed from the registry and its guards are deleted.

The web build's launch mode is a separate switch with no flag of its own; see [Launch Mode](#launch-mode).

## How It Works

The system has three layers:

**Shared definitions** (`packages/shared/src/features.ts`) — The `FEATURE_FLAGS` array is the single source of truth for flag names. The module also exports the `FeatureFlag` union, the `FeatureFlags` type (a readonly record mapping every flag to a boolean), one preset (`ALL_FEATURES_ON`, every flag enabled) and `FEATURE_LABELS` (the human-readable name and description that the web `ComingSoon` page shows).

**API server** (`apps/api/src/config.ts`) — Environment variables named `FEATURE_<FLAG>` (e.g., `FEATURE_MERCH`) are parsed by Zod as boolean strings. The `getFeatureFlags(cfg)` function extracts a `FeatureFlags` object from the parsed config, and the module-level `features` singleton is used in `apps/api/src/app.ts` to conditionally mount route groups:

```ts
if (features.merch) app.route("/api/merch", merchRoutes);
if (features.booking) app.route("/api", bookingRoutes);
```

When a flag is OFF, its API routes are never registered — requests return 404. Studio client intake and triage are shipped surfaces rather than booking-gated features: `/api/studio/*`, `/studio/inquire`, and `/studio/inquiries` always mount, while only the `/studio` marketing placeholder and authenticated Phase 2 booking routes remain behind `booking`.

**Web client** (`apps/web/src/lib/config.ts`) — Each flag is read from `import.meta.env.VITE_FEATURE_<FLAG>` through the `parseFlag` helper, which treats an absent or empty value as `true`. The exported `isFeatureEnabled(flag)` function gates pages, loaders and navigation entries.

## Flags

| Flag | Label | Description | API default | What it gates |
|------|-------|-------------|-------------|---------------|
| `subscription` | Subscriptions | Platform and creator subscription plans. | ON | `/api/subscriptions/*` (except the always-mounted `GET /founder/config`) and `/api/webhooks/stripe`; on the web `/pricing`, `/checkout/*` and the landing-page pricing section. `/api/me/founder` and `/settings/subscriptions` stay reachable for Founder Supporters whatever the flag |
| `merch` | Merch | Merchandise from our creators and the collective. | ON | `/api/merch/*`; on the web `/merch` and `/merch/$handle` |
| `booking` | Studio | Recording studio, podcast production, practice space, and venue hire. | ON | `/api/services/*` and `/api/bookings/*`; on the web the `/studio` marketing placeholder and `/settings/bookings` |
| `emissions` | Emissions | Our carbon footprint — tracked, reduced, and offset. | ON | `/api/emissions/*` only; the web `/emissions` page is standing copy with no flag of its own (the minimal launch surface redirects it home) |
| `federation` | Federation | ActivityPub federation — discover S/NC creators from the Fediverse. | OFF | Federation routes mounted at `/` (`/ap/*`, `/.well-known/*`); on the web, the Fediverse follow UI on creator pages |

"API default" is the value `ENV_SCHEMA` applies when the variable is unset. `ALL_FEATURES_ON` is the only preset in code — there is no production preset; each environment sets its own values:

- `.env.example` lists the five API variables at their defaults.
- `ecosystem.config.cjs` sets the `VITE_FEATURE_*` variables for the PM2 `web-staging` process.
- `apps/e2e/playwright.config.ts` sets both forms for the servers Playwright starts in CI.
- `.forgejo/workflows/deploy-demo.yml` writes both forms into the demo environment, with every gated domain on except federation.

### Founder Supporter runtime toggle

`FOUNDER_SUBSCRIPTION_ENABLED` (default `true`, parsed with the same `booleanFlag` transformer as the feature flags) is a runtime switch, not a feature flag: it is not in `FEATURE_FLAGS`, has no `VITE_*` twin, and never unmounts a route. The always-mounted `GET /api/subscriptions/founder/config` reports `enabled = FEATURE_SUBSCRIPTION && FOUNDER_SUBSCRIPTION_ENABLED` together with the pay-what-you-want bounds, presets and preference options, so the web reverts `/pricing` and the landing pricing to the fixed plans on its next load — no web rebuild — and answers `200 { enabled: false }` rather than a 404 when either switch is off. The config endpoint never depends on Stripe credentials.

What the switch changes when off:

- `POST /api/subscriptions/founder/checkout` answers `403 FOUNDER_SUBSCRIPTION_DISABLED`. A monthly cadence is additionally refused with `409 ALREADY_SUBSCRIBED` while the user holds a platform subscription that is `active`, `past_due` or `incomplete`; the same guard protects the fixed-plan `POST /api/subscriptions/checkout` for platform plans. One-time Founder contributions may repeat.
- Existing Founders keep everything: `GET /api/me/founder` and `PATCH /api/me/founder/preference` are always mounted, the `founder` chat badge and the `isFounder` / `founderSince` fields on `GET /api/me` are always resolved, and the admin listing `/api/admin/founders` is always mounted.
- Both deploy workflows write the variable (`vars.PROD_FOUNDER_SUBSCRIPTION_ENABLED` / `vars.DEMO_FOUNDER_SUBSCRIPTION_ENABLED`, falling back to the shared variable and then `true`).

### E2E worker switch

`E2E_DISABLE_WORKERS` (default `false`) skips pg-boss, the job workers and the Liquidsoap playout startup in `apps/api/src/index.ts`. It is honoured only when `TEST_CONTROL_PROFILE=e2e` and `NODE_ENV` is not `production`, so the auxiliary API instance a Playwright project boots beside the primary one cannot consume shared queues or rewrite the shared playout config, while a stray value in a deployed environment changes nothing.

### Web gating patterns

- **Component guard** (`/merch`, `/merch/$handle`, `/pricing`, `/studio`): where the route has a loader, it skips its fetch when the flag is off, and the page component renders `<ComingSoon feature="<flag>" />` instead of its content. `/pricing` adds the mailing-list signup ("Stay in the loop") beneath the Coming Soon page, in a separate flag-off view that repeats no "Coming Soon" wording, so a direct visitor can still ask for updates.
- **`beforeLoad` redirect** (`/checkout/success`, `/checkout/cancel`, `/settings/subscriptions`, `/settings/bookings`): the flag check runs before the auth check and throws `redirect({ to: "/" })`, so an off feature never sends the visitor to sign in. Two of them stay open past the flag for Founder Supporters: `/settings/subscriptions` admits a signed-in Founder (the preference editor and contribution history must keep working whatever the flag or the runtime switch say), and `/checkout/success` admits a Founder and any return from a Founder checkout (`?kind=founder`), so the confirmation page never bounces a payment that just succeeded. A signed-out visitor is still sent to login with the full path and query as the return path.
- **Inline conditions**: the landing hero CTA and pricing section and the signed-in account menu include subscription entry points only when `subscription` is on, `NAV_LINKS` marks the Studio and Merch links disabled while their flags are off, and creator pages show the Fediverse follow UI only when `federation` is on and the creator has a handle.

### Founder Supporter on the web

The always-on config endpoint drives the web side, so `/pricing` and the home pricing section follow `FOUNDER_SUBSCRIPTION_ENABLED` on their next load with no rebuild:

- **Founder mode on** (`enabled: true`): `/pricing` hides the fixed platform `PlanCard`s and shows the operator's startup-phase copy, the note "Includes a Founder badge on your profile and in live chat.", and the pay-what-you-want card (Monthly / One-time, the suggested presets plus a free-form amount of at least `$1.00`, and the config-driven content/services preference picker). Home's pricing section shows the same copy with one call to action to `/pricing`, and the hero's signed-in Subscribe button leads to `/pricing` rather than a fixed-plan checkout.
- **Founder mode off**: both surfaces render the fixed plans again.
- **Logged-out handoff (Flow 1)**: every logged-out Subscribe entry point (`HeroSection`, `LandingPricing`, `SubscribeCta`, and the fixed plans on `/pricing`) leads to `/pricing` or, from `/pricing`, to `/register?returnTo=/pricing`; none leads to `/login`. On `/pricing`, a logged-out Continue saves the visitor's pending choice (`cadence`, `amountCents`, `preference`, `savedAt`) to `sessionStorage` under `snc:pending-founder-checkout` with a thirty-minute lifetime, validated against the live config on read and cleared on logout. Back on `/pricing`, the draft is restored in an effect (never during render), removed from storage, and confirmed by a banner; the visitor then clicks Continue themselves to reach Stripe Checkout.
- **Founder identity**: `GET /api/me` reports `isFounder` and `founderSince`, threaded through `fetchAuthStateServer()` and `useAuthExtras()`. The shared `<FounderBadge />` appears in the account menu (a dashed ring on the avatar plus the badge beside the name), on `/settings/` (with a link to edit the preference), on `/settings/subscriptions` (the Founder Supporter card with the editable preference and the contribution history) and in live chat (an outlined chip beside the message and the badge in the user card's identity header). The `founder` chat badge is resolved from `founder_supporters`, so it survives cancellation and the flags.
- **Admin**: `/admin/founders` (in the admin navigation) lists Founder Supporters newest first with contribution totals, the preference breakdown (`unset` and `unlisted` included) and recent "Other" write-ins.

## Configuration

### API side (environment variables)

Each flag maps to a `FEATURE_<FLAG>` env var parsed as a boolean string: `"true"` enables the flag and any other value disables it. Four flags use the shared `booleanFlag` Zod transformer, which defaults to `"true"`:

```ts
const booleanFlag = z.string().default("true").transform((v) => v === "true");
```

`FEATURE_FEDERATION` is the exception: it defaults to `"false"` because federation is off until the deployment's `FEDERATION_DOMAIN` has been configured. The validated config is parsed once at import time (`parseConfig(process.env)`), and `getFeatureFlags(config)` produces the `features` singleton used throughout the API.

### Web side (Vite env variables)

Each flag maps to a `VITE_FEATURE_<FLAG>` env var:

```ts
const parseFlag = (raw: string | undefined): boolean =>
  raw === undefined || raw === "" ? true : raw === "true";
```

Absent or empty means ON, so a web build that sets no flag variables enables all five. For a deployed build, set `VITE_FEATURE_<FLAG>=false` for each disabled feature.

## Launch Mode

`VITE_LAUNCH_MODE` selects which public surface the web app is built for. The API's independent `LAUNCH_MODE` runtime setting closes full-platform upload and chat routes on the minimal surface. Neither is a `FEATURE_*` flag: one value chooses between two complete launch surfaces rather than toggling an individual domain.

| Value | Surface |
|-------|---------|
| `full` | The whole platform. The default when the variable is unset or empty, so local development and Demo need no setting. |
| `minimal` | The launch footprint: `/`, `/studio/inquire`, the mailing-list signup and `/mailing-list/confirm`, `/privacy`, `/terms`, `/accessibility`, `/unsubscribe`, press-kit and join links opened by direct address, and every internal or authenticated surface. |

Any other value throws when `apps/web/src/lib/config.ts` loads, so the build fails rather than serving a fallback. A typo such as `Minimal` can never quietly publish the full platform from a host that was meant to serve the minimal one.

**How it is read.** `parseLaunchMode` in `packages/shared/src/features.ts` resolves the raw string into a `LaunchMode`. The web app calls it once, in `apps/web/src/lib/config.ts`, and exports the result as `LAUNCH_MODE` with the `isMinimalLaunchMode()` predicate. Vite replaces the `import.meta.env.VITE_LAUNCH_MODE` access at build time, so the mode is fixed in the bundle and identical on the server and the client. The API parses its runtime `LAUNCH_MODE` with the rest of `apps/api/src/config.ts`: absent means `full`, and any unknown value refuses startup.

**What `minimal` changes.**

- **Redirects.** `/feed`, `/creators` (the listing alone), `/live`, `/about`, `/emissions`, `/merch`, `/merch/$handle` and `/pricing` redirect to `/`, and `/studio` redirects to `/studio/inquire`. Each guard is a `beforeLoad` that runs before the route's loader, so a redirected visit fetches nothing. The parent `/creators/$creatorId` route carries no guard, which keeps `/creators/$creatorId/press` and `/creators/$creatorId/manage` reachable by direct link.
- **Landing page.** `/` renders the launch landing instead of the full platform's sections, and its loader fetches none of their data.
- **Share card and description.** The default Open Graph image is `/og/launch.png` (one of the cards `scripts/generate-og.mjs` generates), and the page description makes no claim about a cooperative legal entity.
- **Chrome.** The top navigation shows only `Studio Inquiry` at every width, the bottom tab bar is not rendered, the logged-out menu offers `Log in` without `Sign up`, and the footer links `Privacy`, `Terms`, and `Accessibility` without `About` or `Emissions`.
- **API and proxy exposure.** With API `LAUNCH_MODE=minimal`, `/api/uploads`, `/api/chat` and `/api/tusd` (and all descendants) return 404 because those sub-apps are not mounted. Health (including `/api/health`), auth and OTP, `/api/me`, mailing-list and email-unsubscribe endpoints, Studio, creators and press/join direct links, admin, Founder config and notify-when-live remain mounted. `deploy/Caddyfile.prod.example` carries matching optional proxy gates, including a 404 replacement for the public `/uploads/*` tusd proxy. Upload and chat UI routes may remain directly reachable, but their unavailable operations fail rather than exposing the full-platform backends.
- **Production CSP.** The Web SSR server creates a nonce per production request, emits an HTML `Content-Security-Policy` through the root route's response headers, and applies the same nonce to TanStack Start hydration and the first-paint appearance script. The policy allows first-party resources plus configured imgproxy, HLS playback/fetch, direct-to-S3 upload and Stripe origins, and Shopify's image CDN only when merch is configured. Vidstack loads `hls.js` through a bundled dynamic import rather than its default CDN script, so HLS works without a third-party `script-src` exception. Development emits no CSP so Vite HMR is unaffected.

**Where it is set.** `.forgejo/workflows/deploy-prod.yml` reads `vars.PROD_LAUNCH_MODE`, defaults to `minimal` when it is unset, refuses any value other than `minimal` or `full` before anything is built, and writes both `LAUNCH_MODE` and `VITE_LAUNCH_MODE` into the host's `.env`. Vite reads `VITE_*` variables from the build process's environment, not from `.env`, so the workflow loads `.env` before `bun run build`, for a rollback's rebuild as well. After the services restart it waits for the web service and, in `minimal` mode, verifies the deployed surface: `/about` and `/emissions` must redirect, and `/` must render the launch landing without the incorporation copy or the cooperative claim. `.forgejo/workflows/deploy-demo.yml` writes both values as `full`. `ecosystem.config.cjs` sets no value, so the PM2 dev servers run `full`. The Playwright suite (`apps/e2e/playwright.config.ts`) starts its main web server with no value and one dedicated server with `VITE_LAUNCH_MODE=minimal` for its `chromium-minimal` project, so both web surfaces are exercised in one run; the API E2E process remains `full` to support the shared suite. See [apps/e2e/README.md](../apps/e2e/README.md).

## Adding a New Flag

Checklist for adding a feature flag end-to-end:

1. **Add to `FEATURE_FLAGS`** in `packages/shared/src/features.ts` — this extends the `FeatureFlag` union and the `FeatureFlags` record automatically.

2. **Set the preset and the label** — set the flag to `true` in `ALL_FEATURES_ON` and add a `FEATURE_LABELS` entry (`name` and `description`). Both are keyed by `FeatureFlag`, so the compiler rejects a flag without them.

3. **Add the API env var** — add `FEATURE_<FLAG>` to `ENV_SCHEMA` in `apps/api/src/config.ts` (`booleanFlag` for a default-ON flag, or an explicit `.default("false")` for one that must be configured) and map it in `getFeatureFlags`.

4. **Add the web env var** — add `<flag>: parseFlag(import.meta.env.VITE_FEATURE_<FLAG>)` to the `features` object in `apps/web/src/lib/config.ts`, keeping the `import.meta.env` access static so Vite replaces it at build time, and declare the variable on `ImportMetaEnv` in `apps/web/src/vite-env.d.ts`.

5. **Gate the API routes** — in `apps/api/src/app.ts`, wrap the route mount with `if (features.<flag>)`.

6. **Gate the web routes** — use the component guard or the `beforeLoad` redirect described above.

7. **Update the tests that pin the flag set** — `packages/shared/tests/features.test.ts` (the flag list), `apps/api/tests/config.test.ts` (the full parsed config) and `apps/api/tests/feature-flags.test.ts` (the defaults), plus `makeTestConfig` in `apps/api/tests/helpers/test-constants.ts`.

`@snc/shared` has no build step: workspace packages import its `src/` directly, so the new flag is visible downstream as soon as it is added.

## Retiring a Flag

When a domain ships, remove its flag in the same change:

1. Delete the name from `FEATURE_FLAGS` and every consumer the compiler names: the `ALL_FEATURES_ON` entry, the `FEATURE_LABELS` entry, the `getFeatureFlags` mapping and the web `features` entry.
2. Mount the API route group and the web route unconditionally, delete their guards, and remove the `VITE_FEATURE_*` declaration from `apps/web/src/vite-env.d.ts`.
3. Delete the env assignments in `.env.example`, `ecosystem.config.cjs`, `apps/e2e/playwright.config.ts` and the deploy workflows — these files are not type-checked — and update the tests that pin the flag list.

## Gotchas

**API flags default to ON, except federation.** Any unset `FEATURE_*` env var enables its feature. This keeps local development free of flag configuration but means a deployment must set disabled flags to `"false"` explicitly. `FEATURE_FEDERATION` is the one flag that is off until it is set.

**Web flags default to ON, federation included.** `parseFlag` returns `true` for an absent or empty value, so a web build with no `VITE_FEATURE_*` variables enables `federation` even though the API default for it is OFF. Keep the API and web values aligned in every deployed environment.

**Disabled API routes return 404, not 403.** A disabled flag removes the whole route group from `app.ts`. Client-side gating keeps visitors away from these endpoints, but an API consumer sees 404s for a disabled feature. The one exception inside `/api/subscriptions` is `GET /api/subscriptions/founder/config`, which is mounted outside the gate on purpose (see [Founder Supporter runtime toggle](#founder-supporter-runtime-toggle)).

**Federation loads dynamically.** When its flag is on, federation routes are imported with a dynamic `import()` in `app.ts` and mounted at `/` rather than under `/api`, because `/.well-known/*` and `/ap/*` live at the root. A failed import is logged rather than crashing the server.

**The compiler names typed consumers; the tests pin the rest.** `FeatureFlags` is `Record<FeatureFlag, boolean>`, so adding a flag to `FEATURE_FLAGS` without updating `ALL_FEATURES_ON`, `FEATURE_LABELS`, `getFeatureFlags` and the web `features` object is a type error. The unit tests cover what the compiler cannot see — the flag list, the parsed config and the defaults.

**Environment files outlive a retired flag.** Assignments in `.env.example`, `ecosystem.config.cjs`, `apps/e2e/playwright.config.ts` and the deploy workflows are plain configuration: nothing fails when a flag they name stops existing. When retiring a flag, search for `FEATURE_` and `VITE_FEATURE_` and remove every hit.
