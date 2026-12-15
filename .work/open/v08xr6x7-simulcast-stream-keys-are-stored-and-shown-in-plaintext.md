---
id: "v08xr6x7-simulcast-stream-keys-are-stored-and-shown-in-plaintext"
title: "Simulcast stream keys are stored and shown in plaintext"
created: "2026-12-01T07:41:30Z"
updated: "2026-12-15T22:19:06Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "feature"
domain: ["streaming"]
surfaces: ["api", "ui", "code"]
---
## Intent

Third-party stream keys (Twitch, YouTube and custom RTMP destinations) are credentials for someone else's channel. They are stored unencrypted and one is shown inside a displayed URL. The mechanism (encryption at rest, key management, what the UI may reveal) has to be chosen before coding.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/services/simulcast.ts:95,195,288-293`: stream keys stored in plaintext.
- `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx:235`: the creator's own stream key is embedded in the displayed RTMP URL.
- The `on_forward` callback returns third-party keys to SRS in its response body. The earlier audit established the response is not logged; the exposure that remains is the plaintext at rest above (folded in from `2v44mw7y`).

## Acceptance

- A1. Third-party simulcast stream keys (`simulcast_destinations.stream_key`) are encrypted at rest with authenticated encryption (AES-256-GCM versioned envelope, zero plaintext persisted on create/update/OAuth-auto-create, decrypted only when constructing the `on_forward` target URLs, and safe migration/legacy-read handling decided explicitly in `## Design`), with unit tests failing on plaintext persistence and covering tampered/malformed ciphertext and prefix derivation without leaking the full key.
- A2. `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx` no longer embeds the creator's stream key plaintext inside the displayed RTMP URL (re-checked against live code: either keeps the base RTMP URL separate from the stream key or masks/hides the key behind explicit reveal/copy semantics decided in `## Design`), with web unit tests proving the displayed URL does not expose the raw stream key.
- A3. Each finding listed above is re-checked against live code before designing; any required deploy/environment variable notes are documented cleanly in `docs/` and `.env.example` (and `CHANGELOG.md` Deploy notes if a new required env var is introduced).

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).


## Design

### Outcome and verified current state

Third-party simulcast keys must become write-only credentials: the API accepts them on create/update, persists only an authenticated-encryption envelope, exposes at most a non-leaking prefix of up to eight characters in management responses, and recovers the full key only for SRS forwarding. The creator’s own ingest key remains hash-only at rest; the web fix concerns its one-time post-creation presentation and must preserve the existing OBS/SRS ingest contract.

The findings remain valid, with these current locations:

- `apps/api/src/db/schema/streaming.schema.ts:23` defines `simulcast_destinations.stream_key` as an unconstrained `text` column.
- `apps/api/src/services/simulcast.ts`:
  - `toDestinationResponse` currently derives `streamKeyPrefix` with `row.streamKey.slice(0, 8)` at line 46.
  - Plaintext is assigned during patches at line 111 and admin/creator inserts at lines 182 and 288.
  - `getActiveSimulcastUrls` concatenates the stored value directly into `${rtmpUrl}/${streamKey}` at line 403.
  - Admin create/update currently restart playout forwarding before formatting the response, so response formatting must no longer be able to fail after those side effects.
- `apps/api/src/routes/streaming-connect.routes.ts` sends Twitch and YouTube OAuth credentials through `createCreatorSimulcastDestination`. Encrypting inside that shared creator-create service therefore covers OAuth auto-creation; `streaming-connect.ts` itself does not persist credentials.
- `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx` currently renders `newlyCreatedKey.rawKey` directly at line 237 and embeds it in `rtmp://stream.s-nc.tv/live/livestream?key=…` at line 248. Existing tests explicitly expect that raw-key rendering and must be strengthened rather than preserved.
- `apps/api/src/services/streaming-callbacks.ts` authenticates creator publishing with `extractStreamKey(body.param)`. `extractStreamKey` in `apps/api/src/services/stream-lifecycle.ts` recognizes only a `key` query parameter in SRS’s `param`; it does not read a bare key from `body.stream`. The creator UI must therefore supply OBS-compatible credentials without displaying a credential-bearing URL.
- `POST /api/streaming/callbacks/on-forward` is protected by `verifySrsCallback`, validated, and delegated to `handleSrsOnForward`. The callback must continue returning complete RTMP target URLs, including decrypted third-party keys, because SRS needs them to publish. Current callback logging records ids and URL counts, not response bodies. This design does not add response-body or composed-URL logging.

