---
kind: source
fetched: 2026-12-27T21:21:06Z
published: 2024-08-20
source_url: https://blog.pcisecuritystandards.org/now-is-the-time-for-organizations-to-adopt-the-future-dated-requirements-of-pci-dss-v4-x
status: active
provenance: source-direct
---

# PCI Perspectives — Now is the Time for Organizations to Adopt the Future-Dated Requirements of PCI DSS v4.x (Q&A)

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-27 UTC (HTTP 200). Posted by Alicia Malone on 20 Aug, 2024. A Q&A between Jeremy King,
PCI SSC Regional VP for Europe, and Michael Aminzade of VikingCloud (a QSA company). Speaker
attribution matters: statements are attributed in each Scope note; a QSA's statement is not a PCI
SSC requirement, but King's rejoinders are the Council's. Quoted verbatim with speaker names
omitted from the quotations.

<span id="s1"></span>
> As of 31 March 2024, the PCI Security Standards Council (PCI SSC) officially retired PCI DSS v3.2.1. The only currently active versions of the standard are PCI DSS v4.0 and v4.0.1, which henceforth will be referred to as PCI DSS v4.x. For further clarification, please refer to Frequently Asked Question (FAQ) 1328, “Where can I find the current version of PCI DSS?”

Scope: Establishes the version landscape as of August 2024 — v3.2.1 retired, v4.0 and v4.0.1 the
only active versions. Page-level context, attributed to the post's framing.

<span id="s2"></span>
> Of the 64 new requirements, 51 are future-dated and will be effective as of 31 March 2025. And now, PCI DSS v4.0.1 was released as a limited revision in June 2024 with minor updates and to provide further clarification and guidance for the requirements.

Scope: A QSA's restatement of the 64/51 counts and the June 2024 v4.0.1 limited revision. The
counts are corroborated by PCI SSC's own Director of Data Security Standards on the Coffee with the
Council card.

<span id="s3"></span>
> In PCI DSS v4.x, e-commerce merchants completing Self-Assessment Questionnaire (SAQ) A are now expected to undertake vulnerability scans at least once every three months by an Approved Scanning Vendor (ASV). When utilizing TPSPs to provide and manage a merchant’s e-commerce solution, this compliance requirement must be included, and the merchant must demonstrate that it is being done on their behalf, especially when there are multiple TPSPs providing different services within an e-commerce solution.

Scope: **The open primary-source statement of the SAQ A ASV-scan cadence — "at least once every
three months" — and of the rule that when TPSPs run the e-commerce solution the merchant must
demonstrate the scans are being done on its behalf.** Attributed to a QSA (VikingCloud), not to
PCI SSC; the requirement itself (11.3.2) and its reach to redirect merchants is confirmed by PCI
SSC in FAQ 1604 and in [s4](#s4).

<span id="s4"></span>
> Yes, and in fact, the Council recently published a new Resource Guide: Vulnerability Scans and Approved Scanning Vendors for anyone with questions about ASV scans, with a focus on Self-Assessment Questionnaire (SAQ) A merchants since they are completing PCI DSS Requirement 11.3.2 for the first time.

Scope: PCI SSC's (Jeremy King's) confirmation that **SAQ A merchants are completing Requirement
11.3.2 for the first time** in v4.x — the Council's own attribution of the ASV scan to SAQ A. It
points to the open "Vulnerability Scans and Approved Scanning Vendors" Resource Guide (not fetched
here).

<span id="s5"></span>
> Another new requirement for PCI DSS v4.x is requirement 12.5.2 which requires the organization to undertake an annual scope confirmation exercise.

Scope: A QSA's statement of Requirement 12.5.2 (annual scope confirmation). Corroborated as a
genuine v4.x requirement by the Council speaker's agreement in [s6](#s6); the requirement text is
in the gated Standard. It is catalogued as a scope-boundary control.

<span id="s6"></span>
> Yes, I was really pleased to see scoping become an actual requirement. Organizations do need to validate all parts of their PCI DSS scope every year. Because in this ever-evolving world of payments, things are changing all the time. And that leads right into documenting roles and responsibilities. Knowing where and how you are managing cardholder data, and that your staff are correctly trained, that really is common sense, isn't it?

Scope: PCI SSC's (Jeremy King's) affirmation that annual scope validation is now a requirement and
is tied to roles/responsibilities and cardholder-data knowledge. It does not give the requirement
number (the QSA gives 12.5.2).

<span id="s7"></span>
> This continues to grow in importance across our global industry landscape. We continue to see the importance and dependency merchants have on their digital supply chains and the importance these pose to their ability to operate. Their Third-Party Service Providers (TPSPs) need to ensure they are supporting their customers’ compliance transition to PCI DSS v4.x.

Scope: A QSA's supply-chain rationale for TPSP dependence. Contextual; the TPSP obligations
themselves (12.8/12.9) are on the TPSP-guidance card.
