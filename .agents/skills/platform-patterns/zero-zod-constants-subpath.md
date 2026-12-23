# Pattern: Zero-zod constants subpaths in `@snc/shared`

Pure constants (and pure helpers) that a zod-carrying `@snc/shared` module also exports live in
their own zero-import sibling module — `upload-constants.ts`, `founder-constants.ts`,
`creator-constants.ts`, `studio-constants.ts`, `simulcast-constants.ts`,
`bandsintown-display.ts` — which the schema module re-exports and which `package.json` `exports`
maps as a subpath.

## Rationale

TanStack Start statically imports every route file's metadata segment (`loader`, `beforeLoad`,
`validateSearch`, `head`) from `routeTree.gen.ts`, so anything those segments import — plus
everything the root layout imports — lands in the root client chunk. Rollup cannot drop
`z.object(...)` calls as dead code, so one barrel import such as
`import { CREATOR_ROLE_PERMISSIONS } from "@snc/shared"` in a route loader drags the whole
`creator.ts` schema module and full `zod` into `index-*.js`. The split lets root-loaded code read
the constant without the schema module, while the re-exports keep every existing caller working.

## Examples

### Example 1: the split module and its re-export
**File**: `packages/shared/src/upload-constants.ts`, `packages/shared/src/uploads.ts`
```typescript
// upload-constants.ts — no imports at all
export const UPLOAD_PURPOSES = ["content-media", "content-thumbnail", "creator-avatar", "creator-banner", "playout-media"] as const;
export const MULTIPART_THRESHOLD = 50 * 1024 * 1024;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

// uploads.ts — schemas stay here and consume the constants
import { UPLOAD_PURPOSES } from "./upload-constants.js";
export { MULTIPART_THRESHOLD, UPLOAD_PURPOSES } from "./upload-constants.js";
export type { UploadPurpose } from "./upload-constants.js";
export const UploadPurposeSchema = z.enum(UPLOAD_PURPOSES);
```
`package.json` gains `"./upload-constants": "./src/upload-constants.ts"`; `index.ts` is untouched.

### Example 2: root-loaded code imports the subpath
**File**: `apps/web/src/lib/content-loader.ts`, `apps/web/src/contexts/upload-context.tsx`
```typescript
// Read by the content routes' loaders (root-loaded): the subpath, never the schema entry.
import { CREATOR_ROLE_PERMISSIONS } from "@snc/shared/creator-constants";
import { MULTIPART_CHUNK_SIZE, MULTIPART_THRESHOLD } from "@snc/shared/upload-constants";
```

### Example 3: a loader that must validate an API payload mirrors the contract in `zod/mini`
**File**: `apps/web/src/lib/founder.ts`
```typescript
// zod/mini's core is already in the root chunk (route validateSearch), so the mini copy costs
// nothing extra, whereas importing FounderConfigResponseSchema would pull full zod into root.
const founderConfigResponseShape = z.object({
  enabled: z.boolean(),
  minAmountCents: z.int().check(z.nonnegative()),
  /* ... mirrors FounderConfigResponseSchema ... */
});
export function parseFounderConfigResponse(raw: unknown): FounderConfigResponse {
  const parsed = safeParse(founderConfigResponseShape, raw);
  return parsed.success ? parsed.data : DISABLED_FOUNDER_CONFIG;
}
```

### Example 4: a cold path loads its client modules on demand
**File**: `apps/web/src/contexts/upload-context.tsx`
```typescript
// The legacy (STORAGE_TYPE=local) path is rare: its API clients — and the schema-bearing modules
// they import — load only when that path runs, never with the root bundle.
const { uploadContentLibraryImage } = await import("../lib/content-library.js");
```

## When to Use
- A constant, label map or pure helper from a zod-carrying shared module is read by the root
  layout, a context it mounts, or any route's `loader` / `beforeLoad` / `validateSearch` / `head`.
- A shared module mixes plain data with schemas and either side has a different consumer.

## When NOT to Use
- A value only lazy route components read: they already sit in their own chunk, so the barrel or
  schema entry is fine (`MAILING_LIST_STATUSES` is only read by the admin component).
- A module that never imports `zod` (`consent.ts`, `features.ts`): it is already safe to import.

## Common Violations
- **Importing the constant from `@snc/shared` or the schema entry in root-loaded code**: the
  whole schema module and full `zod` land in `index-*.js`. Verify with a build:
  `grep -cE '[^$]ZodObject' apps/web/.output/public/assets/index-*.js` must stay at 0, and a
  source-map attribution of the root chunk must list no `packages/shared/src/*` schema module.
- **Moving a constant without re-exporting it**: the barrel and the schema entry must keep every
  previous name (`export { ... } from "./x-constants.js"`) so existing callers stay source-compatible.
- **Adding a zod import to a `*-constants` module**: that is the whole point of the module; put the
  schema beside the re-export in the schema module instead.
- **Duplicating a schema's shape in `zod/mini` when a server function can validate instead**: a
  `createServerFn` handler runs only on the server and may use the full shared schema freely; the
  mini copy is for loaders that must validate on the client too.
