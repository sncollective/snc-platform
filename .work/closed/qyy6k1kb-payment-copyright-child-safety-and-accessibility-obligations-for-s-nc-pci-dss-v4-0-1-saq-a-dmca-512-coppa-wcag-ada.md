---
id: "qyy6k1kb-payment-copyright-child-safety-and-accessibility-obligations-for-s-nc-pci-dss-v4-0-1-saq-a-dmca-512-coppa-wcag-ada"
title: "Payment, copyright, child-safety, and accessibility obligations for S/NC (PCI-DSS v4.0.1 SAQ A, DMCA 512, COPPA, WCAG/ADA)"
created: "2026-12-26T13:43:17Z"
updated: "2026-12-26T14:25:17Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "cb7kfxkg-compliance-privacy-and-security-governance-landscape-soc-2-gdpr-colorado-cpa-pci-dss-dmca"
kind: "study"
artifacts: [".research/studies/snc-payments-copyright-and-platform-regimes.md"]
---
## Question

What concrete technical and procedural requirements apply to Signal to Noise Collective under PCI-DSS v4.0.1 SAQ A (Stripe Checkout + Founder Supporter checkout), DMCA §512 safe harbor (creator audio/video uploads and livestreams), COPPA (16 CFR Part 312), and ADA/WCAG web accessibility standards, and what low-friction steps close any launch-time exposure?

## Bounds

- Ground claims directly in PCI Security Standards Council (SAQ A Revision 1 Jan 2025, FAQ 1588) & Stripe official PCI guidance, 17 U.S.C. § 512 & U.S. Copyright Office DMCA Directory rules, FTC/eCFR 16 CFR Part 312 (COPPA), and W3C WCAG 2.1/2.2 + DOJ ADA guidance.
- Anchor to S/NC's actual flows: Stripe-hosted Checkout redirect (no cardholder data on S/NC servers, no embedded card iframe), creator-curated media uploads & HLS/RTMP live streams, public studio & fan pages, and zero behavioral ad tracking.
- Explicitly address counterevidence / nuance: PCI SAQ A Rev 1 removal of 6.4.3/11.6.1 line-items vs. the new script-attack non-susceptibility eligibility clause; DMCA §512 safe harbor limits (actual/red-flag knowledge, repeat-infringer policy, triennial renewal); COPPA general-audience vs. actual-knowledge triggers.

## Stopping Condition

- Span-cited source cards under `.research/sources/compliance-regimes-*.md` covering primary texts.
- Standalone synthesis at `.research/studies/snc-payments-copyright-and-platform-regimes.md` with `## Contradictions`, pinned via `artifacts`.
- Mechanical `citations` and `contradictions` checks pass, plus cross-family `grounding` review passes.

## Research report

Investigated in one interleaved pass on 2026-12-26 UTC: every source was fetched directly, its
spans written to a card while at hand, and the synthesis updated before moving on. Raw copies
were kept under `/tmp` for verification only.

**Search trail.** PCI SSC FAQ 1588 (HTTP 200) and the PCI Perspectives post announcing it (200);
the SAQ A v4.0.1 Revision 1 and PCI-DSS v4.0.1 PDFs on `docs-prv.pcisecuritystandards.org`
returned **403** (login-gated document library) and were not read — the r1 criterion is quoted
from the Council's own FAQ/blog instead. The document-library RSS feed confirmed the "SAQ A"
entry updated 30 Jan 2025. A 2017 PCI Perspectives post on SAQ changes was read and discarded as
stale (v3.2). Stripe's PCI guide and security guide (200). 17 U.S.C. § 512 from copyright.gov
(200). eCFR HTML pages returned an automated-access interstitial; the official eCFR versioner API
supplied 37 CFR 201.38 and 16 CFR Part 312 (current through 2026-12-22). Copyright Office DMCA
Directory FAQ (200). Federal Register API + full text for 90 FR 16918 (200; one 429 rate-limit on
the raw-text endpoint, retried via HTML). FTC COPPA FAQ (200). WCAG 2.1, WCAG 2.2 and "What's
New in WCAG 2.2" (200). DOJ Title II fact sheet and web guidance (200); the legacy
`adastatute08.htm` URL redirects to the ada.gov statute page (200). Not fetched: case law,
Colorado Anti-Discrimination Act, card-brand rules beyond Stripe's summary. Every blockquote in
every card was mechanically diffed against the fetched text; six from-memory drifts were caught
and corrected before pinning.

**Decisions taken.** (1) Treat SAQ A as the correct instrument for both Stripe flows and the r1
script criterion as inapplicable while Checkout is a redirect; assert the 6.4.3/11.6.1
"removal" only as the Council's reframing, not as a verified table edit. (2) Treat livestreams as
transient (no DVR) and uploads as § 512(c) storage; rely on stream-key revocation for live.
(3) Treat S/NC as a general-audience service and recommend blocking under-13 registration rather
than building a parental-consent flow. (4) Adopt WCAG 2.1 AA as the legal floor and 2.2 AA as the
engineering target; the Title II rule binds S/NC only if it contracts with a public entity.
(5) Pin only the synthesis in `artifacts`; the fifteen source cards are cited by span and are
validated through it.

**Open for the orchestrator / counsel.** Whether S/NC's acquirer requires SAQ A submission and
whether Stripe's "quarterly ASV scan" programme text applies to a redirect-only merchant; the
service-provider street address to register for the DMCA agent (LCA registered address vs. safety
waiver); the repeat-infringer strike count; whether any planned S/NC programme is child-directed;
and whether any government contract brings the Title II rule into play.
