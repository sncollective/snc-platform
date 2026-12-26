---
id: "m39yg7sb-align-privacy-controls-with-privacy-policy-direct-follow-consent-admin-inquiry-delete-expired-record-cleanup-and-deletion-runbook"
title: "Align privacy controls with Privacy Policy: direct follow consent, admin inquiry delete, expired-record cleanup, and deletion runbook"
created: "2026-12-26T13:40:40Z"
updated: "2026-12-26T17:41:09Z"
tags: ["security"]
surfaces: ["api","ui","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["community","studio","identity"]
---
## Intent

Bring S/NC's actual data handling and privacy controls into full alignment with the promises published on `/privacy` for 0.5.0 launch:
- Direct `POST /api/creators/:creatorId/follow` omits `consent_log` recording.
- `studio_inquiries` has no admin deletion endpoint, and `studio_inquiries.newsletterOptIn` is not cleared on one-click unsubscribe.
- Expired `pending` `mailing_list_subscribers` (>48h), expired `sessions`, and expired `verifications` have no scheduled cleanup job.
- `/privacy` can clearly note session IP/UA metadata and functional browser storage, and operators need a documented data-deletion/export runbook for `admin@s-nc.org` requests until the self-serve privacy request form is built post-launch.

## Acceptance

- A1. Direct `POST /api/creators/:creatorId/follow` (`apps/api/src/routes/follow.routes.ts` / `services/follows.ts`) records a `consent_log` entry (matching the consent version/source conventions used by `/join/:handle` and `/api/notify-when-live`).
- A2. Add admin-only `DELETE /api/studio/inquiries/:id` (with `requireRole("admin")` and audit logging) so operators can fulfill studio inquiry deletion requests without raw SQL.
- A3. When a user unsubscribes via `/api/mailing-list/unsubscribe` (or `/unsubscribe`), also clear `studio_inquiries.newsletterOptIn = false` for matching normalized email addresses so studio opt-in flags stay honest and never drift from unsubscribe state; when `newsletterOptIn` is checked on `/studio/inquire`, note or trigger the double-opt-in mailing-list subscription flow cleanly without leaking subscriber existence.
- A4. Register a scheduled pg-boss maintenance job (`apps/api/src/jobs/register-workers.ts` + service helper) that periodically purges expired `pending` `mailing_list_subscribers` (>48h old), expired `sessions`, and expired `verifications`.
- A5. Update `apps/web/src/routes/privacy.tsx` to concisely clarify session IP/user-agent metadata alongside server logs and functional-only browser storage (`localStorage` theme preference, short-lived `sessionStorage` checkout draft), and add a concise operator data-deletion/export runbook section in `docs/admin.md` (covering `users`, `studio_inquiries`, `mailing_list_subscribers`, `pgboss.job`, and `founder_contributions` anonymized financial retention).
- A6. Unit tests cover direct follow `consent_log` insertion, admin `DELETE /api/studio/inquiries/:id` (auth + non-admin 403 + 404 + happy path), unsubscribe clearing `studio_inquiries.newsletterOptIn`, and expired-record cleanup logic.

## Boundaries

- Do not add new database migrations unless strictly necessary; all affected columns already exist.
- The self-serve visitor privacy request form and legally settled retention schedules remain in the existing backlog item (informed by the SOC/GDPR compliance research campaign).