There is no need to change the public simulcast response schema: `SimulcastDestination` already contains `streamKeyPrefix` and no full-key field. An empty prefix is a valid safe presentation for short or unreadable keys.

### Key management

Introduce `SIMULCAST_ENCRYPTION_KEY` as the production key source, with a domain-separated HKDF fallback only outside production.

| Alternative | Benefits | Costs / decision |
|---|---|---|
| Require a dedicated key everywhere | Strongest separation and identical behavior in every environment | Adds mandatory setup to development, tests, demo, and production; an unprovisioned deploy would fail at startup |
| Derive only from `BETTER_AUTH_SECRET` using HKDF-SHA256 | No new deployment variable; HKDF info provides domain separation | Couples credential recovery to auth-secret rotation and prevents independent simulcast-key rotation |
| Dedicated key optional everywhere, with HKDF fallback | Best initial deploy ergonomics | Production could silently remain on the coupled fallback indefinitely |
| Dedicated key with plaintext fallback | Minimal setup | Rejected: absence or misconfiguration would silently preserve the vulnerability |

The chosen hybrid is:

- When `SIMULCAST_ENCRYPTION_KEY` is present, decode it to exactly 32 bytes and use it directly.
  - Accept either 64 hexadecimal characters or canonical base64/base64url encoding that decodes to exactly 32 bytes.
  - Reject empty, malformed, non-canonical, and wrong-length values in every environment rather than silently falling back.
  - Document `openssl rand -hex 32` as the generation command.
- When `NODE_ENV=production`, `ENV_SCHEMA.superRefine` requires the dedicated key. Startup fails before routes or callbacks mount if it is absent.
- Outside production, absence derives a 32-byte key with:
  - hash: SHA-256;
  - IKM: UTF-8 bytes of `BETTER_AUTH_SECRET`;
  - fixed salt: UTF-8 `snc-platform/simulcast-key-v1`;
  - info: UTF-8 `simulcast_destinations:stream_key`;
  - output length: 32 bytes.
- There is never a plaintext-storage fallback.

This preserves the existing zero-extra-variable development and CI setup while making production encryption independently managed. Production-like staging deployments should also set the dedicated key explicitly. Changing `BETTER_AUTH_SECRET` in a non-production environment changes the fallback key and makes existing envelopes unreadable, so the documentation must warn against treating that fallback as production key management.

At the application composition root, emit exactly one structured startup `warn` per process when the HKDF fallback is selected and `NODE_ENV` is anything other than `development` or `test`, including an unset value or `staging`. The event contains no key material or environment values. Development/test fallback remains quiet, production cannot use the fallback, and repeated crypto operations or test calls to `parseConfig` do not repeatedly log.

The initial format has an algorithm version, not a multi-key ring. Simply replacing the key makes existing destinations unreadable. Independent rotation is possible only through a deliberate decrypt-with-old/re-encrypt-with-new maintenance procedure; this item does not pretend that editing the environment variable is seamless rotation or add speculative multi-key configuration. Key backup, loss behavior, and credential re-entry after unrecoverable key loss belong in `docs/streaming.md`. An unreadable destination remains visible, editable, and deletable so that re-entering its credential is a working recovery path.

### Encryption module and envelope

Add `apps/api/src/lib/simulcast-crypto.ts`, using only `node:crypto`, with exported, JSDoc-documented operations for:

- encrypting a UTF-8 plaintext key for a destination id;
- decrypting an envelope for a destination id;
- explicitly reading a legacy plaintext value during the migration window;
- deriving the non-leaking display prefix without exposing the plaintext elsewhere.

Encryption explicitly rejects an empty plaintext or empty destination id before invoking GCM. Decryption likewise requires a nonempty destination id. These guards prevent an empty plaintext from producing an empty ciphertext segment that decryption would subsequently refuse.

Use AES-256-GCM with:

