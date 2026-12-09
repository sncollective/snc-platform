---
id: "2f9mb9mq-prod-verification-smtp-relay-invites-show-otp-and-follower-notifications"
title: "Prod verification: SMTP relay, invites, show OTP, and follower notifications"
created: "2026-12-01T01:05:27Z"
updated: "2026-12-01T01:06:09Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Run the production-only email and follower verification pass after deployment. This consolidates the 0.3.0 invite/notification/SMTP checks with the 0.4.0 email-capture-at-shows check.

### Production configuration prerequisites

- Set `CORS_ORIGIN` to the web frontend origin so the `getFrontendBaseUrl` correction is exercised for invite email links and redirects.
- Set `BETTER_AUTH_URL` to the API hostname according to the existing deployment convention.
- Configure a real production SMTP relay. Mailpit is development-only and must not be used as the production relay.
- Verify the first outbound email through the real relay immediately after deployment.

### Invites and email-link routing

1. Send a `creator_owner` invite to a real inbox through production SMTP and complete the acceptance flow end to end.
2. Send a `team_member` invite to a real inbox through production SMTP and complete the acceptance flow end to end.
3. Confirm the links in both invite types use the deployed web frontend origin, not the API hostname or a development port.

### Notifications and subscriptions

1. Confirm notification email delivery through the production SMTP relay; development validation against the Mailpit harness is not sufficient.
2. Exercise the subscribe flow end to end with the subscription flag enabled in production; development had the flag off.
3. Trigger a go-live notification and confirm it reaches a real follower's inbox.

### Email capture at shows

1. As a creator, configure a join page in the production manage UI.
2. Resolve its QR code to `/join/<handle>` on the production web origin.
3. Complete the fan capture flow and confirm the OTP email is delivered by the real SMTP relay.
4. Complete OTP sign-in and confirm the fan account/capture succeeds.
5. Confirm a GDPR-provenance `consent_log` row is written for the captured consent.

## Done when

- Production uses a real SMTP relay while Mailpit remains development-only, and the first outbound relay email is observed.
- Both invite types arrive at real inboxes, contain correct production frontend links, and can be accepted end to end.
- Subscription and go-live notification flows complete with the production subscription posture, and a real follower receives the go-live email.
- The creator join-page QR resolves to the correct `/join/<handle>` production URL; real SMTP OTP capture completes and writes the expected `consent_log` row with GDPR provenance.
- Any failure is recorded with the affected flow and a follow-up fix item; none of these checks is marked passed from development-only evidence.

## Evidence

Consolidated from `.work.legacy-staging/releases/0.3.0/release-0.3.0.md` §Deploy runbook and §Prod verification (`invite-flow`, `notifications`, `mailpit harness -> prod relay`, and email-link configuration), plus `.work.legacy-staging/active/release-0.4.0.md` §Prod verification (`Email capture at shows`).
