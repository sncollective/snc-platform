---
id: "f6g19qrd-privacy-and-data-protection-law-applicability-for-s-nc-gdpr-uk-gdpr-colorado-cpa-ccpa-cpra-can-spam-eprivacy"
title: "Privacy and data-protection law applicability for S/NC (GDPR, UK GDPR, Colorado CPA, CCPA/CPRA, CAN-SPAM, ePrivacy)"
created: "2026-12-26T13:43:06Z"
updated: "2026-12-26T14:47:42Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "cb7kfxkg-compliance-privacy-and-security-governance-landscape-soc-2-gdpr-colorado-cpa-pci-dss-dmca"
kind: "study"
artifacts: [".research/studies/snc-privacy-law-applicability.md"]
---
## Question

Which privacy and electronic-communications laws (EU/UK GDPR, ePrivacy Directive, Colorado Privacy Act, California CCPA/CPRA, U.S. CAN-SPAM Act) legally apply to Signal to Noise Collective today (minimal launch) versus at full platform scale, and what concrete obligations (consent, cookies/localStorage, DSAR export/deletion timelines, retention, transactional vs. marketing email, privacy-policy disclosures) follow from primary legal texts?

## Bounds

- Ground claims directly in statutory texts and official regulator guidance (EUR-Lex, EDPB, Colorado General Assembly / Colorado AG `coag.gov`, CPPA `cppa.ca.gov`, FTC / eCFR).
- Anchor to S/NC's actual architecture: Colorado LCA/PBC, self-hosted in US, zero third-party ad/analytics trackers, strictly-necessary session cookies + functional `localStorage`/`sessionStorage`, double-opt-in mailing list, studio inquiry form, OAuth/OTP accounts, Stripe Checkout financial records.
- Surface genuine gray areas and counterevidence (e.g., GDPR Art. 3(2) "targeting" vs. mere accessibility from the EU; Colorado CPA 100k/25k consumer thresholds vs. no-threshold minors/biometric carve-outs; CAN-SPAM physical postal address requirement).
- Technical/operational compliance analysis for engineering and counsel prep — not formal legal advice.

## Stopping Condition

- Span-cited source cards under `.research/sources/compliance-privacy-*.md` covering primary legal texts.
- Standalone synthesis at `.research/studies/snc-privacy-law-applicability.md` with `## Contradictions`, pinned via `artifacts`.
- Mechanical `citations` and `contradictions` checks pass, plus cross-family `grounding` review passes.
