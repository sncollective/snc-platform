# Payments, Copyright, Child-Safety and Accessibility Requirement Catalogue: PCI-DSS v4.0.1 SAQ A, DMCA § 512 / 37 CFR § 201.38, COPPA (16 CFR Part 312), and WCAG 2.2 with ADA Title II/III Framing

## 1. Scope, Provenance and Open-vs-Gated Source Matrix

**Question.** What is the complete, stack-agnostic set of substantive requirements that four
external regimes impose on a web platform — (A) PCI-DSS v4.0.1 Self-Assessment Questionnaire A in
both its Redirect and Embedded-Iframe e-commerce models, (B) the U.S. DMCA § 512 safe harbours
with the 37 CFR § 201.38 designated-agent regulation, (C) the U.S. COPPA Rule (16 CFR Part 312)
as amended in 2025, and (D) W3C WCAG 2.2 Level A and AA with the ADA Title II/III conformance
framing — catalogued from primary sources without filtering by whether any particular platform
currently triggers them?

**Method.** This catalogue applies **zero applicability filtering**. Every substantive requirement
in each regime is listed neutrally. No control is omitted because a platform redirects to a
processor, has not enabled public uploads, or does not target children. Where a regime itself
draws a boundary (for example, between redirect and embedded-iframe merchants, or between § 512(a)
conduits and § 512(c) hosts), the boundary is catalogued as the regime's own text, not as a
platform decision.

**Evidence provenance.** Every claim is grounded in a primary text fetched directly on
2026-12-27 UTC and quoted verbatim on a source card under `.research/sources/`. New cards
(`cat-reg-*.md`) carry the exact fetch time in their frontmatter; every blockquote in them was
verified programmatically (whitespace-insensitive substring) against the downloaded raw copy
saved under `.research/reference/input/cat-reg/raw/`. Where an earlier card
(`compliance-regimes-*.md`, fetched 2026-12-26) already carried a verified span of the same text,
that span is cited rather than duplicated.

**Counts verified from the sources on 2026-12-27.**