- a fresh cryptographically random 12-byte IV for every encryption;
- `{ authTagLength: 16 }` passed explicitly to both `createCipheriv` and `createDecipheriv`;
- a 16-byte authentication tag;
- UTF-8 plaintext;
- AAD equal to `simulcast_destinations:stream_key:v1:<destination-id>`.

The destination id in AAD prevents a valid envelope from being moved between rows. Callers therefore pass the already-generated id on insert and the route/service destination id on update.

Serialize without padding as:

```text
enc:v1:<base64url-iv>:<base64url-auth-tag>:<base64url-ciphertext>
```

Decryption must:

1. Require exactly five colon-delimited components.
2. Require the literal `enc` and supported version `v1`.
3. Strictly decode canonical base64url rather than relying on permissive `Buffer.from` decoding.
4. Require IV and tag lengths of exactly 12 and 16 bytes and a nonempty ciphertext.
5. Set the authentication tag and the same row-specific AAD before authentication.
6. Return a typed `SIMULCAST_KEY_UNREADABLE` server error on any parsing, version, or authentication failure.

Any value beginning with `enc:` but not forming a valid supported envelope fails closed. It must never be treated as a legacy plaintext key. Errors and logs contain the destination id and a fixed reason such as `malformed`, `unsupported_version`, or `authentication_failed`; they never contain plaintext, ciphertext, IV, tag, or composed RTMP URLs.

The crypto reader returns the typed error to its caller. Each service boundary that degrades or skips a credential explicitly logs before doing so; it must not rely on the HTTP error middleware, which does not log every 500 `AppError`.

### Writes, responses, and prefix derivation

Keep the existing `stream_key` text column. No Drizzle schema or SQL migration is required.

In `apps/api/src/services/simulcast.ts`:

- Generate the destination id before encryption on both admin and creator creation paths.
- Replace every `streamKey: input.streamKey` database assignment with the envelope produced for that destination id.
- In `patchDestination`, pass the destination id explicitly alongside the existing tenant/admin scope. When `input.streamKey` is present, encrypt it before adding it to the update. When it is absent, do not select, decrypt, or rewrite the stored key as part of preparing the patch.
- Encryption happens before the database call. A failed encryption or invalid configuration writes nothing.
- OAuth auto-creation needs no separate cryptography code because it already calls the creator creation service.

#### Non-leaking prefix policy

`simulcast-crypto.ts` owns the sole prefix-derivation rule:

```ts
plaintext.length <= 8 ? "" : plaintext.slice(0, 8)
```

For every valid key length from 1 through 500:

- a key of length 1–8 returns `""`, so none of the key is exposed;
- a longer key returns exactly its first eight characters and is always strictly shorter than the complete key;
- the returned prefix is derived from plaintext, never from the envelope.

Thus an eight-character key such as `sk_valid` produces `""`, while a nine-character key produces eight characters and leaves its final character unrevealed. The same rule applies to encrypted and recognized legacy values. No caller reintroduces an unconditional `slice(0, 8)`.

The existing `SimulcastDestinationManager` rendering remains valid for an empty prefix: its fixed eight-bullet mask followed by `""` renders only `••••••••`, with no `undefined`, exception, or missing row. A unit test pins that rendering and confirms the row’s Activate/Deactivate, Edit, and Delete actions remain available.

#### Safe response formatting and side-effect ordering

Response formatting handles an unreadable stored envelope per row rather than failing an entire management operation:

- It returns the ordinary destination fields with `streamKeyPrefix: ""`.
- Before returning that placeholder, it logs a structured event such as:

  ```ts
  {
    event: "simulcast_key_unreadable",
    destinationId,
    creatorId,
    operation: "list" | "update" | "forward",
    reason,
  }
  ```

- It never serializes ciphertext, the complete plaintext, or a fabricated prefix.
- Other valid rows in the same list remain visible.

Management behavior is explicitly:

| Operation | Stored key unreadable | Result |
|---|---|---|
| Admin or creator `GET` list | Isolate only the affected row | Successful list response; affected row has `streamKeyPrefix: ""`, healthy rows retain their policy-derived prefixes, and the unreadable event is logged |
| `PATCH` without `streamKey` | Allow metadata/active-state changes without requiring key readability | Apply the patch, return the destination with `streamKeyPrefix: ""`, and log the unreadable event; do not return a post-write 500 |
| `PATCH` with a new `streamKey` | Do not read or depend on the old value | Encrypt and overwrite the old value, then return the prefix derived from the newly submitted plaintext; this is the credential-recovery path |
| `DELETE` | No decryption required | Delete remains available for an unrecoverable destination |
| SRS `on_forward` | Fail closed for that credential only | Skip the affected destination, log its ids/reason, and continue with valid siblings |

