---
kind: source
fetched: 2026-12-27T21:21:05Z
published: 2024-03-27
source_url: https://blog.pcisecuritystandards.org/pci-dss-v4-whats-new-with-self-assessment-questionnaires
status: active
provenance: source-direct
---

# PCI Perspectives — PCI DSS v4: What's New with Self-Assessment Questionnaires (Q&A with PCI SSC's Director of Data Security Standards)

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-27 UTC (HTTP 200). Posted by Alicia Malone on 27 Mar, 2024; a Q&A with Lauren Holloway,
PCI SSC Director of Data Security Standards. This is the Council's own open summary of the
control areas *added to each SAQ* for v4 — including SAQ A — and is the closest open primary
source to the gated SAQ A requirement table. It explicitly says it is not all-inclusive; the SAQ
A v4.0.1 Revision 1 PDF (January 2025) remains login-gated and was not read. Quoted verbatim.

<span id="s1"></span>
> The SAQs have been updated to reflect the PCI DSS v4 requirements updates, so that the requirement wording in the SAQs now mirrors that which is used in the standard, and the SAQ reporting responses are aligned with the PCI DSS v4 Report on Compliance template. Additionally, each SAQ contains new guidance to support organizations completing the self-assessment process. For more details about general changes made to all SAQs, see SAQ Instructions and Guidelines - Appendix A: How SAQs Changed for PCI DSS v4.0.

Scope: Establishes that SAQ wording mirrors the standard and that each SAQ carries its own
guidance. It does not reproduce any requirement text.

<span id="s2"></span>
> Yes, all SAQs include additional requirements for PCI DSS v4 to ensure the SAQ continues to address the evolving threat landscape.
> Some of the additional requirements are noted as being best practices until 31 March 2025, after which they must be fully considered as part of a PCI DSS v4 assessment. Before 31 March 2025, future-dated requirements that are not yet implemented can be marked as "Not Applicable" and documented in Appendix C: Explanation of Requirements Noted as Not Applicable in the SAQ.
> Many of the additional requirements are effective immediately for PCI DSS v4 assessments.

Scope: Establishes the two-tier timing in the v4 SAQs: future-dated requirements were "best
practices" (markable "Not Applicable" with an Appendix C explanation) only until 31 March 2025,
after which they must be fully considered; other additions were effective immediately. As of the
fetch date the 31 March 2025 transition has passed, so no v4 SAQ A requirement is optional on
timing grounds.

<span id="s3"></span>
> Examples of requirements added to each SAQ are summarized below.
> Note: This is not an all-inclusive list of new requirements. The following provides an overview of the control areas addressed by the additional requirements. Please review the relevant SAQ(s) documents to see details of all updates.

Scope: The Council's own caveat that the per-SAQ lists below are overviews of control areas, not
the requirement tables. Any count derived from them is a count of *added control areas*, not of
SAQ A line items.

<span id="s4"></span>
> SAQ A – Summary of new requirements:
> Requirement 3 – Policies and procedures for data retention and protection of stored account data if merchant has paper records that include account data (receipts, paper reports, etc.).
> Requirement 6 – Identify and manage security vulnerabilities. Supports Requirement 6.3.3, which was already included in SAQ A, to install applicable security patches and updates.
> Requirements 6 and 11 – Protect merchant websites from unauthorized payment page script activity. Applies to merchant websites with an embedded payment page/form (e.g., iframe) provided by a third-party service provider (TPSP)/payment processor.
> Requirement 8 – Secure passwords/passphrases if passwords/passphrases are used.
> Requirement 9 – Secure media with cardholder data if merchant has paper records that include account data (receipts, paper reports, etc.).
> Requirement 11 – External vulnerability scans performed by a PCI Approved Scanning Vendor (ASV). Applies to merchant websites that redirect payment transactions to a TPSP (Third Party Service Provider) (e.g., URL redirect) or with an embedded payment page/form provided by a TPSP (e.g., iframe).

Scope: The six control areas PCI SSC says were added to SAQ A for v4: paper-record retention and
protection (Req 3 and Req 9), vulnerability management supporting 6.3.3 patching (Req 6), payment
page script protection for *embedded* forms (Reqs 6 and 11), password/passphrase security (Req 8),
and **ASV external vulnerability scans (Req 11) that apply to redirect merchants and embedded-iframe
merchants alike**. Note the asymmetry the text itself draws: script protection is scoped to
embedded forms, ASV scans are not. This is the March 2024 (pre-Revision 1) picture; the January
2025 SAQ A r1 then removed the two script requirements and added the eligibility criterion (see
the Coffee with the Council card).

<span id="s5"></span>
> SAQ D for Service Providers is the ONLY SAQ for SAQ-eligible service providers. All other SAQs are for merchant use only.
> If any requirement is not applicable for a given service provider’s environment, it can be marked as “Not Applicable” in the SAQ and described in Appendix C: Explanation of Requirements Noted as Not Applicable.

Scope: Establishes that SAQ A (like every SAQ other than SAQ D for Service Providers) is a
*merchant* instrument, and the "Not Applicable" + Appendix C convention for non-applicable
requirements. A payment processor is assessed under SAQ D-SP or a ROC, never SAQ A.

<span id="s6"></span>
> To make sure your organization is prepared for what is new in PCI DSS v4 SAQs, perform a gap analysis to understand your PCI DSS status in relation to the new requirements.
> If you need help understanding whether your organization is eligible or required to complete an SAQ, and which SAQ is appropriate for your environment, contact your merchant bank (acquirer), the applicable payment brand(s), or other compliance entity.

Scope: The Council's recommended steps (gap analysis; confirm SAQ selection with the acquirer or
payment brands). It does not itself set any threshold.

<span id="s7"></span>
> For detailed guidance on what is new in the SAQs, read the SAQ Instructions and Guidelines.
> To understand how to meet the new requirements, you can find detailed guidance, best practices, and implementation examples in the requirements’ Guidance Column in the Standard.

Scope: Points to the two gated documents (SAQ Instructions and Guidelines; the Standard's
Guidance column) for requirement-level detail. Neither is open; the catalogue marks them as
gated slots rather than reconstructing them.
