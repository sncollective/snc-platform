---
id: "tf4emncp-route-follow-up-job-dispatch-through-the-registry"
title: "Route follow-up job dispatch through the registry"
created: "2026-12-01T01:06:37Z"
updated: "2026-12-01T01:06:37Z"
workflow: "dev"
surfaces: ["api"]
stage: "backlog"
parent: "npvzmzdq-an-upload-purpose-is-one-fact-not-four-tables"
kind: "feature"
domain: ["content"]
depends_on: ["nh6jbxvx-collapse-the-four-purpose-records-into-one-registry"]
---
## Brief
The post-upload job kickoff currently bridges two naming conventions by hand: purpose
keys like `"content-media"` and job queue names like `JOB_QUEUES.PROBE_CODEC`
(`"media/probe-codec"` in `apps/api/src/jobs/queue-names.ts`). Add the follow-up job (if
any) to each purpose's registry entry as a typed reference to the `JOB_QUEUES` constant,
and make upload completion dispatch from the entry — retiring the implicit convention
mapping. Queue names themselves do not change (pg-boss queue renames are operationally
noisy and out of scope).

Behavior-preserving: same jobs enqueued with same payloads for every purpose.
