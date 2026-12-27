---
id: "6k6eyf9y-catalogue-privacy-engineering-and-privacy-law-requirements"
title: "Catalogue: Privacy Engineering and Privacy Law Requirements"
created: "2026-12-27T21:18:12Z"
updated: "2026-12-27T22:27:53Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "wyavfbg1-unified-compliance-and-security-control-catalogue"
kind: "study"
artifacts: [".research/studies/catalogue-privacy-controls.md"]
---
## Intent

Build an exhaustive, unfiltered, stack-agnostic **Privacy Engineering & Privacy Law Requirement Catalogue** in `.research/studies/catalogue-privacy-controls.md` backed by verbatim-span-cited source cards under `.research/sources/cat-priv-*.md` (reusing existing verified spans in `.research/sources/compliance-privacy-*.md` where already captured, and fetching all missing substantive statutory provisions).

## Acceptance

- A1. Fetch and catalogue directly from primary sources (saving raw copies under `.research/reference/input/cat-priv/`, gitignored):
  - **NIST Privacy Framework 1.1** official Core (`https://www.nist.gov/document/privacy-framework-11-core-xlsx` and `https://www.nist.gov/document/privacy-framework-11-core-pdf`) — catalogue ALL Functions (`Identify-P`, `Govern-P`, `Control-P`, `Communicate-P`, `Protect-P`, or exact v1.1 Function names as published), ALL Categories, and ALL Subcategories with exact IDs and outcome text (verify whether v1.1 is final or draft on NIST's page and state its exact publication status accurately!).
  - **EU GDPR (Regulation (EU) 2016/679)** — catalogue ALL substantive controller/processor requirements regardless of territorial trigger: Principles (Art. 5), Lawful Bases (Art. 6), Consent (Art. 7), Children's Consent (Art. 8), Special Categories (Art. 9), Transparency/Notice (Arts. 12–14), All Data Subject Rights (Arts. 15–22: access, rectification, erasure + exceptions, restriction, notification, portability, object, automated decision-making), Data Protection by Design & Default (Art. 25), EU Representative (Art. 27), Processor Contracts (Art. 28), Records of Processing (Art. 30), Security of Processing (Art. 32), Personal Data Breach Notification to Authority & Data Subjects (Arts. 33–34), DPIA (Art. 35), DPO (Arts. 37–39), International Transfers (Arts. 44–49).
  - **UK GDPR + Data (Use and Access) Act 2025** — catalogue every substantive divergence from EU GDPR (e.g., Art. 12A stop-the-clock, UK Rep, UK adequacy/transfer rules, PECR 2025/2026 exceptions).
  - **Colorado Privacy Act (C.R.S. § 6-1-1301 et seq., 4 CCR 904-3 Rules, SB 24-041 minors, HB 24-1130 biometrics)** — catalogue ALL substantive requirements regardless of consumer-count thresholds: all consumer rights (opt-out of targeted ads/sale/profiling, access, correction, deletion, portability, appeals), Universal Opt-Out Mechanism (UOOM/GPC), privacy notice elements, purpose specification & data minimization, secondary-use & sensitive-data consent + dark-pattern ban, Data Protection Assessments, processor contract terms, minors duty of care / default protections / assessments (§§ 6-1-1305.5, 1308.5, 1309.5), and biometric identifier policy/notice/retention/consent (§ 6-1-1314).
  - **California CCPA/CPRA (Cal. Civ. Code § 1798.100 et seq.)** — catalogue ALL substantive duties regardless of business threshold: Notice at Collection, Privacy Policy disclosures, Right to Know/Access, Right to Delete, Right to Correct, Right to Opt-Out of Sale/Sharing (incl. opt-out preference signal), Right to Limit Sensitive PI, Right of Non-Discrimination, Service Provider / Contractor / Third-Party contract mandates, Data Minimization & Purpose Limitation, Reasonable Security & Private Right of Action (§ 1798.150).
  - **ePrivacy Directive 2002/58/EC + UK PECR 2003 (as amended)** — catalogue ALL terminal-storage/cookie rules & exceptions plus ALL electronic marketing consent/soft-opt-in/sender-identity rules.
  - **CAN-SPAM (15 U.S.C. ch. 103 & 16 CFR Part 316)** — catalogue ALL commercial email requirements (header accuracy, non-deceptive subject, ad disclosure, physical postal address, opt-out mechanism, 10-business-day honor window, no-fee/no-login/single-page opt-out, primary-purpose test, no sale/transfer of opted-out addresses).
- A2. Zero applicability filtering: catalogue every substantive requirement neutrally without advising S/NC to skip requirements due to current size, threshold, or launch stage. (Thresholds/triggers may be listed purely as a single factual reference column, never as a filter that omits controls.)
- A3. Write verbatim source cards under `.research/sources/cat-priv-*.md` for all newly fetched texts (exact UTC `fetched: 2026-12-27T...Z`), reuse verified `#sN` spans from `.research/sources/compliance-privacy-*.md` where already verbatim-anchored, and include a thorough `## Contradictions` section analyzing genuine cross-regime tensions (e.g., opt-in vs. opt-out architectures, GDPR vs. US state rights & response clocks, EU ePrivacy vs. UK PECR cookie exceptions, Colorado biometrics media exclusion vs. broad identifier definition, NIST PF privacy-engineering framing vs. legal compliance framing).
- A4. Pin `.research/studies/catalogue-privacy-controls.md` in `artifacts`; pass `citations`, `contradictions`, and cross-family `grounding` review.
