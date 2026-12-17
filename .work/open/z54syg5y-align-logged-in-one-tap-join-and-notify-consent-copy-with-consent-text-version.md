---
id: "z54syg5y-align-logged-in-one-tap-join-and-notify-consent-copy-with-consent-text-version"
title: "Align logged-in one-tap join and notify consent copy with consent_text_version"
created: "2026-12-16T15:52:31Z"
updated: "2026-12-17T21:41:39Z"
workflow: "dev"
tags: ["security","review","integration"]
stage: "implementing"
domain: ["community"]
surfaces: ["ui","api"]
kind: "story"
---
Surfaced during the closing security review of the consent-log text-versioning story (`ae0fcc15` / `a2fe58d4`).

## Context & Evidence

Already-authenticated users on both consent surfaces currently submit the guest checkbox copy version even though the rendered UI shows shortened one-tap/one-click button copy without the checkbox wording:

- `apps/web/src/routes/join/$handle.tsx` (`AuthedJoinStep`, ~lines 294–308): renders `"Follow {displayName} and we'll keep you in the loop."` with no checkbox or privacy-policy link, yet submits `consentTextVersion: "join-email-contact-v1"` (which resolves in `packages/shared/src/consent.ts` to `"I agree to be contacted by email. See our privacy policy."`).
- `apps/web/src/components/live/notify-me-form.tsx` (~lines 113–127): renders only `"Notify me when {channelName} is live"`, yet submits `consentTextVersion: "notify-email-contact-v1"` (`"I agree to receive an email when this channel goes live."`).

## Follow-up notes

- Decide the UX/compliance tradeoff per `docs/ux-decisions.md`: either display the exact registry consent copy (and privacy link) on the logged-in one-tap/one-click states, or register distinct authed-surface copy versions in `CONSENT_TEXT_REGISTRY` so `consent_log.consent_text_version` matches the literal words shown.
- While touching `consent_log`, consider adding a small real-DB integration test verifying `consent_log.consent_text_version` writes and pre-existing `NULL` row compatibility.

## Intent

Display the exact `CONSENT_TEXT_REGISTRY` wording (including the privacy-policy link on `/join/$handle`) on the logged-in one-tap/one-click join and notify-me-when-live states (operator-selected Option A) so rendered UI copy literally matches the `consent_text_version` stored in `consent_log`, and add real-Postgres integration tests covering `consent_log.consent_text_version` persistence and pre-existing `NULL` row compatibility.

## Boundaries

- **In scope:** Rendering exact `CONSENT_TEXT_REGISTRY` copy + accessible `aria-describedby` linkage on logged-in `AuthedJoinStep` (`/join/$handle`) and logged-in `NotifyMeForm`, updating web unit tests to assert exact copy & privacy link presence, and adding real-Postgres integration tests for `POST /api/join/:creatorId/complete` and `POST /api/notify-when-live` `consent_log.consent_text_version` writes, 400/401 refusals, and legacy `NULL` row compatibility.
- **Out of scope:** Changing `CONSENT_TEXT_REGISTRY` copy or `PRIVACY_POLICY_VERSION` (owned by the site-wide copy pass operator task), changing anonymous OTP flows, or altering DB schema.

## Acceptance

- **A1 (Logged-in join copy alignment):** `AuthedJoinStep` in `apps/web/src/routes/join/$handle.tsx` displays the exact `CONSENT_TEXT_REGISTRY[CURRENT_JOIN_CONSENT_TEXT_VERSION]` text including a link to `/privacy`, programmatically associated with the one-tap follow button via `aria-describedby`, while keeping the flow one-tap and submitting `CURRENT_JOIN_CONSENT_TEXT_VERSION`.
- **A2 (Logged-in notify copy alignment):** Logged-in `NotifyMeForm` in `apps/web/src/components/live/notify-me-form.tsx` displays the exact `CONSENT_TEXT_REGISTRY[CURRENT_NOTIFY_CONSENT_TEXT_VERSION].text`, programmatically associated with the one-click notify button via `aria-describedby`, while keeping the flow one-click and submitting `CURRENT_NOTIFY_CONSENT_TEXT_VERSION`.
- **A3 (Web & real-Postgres verification):** Web unit tests assert the exact registry copy, `/privacy` link, and `aria-describedby` association on both logged-in states (passing `color-leaks.test.ts`). Real-Postgres API integration tests verify `consent_log.consent_text_version` persistence on both `/api/join/:creatorId/complete` and `/api/notify-when-live`, 400 rejection on unregistered `consentTextVersion`, 401 on unauthenticated calls, and compatibility with pre-existing `consent_text_version IS NULL` rows. All required NextUp checks (`tests`, `platform-lint`, `doc-links`, `integration`) pass.
