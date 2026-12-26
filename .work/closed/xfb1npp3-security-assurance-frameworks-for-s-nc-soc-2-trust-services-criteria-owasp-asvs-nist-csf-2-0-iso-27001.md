---
id: "xfb1npp3-security-assurance-frameworks-for-s-nc-soc-2-trust-services-criteria-owasp-asvs-nist-csf-2-0-iso-27001"
title: "Security assurance frameworks for S/NC (SOC 2 Trust Services Criteria, OWASP ASVS, NIST CSF 2.0, ISO 27001)"
created: "2026-12-26T13:43:11Z"
updated: "2026-12-26T14:44:03Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "cb7kfxkg-compliance-privacy-and-security-governance-landscape-soc-2-gdpr-colorado-cpa-pci-dss-dmca"
kind: "study"
artifacts: [".research/studies/snc-security-assurance-and-soc2.md"]
---
## Question

What does SOC 2 (AICPA Trust Services Criteria, Type I vs. Type II) actually require technically and operationally, when does a small media/creator cooperative actually need formal SOC 2 or ISO 27001 attestation versus adopting a "SOC-ready" control baseline built on OWASP ASVS + NIST CSF 2.0, and which specific operational controls (logging, access reviews, change management, incident response, backups/DR, vendor inventory) yield the highest real security value for S/NC?

## Bounds

- Ground claims directly in AICPA Trust Services Criteria (2017 with 2022 Revised Points of Focus), NIST CSF 2.0, OWASP ASVS (official repository), and ISO/IEC 27001 structure — not compliance-automation SaaS vendor blogs.
- Anchor to S/NC's self-hosted Proxmox/LXC + Forgejo CI + PostgreSQL + Garage S3 + Caddy architecture and small cooperative staffing reality.
- Explicitly examine counterevidence: where SOC 2 theater diverges from technical security, actual CPA audit cost/scope triggers (B2B/enterprise procurement vs. B2C creator/fan platform), and where OWASP ASVS / CIS / NIST CSF 2.0 give stronger technical assurance per engineering hour.

## Stopping Condition

- Span-cited source cards under `.research/sources/compliance-soc-*.md` covering AICPA TSC, NIST CSF 2.0, and OWASP ASVS primary texts.
- Standalone synthesis at `.research/studies/snc-security-assurance-and-soc2.md` with `## Contradictions`, pinned via `artifacts`.
- Mechanical `citations` and `contradictions` checks pass, plus cross-family `grounding` review passes.
