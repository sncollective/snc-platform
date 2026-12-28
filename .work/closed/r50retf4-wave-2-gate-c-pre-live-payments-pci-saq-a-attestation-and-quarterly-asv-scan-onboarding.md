---
id: "r50retf4-wave-2-gate-c-pre-live-payments-pci-saq-a-attestation-and-quarterly-asv-scan-onboarding"
title: "Wave 2 Gate C: Pre-live-payments PCI SAQ A attestation and quarterly ASV scan onboarding"
created: "2026-12-28T05:35:06Z"
updated: "2026-12-28T21:04:33Z"
workflow: "dev"
surfaces: ["docs"]
stage: "done"
kind: "story"
domain: ["ops","community"]
---
## Intent

Wave 2 Gate C (before enabling live Stripe monetization) from `.research/studies/unified-compliance-and-security-control-catalogue.md` (`CTL-PLT-05..08`, `CTL-VND-08`): onboard a PCI SSC-listed ASV for quarterly external scans (per PCI SSC FAQ 1604, applies to redirect pages too), complete Stripe's annual SAQ A attestation wizard, and archive Stripe's annual AOC under the vendor register.

## Acceptance

- A1. Publish `docs/ops/pci-saq-a-compliance.md` covering S/NC's Stripe Checkout / Elements PCI-DSS v4.0.1 SAQ A boundary, CSP & payment-page script inventory (Req 6.4.3 / 11.6.1 scope notes), quarterly PCI SSC FAQ 1604 ASV scan checklist (applicable to redirect pages), and annual Stripe SAQ A & AOC archival procedure.
- A2. Link `docs/ops/pci-saq-a-compliance.md` from `README.md` and `docs/ops/access-and-vendor-register.md`, verify `deploy/Caddyfile.prod.example` and web CSP notes align with Stripe redirects, and pass `doc-links`.
- A3. Track the human vendor onboarding steps (ASV enrollment, Stripe SAQ A wizard, AOC archival) in a companion `workflows.operator` task before live Stripe monetization.
