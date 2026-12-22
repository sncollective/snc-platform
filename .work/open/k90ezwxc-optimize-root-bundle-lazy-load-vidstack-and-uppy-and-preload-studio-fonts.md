---
id: "k90ezwxc-optimize-root-bundle-lazy-load-vidstack-and-uppy-and-preload-studio-fonts"
title: "Optimize root bundle, lazy-load Vidstack and Uppy, and preload Studio fonts"
created: "2026-12-22T19:44:46Z"
updated: "2026-12-22T22:25:47Z"
tags: ["review"]
surfaces: ["ui","code"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["ops","design-system"]
depends_on: ["jg325f2c@done"]
---
# Optimize root bundle, lazy-load Vidstack and Uppy, and preload Studio fonts

## Intent

Shrink the root client JS and CSS payload, eliminate eager loading of Vidstack and Uppy on non-media/non-upload routes, add granular `@snc/shared` subpath exports and tree-shaking metadata, strip server-only `pino` from the client bundle, remove the obsolete Vite `eval()` CSS manifest workaround, preload Studio fonts to eliminate Newsreader FOUT, and fix eager LCP image loading.

## Acceptance

- **A1 — Lazy-load Vidstack JS and CSS only when media plays:** Split `GlobalPlayer` (`apps/web/src/components/media/global-player.tsx`) so the root shell only mounts a tiny zero-dependency guard when `state.media === null`, dynamically importing `@vidstack/react` AND the 4 Vidstack stylesheets (`base.css`, `theme.css`, `video.css`, `audio.css`) inside the lazy player module once `state.media !== null`. Non-media routes (including `/`, `/pricing`, `/studio`, `/about`, and minimal launch mode) must neither download Vidstack JS (~289 KB) nor include Vidstack `.vds-*` rules (~91 KB) in root CSS.
- **A2 — Lazy-load Uppy & stop SSR instantiation leaks:** Refactor `UploadContext` (`apps/web/src/contexts/upload-context.tsx`) so `@uppy/core`, `@uppy/aws-s3`, and `@uppy/tus` are dynamically imported inside `startUpload` on first upload attempt — zero Uppy code in root JS and zero `Uppy` instances created during SSR or anonymous browsing.
- **A3 — Tree-shakeable `@snc/shared` + strip server `pino` from client bundle + remove obsolete Vite `eval()` CSS patcher:**
  - Add `"sideEffects": false` and clean subpath exports (e.g. `@snc/shared/config`, `@snc/shared/founder`, etc.) in `packages/shared/package.json` and update root web imports (`apps/web/src/lib/config.ts`, etc.) so root JS does not pull full `zod` v4 + all 41 unrelated domain schemas.
  - Ensure `ssrLogger` (`pino`) in `apps/web/src/lib/logger.ts` is never bundled into `apps/web/.output/public/assets/*.js` (use `createServerFn`-only server logging or client-safe error logger in isomorphic route loaders).
  - Remove obsolete `captureRouteCss()` and `patchManifestCss()` (`eval()`) from `apps/web/vite.config.ts` after verifying TanStack Start's native `route.css` covers 100% of route stylesheets in production builds.
- **A4 — Font preloading, Newsreader FOUT fix & LCP image optimization:**
  - Add `<link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous">` for `newsreader-latin-wght-normal.woff2` on `/studio` and `/studio/inquire` `head()` (and import `@fontsource-variable/newsreader/wght-italic.css` or scope `font-synthesis` cleanly so `<em>` and bold monospace render properly).
  - Update featured `ContentCard` (`apps/web/src/components/content/content-card.tsx`) to use `loading={featured ? "eager" : "lazy"}` and `fetchPriority={featured ? "high" : undefined}` plus explicit image aspect/dimensions on home/feed cards (`missingDimsImgs` reduced).
  - Update hardcoded `https://s-nc.org` canonical URLs on `index.tsx`, `pricing.tsx`, `about.tsx`, `privacy.tsx`, `emissions.tsx`, and `creators/index.tsx` to use `VITE_SITE_URL` (`siteUrl`) matching `studio.tsx`.
- **A5 — Measured before/after proof & verification:** Run `bun run --filter @snc/web build` and record exact before vs. after root JS size, root CSS size, Vidstack presence on non-media routes, SSR manifest size, and `/studio` Newsreader CLS in the work report; pass all NextUp checks (`tests`, `platform-lint`, `doc-links`, `stage-isolation`), verify live playback & upload regressions pass, and pass cold cross-family closing review.