For admin create and update, build the complete success response **before** calling `restartPlayoutForward()`:

- On create, derive the prefix directly from the known submitted plaintext after the insert; no post-insert decryption is needed.
- On a key-changing update, derive the prefix from the newly submitted plaintext.
- On an update without a new key, use the safe response formatter, which degrades to `""` rather than throwing.
- Only after a response has been constructed successfully may admin create/update restart playout forwarding. Creator create/update retain their existing no-restart behavior.

Consequently, no unreadable-envelope response-formatting error can occur after a committed database write or an SRS publisher kick. Database/address-guard/authorization failures still return their existing typed errors and do not restart forwarding.

This is the deliberate zero-migration choice. A separate `stream_key_prefix` column would avoid decryption during list rendering, but would require a nullable/backfilled migration, dual writes, legacy fallback behavior, and a second consistency boundary while storing exactly the same intentionally public prefix. Transient decryption in the existing response transformer is simpler and never returns the full key. Plaintext therefore has only two sanctioned transient read uses: deriving the prefix required by the existing management contract and constructing SRS `on_forward` targets. There is no endpoint that reveals a complete third-party key.

The existing `SimulcastDestinationManager` remains write-only on edit: its password input starts blank and omits `streamKey` when unchanged. It continues rendering only the prefix or fixed mask. No third-party-key reveal or copy interface is added.

### Legacy plaintext and rollout

A pre-existing row without an `enc:` prefix is treated as **legacy plaintext**, solely for controlled compatibility:

- Management responses derive its prefix using the same non-leaking policy; a legacy key of length eight or less therefore returns `""`.
- `getActiveSimulcastUrls` may forward it so existing destinations do not stop at deployment.
- A key-changing update replaces it with an envelope, regardless of whether the old value was legacy plaintext or an unreadable envelope.
- Reads never trigger hidden database writes.
- Fail-closed handling applies to malformed or unsupported `enc:` values, not to recognized legacy rows.

This controlled legacy read is preferable to immediate refusal: refusing every legacy row would interrupt existing simulcasts. Per-row degradation likewise keeps management pages usable while operators repair unreadable rows. Compatibility alone is insufficient because it would leave plaintext at rest indefinitely, so add an idempotent maintenance command:

```sh
bun run --filter @snc/api db:encrypt-simulcast-keys
bun run --filter @snc/api db:encrypt-simulcast-keys -- --apply
bun run --filter @snc/api db:encrypt-simulcast-keys -- --check
```

The implementation lives in `apps/api/src/scripts/encrypt-simulcast-stream-keys.ts`, with testable batch logic in a service or library module rather than burying it in the executable. Add this entry to `apps/api/package.json`, matching the existing database maintenance scripts:

```json
"db:encrypt-simulcast-keys": "tsx --import ./src/env.ts src/scripts/encrypt-simulcast-stream-keys.ts"
```

Behavior:

- The default is a read-only dry run reporting legacy/valid/unreadable row counts without writing.
- `--apply` encrypts each legacy value using its row id as AAD and updates only that row. It uses bounded, id-ordered batches and an optimistic predicate on the original stored value so a concurrent credential edit is not blindly overwritten.
- On an optimistic-conflict miss, re-read the row:
  - if it is now a valid envelope, authenticate and skip it;
  - if it is still legacy plaintext, retry using the newly read value and predicate;
  - if it is unreadable, report that id and exit nonzero.
- Allow at most three conflict retries per row. Exceeding the bound reports the id and exits nonzero rather than looping indefinitely or overwriting without a predicate.
- Already valid `enc:v1:` rows are authenticated and skipped.
- Malformed, tampered, or unsupported encrypted rows produce a nonzero exit and name only affected ids.
- `--check` authenticates all envelopes and exits nonzero if any legacy or unreadable row remains.
- Accept no positional arguments and only one of `--apply` or `--check`. Unknown flags, positional arguments, and the conflicting `--apply --check` combination print usage and exit nonzero before any database write.
- Output contains row counts and ids only, never stored values. The script closes the database connection in a `finally` path on success and failure.

