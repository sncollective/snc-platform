---
id: "p88kn49d-documentation-missing-domain-docs-and-stale-references"
title: "Documentation: missing domain docs and stale references"
created: "2026-12-01T07:41:39Z"
updated: "2026-12-01T07:41:39Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["ops"]
---
## Intent

Domain documentation that does not exist, sections that are missing, and references that have gone stale. Filed as a batch in April, five single-line stubs, and a docs list at the 0.4.0 gate; this item is the deduplicated list.

Source: the April 2026 documentation coverage batch (`f86bqacd`), the five docs-coverage stubs merged into it, and the docs entries of the 0.4.0 known-debt list (`1jdshgnf`). Re-checked on 2026-11-30 by reading. Both list items are withdrawn with this item named as a successor and keep their full text under `.work/closed/`.

## Missing documents

- No `docs/chat.md`, `docs/design-system.md` or `docs/landing.md`.

## Missing sections

- `docs/streaming.md`: no viewer-side `/live` section.
- `docs/content.md`: no editing-flow section.
- `docs/admin.md`: no creators-table section.
- Creator lifecycle, the manage-area access model, the invite flow and the notification system are not documented as flows. The access-model docs lag the code, and the code is itself inconsistent about who sees the Manage button.

## Stale references

- `docs/streaming.md:47,62-66`; `docs/auth.md:148`.
- `README.md` environment table lacks `AUTH_RATE_LIMIT_PROFILE`, `TEST_CONTROL_PROFILE`, `TEST_CONTROL_SECRET` and `PLAYOUT_CALLBACK_SECRET`.
- `.agents/skills/platform-patterns/e2e-test-control-state-bracket.md` does not mention the secret header; `.agents/skills/liquidsoap-v2/SKILL.md:173`.
- Pattern files citing code that moved or was removed: `structural-edit-regenerate-restart.md:11-12` (`setTierEnabled`, `addCarryEdge` no longer exist); `bounded-expect-poll-probe.md:9-11`, `use-polling.md:11`, `responsive-table-dual-render.md:10-11`.

## Notes

The 2026-11-30 repository evaluation sampled 54 factual claims in the docs and found 26 stale or wrong, including `docs/feature-flags.md` (describes 11 flags; the code has 5) and five API paths in the README that do not exist. Those are not listed above and are not yet items.

## Acceptance

- A1. Each entry above is written, corrected or explicitly declined here with the reason.
- A2. The doc-link check passes.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
