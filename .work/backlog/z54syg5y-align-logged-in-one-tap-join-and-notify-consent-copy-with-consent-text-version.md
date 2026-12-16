---
id: "z54syg5y-align-logged-in-one-tap-join-and-notify-consent-copy-with-consent-text-version"
title: "Align logged-in one-tap join and notify consent copy with consent_text_version"
created: "2026-12-16T15:52:31Z"
updated: "2026-12-16T15:52:31Z"
workflow: "dev"
tags: ["security"]
stage: "backlog"
domain: ["community"]
---
Surfaced during the closing security review of the consent-log text-versioning story (`ae0fcc15` / `a2fe58d4`).

## Context & Evidence

Already-authenticated users on both consent surfaces currently submit the guest checkbox copy version even though the rendered UI shows shortened one-tap/one-click button copy without the checkbox wording:

- `apps/web/src/routes/join/$handle.tsx` (`AuthedJoinStep`, ~lines 294–308): renders `"Follow {displayName} and we'll keep you in the loop."` with no checkbox or privacy-policy link, yet submits `consentTextVersion: "join-email-contact-v1"` (which resolves in `packages/shared/src/consent.ts` to `"I agree to be contacted by email. See our privacy policy."`).
- `apps/web/src/components/live/notify-me-form.tsx` (~lines 113–127): renders only `"Notify me when {channelName} is live"`, yet submits `consentTextVersion: "notify-email-contact-v1"` (`"I agree to receive an email when this channel goes live."`).

## Follow-up notes

- Decide the UX/compliance tradeoff per `docs/ux-decisions.md`: either display the exact registry consent copy (and privacy link) on the logged-in one-tap/one-click states, or register distinct authed-surface copy versions in `CONSENT_TEXT_REGISTRY` so `consent_log.consent_text_version` matches the literal words shown.
- While touching `consent_log`, consider adding a small real-DB integration test verifying `consent_log.consent_text_version` writes and pre-existing `NULL` row compatibility.