Rollout order is:

1. Generate and store the production key in the Forgejo repository secret and target environment.
2. Deploy code that supports both legacy reads and encrypted writes.
3. Run the backfill with `--apply`.
4. Run `--check` and require zero legacy/unreadable rows before considering A1 operationally complete.

Existing rows therefore continue working across the application restart, and backfill can run while the new service is live. Mixed old/new application workers are not supported after encrypted writes begin: old code would interpret an envelope as a plaintext key. The deploy notes must also state that rolling back to the pre-encryption binary after encrypted writes requires restoring compatibility first, not simply restarting the old binary.

### `on_forward` behavior

Retain the route and callback response contract:

```json
{ "code": 0, "data": { "urls": ["rtmp://…/<decrypted-key>"] } }
```

Within `getActiveSimulcastUrls`:

1. Select active rows in the existing creator/platform scope.
2. Apply the existing RTMP address guard first.
3. Decrypt each accepted row separately, including controlled legacy reads.
4. Compose the full target URL only in memory and return it to the authenticated SRS callback.
5. On malformed, tampered, wrong-row, or wrong-key ciphertext, explicitly log `simulcast_key_unreadable` with the destination id, creator id, `operation: "forward"`, and fixed reason, then skip only that destination. Other valid destinations and the creator’s Liquidsoap forward target must still work.

Skipping a bad destination is fail-closed with respect to that credential: SRS receives neither ciphertext nor plaintext for it. Returning a callback-wide failure would unnecessarily take down unrelated forwarding, including Liquidsoap. No full URL, key, or ciphertext is logged.

### Creator streaming-page UI

Change only the one-time new-key presentation in `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx`; the create response still returns `rawKey` once. Do not change `on_publish`, `extractStreamKey`, SRS stream naming, or the stored creator-key hash contract.

Add `isNewKeyRevealed`, initially `false`, and reset it whenever a new key is created or the banner is cleared. Render three clearly separated credential operations:

- **Server:** exactly `rtmp://stream.s-nc.tv/live`, always visible, with a `Copy Server URL` button. This displayed and copied value never contains a stream name suffix, query string, raw key, or `?key=`.
- **Stream Key (OBS field):** a fixed mask such as `••••••••••••` by default, with a `Copy OBS Stream Key` button. That button copies exactly:

  ```ts
  `livestream?key=${newlyCreatedKey.rawKey}`
  ```

- **Raw-key recovery:** a separate `Copy raw key` button copies only `rawKey`, and an explicit `Reveal OBS stream key` / `Hide OBS stream key` toggle controls visual disclosure.

Behavior:

- Initially, neither the raw key nor the literal `?key=` appears anywhere in the banner’s rendered `textContent` or `innerHTML`, including element attributes, button labels, `title`, and ARIA attributes. Keeping the values in React state and clipboard-handler closures does not place them in the DOM.
- While masked, `Copy OBS Stream Key` copies `livestream?key=<rawKey>` and `Copy raw key` copies `<rawKey>` without changing reveal state.
- `Reveal OBS stream key` is an explicit user action. Only then does the OBS stream-key `<code>` element render `livestream?key=<rawKey>`; the separate Server value remains exactly `rtmp://stream.s-nc.tv/live`.
- Hiding removes the combined credential and raw key from the DOM and restores the mask.
- Copying the Server URL writes only `rtmp://stream.s-nc.tv/live`.
- If clipboard access fails, keep the value masked and offer the explicit reveal/select fallback; do not automatically reveal it.
- The existing active/revoked key lists continue showing only their stored prefixes.
- Use native buttons and semantic token-backed CSS; reveal state needs no new dependency or reusable abstraction.

This preserves the verified OBS/SRS flow. OBS concatenates:

```text
Server:    rtmp://stream.s-nc.tv/live
Stream Key: livestream?key=<rawKey>
```

into:

```text
rtmp://stream.s-nc.tv/live/livestream?key=<rawKey>
```

