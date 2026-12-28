---
id: "9pt8f5eh-onboard-pci-ssc-asv-for-quarterly-external-scans-and-complete-stripe-saq-a-aoc-archival"
title: "Onboard PCI SSC ASV for quarterly external scans and complete Stripe SAQ A / AOC archival"
created: "2026-12-28T20:32:42Z"
updated: "2026-12-28T20:32:42Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Before enabling live Stripe monetization (Wave 2 Gate C), follow `docs/ops/pci-saq-a-compliance.md` to onboard a PCI SSC-listed Approved Scanning Vendor (ASV) for quarterly external scans (covering `s-nc.org` redirect pages per PCI SSC FAQ 1604), complete Stripe's annual SAQ A attestation wizard, and archive Stripe's annual Attestation of Compliance (AOC) offline with the vendor register.

## Done when

- First passing quarterly ASV scan report is archived and recurring quarterly schedule is active.
- Stripe SAQ A attestation is completed and Stripe's current annual AOC is archived and dated in `docs/ops/access-and-vendor-register.md`.
