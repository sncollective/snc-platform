---
id: "j7wh9hzg-simulcast-url-guard-non-canonical-hosts-and-patch-bypass-the-allowlist"
title: "Simulcast URL guard: non-canonical hosts and PATCH bypass the allowlist"
created: "2026-12-01T07:41:31Z"
updated: "2026-12-09T06:53:31Z"
workflow: "dev"
tags: ["security","bug"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["streaming"]
surfaces: ["code","api"]
---
## Intent

The guard that stops a simulcast destination pointing at an internal address can be sidestepped two ways, which makes it a server-side request forgery surface.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `packages/shared/src/simulcast.ts:17-35,64-87`: accepts non-canonical hosts such as `rtmp://127.1` and does no DNS resolution.
- `apps/api/src/services/simulcast.ts:172-177`: the allowlist is skipped on PATCH when `platform` is omitted.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