SRS parses that publish as `body.stream = "livestream"` and `body.param = "?key=<rawKey>"`. The existing `extractStreamKey(body.param)` therefore returns exactly `<rawKey>`, allowing the existing hash lookup and constant-time playout-key handling to proceed. A bare `rawKey` in OBS’s Stream Key field would not satisfy this contract and is not presented as the OBS value.

Thus an ordinary screenshot or screen share after key creation shows the clean Server URL and a mask, not a credential-bearing RTMP URL or OBS credential. Copying supplies working credentials without visual disclosure; reveal remains deliberate and reversible.

### Configuration, deployment, and documentation artifacts

Update in the same delivery:

- `apps/api/src/config.ts`: optional validated key plus the production requirement.
- `apps/api/src/lib/simulcast-crypto.ts`: envelope crypto, controlled legacy read, typed unreadable error, and the sole prefix policy.
- `apps/api/src/services/simulcast.ts`: encrypted writes, safe per-row response formatting, explicit unreadable logging, response-before-restart ordering, and per-row forwarding isolation.
- `apps/api/package.json`: the `db:encrypt-simulcast-keys` script entry specified above.
- `apps/api/tests/helpers/test-constants.ts`: an explicit fixed test key where crypto behavior is under test; other non-production tests may use the HKDF fallback.
- `.env.example`: a commented `SIMULCAST_ENCRYPTION_KEY` entry in the streaming section, explaining exact encoding, generation, production requirement, non-production HKDF fallback, and fallback warning outside development/test. Leaving it commented preserves the working development bootstrap.
- `.forgejo/workflows/deploy-prod.yml` and `deploy-demo.yml`: map `secrets.SIMULCAST_ENCRYPTION_KEY` and pass it through `set_env_line`. Both currently omit empty values and restart the API, so adding a required config check without these mappings would cause a real failed deploy/rollback.
- `.forgejo/workflows/test-and-build.yml`: no new repository secret is required; non-production tests can use the fallback or a fixed test-only key.
- `README.md`: add the variable to the environment reference without changing the development claim that only the auth secret must be filled in.
- `docs/streaming.md`: document encrypted third-party keys, the length-eight prefix cutoff and empty-prefix behavior, per-row unreadable degradation and credential recovery, the authenticated SRS exception, legacy backfill commands, stable-key/rotation cautions, and the OBS Server/Stream Key split. Setup documentation may use a non-secret placeholder, but must not instruct creators to paste a bare raw key into OBS or display a real key inside a URL.
- `CHANGELOG.md` under Unreleased:
  - **Deploy notes:** provision `SIMULCAST_ENCRYPTION_KEY` before production/demo deployment, run the backfill/check, and heed the old-binary rollback limitation.
  - **Security:** third-party keys are AES-256-GCM encrypted, short-key prefixes no longer disclose complete keys, and creator keys are no longer embedded in displayed RTMP URLs.

### Test plan and planted-fault strength

#### Crypto and configuration unit tests

Add `apps/api/tests/lib/simulcast-crypto.test.ts` and extend `apps/api/tests/config.test.ts`:

- Round-trip a known key with a fixed 32-byte encryption key and assert the exact envelope shape and decoded 12-byte IV/16-byte tag lengths.
- Encrypt the same plaintext twice and assert different IVs and envelopes.
- Assert empty plaintext and empty destination id are rejected before encryption.
- Assert wrong key, wrong destination id/AAD, and a ciphertext swapped from another destination all refuse authentication.
- Flip bits independently in IV, tag, and ciphertext and assert refusal without returning plaintext.
- Cover truncated values, wrong component counts, empty ciphertext, invalid/non-canonical base64url, wrong IV/tag lengths, and `enc:v2:`; none may fall through as legacy plaintext.
- Verify a non-`enc:` legacy value follows only the explicit legacy-read path.
- Test the prefix rule at lengths 1, 4, 8, 9, 12, and 500, and iterate over every length 1–500 to assert:
  - lengths at most eight return `""`;
  - longer lengths return exactly the first eight characters;
  - the prefix is always strictly shorter than the nonempty source key.
  Include concrete six- and eight-character keys whose old implementations would have returned the complete key.
