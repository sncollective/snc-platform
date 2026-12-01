---
id: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
title: "Security hardening: work the scan findings that were filed and never worked"
created: "2026-12-01T07:41:29Z"
updated: "2026-12-01T07:41:29Z"
workflow: "dev"
tags: ["security"]
stage: "backlog"
kind: "epic"
domain: ["identity","streaming","content","ops"]
---
## Intent

The April 2026 security scan filed 30 findings as one batch item and none was fixed in the seven months that followed; the 0.4.0 gate added more to a known-debt list. A batch hides work: nobody picks up "30 findings". This epic replaces both lists with children small enough to pick up, and gathers the security items that were already filed individually so the whole picture is in one place.

The unauthenticated tusd hook from the same scan is already repaired and is not a child.

## Acceptance

- A1. Every child is closed, or withdrawn with a recorded reason.
- A2. No security finding is tracked only inside a list item.

## Boundaries

- Dependency advisories are handled with dependency currency, not here.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
