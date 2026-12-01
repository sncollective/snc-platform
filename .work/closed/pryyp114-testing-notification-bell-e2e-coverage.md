---
id: "pryyp114-testing-notification-bell-e2e-coverage"
title: "Testing: notification bell e2e coverage"
created: "2026-12-01T01:08:51Z"
updated: "2026-12-01T07:38:46Z"
workflow: "dev"
stage: "withdrawn"
domain: ["community"]
---
Verify golden-path e2e coverage for the notification bell mounted in the nav bar for authenticated users: bell is visible when logged in, hidden when logged out, badge count renders correctly, and the dropdown opens and dismisses.

Relevant files: `apps/web/src/components/layout/nav-bar.tsx`, `apps/web/src/components/notification-bell.tsx`.

Forwarded from feature/release-0.2.5 (2026-04-04).
