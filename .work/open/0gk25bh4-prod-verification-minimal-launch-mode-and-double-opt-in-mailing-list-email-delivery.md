---
id: "0gk25bh4-prod-verification-minimal-launch-mode-and-double-opt-in-mailing-list-email-delivery"
title: "Prod verification: minimal launch mode and double-opt-in mailing-list email delivery"
created: "2026-12-21T15:33:20Z"
updated: "2026-12-21T19:35:57Z"
workflow: "operator"
stage: "waiting"
kind: "task"
---
# Prod verification: minimal launch mode and double-opt-in mailing-list email delivery

## What

After deploying `v0.5.0` to Production (`s-nc.org`) with `PROD_LAUNCH_MODE=minimal`:

1. Verify `s-nc.org/.env` shell-sources cleanly (`set -a; source /opt/snc/.env; set +a`) before the first Prod deploy so `VITE_LAUNCH_MODE=minimal` reaches `vite build`.
2. Visit `https://s-nc.org/` (desktop + mobile) and confirm the minimal launch landing page renders with no premature `"platform cooperative"` or `"Limited Cooperative Association"` claims, `/about` and `/emissions` redirect to `/`, `/studio` redirects to `/studio/inquire`, minimal header shows only `Studio Inquiry` + `Log in`, minimal footer shows only `Privacy` + copyright/licenses, and `/studio/inquire` + `/privacy` work.
3. Submit a real email address in the `"Stay in the loop"` form on `https://s-nc.org/`, verify the confirmation email arrives via Production SMTP, click through `/mailing-list/confirm`, confirm `"Confirm subscription"` activates the row in `/admin/mailing-list`, export the active CSV and verify the signed `unsubscribeUrl` opts the test address out via `/unsubscribe`, and then delete the test row from `/admin/mailing-list`.

## Done when

- Minimal launch landing page, `/about` redirect, and `/studio/inquire` are confirmed live on `https://s-nc.org`.
- Real double-opt-in confirmation email delivery, confirmation, admin CSV export, one-click/web unsubscribe, and admin deletion are verified on Production SMTP.

## Resolution
