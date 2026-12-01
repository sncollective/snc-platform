---
id: "8mrbx3dj-emissions-calculation-engine"
title: "Emissions Calculation Engine"
created: "2026-12-01T01:07:38Z"
updated: "2026-12-01T07:35:03Z"
workflow: "dev"
stage: "withdrawn"
domain: ["emissions"]
---
Implement the server-side calculation service at `apps/api/src/services/emissions-calc.ts`.

Methods to implement:

- `token-type-estimate` — per-token-type Wh factors multiplied by grid intensity
- `studio-hour-estimate` — equipment profiles times active/inactive hours
- `vinyl-lca-adjusted` — VRMA baseline plus facility-specific reductions
- `epa-freight-factor` — weight times distance times EPA factor

Emission factor constants sourced from `config.ts` env or a constants file. Unit tests required for each method with known inputs and expected outputs.