- Verify HKDF fallback against a fixed expected vector and prove the dedicated key takes precedence.
- Verify production refuses a missing key; development accepts absence; malformed, empty, and wrong-length values are rejected everywhere; hex and valid base64/base64url decode to 32 bytes.
- Verify one startup warning is emitted when fallback is used with unset/`staging` `NODE_ENV`, and no fallback warning is emitted in development/test or when a dedicated key is configured.
- Assert thrown/logged text does not contain the planted plaintext or envelope.

These tests fail if authentication is removed, AAD is omitted, IVs become deterministic, malformed envelopes are treated as plaintext, or the prefix rule again returns a complete short key.

#### Simulcast service unit tests

Strengthen `apps/api/tests/services/simulcast.test.ts` using the real crypto module with a fixed test key:

- Admin create, creator create, and key-changing admin/creator patches must each assert the exact value passed to Drizzle starts with `enc:v1:`, decrypts to the submitted key, and does not equal or contain the plaintext.
- Make mocked insert/update returning rows echo the actual persisted envelope. Do not independently return a plaintext fixture, which would let a plaintext-write regression pass.
- List/create/update responses follow the exact prefix policy: keys longer than eight expose their first eight characters, while keys of length eight or less expose `""`. In every case, serialized responses contain neither the complete key, the envelope, nor a `streamKey`/`rawKey` property.
- Seed an unreadable row beside a valid row and prove both list operations succeed: the valid row retains its correct prefix, the unreadable row has `streamKeyPrefix: ""`, and one structured `simulcast_key_unreadable` log identifies only the affected row.
- Prove metadata/active-state patches without `streamKey` succeed against an unreadable row, return `streamKeyPrefix: ""`, log before degradation, and do not produce a post-write `SIMULCAST_KEY_UNREADABLE` response.
- Prove a key-changing patch overwrites both legacy plaintext and an unreadable envelope without reading the old value; the new stored envelope decrypts to the replacement key and its response uses the new policy-derived prefix.
- Prove delete still succeeds for an unreadable row.
- Spy on admin response formatting/database/restart ordering so a formatting failure cannot be planted after `restartPlayoutForward()`; create and both update forms construct their response before the restart.
- Legacy list and forward reads return the correct policy-derived prefix/target without performing a write.
- Valid encrypted active destinations produce the original full RTMP target for SRS.
- Tampered, malformed, unsupported-version, and wrong-destination envelopes degrade individually in management responses and are skipped individually by `getActiveSimulcastUrls`; a valid sibling is still returned.
- Assert every refusal/degradation log contains ids, operation, and fixed reason only and never the planted plaintext, ciphertext, or composed URL.

Planting the old `streamKey: input.streamKey` assignment in any one of the create/update paths must fail its corresponding raw-persistence assertion. Restoring unconditional `row.streamKey.slice(0, 8)` or `plaintext.slice(0, 8)` must fail the short-key tests. Restoring whole-list 500 behavior or a post-update unreadable 500 must fail the recovery tests.

#### Backfill script tests

Add focused unit coverage for the batch logic and CLI parsing, plus real-database coverage below:

- Dry run performs no writes and reports counts only.
- `--apply` encrypts only legacy rows, authenticates/skips valid envelopes, and is idempotent on repeat execution.
- An optimistic conflict re-reads rather than overwriting blindly, retries at most three times, and reports an id on persistent conflict.
- A row changed concurrently to a valid envelope is authenticated and skipped.
- Unknown flags, positional arguments, and `--apply --check` fail before writes.
- Unreadable envelopes and remaining legacy rows make `--check` fail without printing stored values.
- Database closure occurs on success and every failure path.

#### Route and OAuth tests

Extend `simulcast.routes.test.ts` and `streaming.routes.test.ts`:

- Admin and creator list/create/update JSON responses expose `streamKeyPrefix` only and never echo the submitted full key.
- List routes return HTTP success with healthy and placeholder rows when one stored envelope is unreadable.
- Non-key `PATCH` routes return success with an empty prefix for an unreadable existing key; key-changing `PATCH` routes return the replacement prefix and recover the credential.
- Existing authentication, authorization, and tenant-refusal tests remain unchanged.
- `on_forward` still returns full decrypted URLs supplied by its service to authenticated SRS; callback logs contain counts/ids, not URLs or keys.
- Existing streaming-connect route tests continue proving Twitch and YouTube callbacks delegate to the same creator creation service and never put keys in redirects or logs.

