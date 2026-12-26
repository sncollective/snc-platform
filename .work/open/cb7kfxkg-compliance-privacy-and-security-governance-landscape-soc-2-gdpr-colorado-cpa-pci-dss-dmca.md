---
id: "cb7kfxkg-compliance-privacy-and-security-governance-landscape-soc-2-gdpr-colorado-cpa-pci-dss-dmca"
title: "Compliance, privacy, and security governance landscape (SOC 2, GDPR, Colorado CPA, PCI-DSS, DMCA)"
created: "2026-12-26T13:40:51Z"
updated: "2026-12-26T14:54:45Z"
workflow: "research"
stage: "coordinating"
kind: "campaign"
artifacts: [".research/studies/snc-compliance-and-security-governance-roadmap.md"]
---
## Question

Which legal, privacy, payment, copyright, and security-assurance frameworks (SOC 2, GDPR/UK GDPR, Colorado CPA, CCPA/CPRA, CAN-SPAM, PCI-DSS v4.0, DMCA §512, COPPA, WCAG/ADA, ISO 27001 / OWASP ASVS) actually apply to Signal to Noise Collective — a Colorado-incorporated Limited Cooperative Association (LCA) and Public Benefit Corporation (PBC) running a self-hosted creator media platform and recording studio — and what concrete technical and operational controls should S/NC adopt at each growth stage (0.5.0 minimal launch, public creator/fan platform, and studio/patron monetization)?

## Bounds

- Grounded in primary regulatory texts, official agency guidance, and authoritative standards bodies (AICPA, EUR-Lex/EDPB, Colorado Attorney General, FTC, PCI Security Standards Council, U.S. Copyright Office, OWASP) — not vendor marketing blogs or compliance SaaS sales pages.
- Explicitly note this is technical and operational compliance research to inform engineering controls, privacy policies, and questions for legal counsel — not formal legal advice.
- Keep findings anchored to S/NC's actual architecture: self-hosted Proxmox/LXC behind Caddy, PostgreSQL + Garage S3, Stripe Checkout (no raw card storage), self-hosted SMTP/transactional relay, zero third-party ad/analytics trackers, OAuth sign-in, creator media uploads/livestreams, and studio booking inquiries.
- Record applicability thresholds (revenue, resident counts, data-sale triggers, B2B customer demands) and genuine gray areas/contradictions rather than over-claiming obligations that do not apply yet.

## Stopping Condition

- Scouting identifies bounded child `study` items (privacy law, security assurance/SOC 2, payment/copyright/platform regimes) with confirmed reachable primary sources.
- Each child study closes with span-cited `.research/sources/*.md` cards, a standalone `.research/studies/*.md` synthesis, a `## Contradictions` section, passing `citations` & `contradictions` checks, and a passing cross-family `grounding` review.
- The campaign synthesizes primary-source evidence from the children into an actionable S/NC compliance & technical-control roadmap at `.research/studies/snc-compliance-and-security-governance-roadmap.md` and passes `campaign-citations`.

## Findings

Primary sources across all three compliance pillars are reachable and authoritative:

1. **Privacy & Data-Protection Law (Study 1):**
   - EU GDPR (Regulation (EU) 2016/679) on EUR-Lex (`eur-lex.europa.eu`) + EDPB Guidelines 3/2018 on territorial scope (Art. 3) and Guidelines 05/2020 on consent.
   - Colorado Privacy Act (C.R.S. § 6-1-1301 et seq.) and Colorado Attorney General CPA Rules (4 CCR 904-3, `coag.gov/cpa`).
   - California CCPA/CPRA (Cal. Civ. Code § 1798.140 thresholds, `cppa.ca.gov`).
   - U.S. CAN-SPAM Act (15 U.S.C. §§ 7701–7713, 16 CFR Part 316, `ftc.gov`).
   - EU ePrivacy Directive (2002/58/EC Art. 5(3) strictly-necessary storage exemption).

2. **Security Assurance & Governance Frameworks (Study 2):**
   - AICPA 2017 Trust Services Criteria with Revised Points of Focus — 2022 (`aicpa-cima.com`) for SOC 2 (Security / Common Criteria, Availability, Confidentiality, Processing Integrity, Privacy) and Type I vs. Type II attestation mechanics.
   - OWASP ASVS (official repository `github.com/OWASP/ASVS`) as technical verification counterpart.
   - NIST Cybersecurity Framework (CSF) 2.0 (`nist.gov/cybersecurity-framework`) for small-org governance, risk, and incident response structure.
   - ISO/IEC 27001:2022 overview (scope/cost contrast vs. SOC 2 for a small US cooperative).

3. **Payments, Copyright, Children & Accessibility Regimes (Study 3):**
   - PCI SSC PCI-DSS v4.0.1 & SAQ A Revision 1 (Jan 2025) + FAQ 1588 (`pcisecuritystandards.org`) & Stripe PCI Compliance Guide (`docs.stripe.com/security/guide`).
   - DMCA Section 512 Designated Agent registration & triennial renewal (`copyright.gov/dmca-directory/` and 17 U.S.C. § 512).
   - COPPA (15 U.S.C. §§ 6501–6506, 16 CFR Part 312, `ecfr.gov` / `ftc.gov`).
   - WCAG 2.1 AA / ADA Title III web accessibility baseline (`w3.org/TR/WCAG21/` / `ada.gov`).

Scouting confirms all three areas merit separate bounded `study` children (`rigor=standard`) whose primary-source `.research/sources/*.md` cards will feed the campaign's final S/NC Compliance & Security Governance Roadmap synthesis.
