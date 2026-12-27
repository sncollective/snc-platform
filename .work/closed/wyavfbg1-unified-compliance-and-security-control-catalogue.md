---
id: "wyavfbg1-unified-compliance-and-security-control-catalogue"
title: "Unified Compliance and Security Control Catalogue"
created: "2026-12-27T21:16:35Z"
updated: "2026-12-27T22:53:02Z"
workflow: "research"
stage: "done"
kind: "campaign"
artifacts: [".research/studies/unified-compliance-and-security-control-catalogue.md"]
---
## Intent

Produce a complete, unfiltered, stack-agnostic **Control & Requirement Catalogue** across application/infrastructure security, privacy engineering, privacy/communications law, and platform/commerce regimes — **before** deciding how each control applies to or maps onto S/NC's stack.

The prior applicability campaign (`cb7kfxkg`) answered *"what legally triggers at minimal launch vs. later?"*. This campaign deliberately removes applicability filtering so the operator can inspect the full universe of substantive controls and requirements across standards and laws, then consciously choose which controls to build early for clean upgrade paths.

## Acceptance

- A1. Three `rigor=standard` child studies produce exhaustive, verbatim-span-cited per-framework catalogues with zero "skip at minimal launch" editorializing:
  1. **Security & Assurance (`catalogue-security-controls.md`)**: complete OWASP ASVS 5.0.0 requirement appendix (all 345 requirements across 17 chapters, L1/L2/L3), complete NIST CSF 2.0 appendix (all 6 Functions, 22 Categories, 106 Subcategories), complete NIST SP 800-53 Rev. 5 family & core control appendix (all 20 families), plus official open NIST OLIR/CPRT crosswalk IDs to SOC 2 TSC, ISO/IEC 27001:2022 Annex A, and CIS Controls v8.1 (explicitly marking registration/paywall boundaries and leaving clean slots for user-supplied PDFs).
  2. **Privacy Engineering & Privacy Law (`catalogue-privacy-controls.md`)**: complete NIST Privacy Framework 1.1 Core appendix (all Functions, Categories, Subcategories) plus exhaustive substantive statutory/regulatory requirement appendices for EU GDPR, UK GDPR (+ DUAA 2025 deltas), Colorado CPA (+ 4 CCR 904-3 + SB 24-041 minors + HB 24-1130 biometrics), California CCPA/CPRA, ePrivacy Directive 2002/58/EC + UK PECR 2003, and CAN-SPAM (15 U.S.C. ch. 103 + 16 CFR Part 316) — cataloguing every substantive duty regardless of statutory threshold.
  3. **Platform & Commerce Regimes (`catalogue-platform-regimes.md`)**: exhaustive substantive requirement appendices for PCI-DSS v4.0.1 SAQ A (both redirect and embedded-iframe obligations from open PCI SSC / Stripe / PCI-to-CSF mapping sources, with explicit slot for the gated SAQ A r1 PDF), DMCA § 512 + 37 CFR § 201.38 (every safe-harbor condition, notice/counter-notice/put-back/repeat-infringer element), COPPA (16 CFR Part 312 incorporating 2025 Final Rule amendments), and W3C WCAG 2.2 (all 50 Level A & AA success criteria).
- A2. All 3 child studies pass `citations`, `contradictions`, and cold cross-family (`gemini-4-neon`) `grounding` reviews.
- A3. The campaign synthesis (`.research/studies/unified-compliance-and-security-control-catalogue.md`) synthesizes directly from primary `.research/sources/*.md#s<N>` cards (never citing child syntheses as sources) into one **Unified Control Domain Catalogue** grouped by engineering/governance domain, cross-referencing every framework/law that asks for each control, with an empty stack-mapping column ready for Phase 2 operator decisions, and passes `campaign-citations` and `nextup validate`.

## Scope & Boundaries

- Stack-agnostic and unfiltered: do NOT filter controls out because S/NC is below a revenue/user threshold or in minimal launch mode.
- Distinguish open verbatim primary texts from registration/paywall-gated standards (AICPA SOC 2 TSC PDF, ISO/IEC 27001/27002 full text, CIS v8.1 Safeguards PDF, PCI-DSS v4.0.1 SAQ A PDF). Never invent or paraphrase gated criterion text from memory; cite only official open crosswalks/summaries and mark gated slots explicitly.
- Reuse existing verified primary source cards under `.research/sources/compliance-*.md` where spans already exist, and write new source cards under `.research/sources/cat-{sec,priv,reg}-*.md` for newly fetched primary texts.
- Technical & operational reference catalogue, not legal advice.