Add one real-database OAuth auto-create integration case with only external OAuth HTTP calls mocked. Supply deterministic test-only Twitch client configuration explicitly for that case rather than depending on optional developer `.env` values. It must read `simulcast_destinations.stream_key` after the callback and assert an authenticated envelope was stored, while the redirect and logs contain no raw key. If an integration case exercises `POST /api/streaming/callbacks/on-forward` over HTTP, use the real configured `SRS_CALLBACK_SECRET`; never stub `verifySrsCallback`.

#### Web unit tests

Update `apps/web/tests/unit/routes/creators/manage/streaming.test.tsx`:

- Replace “shows raw key banner” with a default-masking test: after creation, `document.body.textContent` and `document.body.innerHTML` contain neither the planted raw key nor `?key=`.
- Assert the visible and copied Server value is exactly `rtmp://stream.s-nc.tv/live`.
- Copying the OBS credential while masked writes exactly `livestream?key=<rawKey>` to the clipboard but leaves both the raw key and `?key=` absent from the DOM.
- Assert the OBS-compatible publish URL constructed as `server + "/" + copiedObsStreamKey` is exactly `rtmp://stream.s-nc.tv/live/livestream?key=<rawKey>`. Keep/API-add a callback-side test proving the resulting SRS-shaped `stream = "livestream"` and `param = "?key=<rawKey>"` yield the original key through `extractStreamKey`.
- Copying the raw key while masked writes only `<rawKey>` to the clipboard and does not reveal it.
- Reveal displays `livestream?key=<rawKey>` only in the OBS stream-key field while the Server value remains unchanged; Hide removes both the raw key and `?key=` from the DOM again.
- Clipboard failure does not force reveal.
- Creating another key resets reveal state and removes the previous raw key and OBS credential from the DOM.

These tests fail if the old query-string display URL is restored, the mask conditional is bypassed, OBS is given a bare raw key, or copying forces an unintended reveal.

Extend `apps/web/tests/unit/components/simulcast-destination-manager.test.tsx` to assert:

- a nonempty supplied prefix renders after the fixed mask without a full third-party key;
- `streamKeyPrefix: ""` renders cleanly as only the fixed mask, with no `undefined` or exception;
- a placeholder row and a healthy sibling both remain rendered, and Edit, Activate/Deactivate, and Delete remain usable for the placeholder row.

#### Real-database and verification gates

Extend `apps/api/tests/integration/simulcast-destinations.test.ts` to:

- Create and patch through real routes, read the raw database column, and prove no plaintext was persisted.
- Decrypt the stored value and prove the original key round-trips.
- Prove list responses contain the correct policy-derived prefix only, including an empty prefix for a short key.
- Seed one deliberate legacy row and prove controlled reading, backfill, repeat-run idempotence, and final `--check` behavior.
- Seed an unreadable envelope beside a valid row and prove list isolation, successful non-key metadata update, replacement-key recovery, and deletion.
- Prove tampered ciphertext is never forwarded and does not block a valid sibling destination.
- Exercise bounded optimistic-conflict behavior against real rows without sleeps or unbounded retry loops.

Run `bun run test:unit`, `bun run typecheck`, and `bash scripts/check-api-integration.sh`. The integration command’s existing exit-125 `unavailable` behavior applies when PostgreSQL is not running. No production Twitch/YouTube/RTMP check blocks the dev close; the machine-provable storage, callback, OBS-credential, and DOM behavior is sufficient for A1–A3.

### Delivery shape and acceptance ownership

Two independent child stories can be carved without changing interfaces:

1. **API credential-protection story** — crypto/configuration, non-leaking prefixes, all simulcast write/read paths, safe unreadable-row recovery, SRS handling, backfill, workflows, and documentation; claims A1 and A3.
2. **Creator-key presentation story** — masked/separated OBS-compatible streaming-page UI and web tests; claims A2 and depends on no API schema change.

They may proceed in parallel, but the parent is complete only when both are merged, the production/demo key mappings and deploy notes are present, and the real-database backfill check proves that no legacy plaintext rows remain.
