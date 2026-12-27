---
id: "bpf6nqqm-catalogue-payments-copyright-child-safety-and-accessibility-requirements"
title: "Catalogue: Payments, Copyright, Child Safety and Accessibility Requirements"
created: "2026-12-27T21:18:19Z"
updated: "2026-12-27T22:28:56Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "wyavfbg1-unified-compliance-and-security-control-catalogue"
kind: "study"
artifacts: [".research/studies/catalogue-platform-regimes.md"]
---
## Intent

Build an exhaustive, unfiltered, stack-agnostic **Payments, Copyright, Child Safety & Accessibility Requirement Catalogue** in `.research/studies/catalogue-platform-regimes.md` backed by verbatim-span-cited source cards under `.research/sources/cat-reg-*.md` (reusing existing verified spans in `.research/sources/compliance-regimes-*.md` where already captured, and fetching complete primary requirement lists).

## Acceptance

- A1. Fetch and catalogue directly from primary sources (saving raw copies under `.research/reference/input/cat-reg/`, gitignored):
  - **PCI-DSS v4.0.1 / SAQ A (Redirect + Embedded-Iframe Models):** fetch open PCI SSC resources (including `https://blog.pcisecuritystandards.org/mapping-pci-dss-v4.0.1-to-the-nist-cybersecurity-framework-2.0`, PCI SSC FAQ 1588, PCI Perspectives SAQ A r1 posts, and official Stripe PCI/Security guides) to catalogue ALL payment-security controls documented in open primary sources — covering both Redirect SAQ A and Embedded-Iframe SAQ A (including Req. 6.4.3 payment-page script authorization/integrity/inventory and Req. 11.6.1 tamper/header detection, TLS/HSTS, webhook signature verification, cardholder-data-environment scope boundaries, TPSP/vendor monitoring & written agreements, annual AOC/SAQ attestation) — while explicitly marking the login-gated PCI-DSS v4.0.1 SAQ A r1 PDF as an open drop-in slot without fabricating unverified line-item text.
  - **DMCA § 512 & 37 CFR § 201.38:** fetch full statutory/regulatory text and catalogue EVERY requirement and procedural workflow across § 512(a) transitory conduits, § 512(b) system caching, § 512(c) user-directed storage, § 512(d) information location tools, § 512(g) counter-notice & 10–14 business-day put-back, § 512(i) repeat-infringer termination policy + standard technical measures, and 37 CFR § 201.38 Copyright Office electronic designation & triennial renewal.
  - **COPPA (16 CFR Part 312, incorporating 2025 Final Rule amendments):** fetch full current eCFR Part 312 text and catalogue EVERY substantive requirement: § 312.4 direct & online notices, § 312.5 verifiable parental consent (all approved methods + separate opt-in for third-party disclosures/targeted ads), § 312.6 parental review/deletion/revocation rights, § 312.7 prohibition on conditioning participation on excess data, § 312.8 confidentiality/security/integrity + written Information Security Program + third-party assurances, § 312.10 written Data Retention & Deletion Policy (new 2025 requirement), § 312.11 safe harbors, plus FTC neutral age-screen mechanics.
  - **W3C WCAG 2.2 (Complete Level A & AA Catalogue):** fetch `https://www.w3.org/WAI/WCAG22/wcag.json` (and `https://www.w3.org/TR/WCAG22/` as needed) and catalogue ALL 30 Level A and ALL 20 Level AA success criteria (all 50 criteria, noting which 6 are new in WCAG 2.2 vs. 2.1 and noting obsolete 4.1.1 Parsing removal in 2.2), grouped cleanly by POUR (Perceivable, Operable, Understandable, Robust), alongside ADA Title II/III conformance framing.
- A2. Zero applicability filtering: catalogue every substantive requirement neutrally without omitting controls because S/NC currently redirects to Stripe, hasn't enabled public uploads, or doesn't target children.
- A3. Write verbatim source cards under `.research/sources/cat-reg-*.md` for all newly fetched texts (exact UTC `fetched: 2026-12-27T...Z`), reuse verified `#sN` spans from `.research/sources/compliance-regimes-*.md` where already verbatim-anchored, and include a thorough `## Contradictions` section analyzing genuine tensions/boundaries (e.g., PCI SAQ A redirect vs. embedded script rules and gated PDF boundary; DMCA § 512(a) "without modification" vs. HLS transcoding/repackaging and § 512(c) financial-benefit/control limit; COPPA actual knowledge vs. mixed-audience age-gate design; WCAG 2.1 AA federal Title II rule vs. WCAG 2.2 AA and Title III flexibility).
- A4. Pin `.research/studies/catalogue-platform-regimes.md` in `artifacts`; pass `citations`, `contradictions`, and cross-family `grounding` review.