| Regime | Unit | Count | Source of the count |
|---|---|---|---|
| WCAG 2.2 | Level A success criteria | **31** | Aggregated from every Level A entry across the criteria card's complete `#s2`–`#s57` range, not from `#s1` alone ([first criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s2), [last criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s57)) |
| WCAG 2.2 | Level AA success criteria | **24** | Aggregated from every Level AA entry across that same complete `#s2`–`#s57` range ([first criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s2), [last criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s57)) |
| WCAG 2.2 | A + AA (the AA conformance set) | **55** | Aggregated across all entries in the complete `#s2`–`#s57` range, not `#s1` alone ([first](../sources/cat-reg-w3c-wcag22-criteria.md#s2), [last](../sources/cat-reg-w3c-wcag22-criteria.md#s57)); 6 new in 2.2, 4.1.1 removed ([4.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s1)) |
| COPPA | Sections with operative requirements | §§ 312.3–312.12 | Aggregated across both COPPA cards' full operative span ranges, not `#s1` alone: earlier `#s5`–`#s9` ([first](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s5), [last](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s9)) plus new `#s10`–`#s34` ([first](../sources/cat-reg-coppa-16cfr312-full.md#s10), [last](../sources/cat-reg-coppa-16cfr312-full.md#s34)) |
| COPPA | Enumerated verifiable-consent methods | 9 ((b)(2)(i)–(ix)) | [§ 312.5(b)(2)(i)–(vii)](../sources/cat-reg-coppa-16cfr312-full.md#s19) + [§ 312.5(b)(2)(viii)–(ix)](../sources/cat-reg-coppa-16cfr312-full.md#s20) |
| COPPA | Consent exceptions | 9 ((c)(1)–(9)) | [§ 312.5(c)(1)–(3)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s7) + [§ 312.5(c)(4)–(5)](../sources/cat-reg-coppa-16cfr312-full.md#s22), [(c)(6)](../sources/cat-reg-coppa-16cfr312-full.md#s23), [(c)(7)–(9)](../sources/cat-reg-coppa-16cfr312-full.md#s24) |
| COPPA | Online-notice mandatory contents | 5 ((d)(1)–(5)) | [§ 312.4(d)(1)](../sources/cat-reg-coppa-16cfr312-full.md#s16) + [§ 312.4(d)(2)–(5)](../sources/cat-reg-coppa-16cfr312-full.md#s17) |
| DMCA | § 512 subsections with operative text | 14 ((a)–(n)) | Aggregated across the complete two-card span ranges, not either card's `#s1` alone: earlier `#s1`–`#s7` ([first](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1), [last](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)) plus new `#s1`–`#s15` ([first](../sources/cat-reg-dmca-17usc512-full.md#s1), [last](../sources/cat-reg-dmca-17usc512-full.md#s15)) |
| DMCA | Notice elements / counter-notice elements | 6 / 4 | [§ 512(c)(3)(A)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s3), [§ 512(g)(3)](../sources/cat-reg-dmca-17usc512-full.md#s6) |
| PCI | SAQ A v4 added control areas per PCI SSC (Mar 2024) | 6 | [SAQ A summary](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| PCI | Requirements PCI SSC names as *in* SAQ A v4.x | 6.3.3, 11.3.2, 11.3.2.1 | [whats-new](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4), [FAQ 1604](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s1) |
| PCI | Requirements PCI SSC says were *removed* from SAQ A r1 | 3 (6.4.3, 11.6.1, 12.3.1) | [Coffee with the Council](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5) |
| PCI | v4.x new / future-dated requirements | 64 / 51 | [Coffee with the Council](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s1) |

**Open vs. gated source matrix.** The PCI SSC document library (`docs-prv.pcisecuritystandards.org`)
returned HTTP 403 to anonymous fetches on both 2026-12-26 and 2026-12-27 for the documents marked
**GATED (HTTP 403)** below; their contents are *not* reconstructed from memory. The ASV Resource
Guide was identified in open sources but **not fetched**, so no HTTP status is claimed for it.
Other sources listed as open were read.

| Source | Status | What it supplies | What it cannot supply |
|---|---|---|---|
| W3C `wcag.json` ([card](../sources/cat-reg-w3c-wcag22-criteria.md#s1)) | **open**, HTTP 200 | All 86 live WCAG 2.2 criteria with level, version and normative text; the 4.1.1 obsolete entry | — (complete for the criteria) |
| W3C `/TR/WCAG22/` ([card](../sources/cat-reg-w3c-wcag22-conformance.md#s1)) | **open**, HTTP 200 | Conformance requirements 5.2–5.4, 5.6–5.7, conformance claims, partial conformance | — |
| 16 CFR Part 312 via eCFR versioner API ([card](../sources/cat-reg-coppa-16cfr312-full.md#s1), [earlier card](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s1)) | **open**, HTTP 200, current through 2026-12-22 | Complete Rule text incl. 2025 amendments | — |
| Federal Register 90 FR 16918 ([card](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1)) | **open** (2026-12-26) | Effective/compliance dates; summary of amendments | — |
| FTC COPPA FAQ ([card](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s1)) | **open** (2026-12-26), **pre-2025 text** | Age-screen and actual-knowledge guidance the 2025 amendments retained | Any 2025-added obligation (it does not describe them) |
| 17 U.S.C. § 512, copyright.gov ([card](../sources/cat-reg-dmca-17usc512-full.md#s1), [earlier card](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)) | **open**, HTTP 200 | Complete statutory text (a)–(n) | — |
| 37 CFR § 201.38 via eCFR API ([card](../sources/cat-reg-cfr-37-201-38-full.md#s1), [earlier card](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s1)) | **open**, HTTP 200 | Complete regulation text | — |
| Copyright Office DMCA Directory FAQ ([card](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s1)) | **open** (2026-12-26) | Fee, alternate-name practice, termination hazards | — |
| PCI SSC FAQ 1588 ([card](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s1)) | **open** (2026-12-26) | SAQ A r1 script criterion verbatim; embedded vs redirect scope; confirmation routes | The rest of the SAQ A eligibility criteria and line-item table |
| PCI Perspectives "FAQ Clarifies New SAQ A Eligibility Criteria" ([card](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s1)) | **open** (2026-12-26) | Second Council surface for the criterion and its scope | Same as above |
| PCI Perspectives "What's New with SAQs" ([card](../sources/cat-reg-pci-ssc-saq-whats-new.md#s1)) | **open**, HTTP 200, 27 Mar 2024 | Council's per-SAQ summary of control areas *added* for v4 (SAQ A: six) | Explicitly "not an all-inclusive list"; no requirement text |
| PCI Perspectives "Coffee with the Council" transcript ([card](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s1)) | **open**, HTTP 200, 26 Mar 2025 | Council's statement of SAQ A r1 changes: 6.4.3, 11.6.1, 12.3.1 removed; criterion added; SAQ A scope definition | The PDF table itself |
| PCI SSC FAQ 1604 ([card](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s1)) | **open**, HTTP 200, June 2026 | Reqs 11.3.2 and 11.3.2.1 are *in* SAQ A and reach redirect and iframe merchants | Requirement text |
| PCI Perspectives e-skimming supplement announcement ([card](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s1)) | **open**, HTTP 200, 10 Mar 2025 | Council's description of what 6.4.3/11.6.1 address (scripts, security-impacting HTTP headers, rendered page) | Requirement text; the supplement PDF |
| PCI Perspectives "Now is the Time" Q&A ([card](../sources/cat-reg-pci-ssc-future-dated-2024.md#s1)) | **open**, HTTP 200, 20 Aug 2024 | SAQ A ASV-scan cadence ("every three months", QSA-attributed); PCI SSC confirms SAQ A merchants do 11.3.2 "for the first time"; 12.5.2 | Requirement text |
| PCI Perspectives TPSP guidance announcement ([card](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s1)) | **open**, HTTP 200, 10 Nov 2026 | Council's summary of Reqs 12.8 and 12.9 (list, written agreements, due diligence, 12-month monitoring, responsibility allocation; written acknowledgement) | Requirement text; the supplement PDF |
| PCI SSC FAQs 1568, 1131, 1564 ([1568](../sources/cat-reg-pci-ssc-faq-1568-aoc.md#s1), [1131](../sources/cat-reg-pci-ssc-faq-1131-nist-mapping.md#s1), [1564](../sources/cat-reg-pci-ssc-faq-1564-tpsp-currency.md#s1)) | **open**, HTTP 200 | AOC sharing; mappings are not equivalence; TPSP 12-month assessment currency | — |
| PCI Perspectives NIST CSF 2.0 mapping interview ([card](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s1)) | **open**, HTTP 200, 23 Jul 2026 | Existence and purpose of the mapping; "not interchangeable" | **No SAQ A or requirement-level content** (see Contradiction 6) |
| Stripe PCI guide ([card](../sources/cat-reg-stripe-pci-guide.md#s1), [earlier card](../sources/compliance-regimes-stripe-pci-dss-guide.md#s1)) | **open**, HTTP 200 | Integration→SAQ mapping; validation levels; Stripe programme text | Not a PCI SSC document |
| Stripe security guide ([card](../sources/cat-reg-stripe-security-guide.md#s1), [earlier card](../sources/compliance-regimes-stripe-security-integration-guide.md#s1)) | **open**, HTTP 200 | TLS floor, webhook hygiene, CSP directives, CDE boundary from Stripe's side | Not a PCI SSC document; no HSTS |
| DOJ Title II fact sheet, DOJ web guidance, ADA Title III statute, WCAG 2.1 conformance, WCAG 2.2 "what's new" ([DOJ II](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s1), [DOJ guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s1), [ADA III](../sources/compliance-regimes-ada-statute-title-iii.md#s1), [WCAG 2.1](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s1), [what's new](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s1)) | **open** (2026-12-26) | ADA framing and 2.1-vs-2.2 relationship | The Title II rule text itself (28 CFR pt. 35) was not fetched |
| **PCI DSS v4.0.1 Standard PDF** | **GATED** (HTTP 403) | — | Exact text of 6.4.3, 11.6.1, 11.3.2, 11.3.2.1, 12.3.1, 12.5.2, 12.8, 12.9, 6.3.3, and the Req 3/8/9 paper-record requirements — **open drop-in slot A-X1** |
| **SAQ A v4.0.1 Revision 1 PDF** (Jan 2025) | **GATED** (HTTP 403) | — | Full eligibility-criteria list and the line-item table — **open drop-in slot A-X2** |
| **SAQ Instructions and Guidelines** | **GATED** | — | Appendix A (how SAQs changed), Appendix C convention text — **slot A-X3** |
| **"Payment Page Security and Preventing E-Skimming" supplement PDF** | **GATED** | — | The 6.4.3/11.6.1 implementation guidance — **slot A-X4** |
| **"Understanding PCI DSS Service Providers" supplement PDF** | **GATED** | — | TPSP decision flow, "impact security" examples, seven-step lifecycle, AOC detail — **slot A-X5** |
| **PCI DSS v4.0.1 → NIST CSF 2.0 mapping, Executive Brief, At-A-Glance** | **GATED** | — | The control-to-outcome mapping — **slot A-X6** |
| **ASV Resource Guide** (2024) | **NOT FETCHED** — identified as an open Document Library item ([FAQ 1604 s4](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s4); [Council Q&A s4](../sources/cat-reg-pci-ssc-future-dated-2024.md#s4)); no HTTP probe was recorded | — | ASV-scan application detail — **slot A-X7** |

---

## Appendix A — PCI-DSS v4.0.1 / SAQ A Control Catalogue (Redirect and Embedded-Iframe Models, with Gated PDF Slots)

Catalogue convention: each entry names the regime's own unit (requirement number where a
primary source names it; otherwise the Council's or Stripe's description), the model(s) it
reaches (**R**edirect, **E**mbedded-iframe, or **both**), and its verbatim source. "Stripe"
entries are Stripe's programme text or guidance, not PCI SSC requirements, and are labelled so.
Where the only open evidence is the Council's *description* of a requirement rather than its
text, the entry says so and points at the gated slot.

### A.0 What SAQ A is, and who decides it

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-01 | **SAQ A scope definition.** SAQ A includes only the requirements applicable to merchants whose account-data functions are *completely outsourced* to PCI DSS-compliant third parties, who retain only paper reports or receipts with account data, who are card-not-present merchants, and who do not store, process or transmit account data in electronic form on their systems or premises. | both | [Coffee with the Council s5](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5) |
| A-02 | **SAQ A r1 script-attack eligibility criterion (verbatim):** "The merchant has confirmed that their site is not susceptible to attacks from scripts that could affect the merchant's e-commerce system(s)." | E (see A-03) | [FAQ 1588 s1](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s1); second surface [blog s1](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s1) |
| A-03 | **Criterion scope — embedded.** The criterion applies only to e-commerce merchants whose page includes a TPSP's/processor's embedded payment page or form (e.g. one or more iframes). | E | [FAQ 1588 s2](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2) |
| A-04 | **Criterion scope — redirect and fully outsourced.** The criterion does *not* apply to merchants whose page redirects to a TPSP/processor (HTTP 30x, meta redirect tag, or JavaScript redirect) or who fully outsource payment (e.g. an emailed link to a TPSP site). | R | [FAQ 1588 s3](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3); second surface [blog s3](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s3) |
| A-05 | **Two routes to confirm the criterion.** (i) Use techniques such as, but not limited to, those in Requirements 6.4.3 and 11.6.1 to protect the page from scripts targeting account data — deployable by the merchant or a third party; **or** (ii) obtain confirmation from the PCI DSS-compliant TPSP/processor providing the embedded form that, implemented per its instructions, its solution includes such techniques. | E | [FAQ 1588 s4](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4); [Coffee s7](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s7) |
| A-06 | **Non-payment script vendors.** A third-party-script provider is *not* a TPSP for SAQ A purposes if its only service is providing scripts unrelated to payment processing *and* those scripts cannot impact the security of cardholder data and/or sensitive authentication data. | E | [FAQ 1588 s5](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s5) |
| A-07 | **Who sets the SAQ.** Whether an SAQ must be submitted at all, and which one, is determined by the compliance-accepting entity (typically the acquirer or the payment brands). | both | [FAQ 1588 s6](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6); [blog s4](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s4) |
| A-08 | **Merchant-only instrument.** SAQ D for Service Providers is the only SAQ for SAQ-eligible service providers; all other SAQs (including SAQ A) are for merchant use only. A processor is assessed under SAQ D-SP or a ROC, never SAQ A. | both | [What's New s5](../sources/cat-reg-pci-ssc-saq-whats-new.md#s5) |
| A-09 | **Stripe integration→SAQ mapping (Stripe text).** Checkout and Stripe.js/Elements host card-data inputs in a Stripe-domain iframe → SAQ A; Stripe.js v2 passing card data from a self-hosted form → SAQ A-EP annually; Direct API card handling → SAQ D annually. | both | [Stripe PCI guide s3](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3), [s4](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4), [s5](../sources/compliance-regimes-stripe-pci-dss-guide.md#s5) |
| A-10 | **SAQ A ineligibility (Stripe text).** Writing one's own code to handle card information makes the integrator responsible for additional requirements (6.3–6.5) and ineligible for SAQ A. | both | [Stripe PCI guide s4](../sources/cat-reg-stripe-pci-guide.md#s4) |
| A-11 | **Validation levels (Stripe text).** Level 1 = more than 6 million Visa or Mastercard, or 2.5 million Amex, transactions annually (annual QSA-led ROC or its AOC, plus quarterly ASV scans); Level 2 = 1–6 million (SAQ, AOC or ROC; SAQ A/A-EP/D signed by a QSA or PCI-Certified ISA, plus quarterly ASV scans); Level 3 = 20,000–1 million online **and fewer than 1 million total** transactions annually (quarterly ASV scans); Level 4 = fewer than 20,000 online, or up to 1 million total, annually. | both | [Stripe PCI guide (new) s5](../sources/cat-reg-stripe-pci-guide.md#s5); [Stripe PCI guide s1](../sources/compliance-regimes-stripe-pci-dss-guide.md#s1); [Level 2 footnote (a)](../sources/compliance-regimes-stripe-pci-dss-guide.md#s2) |
| A-12 | **Comply even where not validated (Stripe text, Mastercard guidance).** Level 4 merchants are required to comply with PCI DSS although validation of compliance is not required, except as required by law or regulation. | both | [Stripe PCI guide s2](../sources/compliance-regimes-stripe-pci-dss-guide.md#s2) |
| A-13 | **All card-accepting businesses comply (Stripe text).** All businesses that accept credit card payments must comply with PCI DSS regardless of volume, geography or integration method. | both | [Stripe PCI guide s2](../sources/cat-reg-stripe-pci-guide.md#s2) |
| A-14 | **PCI SSC does not enforce or rule on implementations.** Entities collaborate with acquirers/payment brands on validation and reporting. | both | [e-skimming s4](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s4); [TPSP s8](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s8) |

### A.1 Payment-page script authorisation, integrity and tamper detection (Requirements 6.4.3 and 11.6.1) — Embedded-Iframe Model

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-15 | **What 6.4.3 and 11.6.1 address (Council's description).** Ensuring payment-page scripts are properly authorized, checked for integrity, and monitored for tampering; preventing unauthorized changes to web pages; and careful management of both scripts and security-impacting HTTP headers, whether in the server environment or as rendered in the consumer's browser. | E (processor side for R) | [Coffee s3](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s3); [e-skimming s2](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s2) |
| A-16 | **Timing.** 6.4.3 and 11.6.1 were among the 51 future-dated v4.x requirements (of 64 new), "best practices" until 31 March 2025; after that date they are required and must be fully considered in any PCI DSS assessment. | both (processor for R) | [Coffee s1](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s1), [s2](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s2) |
| A-17 | **Status in SAQ A Revision 1.** SAQ A r1 *removed* 6.4.3 and 11.6.1 (and 12.3.1, the targeted risk analysis that supported 11.6.1) and *added* the A-02 eligibility criterion. The requirements were "only removed from SAQ A, and they are still in the standard." | both | [Coffee s5](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5), [s6](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s6), [s8](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s8) |
| A-18 | **March 2024 (pre-r1) summary.** PCI SSC's SAQ A summary listed "Requirements 6 and 11 – Protect merchant websites from unauthorized payment page script activity," scoped to embedded forms only. | E | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-19 | **Information supplement audience.** The "Payment Page Security and Preventing E-Skimming" guidance is intended for any entity processing card transactions through e-commerce via embedded iframes or with a web page that can impact payment security; it gives guidance for merchants *and* TPSPs. | E (and processors) | [e-skimming s3](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s3), [s1](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s1) |
| A-20 | **Supplement status.** The supplement "does not add, extend, replace, or supersede requirements in any PCI SSC standard"; v4.0.1 was current at its publication. | both | [e-skimming s5](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s5) |
| A-21 | **CSP directives for embedded Stripe products (Stripe text).** If a CSP is deployed, the listed directives for Checkout are `frame-src https://checkout.stripe.com`, `script-src https://checkout.stripe.com`, `img-src https://*.stripe.com`. | E | [Stripe security s6](../sources/compliance-regimes-stripe-security-integration-guide.md#s6) |
| A-22 | **Minimise third-party JavaScript (Stripe text, advisory).** Including JavaScript from other sites makes security dependent on theirs; Stripe recommends minimising it. | both | [Stripe security s4](../sources/compliance-regimes-stripe-security-integration-guide.md#s4) |
| A-23 | **Gated slot A-X1/A-X4 — exact requirement text.** The normative wording of 6.4.3 (script inventory, authorisation, integrity) and 11.6.1 (change and tamper detection on payment pages, including security-impacting HTTP headers), and the supplement's implementation guidance, are in gated documents and are **not** catalogued here beyond the Council's description in A-15. | — | gated |

### A.2 External vulnerability scanning by an ASV (Requirements 11.3.2 and 11.3.2.1) — Redirect AND Embedded-Iframe Models

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-24 | **ASV scans are in SAQ A.** SAQ A for PCI DSS v4.x includes requirements for external vulnerability scanning by a PCI SSC Approved Scanning Vendor for merchant e-commerce webpages, *even where payment processing is fully outsourced*; Requirements 11.3.2 and 11.3.2.1 were added to SAQ A to address the risk that a compromised merchant page compromises the payment process. | **both** | [FAQ 1604 s1](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s1) |
| A-25 | **Redirect merchants are inside.** Merchants completing SAQ A still have responsibility for its ASV-scanning requirements, including merchants whose pages redirect transactions to a TPSP (or to an intermediate redirect server) *and* those with an embedded TPSP iframe (including nested iframes). | **both** | [FAQ 1604 s2](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s2) |
| A-26 | **Who may scan.** Scans satisfying 11.3.2 must be performed by a PCI SSC-listed ASV using that vendor's ASV scan solution. | both | [FAQ 1604 s3](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s3) |
| A-27 | **Cadence and delegation (QSA-attributed).** SAQ A e-commerce merchants are expected to undertake ASV scans *at least once every three months*; where TPSPs provide and manage the e-commerce solution, the requirement must be included and the merchant must demonstrate it is being done on its behalf. | both | [Now is the Time s3](../sources/cat-reg-pci-ssc-future-dated-2024.md#s3) |
| A-28 | **PCI SSC corroboration.** The Council's Resource Guide on vulnerability scans focuses on SAQ A merchants "since they are completing PCI DSS Requirement 11.3.2 for the first time." | both | [Now is the Time s4](../sources/cat-reg-pci-ssc-future-dated-2024.md#s4) |
| A-29 | **March 2024 summary.** "Requirement 11 – External vulnerability scans performed by a PCI Approved Scanning Vendor (ASV). Applies to merchant websites that redirect payment transactions to a TPSP … or with an embedded payment page/form provided by a TPSP." | both | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-30 | **Stripe programme text.** Level 4 users must also complete quarterly network scans by an ASV; the same quarterly-scan line appears for Level 3. | both | [Stripe PCI guide s7](../sources/compliance-regimes-stripe-pci-dss-guide.md#s7); [Stripe PCI guide (new) s5](../sources/cat-reg-stripe-pci-guide.md#s5) |
| A-31 | **Gated slot A-X1; unfetched slot A-X7.** Exact text of 11.3.2 and 11.3.2.1 and the ASV Resource Guide's application detail. | — | gated / not fetched |

### A.3 Other control areas PCI SSC lists as added to SAQ A for v4, and timing rules

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-32 | **Requirement 3 — paper records.** Policies and procedures for data retention and protection of stored account data where the merchant has paper records that include account data (receipts, paper reports). | both | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-33 | **Requirement 6 — vulnerability management.** Identify and manage security vulnerabilities; supports Requirement 6.3.3 (already in SAQ A) to install applicable security patches and updates. | both | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-34 | **Requirement 8 — passwords.** Secure passwords/passphrases if passwords/passphrases are used. | both | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-35 | **Requirement 9 — paper media.** Secure media with cardholder data where the merchant has paper records that include account data. | both | [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4) |
| A-36 | **Requirement 12.3.1 — removed in r1.** The targeted risk analysis requirement that supported 11.6.1 was removed from SAQ A together with 6.4.3 and 11.6.1. | both | [Coffee s5](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5) |
| A-37 | **Requirement 12.5.2 — annual scope confirmation (v4.x; QSA-attributed, Council-affirmed).** The organisation undertakes an annual scope-confirmation exercise; PCI SSC affirms annual validation of all parts of PCI scope is now a requirement. | both | [Now is the Time s5](../sources/cat-reg-pci-ssc-future-dated-2024.md#s5), [s6](../sources/cat-reg-pci-ssc-future-dated-2024.md#s6) |
| A-38 | **Future-dating rule (historical).** Future-dated requirements could be marked "Not Applicable" and documented in Appendix C only before 31 March 2025; after that date they must be fully considered. Many additions were effective immediately. | both | [What's New s2](../sources/cat-reg-pci-ssc-saq-whats-new.md#s2) |
| A-39 | **"Not Applicable" convention.** A requirement not applicable to the environment is marked "Not Applicable" and described in Appendix C: Explanation of Requirements Noted as Not Applicable. | both | [What's New s5](../sources/cat-reg-pci-ssc-saq-whats-new.md#s5); [timing and Appendix C s2](../sources/cat-reg-pci-ssc-saq-whats-new.md#s2) |
| A-40 | **Caveat on the lists.** The Council states its per-SAQ lists are "not an all-inclusive list of new requirements" and direct the reader to the SAQ documents. | — | [What's New s3](../sources/cat-reg-pci-ssc-saq-whats-new.md#s3) |

### A.4 Cardholder-data-environment scope boundaries

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-41 | **No electronic account data on premises.** An SAQ A merchant does not store, process or transmit account data in electronic form on its systems or premises. | both | [Coffee s5](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5) |
| A-42 | **Card data never touches merchant servers (Stripe text).** Checkout/Elements collect card data in a Stripe-domain iframe. | both | [Stripe PCI guide s3](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3) |
| A-43 | **Low-risk integrations (Stripe text).** Integrations that collect and transmit payment information directly to Stripe without it passing through the merchant's servers reduce the merchant's PCI obligations. | both | [Stripe security s2](../sources/compliance-regimes-stripe-security-integration-guide.md#s2) |
| A-44 | **What the merchant may store (Stripe text).** Card type, last four digits and expiration returned by the API are non-sensitive, "isn't subject to PCI compliance," and storable; anything the API returns may be stored. | both | [Stripe security (new) s1](../sources/cat-reg-stripe-security-guide.md#s1) |
| A-45 | **Cost of crossing the boundary (Stripe text).** Handling sensitive card data directly may require meeting "more than 300 security controls" and hiring external auditors. | both | [Stripe security (new) s2](../sources/cat-reg-stripe-security-guide.md#s2) |

### A.5 Transport, webhook and page security expectations (Stripe guidance to merchants)

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-46 | **TLS floor (Stripe text).** Payment pages must use TLS 1.2 or above; sub-resources (JavaScript, CSS, images) must also be served over TLS. | both | [Stripe security s3](../sources/compliance-regimes-stripe-security-integration-guide.md#s3); [Stripe security (new) s3](../sources/cat-reg-stripe-security-guide.md#s3) |
| A-47 | **Webhook hygiene (Stripe text).** Webhook endpoints use TLS; webhook signatures are verified; Stripe IP addresses are allowlisted. | both | [Stripe security s5](../sources/compliance-regimes-stripe-security-integration-guide.md#s5) |
| A-48 | **HSTS.** No open primary source in the fetch set names HSTS. The commissioning brief's reference to HSTS is **not** grounded in any fetched text; the TLS floor in A-46 is the grounded transport requirement. | — | none fetched |

### A.6 Third-party service provider management and written agreements (Requirements 12.8 and 12.9)

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-49 | **Requirement 12.8 (Council's description).** A customer using TPSPs manages and monitors them per 12.8: maintain a list of TPSPs; have written agreements with them; perform due diligence before engagement; monitor each TPSP's PCI DSS compliance status *at least once every 12 months*; record which requirements are managed by the TPSP, by the customer, and shared. | both | [TPSP s2](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s2) |
| A-50 | **Requirement 12.9 (Council's description).** A TPSP acknowledges its responsibility to customers in writing and supports customers' requests for information; 12.8 and 12.9 are designed to work together. | both | [TPSP s2](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s2) |
| A-51 | **Evidence expectation.** Where a TPSP meets requirements for a customer or can impact the security of its environment, the TPSP is expected to provide evidence that it meets the requirements applicable to its service. | both | [TPSP s3](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s3) |
| A-52 | **"Impact security."** Applies to TPSPs whose services operate *within* customer environments (managed network, remote administration, hosting, backup). | both | [TPSP s4](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s4) |
| A-53 | **TPSP decision flow; multi-tenant and nested TPSPs.** The supplement carries a decision flow; administrative control distinguishes multi-tenant providers; responsibility flows through nested TPSPs. | both | [TPSP s5](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s5), [s6](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s6) |
| A-54 | **TPSP management lifecycle.** Seven steps: identify TPSPs, determine which services can impact security, document responsibility allocation, monitor compliance status (among others); the TPSP's AOC is the artefact. | both | [TPSP s7](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s7) |
| A-55 | **TPSP assessment currency.** An entity may rely on a TPSP to meet requirements on its behalf only where the TPSP's assessment is current — "within the last 12 months" — against a then-current version. | both | [FAQ 1564 s1](../sources/cat-reg-pci-ssc-faq-1564-tpsp-currency.md#s1) |
| A-56 | **Outsourcing does not remove consideration.** From the effective date of new requirements, all requirements applicable to an entity's assessment, *including those met by a TPSP on its behalf*, must be fully considered as part of the entity's assessment. | both | [FAQ 1564 s2](../sources/cat-reg-pci-ssc-faq-1564-tpsp-currency.md#s2) |
| A-57 | **AOC is meant to be shared.** The Attestation of Compliance is intended to be shared externally to requesting entities per payment-brand rules and the QSA Program Guide. | both | [FAQ 1568 s1](../sources/cat-reg-pci-ssc-faq-1568-aoc.md#s1) |
| A-58 | **Level 1 business ROC/AOC submission to Stripe (Stripe text).** Level 1 businesses cannot use an SAQ; they complete an annual QSA-led ROC and submit either the completed ROC or its resulting AOC to Stripe. | both | [Stripe PCI guide (new) s3](../sources/cat-reg-stripe-pci-guide.md#s3) |

### A.7 Annual attestation and validation mechanics

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-59 | **Shared responsibility (Stripe text).** Stripe is certified annually by an independent QSA as a Level 1 service provider; the merchant must pay in a PCI-compliant manner and *annually attest* to compliance. | both | [Stripe security s1](../sources/compliance-regimes-stripe-security-integration-guide.md#s1) |
| A-60 | **Annual process (Stripe text).** PCI compliance is an annual process; validating annually that required controls are in place can include forms, questionnaires, external vulnerability scanning services and third-party audits. | both | [Stripe PCI guide s8](../sources/compliance-regimes-stripe-pci-dss-guide.md#s8); [Stripe PCI guide (new) s1](../sources/cat-reg-stripe-pci-guide.md#s1) |
| A-61 | **Mechanism (Stripe text).** Level 3/4 users complete the appropriate SAQ; Stripe's PCI Dashboard wizard generates it and accepts uploaded SAQ/ROC documentation. | both | [Stripe PCI guide s6](../sources/compliance-regimes-stripe-pci-dss-guide.md#s6) |
| A-62 | **Level 2 signing and engagement (Stripe text).** SAQ A, SAQ A-EP and SAQ D documentation must be signed by a PCI Qualified Security Assessor or a PCI-Certified Internal Security Assessor; footnote (a) says Level 2 merchants completing those SAQs must engage a QSA for compliance validation. The Level 1 and Level 2 rows also require quarterly ASV scans. | both | [Stripe PCI guide (new) s5](../sources/cat-reg-stripe-pci-guide.md#s5); [Level 2 footnote (a)](../sources/compliance-regimes-stripe-pci-dss-guide.md#s2) |
| A-63 | **Gap analysis and acquirer confirmation.** The Council recommends a gap analysis against the new requirements and confirming eligibility and SAQ type with the acquirer or payment brands. | both | [What's New s6](../sources/cat-reg-pci-ssc-saq-whats-new.md#s6) |

### A.8 Framework mapping (PCI DSS v4.0.1 → NIST CSF 2.0)

| # | Requirement (neutral) | Model | Source |
|---|---|---|---|
| A-64 | **Mapping exists.** PCI SSC has published a mapping of PCI DSS v4.0.1 to NIST CSF 2.0, with an Executive Brief and At-A-Glance summary, in the Document Library. | — | [NIST blog s1](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s1), [s5](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s5); [FAQ 1131 s1](../sources/cat-reg-pci-ssc-faq-1131-nist-mapping.md#s1) |
| A-65 | **What a mapping is.** Identification of where PCI requirements and the framework's objectives address similar security outcomes. | — | [FAQ 1131 s2](../sources/cat-reg-pci-ssc-faq-1131-nist-mapping.md#s2) |
| A-66 | **What a mapping is not.** Not control-for-control equivalence; not a tool for demonstrating compliance with PCI *or* the framework; meeting one does not demonstrate meeting the other. PCI DSS and NIST CSF "are not interchangeable, and neither one is a replacement for the other." | — | [FAQ 1131 s3](../sources/cat-reg-pci-ssc-faq-1131-nist-mapping.md#s3); [NIST blog s3](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s3) |
| A-67 | **Legitimate use.** Identifying controls that support both a PCI requirement and a CSF outcome, and reporting efficiencies; consult internal security and legal counsel on applicability. | — | [NIST blog s4](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s4) |
| A-68 | **Content of the NIST-mapping blog post.** It is an interview about the mapping document and contains no SAQ A requirement or control-level text. | — | [NIST blog s1](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s1) |

### A.9 Gated or unfetched drop-in slots (not catalogued; to be filled when the documents are fetched)

| Slot | Document | What it would supply |
|---|---|---|
| A-X1 | PCI DSS v4.0.1 Standard (`docs-prv.pcisecuritystandards.org/PCI%20DSS/Standard/PCI-DSS-v4_0_1.pdf`, HTTP 403 on 2026-12-27) | Normative text of 6.4.3, 11.6.1, 11.3.2, 11.3.2.1, 12.3.1, 12.5.2, 12.8, 12.9, 6.3.3 and the paper-record requirements |
| A-X2 | SAQ A v4.0.1 Revision 1 (January 2025) | Full eligibility-criteria list; the line-item table confirming the r1 removals and the 11.3.2 presence |
| A-X3 | SAQ Instructions and Guidelines | Appendix A change summary; Appendix C text |
| A-X4 | Payment Page Security and Preventing E-Skimming supplement | 6.4.3/11.6.1 implementation guidance |
| A-X5 | Understanding PCI DSS Service Providers supplement | TPSP decision flow, impact-security examples, seven-step lifecycle, AOC detail |
| A-X6 | PCI DSS v4.0.1 → NIST CSF 2.0 mapping (+ Executive Brief, At-A-Glance) | Control-to-outcome mapping |
| A-X7 | ASV Resource Guide (2024) — identified as an open Document Library item but **not fetched**; no HTTP status claimed ([FAQ 1604 s4](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s4); [Council Q&A s4](../sources/cat-reg-pci-ssc-future-dated-2024.md#s4)) | ASV-scan application detail |

---

## Appendix B — DMCA § 512 and 37 CFR § 201.38: Complete Statutory Requirement and Workflow Catalogue

Catalogue convention: statutory unit → neutral requirement → source span. Workflow steps
(notice → takedown → counter-notice → put-back; designation → renewal) are given as sequences.

### B.1 Definitions and construction rules (§ 512(k), (l), (m), (n))

| # | Requirement (neutral) | Source |
|---|---|---|
| B-01 | **"Service provider" — § 512(a) only:** an entity offering transmission, routing or connections for digital online communications between user-specified points, of material of the user's choosing, *without modification to the content* as sent or received. | [§ 512(k)(1)(A)](../sources/cat-reg-dmca-17usc512-full.md#s12) |
| B-02 | **"Service provider" — every other subsection:** a provider of online services or network access, or the operator of facilities therefor, including the § 512(a) entity. | [§ 512(k)(1)(B)](../sources/cat-reg-dmca-17usc512-full.md#s12) |
| B-03 | **"Monetary relief":** damages, costs, attorneys' fees and any other monetary payment. | [§ 512(k)(2)](../sources/cat-reg-dmca-17usc512-full.md#s12) |
| B-04 | **Separate and distinct functions.** (a), (b), (c) and (d) describe separate functions; qualification under one is judged solely on its own criteria and does not affect qualification under another. | [§ 512(n)](../sources/cat-reg-dmca-17usc512-full.md#s15) |
| B-05 | **Other defences preserved.** Failing a § 512 limitation does not prejudice a defence that the conduct is not infringing or any other defence. | [§ 512(l)](../sources/cat-reg-dmca-17usc512-full.md#s13) |
| B-06 | **No monitoring duty.** Eligibility under (a)–(d) is not conditioned on monitoring or affirmatively seeking facts indicating infringement (except as consistent with a standard technical measure), nor on accessing/removing material where that would be unlawful. | [§ 512(m)](../sources/cat-reg-dmca-17usc512-full.md#s14) |

### B.2 § 512(a) — Transitory digital network communications (conduit)

| # | Requirement (neutral) | Source |
|---|---|---|
| B-07 | No monetary or (except under (j)) injunctive liability for transmitting, routing or providing connections for material, or intermediate/transient storage in the course of doing so, **if all five** conditions hold: (1) transmission initiated by or at the direction of a person other than the provider; (2) carried out through an automatic technical process without selection of the material by the provider; (3) the provider does not select recipients except as an automatic response to another person's request; (4) no copy is maintained ordinarily accessible to anyone other than anticipated recipients, nor accessible to anticipated recipients longer than reasonably necessary; (5) the material is transmitted **without modification of its content**. | [§ 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7) |

### B.3 § 512(b) — System caching

| # | Requirement (neutral) | Source |
|---|---|---|
| B-08 | **Scope.** No liability for intermediate and temporary storage of material on the provider's system where (A) the material is made available online by a person other than the provider; (B) it is transmitted from that person to another person at that other person's direction; and (C) storage is via an automatic technical process for the purpose of making it available to later requesters — if the (b)(2) conditions are met. | [§ 512(b)(1)](../sources/cat-reg-dmca-17usc512-full.md#s1) |
| B-09 | **(b)(2)(A) No modification.** The cached material is transmitted to subsequent users without modification to its content from the manner in which the origin transmitted it. | [§ 512(b)(2)(A)](../sources/cat-reg-dmca-17usc512-full.md#s2) |
| B-10 | **(b)(2)(B) Refresh rules.** The provider complies with the origin's rules concerning refreshing, reloading or updating when specified per a generally accepted industry-standard protocol (unless those rules are used to prevent or unreasonably impair the caching). | [§ 512(b)(2)(B)](../sources/cat-reg-dmca-17usc512-full.md#s2) |
| B-11 | **(b)(2)(C) No interference with hit-information technology.** The provider does not interfere with technology associated with the material returning to the origin the information that would have been available had users obtained it directly — provided that technology (i) does not significantly interfere with performance, (ii) is consistent with generally accepted protocols, and (iii) extracts no other information. | [§ 512(b)(2)(C)](../sources/cat-reg-dmca-17usc512-full.md#s2) |
| B-12 | **(b)(2)(D) Honour origin access conditions.** If the origin conditions access (fee, password, other information), the provider permits access to the stored material in significant part only to users who have met those conditions and in accordance with them. | [§ 512(b)(2)(D)](../sources/cat-reg-dmca-17usc512-full.md#s2) |
| B-13 | **(b)(2)(E) Expeditious removal — only after origin takedown.** If the origin made the material available without authorisation, the provider responds expeditiously to a (c)(3) notice — but only if (i) the material has previously been removed from / disabled at the originating site, or a court has so ordered, and (ii) the notifying party includes a statement confirming that. | [§ 512(b)(2)(E)](../sources/cat-reg-dmca-17usc512-full.md#s2) |

### B.4 § 512(c) — Information residing on systems or networks at direction of users (hosting)

| # | Requirement (neutral) | Source |
|---|---|---|
| B-14 | **(c)(1)(A) Knowledge.** The provider (i) lacks actual knowledge that the material or an activity using it is infringing; (ii) in the absence of such knowledge, is not aware of facts or circumstances from which infringing activity is apparent; or (iii) upon obtaining such knowledge or awareness, acts expeditiously to remove or disable access. | [§ 512(c)(1)(A)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1) |
| B-15 | **(c)(1)(B) No financial benefit.** The provider does not receive a financial benefit directly attributable to the infringing activity in a case in which it has the right and ability to control that activity. | [§ 512(c)(1)(B)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1) |
| B-16 | **(c)(1)(C) Expeditious response to notice.** Upon notification of claimed infringement as described in (c)(3), the provider responds expeditiously to remove or disable access to the material claimed to be infringing. | [§ 512(c)(1)(C)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1) |
| B-17 | **(c)(2) Designated agent — precondition.** The (c) limitations apply *only if* the provider has designated an agent to receive notifications, by making the information available through its service (including on its website in a publicly accessible location) *and* by providing it to the Copyright Office: (A) the agent's name, address, phone number and email; (B) other contact information the Register may require. The Register maintains a public directory and may charge a fee. | [§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2) |

### B.5 § 512(c)(3) — Elements of a notification of claimed infringement

| # | Requirement (neutral) | Source |
|---|---|---|
| B-18 | **Six elements of an effective notice** (a written communication to the designated agent including substantially): (i) physical or electronic signature of a person authorised to act for the owner of an exclusive right allegedly infringed; (ii) identification of the copyrighted work claimed infringed, or a representative list if multiple works at one site; (iii) identification of the material claimed infringing and information reasonably sufficient to permit the provider to locate it; (iv) information reasonably sufficient to permit the provider to contact the complaining party (address, telephone, and if available email); (v) a statement of good-faith belief that the use is not authorised by the owner, its agent or the law; (vi) a statement that the information is accurate and, under penalty of perjury, that the party is authorised to act for the owner. | [§ 512(c)(3)(A)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s3) |
| B-19 | **(B)(i) Deficient notice ≠ knowledge.** A notice that fails to comply substantially with (A) is not considered in determining actual knowledge or awareness of apparent facts. | [§ 512(c)(3)(B)(i)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s4) |
| B-20 | **(B)(ii) Substantial partial compliance.** If a notice fails (A) in full but substantially complies with (ii), (iii) and (iv), (B)(i) applies only if the provider promptly attempts to contact the notifier or takes other reasonable steps to assist in receipt of a compliant notification. | [§ 512(c)(3)(B)(ii)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s4) |

### B.6 § 512(d) — Information location tools

| # | Requirement (neutral) | Source |
|---|---|---|
| B-21 | **Scope and conditions.** No liability for referring or linking users to an online location containing infringing material or activity by using information location tools (directory, index, reference, pointer or hypertext link) if: (1) the provider lacks actual knowledge, is not aware of apparent facts, or acts expeditiously on obtaining knowledge; (2) does not receive a directly attributable financial benefit where it has the right and ability to control; and (3) responds expeditiously to a (c)(3) notice — with the (c)(3)(A)(iii) identification being of the *reference or link* and information sufficient to locate it. | [§ 512(d)](../sources/cat-reg-dmca-17usc512-full.md#s3) |

### B.7 § 512(e) — Nonprofit educational institutions (catalogued for completeness)

| # | Requirement (neutral) | Source |
|---|---|---|
| B-22 | For a public or other *nonprofit institution of higher education*, a faculty member or graduate employee performing a teaching or research function is treated as a person other than the institution for (a)/(b), and their knowledge is not attributed to the institution for (c)/(d), if (A) the activity does not involve required/recommended instructional materials for their course within 3 years; (B) the institution received no more than 2 (c)(3) notices about them within 3 years and none was actionable under (f); and (C) the institution provides informational materials on U.S. copyright law to all users. (j)(2)–(3) but not (j)(1) apply. | [§ 512(e)](../sources/cat-reg-dmca-17usc512-full.md#s4) |

### B.8 § 512(f) — Misrepresentations

| # | Requirement (neutral) | Source |
|---|---|---|
| B-23 | Any person who **knowingly materially misrepresents** (1) that material or activity is infringing, or (2) that it was removed or disabled by mistake or misidentification, is liable for damages, costs and attorneys' fees incurred by the alleged infringer, the copyright owner or licensee, or the service provider, injured by reliance on the misrepresentation in removing/disabling or in replacing/ceasing to disable. | [§ 512(f)](../sources/cat-reg-dmca-17usc512-full.md#s5) |

### B.9 § 512(g) — Takedown, counter-notice and put-back workflow

| # | Workflow step (neutral) | Source |
|---|---|---|
| B-24 | **(g)(1) No liability for good-faith takedown generally.** A provider is not liable for any claim based on its good-faith disabling or removal of material claimed infringing or apparently infringing, regardless of whether it is ultimately found infringing — subject to (g)(2). | [§ 512(g)(1)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6) |
| B-25 | **(g)(2) The shield is lost for subscriber material removed under a (c)(1)(C) notice unless all three steps occur:** (A) take reasonable steps *promptly* to notify the subscriber of the removal/disablement; (B) upon receipt of a (g)(3) counter notification, *promptly* provide the complainant a copy and inform them the material will be replaced / access restored in **10 business days**; (C) replace the material and cease disabling access **not less than 10 nor more than 14 business days** after receipt of the counter notice — unless the designated agent first receives notice from the complainant that it has filed an action seeking a court order to restrain the subscriber. | [§ 512(g)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6) |
| B-26 | **(g)(3) Four elements of a counter notification** (written communication to the designated agent including substantially): (A) the subscriber's physical or electronic signature; (B) identification of the removed material and the location at which it appeared before removal; (C) a statement under penalty of perjury that the subscriber has a good-faith belief the material was removed or disabled as a result of mistake or misidentification; (D) the subscriber's name, address and telephone number, and a statement consenting to the jurisdiction of the Federal District Court for the district in which the address is located (or, if outside the U.S., any district in which the provider may be found), and accepting service of process from the complainant or its agent. | [§ 512(g)(3)](../sources/cat-reg-dmca-17usc512-full.md#s6) |
| B-27 | **(g)(4) Compliance ≠ liability.** Compliance with (g)(2) does not subject the provider to infringement liability with respect to the material identified in the (c)(1)(C) notice. | [§ 512(g)(4)](../sources/cat-reg-dmca-17usc512-full.md#s7) |

### B.10 § 512(h) — Subpoena to identify an infringer

| # | Requirement (neutral) | Source |
|---|---|---|
| B-28 | A copyright owner or its agent may request the clerk of any U.S. district court to issue a subpoena to a service provider for identification of an alleged infringer, filing (A) a copy of a (c)(3)(A) notification, (B) a proposed subpoena, and (C) a sworn declaration that the purpose is to obtain the identity of an alleged infringer and the information will only be used to protect rights under Title 17. The subpoena orders the provider to **expeditiously disclose** information sufficient to identify the alleged infringer to the extent available to it; on receipt the provider "shall expeditiously disclose" the required information, notwithstanding any other law and regardless of whether it responds to the notification. | [§ 512(h)(1)–(6)](../sources/cat-reg-dmca-17usc512-full.md#s8) |

### B.11 § 512(i) — Conditions for eligibility (every limitation)

| # | Requirement (neutral) | Source |
|---|---|---|
| B-29 | **(i)(1)(A) Repeat-infringer policy.** The provider has adopted and reasonably implemented, *and informs subscribers and account holders of*, a policy providing for termination in appropriate circumstances of subscribers and account holders who are repeat infringers. | [§ 512(i)(1)(A)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s5) |
| B-30 | **(i)(1)(B) Standard technical measures.** The provider accommodates and does not interfere with standard technical measures. | [§ 512(i)(1)(B)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s5) |
| B-31 | **(i)(2) Definition of "standard technical measures":** technical measures used by copyright owners to identify or protect copyrighted works that (A) were developed pursuant to a broad consensus of copyright owners and service providers in an open, fair, voluntary, multi-industry standards process; (B) are available to any person on reasonable and nondiscriminatory terms; and (C) do not impose substantial costs on service providers or substantial burdens on their systems or networks. | [§ 512(i)(2)](../sources/cat-reg-dmca-17usc512-full.md#s9) |

### B.12 § 512(j) — Injunctions (what "except as provided in subsection (j)" means)

| # | Requirement (neutral) | Source |
|---|---|---|
| B-32 | **(j)(1)(A) Non-conduit providers.** Injunctive relief only in one or more of: (i) an order restraining access to infringing material/activity at a particular online site on the provider's system; (ii) an order restraining access to an identified infringing subscriber/account holder by terminating the specified accounts; (iii) other relief necessary to prevent or restrain infringement of specified material at a particular online location, if the least burdensome among comparably effective forms. | [§ 512(j)(1)(A)](../sources/cat-reg-dmca-17usc512-full.md#s10) |
| B-33 | **(j)(1)(B) § 512(a) conduits.** Only: (i) an order terminating the accounts of an identified infringing subscriber/account holder; and/or (ii) an order to take reasonable specified steps to block access to a specific, identified online location outside the United States. | [§ 512(j)(1)(B)](../sources/cat-reg-dmca-17usc512-full.md#s10) |
| B-34 | **(j)(2) Considerations.** The court shall consider (A) whether the injunction would significantly burden the provider or its system/network; (B) the magnitude of harm to the owner in the digital network environment absent steps; (C) technical feasibility and effectiveness without interference with non-infringing access elsewhere; (D) whether less burdensome, comparably effective means are available. | [§ 512(j)(2)](../sources/cat-reg-dmca-17usc512-full.md#s11) |
| B-35 | **(j)(3) Notice.** Injunctive relief under (j) only after notice to the provider and an opportunity to appear, except for evidence-preservation orders or orders with no material adverse effect on the operation of the communications network. | [§ 512(j)(3)](../sources/cat-reg-dmca-17usc512-full.md#s11) |

### B.13 37 CFR § 201.38 — Designation of agent: complete workflow

| # | Step / requirement (neutral) | Source |
|---|---|---|
| B-36 | **(a) Three standing duties** for any service provider seeking to comply with § 512(c)(2): (1) designate an agent by making the (b) information available through its service (including its public website) *and* providing it to the Copyright Office; (2) maintain the currency and accuracy of that information both on its website and with the Office by timely updating; (3) comply with the electronic registration requirements in (c). | [37 CFR 201.38(a)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s1) |
| B-37 | **(b)(1)(i) Provider identity.** Full legal name and physical street address; related or affiliated service providers that are separate legal entities are separate service providers, each needing its own designation. | [201.38(b)(1)(i)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s2) |
| B-38 | **(b)(1)(ii) Street address; P.O. box only by waiver.** A post office box may not be substituted except in exceptional circumstances (demonstrable threat to personal safety/security) and only upon the Register's determination on written request. Waiver procedure: written request by email to `poboxwaiver@copyright.gov` or signed letter to the Office of the General Counsel, containing the provider's name, the desired P.O. box, a detailed statement of the specific threat(s), and a contact email; no fee; on approval the provider may display the P.O. box and receives registration instructions. | [201.38(b)(1)(ii)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s2); [waiver procedure](../sources/cat-reg-cfr-37-201-38-full.md#s1); [Copyright Office FAQ s4](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s4) |
| B-39 | **(b)(2) Alternate names.** All names the public would likely use to search for the agent in the directory, including all DBAs, website names and addresses (URLs), software application names and other commonly used names; separate legal entities are not alternate names. Copyright Office practice: the top-level domain suffices; subdomains need not be listed. | [201.38(b)(2)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s3); [FAQ s5](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s5) |
| B-40 | **(b)(3) Agent identity.** Name of the agent and, if applicable, its organisation; the agent may be an individual, a position/title, a department (in-house or third-party), or a third-party entity generally; only a single agent per service provider. | [201.38(b)(3)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s3) |
| B-41 | **(b)(4) Agent contact.** Physical mail address (street address *or* P.O. box), telephone number and email address of the agent. | [201.38(b)(4)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s3) |
| B-42 | **(c) Electronic registration only.** Registration requires an account in the Copyright Office's online system; paper or other-form submissions are not accepted. | [201.38(c)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s4) |
| B-43 | **(c)(1) Registration information.** All required online fields must be completed for the designation to be registered. Additionally, for administrative purposes only (not displayed in the public directory, need not be on the provider's website): (i) first name, last name, telephone and email of a provider representative serving as primary point of contact; (ii) a telephone number and email address for the provider for Office communications. | [201.38(c)(1)](../sources/cat-reg-cfr-37-201-38-full.md#s2) |
| B-44 | **(c)(2) Attestation (each designation, amendment and resubmission).** The person designating/amending/resubmitting must attest that (i) the information is true, accurate and complete to the best of their knowledge, and (ii) they have authority to act on behalf of the service provider. | [201.38(c)(2)](../sources/cat-reg-cfr-37-201-38-full.md#s3) |
| B-45 | **(c)(3) Amendment.** Providers must keep designations current by timely updating; a designation may be amended at any time to correct or update information. | [201.38(c)(3)](../sources/cat-reg-cfr-37-201-38-full.md#s4) |
| B-46 | **(c)(4) Periodic renewal — triennial.** A designation expires and becomes invalid three years after registration unless renewed by amending *or* resubmitting without amendment; either starts a new three-year period. | [201.38(c)(4)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5); [FAQ s6](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s6) |
| B-47 | **(d) Fee.** Set by the general fee schedule in 37 CFR 201.3; the Copyright Office states the current fee is $6 per designation, amendment or resubmission (renewal costs the same $6; no separate fee for alternate names). | [201.38(d)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s7); [FAQ s2](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s2) |
| B-48 | **(e) Transitional.** From 1 Dec 2016 designation must be electronic; legacy paper designations had to be re-filed electronically by 31 Dec 2017 and otherwise expired; during the transition either directory satisfied the obligation. No paper designation has been valid since 1 January 2018. | [201.38(e)(1)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s6); [201.38(e)(2)–(3)](../sources/cat-reg-cfr-37-201-38-full.md#s5) |
| B-49 | **Operational hazard — account termination.** Terminating a designation cancels it; terminating the registration account also terminates every designation managed through it, leaving the provider without an active designation unless new designations are made. | [FAQ s7](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s7) |
| B-50 | **Website copy is a statutory requirement.** The same information (legal name, street address, alternate names, agent name/organisation/address/phone/email) must be both on the provider's public website and filed with the Office. | [FAQ s3](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s3); [§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2) |

---

## Appendix C — COPPA (16 CFR Part 312, Incorporating the 2025 Final Rule Amendments): Complete Requirement Catalogue

Catalogue convention: Rule unit → neutral requirement → source span. The eCFR text retrieved is
current through 2026-12-22 and already incorporates the 2025 amendments (90 FR 16977). The
amended Rule's compliance date (22 April 2026) has passed, so the 2025 obligations are fully in
force ([Federal Register s1](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1)).

### C.1 Scope and definitions (§§ 312.1–312.2)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-01 | **Scope.** The Rule implements COPPA (15 U.S.C. 6501 et seq.), prohibiting unfair or deceptive acts or practices in connection with collection, use and/or disclosure of personal information from and about children on the internet. | [§ 312.1](../sources/cat-reg-coppa-16cfr312-full.md#s1) |
| C-02 | **"Child":** an individual under 13. | [§ 312.2 "Child"](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s1) |
| C-03 | **"Collects or collection"** includes (1) requesting, prompting or encouraging a child to submit personal information online; (2) enabling a child to make personal information publicly available in identifiable form (not "collection" if the operator takes reasonable measures to delete all or virtually all personal information from postings before they are made public and from its records); (3) passive tracking of a child online. | [§ 312.2 "Collects"](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s1) |
| C-04 | **"Personal information"** (11 categories): first and last name; home or other physical address; online contact information; a screen/user name functioning as online contact information; telephone number; government-issued identifier; persistent identifier recognisable over time and across sites (cookie customer number, IP address, device serial/unique identifier); a photograph, video or audio file containing the child's image or voice; geolocation sufficient to identify street name and city/town; biometric identifier usable for automated or semi-automated recognition; and information concerning the child or parents combined with an identifier. | [§ 312.2 "Personal information"](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s2) |
| C-05 | **"Support for the internal operations"** — activities necessary to maintain/analyse functioning, perform network communications, authenticate or personalise, serve contextual advertising or cap ad frequency, protect security/integrity, ensure legal compliance, or fulfil a § 312.5(c)(3)–(4) request; with the proviso that such information cannot otherwise be used or disclosed to contact a specific individual (including via behavioural advertising), amass a profile, or for any other purpose. | [§ 312.2 "Support"](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s3) |
| C-06 | **"Website or online service directed to children":** a commercial website or service, or portion thereof, targeted to children. (1) The FTC considers subject matter, visual content, animated characters or child-oriented activities/incentives, **music or other audio content**, age of models, child celebrities, language and other characteristics, child-directed advertising, competent and reliable empirical evidence on audience composition, and evidence of intended audience (marketing plans, representations, reviews, ages on similar sites). (2) A service is deemed child-directed when it has actual knowledge that it is collecting personal information directly from users of another child-directed service. (3) A mixed-audience service is not deemed child-directed with regard to any visitor not identified as under 13. (4) A service is not child-directed solely because it refers or links to a child-directed service via information location tools. | [§ 312.2 "Directed to children"](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s4) |
| C-07 | **"Mixed audience website or online service" (2025-added definition).** A service child-directed under paragraph (1) but not targeting children as its primary audience, that does not collect personal information from any visitor (other than for the limited § 312.5(c) purposes) before collecting age information or using another means reasonably calculated to determine whether the visitor is a child; any age collection or determination must be **neutral** — no default age, no encouragement to falsify. | [§ 312.2 "Mixed audience"](../sources/cat-reg-coppa-16cfr312-full.md#s4) |
| C-08 | **"Delete":** to remove personal information such that it is not maintained in retrievable form and cannot be retrieved in the normal course of business. | [§ 312.2 "Delete"](../sources/cat-reg-coppa-16cfr312-full.md#s2) |
| C-09 | **"Disclose or disclosure":** (1) release of personal information collected from a child in identifiable form for any purpose (except to a person providing internal-operations support); and (2) making a child's personal information publicly available in identifiable form by any means, including public posting, personal home page or screen, pen pal service, email service, message board or chat room. | [§ 312.2 "Disclose"](../sources/cat-reg-coppa-16cfr312-full.md#s3) |
| C-10 | **"Obtaining verifiable consent":** making any reasonable effort (taking into consideration available technology) to ensure that before personal information is collected from a child, a parent (1) receives notice of the operator's collection, use and disclosure practices and (2) authorises any collection, use and/or disclosure. | [§ 312.2 "Obtaining verifiable consent"](../sources/cat-reg-coppa-16cfr312-full.md#s5) |
| C-11 | **"Online contact information" (2025-amended):** an email address or other substantially similar identifier permitting direct online contact, including an instant-messaging identifier, a VoIP identifier, a video-chat identifier, or **a mobile telephone number, provided the operator uses it only to send text messages to a parent in connection with obtaining parental consent**. | [§ 312.2 "Online contact information"](../sources/cat-reg-coppa-16cfr312-full.md#s6) |
| C-12 | **"Operator":** any person who operates a website or online service and collects or maintains personal information from or about its users, or on whose behalf it is collected or maintained, or who offers products or services for sale through it, where it is operated **for commercial purposes** involving interstate or foreign commerce; **excluding any nonprofit entity that would otherwise be exempt from coverage under Section 5 of the FTC Act**. Information is collected "on behalf of" an operator when collected by its agent or service provider, or when the operator benefits by allowing another person to collect directly from its users. | [§ 312.2 "Operator"](../sources/cat-reg-coppa-16cfr312-full.md#s7) |
| C-13 | **"Release of personal information":** the sharing, selling, renting or transfer of personal information to any third party. | [§ 312.2 "Release"](../sources/cat-reg-coppa-16cfr312-full.md#s8) |
| C-14 | **"Third party":** any person who is not (1) an operator with respect to the collection/maintenance, or (2) a person providing internal-operations support who does not use or disclose the information for any other purpose. | [§ 312.2 "Third party"](../sources/cat-reg-coppa-16cfr312-full.md#s9) |

### C.2 Prohibition and headline obligations (§ 312.3); enforcement (§ 312.9)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-15 | **Unlawful conduct.** It is unlawful for an operator of a child-directed service, **or any operator with actual knowledge** that it is collecting or maintaining personal information from a child, to collect personal information from a child in violation of the Rule. Generally, an operator must: (a) post notice of what it collects, how it uses it and its disclosure practices (§ 312.4(b)); (b) obtain verifiable parental consent before any collection, use or disclosure (§ 312.5); (c) provide a reasonable means for a parent to review the information and refuse further use or maintenance (§ 312.6); (d) not condition participation in a game, prize or other activity on disclosing more information than reasonably necessary (§ 312.7); (e) establish and maintain reasonable procedures to protect confidentiality, security and integrity (§ 312.8). | [§ 312.3](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s5) |
| C-16 | **Enforcement.** A Rule violation is treated as a violation of a rule defining an unfair or deceptive act or practice under FTC Act § 18(a)(1)(B). | [§ 312.9](../sources/cat-reg-coppa-16cfr312-full.md#s29) |

### C.3 Notice (§ 312.4)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-17 | **(a) General principles.** The operator must provide notice and obtain verifiable parental consent *prior to* collecting, using or disclosing personal information from children; the notice must be clearly and understandably written, complete, and contain no unrelated, confusing or contradictory materials. | [§ 312.4(a)](../sources/cat-reg-coppa-16cfr312-full.md#s10) |
| C-18 | **(b) Direct notice to the parent.** Reasonable efforts (taking into account available technology) to ensure a parent receives direct notice of the operator's practices, **including notice of any material change** in practices to which the parent previously consented. | [§ 312.4(b)](../sources/cat-reg-coppa-16cfr312-full.md#s11) |
| C-19 | **(c)(1) Consent-seeking direct notice — seven contents:** (i) if applicable, that the operator collected the parent's or child's online contact information from the child, and the child's or parent's name, to obtain consent; (ii) that consent is required and nothing will be collected, used or disclosed without it; (iii) the items to be collected, intended uses, and potential disclosure opportunities; (iv) where third parties receive information, their identities or specific categories (including the public) and purposes, **and that the parent can consent to collection/use without consenting to third-party disclosure except where integral**; (v) a hyperlink to the online notice; (vi) the means of giving verifiable consent; (vii) that if consent is not given within a reasonable time, the operator will delete the contact information and name. | [§ 312.4(c)(1)](../sources/cat-reg-coppa-16cfr312-full.md#s12) |
| C-20 | **(c)(2) Voluntary notice of a child's activities (no collection beyond the parent's contact info) — four contents:** (i) that the parent's contact information was collected from the child to provide and update notice of participation; (ii) it will not be used or disclosed for any other purpose; (iii) the parent may refuse participation and require deletion, and how; (iv) a hyperlink to the online notice. | [§ 312.4(c)(2)](../sources/cat-reg-coppa-16cfr312-full.md#s13) |
| C-21 | **(c)(3) Notice of intent to communicate with the child multiple times — six contents:** (i) the child's contact information was collected for multiple communications; (ii) the parent's was collected to notify them of the registration; (iii) the child's information will not be otherwise used, disclosed or combined; (iv) the parent may refuse further contact and require deletion, and how; (v) if the parent does not respond, the operator may use the information for the stated purpose; (vi) a hyperlink to the online notice. | [§ 312.4(c)(3)](../sources/cat-reg-coppa-16cfr312-full.md#s14) |
| C-22 | **(c)(4) Safety notice — five contents:** (i) the child's and parent's name and contact information were collected to protect the child's safety; (ii) no unrelated use or disclosure; (iii) the parent may refuse and require deletion, and how; (iv) if the parent does not respond, the operator may use the information for the stated purpose; (v) a hyperlink to the online notice. | [§ 312.4(c)(4)](../sources/cat-reg-coppa-16cfr312-full.md#s15) |
| C-23 | **(d) Online notice — placement and operator identity.** In addition to direct notice, post a prominent, clearly labelled link to the online notice on the home or landing page *and at each area where personal information is collected from children*, in close proximity to the requests; a general-audience service with a separate children's area must post the link on that area's home/landing page. (d)(1) The notice states the name, address, telephone number and email of all operators collecting or maintaining children's information (one contact operator may be listed for inquiries provided all operators are named). | [§ 312.4(d), (d)(1)](../sources/cat-reg-coppa-16cfr312-full.md#s16) |
| C-24 | **(d)(2)–(5) Online notice — remaining contents:** (2) a description of what is collected (including whether the child can make information public), how it is used, disclosure practices including third-party identities/categories and purposes, **and the operator's data-retention policy as required under § 312.10**; (3) if applicable, the specific internal operations for which a persistent identifier is collected under § 312.5(c)(7) and the means used to prevent its use to contact, profile or otherwise target; (4) where audio files with a child's voice are collected under § 312.5(c)(9), how they are used and that they are deleted immediately after responding; (5) if applicable, that the parent can review or have deleted the child's information and refuse further collection/use, with the procedures. | [§ 312.4(d)(2)–(5)](../sources/cat-reg-coppa-16cfr312-full.md#s17) |

### C.4 Verifiable parental consent (§ 312.5)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-25 | **(a)(1) Before any collection.** Verifiable parental consent is required before any collection, use or disclosure of personal information from children, **including consent to any material change** in practices previously consented to. | [§ 312.5(a)(1)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6) |
| C-26 | **(a)(2) Separate consent for third-party disclosure (2025).** The operator must give the parent the option to consent to collection and use *without* consenting to disclosure to third parties, unless the disclosure is integral to the service; separate verifiable parental consent must be obtained for such disclosure. | [§ 312.5(a)(2)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6) |
| C-27 | **(b)(1) Method standard.** The operator makes reasonable efforts, taking into account available technology; any method must be reasonably calculated, in light of available technology, to ensure the person consenting is the child's parent. | [§ 312.5(b)(1)](../sources/cat-reg-coppa-16cfr312-full.md#s18) |
| C-28 | **(b)(2)(i)–(vii) Enumerated methods:** (i) signed consent form returned by postal mail, fax or electronic scan; (ii) a credit/debit card or other online payment system used in connection with a transaction that notifies the primary account holder of each discrete transaction; (iii) a toll-free call staffed by trained personnel; (iv) video-conference with trained personnel; (v) government-issued ID checked against databases, with the ID deleted promptly after verification; (vi) knowledge-based authentication with dynamic multiple-choice questions of low guess probability and sufficient difficulty that a child aged 12 or younger in the household could not reasonably ascertain the answers; (vii) government-issued photo ID verified authentic and compared to a phone/webcam facial image using facial recognition, confirmed by trained personnel, with ID and images promptly deleted after the match. | [§ 312.5(b)(2)(i)–(vii)](../sources/cat-reg-coppa-16cfr312-full.md#s19) |
| C-29 | **(b)(2)(viii)–(ix) "Email plus" and "text plus" (2025-added text method) — non-disclosing operators only.** An operator that does not "disclose" children's personal information may use email, or a text message, coupled with additional steps (a confirmatory message following consent, or a postal address or telephone number confirmed by letter or call); the operator must give notice that the parent can revoke consent given in response. | [§ 312.5(b)(2)(viii)–(ix)](../sources/cat-reg-coppa-16cfr312-full.md#s20) |
| C-30 | **(b)(3) Safe-harbor approval of new methods.** An FTC-approved safe harbor program may approve a non-enumerated method for its members where it meets (b)(1). | [§ 312.5(b)(3)](../sources/cat-reg-coppa-16cfr312-full.md#s21) |
| C-31 | **(c)(1)–(3) Exceptions to prior consent:** (1) collecting the parent's or child's name or online contact information solely to provide notice and obtain consent (delete if consent not obtained within a reasonable time); (2) collecting a parent's online contact information solely for voluntary notice of a child's participation in a service that does not otherwise collect, use or disclose children's information (no other use; reasonable efforts to deliver the § 312.4(c)(2) notice); (3) collecting a child's online contact information solely to respond once to a specific request (no re-contact, no other use, no disclosure, prompt deletion). | [§ 312.5(c)(1)–(3)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s7) |
| C-32 | **(c)(4)–(5):** (4) collecting a child's and a parent's online contact information to respond more than once to the child's specific request (no other use, disclosure or combination; reasonable efforts to deliver the § 312.4(c)(3) notice — an undeliverable notice is not reasonable effort); (5) collecting a child's and a parent's name and contact information to protect the child's safety (no unrelated use or disclosure; reasonable efforts to give the § 312.4(c)(4) notice). | [§ 312.5(c)(4)–(5)](../sources/cat-reg-coppa-16cfr312-full.md#s22) |
| C-33 | **(c)(6):** collecting a child's name and online contact information to (i) protect security/integrity, (ii) take precautions against liability, (iii) respond to judicial process, or (iv) provide information to law enforcement or for a public-safety investigation — no other use. | [§ 312.5(c)(6)](../sources/cat-reg-coppa-16cfr312-full.md#s23) |
| C-34 | **(c)(7)–(9):** (7) collecting a persistent identifier and no other personal information solely for internal operations (with the § 312.4(d)(3) online notice); (8) an operator covered by the "actual knowledge via another child-directed service" rule collecting only a persistent identifier from a user who affirmatively interacts and whose prior registration indicates they are not a child (no § 312.4 notice duty); (9) collecting an audio file containing a child's voice and no other information to respond to the child's specific request, with no other use, no disclosure and immediate deletion (no direct-notice duty; § 312.4(d) online notice required). | [§ 312.5(c)(7)–(9)](../sources/cat-reg-coppa-16cfr312-full.md#s24) |

### C.5 Parental rights (§ 312.6); no conditioning (§ 312.7)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-35 | **(a) Parental review, refusal and deletion.** On a parent's request the operator must provide (1) a description of the categories of personal information collected from children; (2) the opportunity **at any time** to refuse further use or future online collection and to direct deletion; (3) a means of reviewing the information, which must (i) ensure the requestor is the parent, taking into account available technology, and (ii) not be unduly burdensome. | [§ 312.6(a)](../sources/cat-reg-coppa-16cfr312-full.md#s25) |
| C-36 | **(b) Good-faith disclosure shield; (c) termination of service.** No liability under Federal or State law for a disclosure made in good faith following reasonable procedures; subject to § 312.7, the operator may terminate service to a child whose parent has refused further use/collection or directed deletion. | [§ 312.6(b)–(c)](../sources/cat-reg-coppa-16cfr312-full.md#s26) |
| C-37 | **No conditioning on excess data.** An operator may not condition a child's participation in a game, prize or other activity on the child's disclosing more personal information than is reasonably necessary to participate. | [§ 312.7](../sources/cat-reg-coppa-16cfr312-full.md#s27) |

### C.6 Confidentiality, security and integrity (§ 312.8)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-38 | **(a) General duty.** Establish and maintain reasonable procedures to protect the confidentiality, security and integrity of personal information collected from children. | [§ 312.8(a)](../sources/cat-reg-coppa-16cfr312-full.md#s28) |
| C-39 | **(b) Written information security program (2025) — five minimum elements:** (1) designate one or more employees to coordinate the program; (2) identify and, at least annually, perform additional assessments of internal and external risks and the sufficiency of safeguards; (3) design, implement and maintain safeguards based on the volume and sensitivity of the information at risk and the likelihood of compromise; (4) regularly test and monitor safeguard effectiveness; (5) at least annually, evaluate and modify the program for identified risks, test results, new methods and other material circumstances. | [§ 312.8(b)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s8) |
| C-40 | **(c) Third-party assurances (2025).** Before allowing other operators, service providers or third parties to collect or maintain children's information on the operator's behalf, or before releasing it to them, take reasonable steps to determine they are capable of maintaining its confidentiality, security and integrity, and **obtain written assurances** that they will employ reasonable measures to do so. | [§ 312.8(c)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s8) |

### C.7 Data retention and deletion (§ 312.10, 2025)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-41 | Retain children's personal information only as long as reasonably necessary for the purpose collected; delete it when no longer necessary, using reasonable measures to protect against unauthorised access in connection with deletion; **no indefinite retention**; at a minimum, establish, implement and maintain a **written data retention policy** stating the purposes of collection, the business need for retention and a deletion timeframe; provide that policy in the § 312.4(d) online notice. | [§ 312.10](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s9) |

### C.8 Safe harbor programs (§ 312.11) and voluntary approvals (§ 312.12)

| # | Requirement (neutral) | Source |
|---|---|---|
| C-42 | **(b) Approval criteria for programs:** (1) program requirements ensuring subject operators provide substantially the same or greater protections as §§ 312.2–312.8 and 312.10; (2) an effective, mandatory independent assessment mechanism including a comprehensive review **not less than annually** of each subject operator's privacy and security policies, practices and representations (which may be a seal program); (3) disciplinary actions, satisfiable by public reporting, consumer redress, Treasury payments, FTC referral, or any equally effective action. | [§ 312.11(b)](../sources/cat-reg-coppa-16cfr312-full.md#s30) |
| C-43 | **(h) Effect of membership.** An operator complying with Commission-approved safe harbor guidelines is deemed in compliance with §§ 312.2–312.8 and 312.10; the Commission considers enforcement history, remediation and disciplinary outcomes. | [§ 312.11(h)](../sources/cat-reg-coppa-16cfr312-full.md#s31) |
| C-44 | **§ 312.12 Voluntary approvals.** An interested party may request Commission approval of a non-enumerated parental consent method (with an analysis against § 312.5(b)(1)); written determination within 120 days after public comment. | [§ 312.12(a)](../sources/cat-reg-coppa-16cfr312-full.md#s32) |

**Non-operator procedure scope.** § 312.11(c)–(g) governs safe-harbor applications, program
reporting/recordkeeping, modifications, triennial review and Commission revocation; § 312.12(b)
governs requests to approve additional internal-operations activities. These bind applicants,
approved programs or the Commission rather than ordinary operators ([§ 312.11(c)–(g)](../sources/cat-reg-coppa-16cfr312-full.md#s33); [§ 312.12(b)](../sources/cat-reg-coppa-16cfr312-full.md#s34)).

### C.9 Amendment dates and the 2025 change summary

| # | Fact (neutral) | Source |
|---|---|---|
| C-45 | **Dates.** The amended Rule is effective 23 June 2025; regulated entities had until 22 April 2026 to comply (except § 312.11(d)(1), (d)(4), (g)). During the 365-day transition either the pre-2025 or the revised Rule could be followed; after 22 April 2026 only the revised Rule applies. | [FR s1](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1), [s2](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s2) |
| C-46 | **Scope of the 2025 amendments.** One new definition ("Mixed audience website or online service"); modified definitions of online contact information (mobile numbers), personal information (government-issued and biometric identifiers), support for internal operations, and directed-to-children (audience evidence examples; paragraph (3) aligned to the new definition); modified obligations for direct and online notices, information security, deletion and retention, safe-harbor assessment/disclosure/reporting, parental consent requirements and methods, and exceptions to consent. | [FR s4](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s4) |

### C.10 FTC staff guidance on age screens and actual knowledge (pre-2025 FAQ; retained Rule text)

| # | Guidance (neutral; FTC staff, not the Rule) | Source |
|---|---|---|
| C-47 | The Rule applies to child-directed services that collect, use or disclose personal information (including via an ad network on their behalf), to general-audience services with actual knowledge of collecting from a child, and to services with actual knowledge of collecting directly from users of another child-directed service. | [FTC FAQ s1](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s1) |
| C-48 | **UGC platforms.** A platform hosting user-generated content needs to comply with COPPA if it has actual knowledge that uploaded content is directed to children and is collecting personal information. | [FTC FAQ s2](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s2) |
| C-49 | A service is not "directed to children" merely because some children visit; but if the intended audience includes under-13s, even as a portion, the Rule applies if personal information is collected. Subject-matter examples are given; animated characters may be general-audience. | [FTC FAQ s3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s3) |
| C-50 | **Mixed-audience age screen.** A service targeting under-13s but not primarily may age-screen if it (1) collects no personal information from any visitor before collecting age information, and (2) prevents collection, use or disclosure from self-identified under-13s without first complying with the notice and consent provisions. | [FTC FAQ s4](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s4) |
| C-51 | **Age lies.** General-audience operators need not investigate ages, but acquire actual knowledge when they later learn (e.g. from a parent) that a participant is a child. | [FTC FAQ s5](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s5) |
| C-52 | **Blocking under-13s.** A general-audience service may block under-13s; a child-directed service may not. If blocking, design the age screen not to encourage falsification and ask age neutrally at the point personal information is requested or a user ID created. | [FTC FAQ s6](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s6) |

---

## Appendix D — W3C WCAG 2.2 (All 55 Level A and AA Success Criteria) and ADA Title II/III Conformance Catalogue

**On the count.** The commissioning brief refers to "ALL 30 Level A and ALL 20 Level AA success
criteria (all 50 criteria)". Those are the **WCAG 2.1** counts (30 A + 20 AA = 50, including the
since-removed 4.1.1). The authoritative W3C `wcag.json` for **WCAG 2.2** enumerates **31 Level A
and 24 Level AA = 55** live A/AA criteria: 2.1's 50, plus six new in 2.2 (2.4.11, 2.5.7, 2.5.8,
3.2.6, 3.3.7, 3.3.8), minus 4.1.1 Parsing (obsolete and removed)
([4.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s1); [what's new s1](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s1),
[s2](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s2)). The brief's own arithmetic
("50 … noting which 6 are new … and noting 4.1.1 removed") yields 55. This catalogue follows the
primary source and lists all **55**; see Contradiction 23.

### D.1 Conformance requirements (WCAG 2.2 § 5)

| # | Requirement (neutral) | Source |
|---|---|---|
| D-01 | **Relationship to 2.1.** WCAG 2.2 extends 2.1; content conforming to 2.2 also conforms to 2.0 and 2.1; 2.2 is an alternate means of conformance for policies requiring 2.0/2.1; 2.2 does not deprecate or supersede 2.0/2.1; the W3C advises use of 2.2 for future applicability and the most current version in policies. | [WCAG 2.2 s1](../sources/cat-reg-w3c-wcag22-conformance.md#s1) |
| D-02 | **5.2.1 Conformance level.** To conform, all conformance requirements must be satisfied. Level A: all Level A criteria (or a conforming alternate version). Level AA: **all Level A and all Level AA** criteria (or an AA conforming alternate version). Met "in full"; no partial AA. | [5.2 / 5.2.1](../sources/cat-reg-w3c-wcag22-conformance.md#s2) |
| D-03 | **5.2.2 Full pages.** Conformance is for full pages only, not achievable if part is excluded; each responsive variation must conform; content outside the author's control → Statement of Partial Conformance. | [5.2.2](../sources/cat-reg-w3c-wcag22-conformance.md#s3) |
| D-04 | **5.2.3 Complete processes.** Every page in a multi-step process conforms at the level or better, or no page in the process conforms (example: checkout). | [5.2.3](../sources/cat-reg-w3c-wcag22-conformance.md#s4) |
| D-05 | **5.2.4 Accessibility-supported technologies only.** Only accessibility-supported ways of using technologies are relied upon; anything provided otherwise is also available in an accessibility-supported way. | [5.2.4](../sources/cat-reg-w3c-wcag22-conformance.md#s5) |
| D-06 | **5.2.5 Non-interference.** Non-relied-upon or non-conforming technologies do not block access to the rest of the page (on, off, unsupported); **1.4.2, 2.1.2, 2.3.1 and 2.2.2 apply to all content on the page**, including content not relied upon. | [5.2.5](../sources/cat-reg-w3c-wcag22-conformance.md#s6) |
| D-07 | **5.3.1 Conformance claim components (if a claim is made).** Date; guidelines title, version and URI ("Web Content Accessibility Guidelines 2.2 at https://www.w3.org/TR/WCAG22/"); level satisfied; a concise description of the pages (URIs, subdomains included or not); a list of web content technologies relied upon. A conformance logo is a claim and must be accompanied by all five components. | [5.3.1](../sources/cat-reg-w3c-wcag22-conformance.md#s7) |
| D-08 | **5.4 Statement of partial conformance — third-party content.** For pages with later-added uncontrolled content: either (a) monitor and repair non-conforming content **within two business days** and claim conformance on best knowledge (no claim if monitoring/correction is impossible), or (b) publish a statement that the page does not conform but would conform at level X if the named, user-identifiable uncontrolled parts were removed. | [5.4](../sources/cat-reg-w3c-wcag22-conformance.md#s8) |
| D-09 | **5.6 / 5.7 (non-normative).** The W3C flags 2.2.6 Timeouts (AAA) and 3.3.7 for privacy, and 1.1.1, 1.3.5, 1.4.7, 2.2.1, 2.2.5, 2.2.6, 2.5.6, 3.3.3, 3.3.7, 3.3.8, 3.3.9 as having security implications. | [5.6–5.7](../sources/cat-reg-w3c-wcag22-conformance.md#s9) |

### D.2 All 55 Level A and AA success criteria, grouped by Principle

Each row: criterion, level, whether new in 2.2, a neutral one-line requirement summary, and the
verbatim normative text on the `wcag.json` card. The full normative wording (including each
criterion's exceptions) is in the linked span; the summaries here do not replace it.

#### Principle 1 — Perceivable

*Information and user interface components must be presentable to users in ways they can perceive.*

| SC | Level | New in 2.2 | Requirement (neutral summary) | Verbatim source |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A | — | A text alternative serves the equivalent purpose of every non-text content, except the listed situations (controls → 4.1.2; time-based media → 1.2; tests; sensory; CAPTCHA with alternative modes; decoration ignored by AT). | [1.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s2) |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | — | Prerecorded audio-only content gets an alternative for time-based media presenting equivalent information; prerecorded video-only gets an alternative or an audio track, unless the media is itself a text alternative. | [1.2.1](../sources/cat-reg-w3c-wcag22-criteria.md#s3) |
| 1.2.2 Captions (Prerecorded) | A | — | Captions are provided for all prerecorded audio content in synchronized media, unless the media is a text alternative. | [1.2.2](../sources/cat-reg-w3c-wcag22-criteria.md#s4) |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | — | An audio description track or a text alternative for time-based media is provided for prerecorded video. | [1.2.3](../sources/cat-reg-w3c-wcag22-criteria.md#s5) |
| 1.2.4 Captions (Live) | AA | — | Captions are provided for all live audio content in synchronized media. | [1.2.4](../sources/cat-reg-w3c-wcag22-criteria.md#s6) |
| 1.2.5 Audio Description (Prerecorded) | AA | — | Audio description is provided for all prerecorded video content in synchronized media. | [1.2.5](../sources/cat-reg-w3c-wcag22-criteria.md#s7) |
| 1.3.1 Info and Relationships | A | — | Information, structure and relationships conveyed visually are programmatically determinable. | [1.3.1](../sources/cat-reg-w3c-wcag22-criteria.md#s8) |
| 1.3.2 Meaningful Sequence | A | — | The reading sequence preserves meaning; DOM order is meaningful. | [1.3.2](../sources/cat-reg-w3c-wcag22-criteria.md#s9) |
| 1.3.3 Sensory Characteristics | A | — | Instructions do not rely solely on shape, colour, size, position, orientation or sound. | [1.3.3](../sources/cat-reg-w3c-wcag22-criteria.md#s10) |
| 1.3.4 Orientation | AA | — | Content is not locked to portrait or landscape unless essential. | [1.3.4](../sources/cat-reg-w3c-wcag22-criteria.md#s11) |
| 1.3.5 Identify Input Purpose | AA | — | Input fields collecting the user's personal data identify their purpose programmatically (e.g. `autocomplete`). | [1.3.5](../sources/cat-reg-w3c-wcag22-criteria.md#s12) |
| 1.4.1 Use of Color | A | — | Colour is not the only visual means of conveying information, indicating action, prompting response or distinguishing an element. | [1.4.1](../sources/cat-reg-w3c-wcag22-criteria.md#s13) |
| 1.4.2 Audio Control | A | — | Audio that auto-plays for >3 s has a pause/stop mechanism or a volume mechanism independent of overall system volume. | [1.4.2](../sources/cat-reg-w3c-wcag22-criteria.md#s14) |
| 1.4.3 Contrast (Minimum) | AA | — | Text and images of text have ≥4.5:1 contrast (≥3:1 for large-scale), except inactive, decorative, invisible, in-picture and logotype text. | [1.4.3](../sources/cat-reg-w3c-wcag22-criteria.md#s15) |
| 1.4.4 Resize Text | AA | — | Text can resize to 200% without loss of content or function. | [1.4.4](../sources/cat-reg-w3c-wcag22-criteria.md#s16) |
| 1.4.5 Images of Text | AA | — | Images of text are not used for static text except customisable or essential cases (logos). | [1.4.5](../sources/cat-reg-w3c-wcag22-criteria.md#s17) |
| 1.4.10 Reflow | AA | — | Content reflows at 320 CSS px without two-dimensional scrolling, except inherently two-dimensional content. | [1.4.10](../sources/cat-reg-w3c-wcag22-criteria.md#s18) |
| 1.4.11 Non-text Contrast | AA | — | UI component boundaries/states and meaningful graphical objects have ≥3:1 contrast, except the listed cases. | [1.4.11](../sources/cat-reg-w3c-wcag22-criteria.md#s19) |
| 1.4.12 Text Spacing | AA | — | No loss of content or function under the listed text-spacing overrides. | [1.4.12](../sources/cat-reg-w3c-wcag22-criteria.md#s20) |
| 1.4.13 Content on Hover or Focus | AA | — | Hover/focus additional content is dismissible, hoverable and persistent. | [1.4.13](../sources/cat-reg-w3c-wcag22-criteria.md#s21) |

#### Principle 2 — Operable

*User interface components and navigation must be operable.*

| SC | Level | New in 2.2 | Requirement (neutral summary) | Verbatim source |
|---|---|---|---|---|
| 2.1.1 Keyboard | A | — | All functionality is keyboard-operable without specific keystroke timing. | [2.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s22) |
| 2.1.2 No Keyboard Trap | A | — | Keyboard focus can enter and leave any component (no keyboard trap). | [2.1.2](../sources/cat-reg-w3c-wcag22-criteria.md#s23) |
| 2.1.4 Character Key Shortcuts | A | — | Single-character shortcut keys are turn-off-able, remappable, or active only on focus. | [2.1.4](../sources/cat-reg-w3c-wcag22-criteria.md#s24) |
| 2.2.1 Timing Adjustable | A | — | Time limits can be turned off, adjusted or extended ≥10×, except real-time, essential and >20-hour limits. | [2.2.1](../sources/cat-reg-w3c-wcag22-criteria.md#s25) |
| 2.2.2 Pause, Stop, Hide | A | — | Moving, blinking, scrolling or auto-updating content that starts automatically, lasts >5 s and is parallel has a pause/stop/hide mechanism. | [2.2.2](../sources/cat-reg-w3c-wcag22-criteria.md#s26) |
| 2.3.1 Three Flashes or Below Threshold | A | — | A page contains nothing that flashes more than three times in any one-second period, **or** the flash is below both the general-flash and red-flash thresholds. | [2.3.1](../sources/cat-reg-w3c-wcag22-criteria.md#s27) |
| 2.4.1 Bypass Blocks | A | — | A mechanism bypasses repeated blocks of content. | [2.4.1](../sources/cat-reg-w3c-wcag22-criteria.md#s28) |
| 2.4.2 Page Titled | A | — | Each page has a title describing its topic or purpose. | [2.4.2](../sources/cat-reg-w3c-wcag22-criteria.md#s29) |
| 2.4.3 Focus Order | A | — | Focus order preserves meaning and operability. | [2.4.3](../sources/cat-reg-w3c-wcag22-criteria.md#s30) |
| 2.4.4 Link Purpose (In Context) | A | — | Each link's purpose is determinable from its text or programmatically-determined context. | [2.4.4](../sources/cat-reg-w3c-wcag22-criteria.md#s31) |
| 2.4.5 Multiple Ways | AA | — | More than one way exists to locate pages within a set (except process-result pages). | [2.4.5](../sources/cat-reg-w3c-wcag22-criteria.md#s32) |
| 2.4.6 Headings and Labels | AA | — | Headings and labels describe their topic or purpose. | [2.4.6](../sources/cat-reg-w3c-wcag22-criteria.md#s33) |
| 2.4.7 Focus Visible | AA | — | A visible focus indicator exists on every operable component. | [2.4.7](../sources/cat-reg-w3c-wcag22-criteria.md#s34) |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Yes | A focused component is not *entirely* hidden by author-created content. | [2.4.11](../sources/cat-reg-w3c-wcag22-criteria.md#s35) |
| 2.5.1 Pointer Gestures | A | — | Multipoint/path gestures are not the only input; a single-pointer alternative exists unless essential. | [2.5.1](../sources/cat-reg-w3c-wcag22-criteria.md#s36) |
| 2.5.2 Pointer Cancellation | A | — | Actions fire on pointer *up*, not *down*, unless down is essential or abortable. | [2.5.2](../sources/cat-reg-w3c-wcag22-criteria.md#s37) |
| 2.5.3 Label in Name | A | — | The accessible name contains the visible label text. | [2.5.3](../sources/cat-reg-w3c-wcag22-criteria.md#s38) |
| 2.5.4 Motion Actuation | A | — | Motion-actuated input has a UI alternative unless essential or user-agent-provided. | [2.5.4](../sources/cat-reg-w3c-wcag22-criteria.md#s39) |
| 2.5.7 Dragging Movements | AA | Yes | Dragging is not the only input; a single-pointer non-drag alternative exists unless essential. | [2.5.7](../sources/cat-reg-w3c-wcag22-criteria.md#s40) |
| 2.5.8 Target Size (Minimum) | AA | Yes | Pointer targets are ≥24×24 CSS px, except the spacing, equivalent, inline, user-agent and essential cases. | [2.5.8](../sources/cat-reg-w3c-wcag22-criteria.md#s41) |

#### Principle 3 — Understandable

*Information and the operation of the user interface must be understandable.*

| SC | Level | New in 2.2 | Requirement (neutral summary) | Verbatim source |
|---|---|---|---|---|
| 3.1.1 Language of Page | A | — | The page's default language is programmatically determined. | [3.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s42) |
| 3.1.2 Language of Parts | AA | — | The language of foreign-language passages is programmatically determined (with listed exceptions). | [3.1.2](../sources/cat-reg-w3c-wcag22-criteria.md#s43) |
| 3.2.1 On Focus | A | — | No change of context on focus alone. | [3.2.1](../sources/cat-reg-w3c-wcag22-criteria.md#s44) |
| 3.2.2 On Input | A | — | No change of context on input without prior advice. | [3.2.2](../sources/cat-reg-w3c-wcag22-criteria.md#s45) |
| 3.2.3 Consistent Navigation | AA | — | Repeated navigational mechanisms keep the same relative order across pages. | [3.2.3](../sources/cat-reg-w3c-wcag22-criteria.md#s46) |
| 3.2.4 Consistent Identification | AA | — | Components with the same function are identified consistently across pages. | [3.2.4](../sources/cat-reg-w3c-wcag22-criteria.md#s47) |
| 3.2.6 Consistent Help | A | Yes | Help mechanisms repeated across pages keep the same relative location. | [3.2.6](../sources/cat-reg-w3c-wcag22-criteria.md#s48) |
| 3.3.1 Error Identification | A | — | Detected input errors are identified in text and the erroneous item is identified. | [3.3.1](../sources/cat-reg-w3c-wcag22-criteria.md#s49) |
| 3.3.2 Labels or Instructions | A | — | Labels or instructions are provided when content requires input. | [3.3.2](../sources/cat-reg-w3c-wcag22-criteria.md#s50) |
| 3.3.3 Error Suggestion | AA | — | A correction is suggested for identified errors when a suggestion is known (security/purpose exception). | [3.3.3](../sources/cat-reg-w3c-wcag22-criteria.md#s51) |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | — | Legal/financial/data-modifying submissions and test submissions are reversible, reviewable or confirmable. | [3.3.4](../sources/cat-reg-w3c-wcag22-criteria.md#s52) |
| 3.3.7 Redundant Entry | A | Yes | Previously entered information is auto-populated or selectable, not re-entered, within the same process (essential/security/expiry exceptions). | [3.3.7](../sources/cat-reg-w3c-wcag22-criteria.md#s53) |
| 3.3.8 Accessible Authentication (Minimum) | AA | Yes | No cognitive-function test in authentication unless an alternative method, mechanism, object recognition or personal content is provided. | [3.3.8](../sources/cat-reg-w3c-wcag22-criteria.md#s54) |

#### Principle 4 — Robust

*Content must be robust enough that it can be interpreted by a wide variety of user agents, including assistive technologies.*

| SC | Level | New in 2.2 | Requirement (neutral summary) | Verbatim source |
|---|---|---|---|---|
| 4.1.2 Name, Role, Value | A | — | Custom components expose name, role, states, properties and values programmatically and notify of changes. | [4.1.2](../sources/cat-reg-w3c-wcag22-criteria.md#s56) |
| 4.1.3 Status Messages | AA | — | Status messages are programmatically determinable without receiving focus. | [4.1.3](../sources/cat-reg-w3c-wcag22-criteria.md#s57) |

**Accessible authentication — mechanism examples (3.3.8, informative Note 2).** The JSON's
Note 2 for 3.3.8 gives as examples of satisfying mechanisms "support for password entry by
password managers to reduce memory need, and copy and paste to reduce the cognitive burden of
re-typing" ([Note 2](../sources/cat-reg-w3c-wcag22-criteria.md#s55)). It is informative, not
normative, and does not mention one-time codes; the W3C's plain-language gloss is "Don't make
people solve, recall, or transcribe something to log in" ([what's new s6](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s6)).

### D.3 ADA Title II / Title III conformance framing

| # | Requirement / framing (neutral) | Source |
|---|---|---|
| D-10 | **Title III — general rule (42 U.S.C. § 12182(a)).** No individual shall be discriminated against on the basis of disability in the full and equal enjoyment of the goods, services, facilities, privileges, advantages or accommodations of any place of public accommodation. | [ADA III s1](../sources/compliance-regimes-ada-statute-title-iii.md#s1) |
| D-11 | **Title III — public accommodations.** Private entities whose operations affect commerce, including (C) motion picture houses, theaters, concert halls, stadiums or other places of exhibition entertainment; (D) auditoriums, convention centers, lecture halls or other places of public gathering; (E) sales or rental establishments; (F) service establishments. Nonprofit status is not an exemption in the list. | [ADA III s2](../sources/compliance-regimes-ada-statute-title-iii.md#s2) |
| D-12 | **Title III — "readily achievable."** Easily accomplishable and able to be carried out without much difficulty or expense, judged by cost, facility resources, entity resources and size, and type of operation. (Limits barrier removal for existing facilities under (b)(2)(A)(iv); its application to websites is an open interpretive question.) | [ADA III s3](../sources/compliance-regimes-ada-statute-title-iii.md#s3) |
| D-13 | **Title III — effective communication.** A failure to take steps necessary to ensure no individual with a disability is excluded, denied services, segregated or otherwise treated differently because of the absence of auxiliary aids and services, unless the entity demonstrates a fundamental alteration or undue burden. | [ADA III s4](../sources/compliance-regimes-ada-statute-title-iii.md#s4) |
| D-14 | **DOJ guidance scope.** DOJ's guidance describes how state and local governments **and businesses open to the public** can make websites accessible as required by the ADA; it does not reflect the April 2024 Title II rule. | [DOJ guidance s1](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s1) |
| D-15 | **DOJ — Title III online.** Businesses open to the public must provide full and equal enjoyment and take steps to provide appropriate auxiliary aids and services (interpreters, notetakers, captions, assistive listening) for effective communication. | [DOJ guidance s2](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s2) |
| D-16 | **DOJ — flexibility; no detailed regulation for businesses.** Businesses and governments have flexibility in how they comply but must comply; DOJ has no regulation setting detailed standards for businesses; existing technical standards (WCAG and Section 508) provide helpful guidance. | [DOJ guidance s3](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3) |
| D-17 | **DOJ — named barriers.** Poor colour contrast; use of colour alone; lack of alt text; no captions on videos; inaccessible online forms; mouse-only navigation. | [DOJ guidance s4](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s4) |
| D-18 | **DOJ — captions and form errors.** Synchronised captions that are accurate and identify speakers; labels, keyboard access, clear instructions, and programmatic alert of form errors identifying what is wrong and how to resolve it. | [DOJ guidance s5](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s5) |
| D-19 | **Title II web rule — dates.** Published 24 April 2024; an Interim Final Rule of 20 April 2026 extended compliance to **26 April 2027** for public entities with population ≥ 50,000 and **26 April 2028** for smaller entities and special district governments. Binds state and local governments only. | [DOJ II s1](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s1) |
| D-20 | **Title II web rule — who.** All state and local governments, special purpose districts, Amtrak and commuter authorities; governments must ensure contractors providing public services on their behalf (e.g. nonprofits) also follow Title II. | [DOJ II s2](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s2) |
| D-21 | **Title II web rule — technical standard.** Web content usually needs to meet **WCAG 2.1 Level AA**, including content provided through arrangements with others. | [DOJ II s3](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3) |
| D-22 | **Title II web rule — equivalent facilitation.** A government may use alternative designs, methods or techniques if it can prove they provide the same or more accessibility and usability. | [DOJ II s4](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s4) |
| D-23 | **WCAG 2.1 conformance (the standard the Title II rule names).** AA = all Level A and AA 2.1 criteria in full; full pages including responsive variations; complete processes; accessibility-supported technologies only; partial conformance for third-party content with the two-business-day monitor-and-repair option. | [WCAG 2.1 s1](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s1), [s2](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s2), [s3](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s3), [s4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s4), [s5](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5) |
| D-24 | **2.1 → 2.2 delta (W3C explainer).** Nine criteria added since 2.1 (six at A/AA: 2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8; three at AAA); "The 2.0 and 2.1 success criteria are essentially the same in 2.2, with one exception: 4.1.1 Parsing is obsolete and removed from WCAG 2.2." | [what's new s1](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s1), [s2](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s2) |

---

## Contradictions

The following are genuine tensions, boundaries or divergences between primary texts (or between a
primary text and a premise of the commissioning item). Each is stated with its sources and its
resolution or the residue the catalogue leaves open.

**A. PCI-DSS v4.0.1 / SAQ A**

1. **"6.4.3 and 11.6.1 removed from SAQ A" vs. "still in the standard" vs. the new eligibility
   criterion.** PCI SSC states that SAQ A r1 removed 6.4.3 and 11.6.1 (and 12.3.1)
   ([Coffee s5](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s5)), that the same revision
   *added* the script-attack criterion ([Coffee s6](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s6);
   [FAQ 1588 s1](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s1)), and that
   the requirements "are still in the standard" ([Coffee s8](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s8)).
   *Resolution:* for an SAQ A merchant the two line items no longer appear; the criterion carries
   their substance, and it can be met by the processor's confirmation. The requirements continue
   to bind every other instrument and the processor itself. The removal is asserted from the
   Council's transcript, not from the gated PDF table (slot A-X2).

2. **Redirect vs. embedded-iframe — asymmetric scopes within SAQ A.** The script criterion
   *excludes* redirect merchants ([FAQ 1588 s3](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)),
   while the ASV-scan requirements *include* them ([FAQ 1604 s2](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s2);
   [What's New s4](../sources/cat-reg-pci-ssc-saq-whats-new.md#s4)). *Resolution:* the two control
   families answer different threats — script injection into an embedded form versus compromise of
   the merchant's own page that leads into payment — so a redirect merchant is outside A-02..A-06
   but inside A-24..A-31. Both scopes are the Council's own and are catalogued as such.

3. **Stripe's "Level 4 users must also complete quarterly network scans by an ASV" vs. SAQ A's
   outsourcing premise** (recorded as unresolved on the earlier Stripe card). PCI SSC's FAQ 1604
   resolves it: Reqs 11.3.2 and 11.3.2.1 are in SAQ A v4.x for fully outsourced merchants
   ([FAQ 1604 s1](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s1)), and the Council affirms SAQ A
   merchants complete 11.3.2 "for the first time" ([Now is the Time s4](../sources/cat-reg-pci-ssc-future-dated-2024.md#s4)).
   *Resolution:* Stripe's line is consistent with the SAQ A v4.x content; the "every three months"
   cadence is QSA-attributed ([Now is the Time s3](../sources/cat-reg-pci-ssc-future-dated-2024.md#s3))
   and should be confirmed against the acquirer's instruction and the gated requirement text (slot A-X1).

4. **"Not Applicable until 31 March 2025" vs. "now fully considered."** The March 2024 Council text
   allowed future-dated requirements to be marked "Not Applicable" with an Appendix C explanation
   ([What's New s2](../sources/cat-reg-pci-ssc-saq-whats-new.md#s2)); the March 2025 text says
   that after that date they "are required, and they must be fully considered"
   ([Coffee s2](../sources/cat-reg-pci-ssc-coffee-council-saq-a.md#s2)). *Resolution:* a timing
   boundary, not a conflict; as of 2026-12-27 no v4.x requirement is optional on timing grounds.

5. **"Not an all-inclusive list" vs. the catalogue's need for completeness.** PCI SSC's per-SAQ
   summaries are explicitly overviews ([What's New s3](../sources/cat-reg-pci-ssc-saq-whats-new.md#s3)).
   *Resolution:* Appendix A counts only what open primary sources name (six added control areas;
   three requirements named as present; three named as removed); the complete line-item table is
   left as slot A-X2 rather than reconstructed.

6. **The NIST-mapping URL as a source for SAQ A controls.** The commissioning brief lists the mapping blog among
   sources that "detail SAQ A requirements". The fetched post is an interview about the mapping and
   contains no SAQ A or requirement-level text ([NIST blog s1](../sources/cat-reg-pci-nist-csf-mapping-blog.md#s1));
   the Council adds that mappings are "not a control-for-control equivalence" and not compliance
   tools ([FAQ 1131 s3](../sources/cat-reg-pci-ssc-faq-1131-nist-mapping.md#s3)). *Resolution:*
   catalogued under A.8 for what it is; it contributes no control to Appendix A.

7. **HSTS.** The commissioning brief names "TLS/HSTS". No open primary source in the fetch set mentions HSTS;
   Stripe's transport text stops at a TLS 1.2+ floor on pages and sub-resources
   ([Stripe security s3](../sources/compliance-regimes-stripe-security-integration-guide.md#s3);
   [new s3](../sources/cat-reg-stripe-security-guide.md#s3)). *Resolution:* A-48 records the
   absence; HSTS is not catalogued as a requirement from any source.

8. **Stripe's "Checkout or Elements → SAQ A" vs. PCI's embedded/redirect split.** Stripe maps both
   hosted Checkout and Elements to SAQ A because card data never touches the merchant's servers
   ([Stripe PCI guide s3](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3)); PCI SSC
   distinguishes the two by script exposure (Contradiction 2). *Resolution:* they answer
   different questions (cardholder-data scope vs. page-compromise exposure); a redirect
   integration is SAQ A under both, with ASV scans under PCI's reading.

9. **Gated-PDF boundary.** The Standard, SAQ A r1, the supplements and the mapping all returned
   HTTP 403. The catalogue's PCI entries for 6.4.3, 11.6.1, 11.3.2, 11.3.2.1, 12.3.1, 12.5.2,
   12.8 and 12.9 rest on the Council's *descriptions* ([e-skimming s2](../sources/cat-reg-pci-ssc-eskimming-guidance.md#s2);
   [TPSP s2](../sources/cat-reg-pci-ssc-tpsp-guidance.md#s2); [FAQ 1604 s1](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s1)),
   not on normative text. *Resolution:* flagged per entry; no requirement wording was fabricated.

**B. DMCA § 512 / 37 CFR § 201.38**

10. **§ 512(a) "without modification of its content" vs. transcoding / HLS repackaging.** The
    conduit limitation requires transmission "without modification of its content"
    ([§ 512(a)(5)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)), and the (a)
    definition of "service provider" repeats "without modification to the content of the material
    as sent or received" ([§ 512(k)(1)(A)](../sources/cat-reg-dmca-17usc512-full.md#s12)). The
    statute does not define "modification" or address transcoding. *Resolution:* catalogued as a
    boundary the text draws and does not resolve; § 512(n) permits the same provider to be judged
    separately as a (c) host ([§ 512(n)](../sources/cat-reg-dmca-17usc512-full.md#s15)), which is
    the limitation user-uploaded material falls under.

11. **§ 512(b) caching also requires "without modification" and honouring origin access conditions.**
    (b)(2)(A) bars content modification on re-transmission and (b)(2)(D) requires enforcing the
    origin's paywall or password ([§ 512(b)(2)](../sources/cat-reg-dmca-17usc512-full.md#s2)).
    *Resolution:* a cache of third-party content behind a paywall must itself enforce the paywall;
    this is a condition on the cache operator, distinct from the (a) question.

12. **§ 512(c)(1)(B) "financial benefit directly attributable" vs. subscription revenue.** The
    hosting limitation excludes a provider that receives a financial benefit directly attributable
    to the infringing activity where it has the right and ability to control it
    ([§ 512(c)(1)(B)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)). The statute
    does not say whether general subscription revenue is "directly attributable". *Resolution:*
    catalogued as written; the attribution question is left to case law, which this study did not
    gather.

13. **§ 512(m) "no monitoring duty" vs. § 512(c)(1)(A)(ii) "apparent" knowledge.** Eligibility is
    not conditioned on monitoring ([§ 512(m)](../sources/cat-reg-dmca-17usc512-full.md#s14)), yet a
    provider must not be "aware of facts or circumstances from which infringing activity is
    apparent" ([§ 512(c)(1)(A)(ii)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)).
    *Resolution:* the absence of a duty to monitor is not immunity from knowledge actually held;
    the two provisions coexist and the catalogue states both.

14. **"10 business days" (notice to complainant) vs. "not less than 10 nor more than 14 business
    days" (put-back).** (g)(2)(B) tells the complainant replacement will occur in 10 business days,
    while (g)(2)(C) permits put-back any time in the 10–14-day window
    ([§ 512(g)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)). *Resolution:* the
    notice is a floor-statement; the operative window is 10–14, cut short only by notice of a
    filed action. Both numbers are catalogued.

15. **Dual "(A)" in § 512(d)(1) as published by the Copyright Office.** The copyright.gov text
    labels both the "actual knowledge" and the "apparent facts" clauses "(A)"
    ([§ 512(d)](../sources/cat-reg-dmca-17usc512-full.md#s3)); the Statutes at Large letter the
    second "(B)". *Resolution:* quoted as published; the catalogue does not correct the source.

16. **37 CFR 201.38(c)(4) "expire and become invalid" vs. § 512(c)(2) "only if".** The regulation
    voids a designation three years after registration absent renewal
    ([201.38(c)(4)](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5)); the statute
    makes designation a precondition to the (c) limitations
    ([§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2)). *Resolution:* a
    lapse suspends the (c) limitation for the lapse period; (g)(1) still shields good-faith
    takedowns ([§ 512(g)(1)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)). The
    account-termination hazard ([FAQ s7](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s7))
    makes this an operational, not merely calendrical, risk.

**C. COPPA**

17. **"Actual knowledge" vs. mixed-audience age-gate design.** A general-audience service need not
    investigate ages but acquires actual knowledge on learning a participant is a child
    ([FTC FAQ s5](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s5)); the 2025
    Rule defines "mixed audience" as a child-directed (but not primarily) service that collects
    nothing before a neutral age screen
    ([§ 312.2 "Mixed audience"](../sources/cat-reg-coppa-16cfr312-full.md#s4)) and deems such a
    service not child-directed for visitors not identified as under 13
    ([§ 312.2(3)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s4)). *Resolution:* the
    age screen is the mechanism that keeps a service outside COPPA for self-identified adults; its
    validity depends on no-collection-before-age and neutrality (no default age). FTC staff's
    pre-2025 description of the mechanics ([FTC FAQ s4](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s4),
    [s6](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s6)) is consistent with
    the codified 2025 text and is cited only for what the amendments retained.

18. **"Operator" nonprofit exclusion vs. "operated for commercial purposes".** The definition
    excludes a nonprofit entity otherwise exempt from FTC Act § 5, yet reaches any person who
    "offers products or services for sale" through a service "operated for commercial purposes"
    ([§ 312.2 "Operator"](../sources/cat-reg-coppa-16cfr312-full.md#s7)). *Resolution:* the text
    supplies the boundary; whether a particular nonprofit's paid offerings make it "operated for
    commercial purposes" or remove its § 5 exemption is a legal question the catalogue does not
    decide. Zero filtering: the Rule's obligations are catalogued in full regardless.

19. **Low-friction consent methods available only to non-disclosing operators.** "Email plus" and
    "text plus" are permitted only where the operator does not "disclose" children's personal
    information ([§ 312.5(b)(2)(viii)–(ix)](../sources/cat-reg-coppa-16cfr312-full.md#s20)), and
    "disclosure" includes public posting, message boards and chat rooms
    ([§ 312.2 "Disclose"](../sources/cat-reg-coppa-16cfr312-full.md#s3)). *Resolution:* any feature
    that makes a child's information publicly identifiable disqualifies these methods and pushes
    the operator to the (b)(2)(i)–(vii) methods or a § 312.12(a)-approved one.

20. **Separate consent for third-party disclosure vs. "integral to the website or online service".**
    The parent must be able to consent to collection/use without third-party disclosure "unless
    such disclosure is integral" ([§ 312.5(a)(2)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6)).
    *Resolution:* "integral" is undefined in the Rule; the catalogue records the exception and
    does not extend it.

21. **FTC FAQ freshness vs. the amended Rule.** The FTC FAQ page still reflects the pre-2025 Rule
    and does not describe the separate-consent, written-security-program or written-retention
    obligations. *Resolution:* cited only for scope/age-screen guidance whose Rule text the 2025
    amendments retained; every operative requirement is cited to the eCFR text.

22. **"Music or other audio content" as a directed-to-children factor vs. FTC's subject-matter
    examples.** The Rule lists music/audio among the child-directed factors
    ([§ 312.2(1)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s4)); FTC staff name
    "traditionally adult activities" and "traditionally child-oriented activities" without
    classifying performing-arts or music content
    ([FTC FAQ s3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s3)).
    *Resolution:* classification is a fact question; the catalogue records the factor and does not
    classify any content.

**D. WCAG 2.2 / ADA**

23. **"30 Level A and 20 Level AA (all 50)" vs. the W3C's 31 + 24 = 55.** The commissioning brief's figure states the WCAG 2.1 counts. The `wcag.json` enumerates 31 A and 24 AA live criteria for
    2.2, aggregated across the criteria card's complete `#s2`–`#s57` range rather than `#s1` alone
    ([first criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s2), [last criterion](../sources/cat-reg-w3c-wcag22-criteria.md#s57)); the card separately records 4.1.1's removal
    ([4.1.1](../sources/cat-reg-w3c-wcag22-criteria.md#s1)), and the W3C states nine criteria were
    added since 2.1 and 4.1.1 removed
    ([what's new s1](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s1)). *Resolution:*
    the catalogue lists all 55 from the primary source; the brief's figure is corrected here rather
    than reproduced.

24. **Title II rule names WCAG 2.1 AA vs. the W3C's current 2.2.** The DOJ rule requires 2.1 AA
    ([DOJ II s3](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3)); the W3C
    states 2.2 content also conforms to 2.1, that 2.2 is an alternate means for 2.1 policies, and
    advises 2.2 for new and updated policies
    ([WCAG 2.2 s1](../sources/cat-reg-w3c-wcag22-conformance.md#s1)). *Resolution:* not a
    conflict — a 2.2 AA build satisfies a 2.1 AA requirement by the W3C's own conformance
    relationship; "equivalent facilitation" ([DOJ II s4](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s4))
    is a Title II-only mechanism that does not reach private entities.

25. **Title II's specific standard vs. Title III's flexibility.** Title II names WCAG 2.1 AA and
    binds public entities and their contractors; DOJ states for businesses there is no detailed
    regulation, free choice of method, and WCAG/Section 508 as "helpful guidance"
    ([DOJ guidance s3](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)).
    *Resolution:* the same 55 criteria are catalogued once; the legal *force* differs by title and
    is recorded in D.3, not used to filter the catalogue.

26. **5.2.5 non-interference (four criteria on *all* content) vs. 5.4 partial conformance for
    uncontrolled content.** Non-interference applies 1.4.2, 2.1.2, 2.3.1 and 2.2.2 to everything on
    the page, including third-party embeds not relied upon
    ([5.2.5](../sources/cat-reg-w3c-wcag22-conformance.md#s6)); 5.4 lets an author claim
    conformance for pages with uncontrolled content via the two-business-day repair option or a
    partial-conformance statement ([5.4](../sources/cat-reg-w3c-wcag22-conformance.md#s8)). A
    processor-hosted checkout iframe is at once "outside the author's control" and a step in the
    "complete process" of 5.2.3
    ([5.2.3](../sources/cat-reg-w3c-wcag22-conformance.md#s4)). *Resolution:* the four
    non-interference criteria bind regardless of who supplies the embed; the rest of a
    third-party page is handled by 5.4; the catalogue records all three provisions and does not
    choose among them for any platform.

27. **3.3.8 mechanism examples vs. privacy instincts.** The W3C's Note 2 names password-manager
    entry and copy/paste as satisfying mechanisms for accessible authentication
    ([Note 2](../sources/cat-reg-w3c-wcag22-criteria.md#s55)), and 3.3.7 requires previously
    entered information to be auto-populated or selectable ([3.3.7](../sources/cat-reg-w3c-wcag22-criteria.md#s53)),
    while 1.3.5 requires personal-data fields to declare their purpose for autofill
    ([1.3.5](../sources/cat-reg-w3c-wcag22-criteria.md#s12)). The W3C itself lists 3.3.7 as
    privacy-relevant and 1.3.5, 3.3.7 and 3.3.8 as security-relevant
    ([5.6–5.7](../sources/cat-reg-w3c-wcag22-conformance.md#s9)). *Resolution:* not a contradiction
    in the standard but a design tension it acknowledges; 3.3.7 carries its own "security of the
    content" exception, and the catalogue records both the requirement and the exception.

28. **24×24 CSS px (WCAG 2.5.8) vs. 44×44 (platform guidance).** The normative floor is 24 CSS
    pixels with five exceptions ([2.5.8](../sources/cat-reg-w3c-wcag22-criteria.md#s41)); the 44×44
    figure often cited comes from platform guidelines, not WCAG. *Resolution:* the catalogue
    records the WCAG number.

29. **3.3.8's text vs. an OTP sign-in.** The criterion forbids a cognitive-function test unless an
    alternative, mechanism, object recognition or personal content is provided
    ([3.3.8](../sources/cat-reg-w3c-wcag22-criteria.md#s54)); neither it nor Note 2 names one-time
    codes, email or SMS. *Resolution:* applying Note 2's "copy and paste" / password-manager
    examples to an autofillable code is the reader's inference, labelled as such on the card; the
    normative text is catalogued without that inference.

---

## Limits

- **Gated and unfetched PCI documents.** The PCI DSS v4.0.1 Standard, SAQ A r1, SAQ Instructions
  and Guidelines, both information supplements and the NIST CSF mapping set returned HTTP 403.
  The ASV Resource Guide was identified as an open Document Library item but was **not fetched**;
  no HTTP status is claimed ([FAQ 1604 s4](../sources/cat-reg-pci-ssc-faq-1604-asv.md#s4);
  [Council Q&A s4](../sources/cat-reg-pci-ssc-future-dated-2024.md#s4)). Appendix A's
  requirement-level entries for those documents rest on PCI SSC's own descriptions in open FAQs
  and blog posts; the exact wording and the complete SAQ A line-item table were not read and are
  left as slots A-X1..A-X7.
- **Attribution.** Several PCI statements are a QSA's (VikingCloud) rather than PCI SSC's — the
  "every three months" cadence and Requirement 12.5.2. Each is labelled QSA-attributed and paired
  with a PCI SSC corroboration where one exists.
- **Case law not gathered.** "Expeditiously", "apparent", "modification of content", "financial
  benefit directly attributable" and "actual knowledge" are catalogued as statutory text; the
  catalogue does not cite judicial interpretations.
- **Title II rule text.** The 28 CFR pt. 35 rule itself was not fetched; Title II is framed from
  DOJ's fact sheet.
- **FTC COPPA FAQ freshness.** The FTC FAQ reflects the pre-2025 Rule and is cited only for
  retained text.
- **W3C fetch conditions.** w3.org served a Cloudflare challenge to browser-like user agents; the
  documents were retrieved with a plain HTTP client (`curl/8.0`), HTTP 200, and are the same
  documents the site renders.
- **Non-normative material.** WCAG informative Notes are quoted only where load-bearing (3.3.8
  Note 2) and labelled informative.
