---
id: "hjwwcanr-prod-verification-oauth-social-login-twitch-connect-and-non-admin-creator-access"
title: "Prod verification: OAuth social login, Twitch connect, and non-admin creator access"
created: "2026-12-01T01:06:15Z"
updated: "2026-12-01T01:06:15Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Run the production identity, social-login, creator-access, and streaming-account-connect checks with real provider credentials and accounts.

### Social login and account linking

1. **Google:** complete OAuth against a real Google Cloud project. Confirm first login creates the user and account rows; confirm a second sign-in with a matching email auto-links to the existing user through the trusted-provider path.
2. **Apple:** complete OAuth with real Apple Developer credentials. Confirm login and trusted-provider account linking.
3. **Twitch identity:** complete OAuth against a real Twitch developer app. Confirm login and account linking use only the `user:read:email` identity scope; streaming scopes remain separate under streaming-account-connect.
4. **Mastodon:** perform first login against a real instance such as `mastodon.social`. Confirm per-instance dynamic app registration creates and caches the app in `mastodon_apps`. Perform a second login and confirm cached credentials are reused. Confirm the new user receives the `username@instance` identifier.

### Non-admin creator access

- Sign in as a real non-admin team member and confirm that user reaches their creator's manage area. Development validated only the admin-bypass path, so this must be exercised with the non-admin role in production.

### Twitch streaming connection

- Complete Twitch OAuth streaming-account connect in production and confirm stream-key auto-fill. Exercise the units against the real Twitch API rather than mocks.

## Done when

- Google, Apple, Twitch, and Mastodon login/linking checks pass with the exact account and scope behavior above.
- Mastodon's second login demonstrably reuses the cached per-instance registration.
- A non-admin team member can access only the intended creator manage area without relying on an admin bypass.
- Twitch streaming connect completes and auto-fills the stream key using the real Twitch API.
- Provider credentials and account details remain secret; evidence records outcomes without copying tokens or sensitive values into the item.

## Evidence

Consolidated from `.work.legacy-staging/releases/0.3.0/release-0.3.0.md` §Deploy runbook and §Prod verification (`social-login-identity`, `access-model`, and `streaming-account-connect`).
