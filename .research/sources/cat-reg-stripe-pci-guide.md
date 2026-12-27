---
kind: source
fetched: 2026-12-27T21:20:30Z
version: "stripe.com/guides/pci-compliance — undated living page fetched 2026-12-27 (HTTP 200); describes PCI DSS v4.0.1-era SAQs and Stripe Risk Management Program levels"
source_url: https://stripe.com/guides/pci-compliance
status: active
provenance: source-direct
---

# Stripe — PCI DSS compliance guide: additional spans (three components, Level 1 evidence, SAQ A ineligibility)

Retrieval note: Fetched directly as HTML from Stripe's marketing/docs site on 2026-12-27 UTC
(HTTP 200). The page is undated. The earlier card `compliance-regimes-stripe-pci-dss-guide.md`
(fetched 2026-12-26) already carries the Level 4 definition, the Mastercard "comply but not
validate" footnote, the Checkout/Elements → SAQ A mapping, the Stripe.js → SAQ A-EP boundary, the
Direct API → SAQ D boundary, the PCI Dashboard wizard, the "quarterly ASV scans" line and the
annual-cadence line; those are cited from that card. This card adds five spans that card does not
carry. Stripe's text is Stripe's summary for its merchants, not a PCI SSC document.

<span id="s1"></span>
> PCI DSS compliance involves three main components:
> Handling the entry of credit card data from customers; namely, that sensitive card details are collected and transmitted securely
> Storing data securely—which is outlined in the 12 security domains of the PCI standard—such as encryption, ongoing monitoring, and security testing of access to card data
> Validating annually that the required security controls are in place, which can include forms, questionnaires, external vulnerability scanning services, and third-party audits (see the step-by-step guide below for a table with the four levels of requirements)

Scope: Stripe's three-part framing of PCI compliance — secure entry, secure storage, and *annual
validation* that may include questionnaires, external scanning and third-party audits. It is a
summary; the "external vulnerability scanning services" element anticipates the SAQ A ASV-scan
requirement PCI SSC confirms in FAQ 1604.

<span id="s2"></span>
> All businesses that accept credit card payments must comply with PCI DSS, regardless of volume, geographic region, or integration method. By complying with this framework, businesses can:
> Build customer trust by ensuring their card data is secure
> Protect themselves from fraud and data breaches
> Avoid fines for PCI compliance violations

Scope: Stripe's statement that PCI DSS compliance applies to every card-accepting business
regardless of volume or integration — i.e. a redirect merchant is compliant, just with a lighter
instrument. It does not say which instrument; the table on the earlier card does.

<span id="s3"></span>
> Level 1 businesses can’t use a Self-Assessment Questionnaire (SAQ) to validate PCI compliance. They must complete an annual RoC assessment with a Qualified Security Assessor (QSA). Stripe accepts either the completed RoC or its resulting AoC as evidence of compliance.

Scope: Establishes that a Level 1 business cannot validate with an SAQ, must complete an annual
QSA-led ROC, and may submit either that ROC or its resulting AOC to Stripe as evidence. The span
does not describe Stripe's own service-provider assessment.

<span id="s4"></span>
> If you do otherwise, such as writing your own code to handle card information, you might be responsible for additional PCI DSS requirements (6.3–6.5) and would be ineligible for an SAQ A. Talk to a PCI QSA to determine how to best validate your compliance according to the current guidance from the PCI Security Standards Council.

Scope: Stripe's statement of the SAQ A ineligibility boundary from the mobile-SDK section: code
that *handles* card information makes the integrator responsible for additional requirements
(6.3–6.5, the secure-development requirements) and ineligible for SAQ A. It is the same
principle as the Direct API → SAQ D boundary on the earlier card, stated as a negative.

<span id="s5"></span>
> Level 1
> Organizations that annually process more than 6 million Visa transactions, more than 6 million Mastercard transactions, or more than 2.5 million American Express transactions.
> Annual QSA-led Report on Compliance (RoC). You can submit either the completed RoC or its resulting Attestation of Compliance (AoC) to Stripe.
> Quarterly network scan by an Approved Scanning Vendor (ASV).
> Level 2
> Organizations that process between 1–6 million transactions annually
> Self-Assessment Questionnaire (SAQ), or Attestation of Compliance (AOC), or Report on Compliance (ROC)
> SAQ A, SAQ A-EP, and SAQ D documentation must be signed by a PCI Qualified Security Assessor (QSA) or a PCI-Certified Internal Security Assessor (ISA). (a)
> Quarterly network scan by an Approved Scanning Vendor (ASV)
> Level 3
> Organizations that process between 20,000–1 million online transactions annually
> Organizations that process fewer than 1 million total transactions annually
> Level 3 users are automatically enrolled in our Risk Management Program, which provides a customized and simplified experience based on various factors, including integration type. This may include completing one or more PCI DSS Self-Assessment Questionnaires (SAQs).
> Level 3 users must also complete quarterly network scans by an Approved Scanning Vendor (ASV).

Scope: Stripe's validation-level table for Levels 1–3 (Level 4 is on the earlier card). Level 1 is
validated by a QSA-led ROC (or its AOC); Levels 1 and 2 also carry quarterly ASV scans. Level 2
uses SAQ, AOC or ROC with SAQ A/A-EP/D documentation signed by a QSA or PCI-Certified ISA. Level 3
is the 20,000–1 million online band with fewer than 1 million total transactions, Risk Management
Program enrolment and quarterly ASV scans. These are Stripe's tier definitions and programme text,
not PCI SSC's.
