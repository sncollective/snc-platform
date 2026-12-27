---
kind: source
fetched: 2026-12-27T21:21:05Z
published: 2025-03-26
source_url: https://blog.pcisecuritystandards.org/coffee-with-the-council-podcast-guidance-for-pci-dss-e-commerce-requirements-effective-after-31-march-2025
status: active
provenance: source-direct
---

# PCI Perspectives — Coffee with the Council Podcast: Guidance for PCI DSS E-commerce Requirements Effective After 31 March 2025 (transcript)

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-27 UTC (HTTP 200). Posted by Alicia Malone on 26 Mar, 2025; the page carries the
transcript of a conversation between Malone and Lauren Holloway, PCI SSC Director of Data
Security Standards, one week after the "Payment Page Security and Preventing E-Skimming"
information supplement and the SAQ A Revision 1 were issued. It is the Council's own plain
statement of *what changed in SAQ A r1* and is the strongest open evidence of the removal of
6.4.3, 11.6.1 and 12.3.1 from SAQ A; the Revision 1 PDF itself remains login-gated and was not
read. Speaker names are omitted from the quotations; every quotation is otherwise verbatim.

<span id="s1"></span>
> Well, there are 64 new requirements that were released in PCI DSS and 51 of them are future-dated. So, the future-dated requirements are effective, as Alicia said, on the 31st of March 2025. Requirements 6.4.3 and 11.6.1, that she mentioned, for e-commerce environments are part of these future-dated requirements.

Scope: Establishes the v4 counts (64 new requirements, 51 future-dated) and that 6.4.3 and 11.6.1
were among the future-dated requirements effective 31 March 2025. It does not enumerate the 51.

<span id="s2"></span>
> The future-dated requirements have been in the standard since March of 2022 as “best practices” until the 31st of March 2025. After this 2025 date, these requirements are required, and they must be fully considered during a PCI DSS assessment.

Scope: Confirms that, after 31 March 2025, the formerly future-dated requirements are mandatory
and must be "fully considered" in any assessment. Read with [s5](#s5), "fully considered" for
an SAQ A merchant happens through the eligibility criterion, not through the removed line items.

<span id="s3"></span>
> So, Requirements 6.4.3 and 11.6.1 were added to PCI DSS version 4.0 originally, and now version 4.0.1, to reduce the risk of e-skimming attacks during e-commerce transactions. These requirements focus on ensuring that payment page scripts are properly authorized, checked for integrity, and monitored for tampering, and to prevent unauthorized changes to web pages.

Scope: The Council's open one-sentence summary of what 6.4.3 and 11.6.1 require — script
authorisation, integrity checking, tamper monitoring, and prevention of unauthorised web-page
changes. It is a summary, not the requirement text; the requirement text is in the gated Standard.

<span id="s4"></span>
> This document is intended for any entity that processes payment card transactions through e-commerce via embedded iframes or with a web page that can impact security of e-commerce payments. The information supplement provides specific guidance for merchants and third-party service providers working to meet PCI DSS Requirements 6.4.3 and 11.6.1.

Scope: Establishes the intended audience of the e-skimming information supplement (embedded-iframe
merchants and any web page that can impact payment security). It does not itself say whether a
redirecting merchant is inside or outside that audience; FAQ 1588 does (for the SAQ A criterion).

<span id="s5"></span>
> Well, before I go into that, it's important to remember that SAQ A includes only the PCI DSS requirements that are applicable to merchants with account data functions completely outsourced to PCI DSS compliant third parties where the merchant is retaining only paper reports or receipts with account data. And SAQ A merchants are either e-commerce merchants or they may be mail order, telephone order merchants. Basically, they're all card-not-present merchants. And these merchants don't store, process, or transmit any account data in electronic form on their systems or premises. So, the changes we made to SAQ A recently were to remove these two PCI DSS Requirements 6.4.3 and 11.6.1 for payment page security. And we also removed Requirement 12.3.1 for a targeted risk analysis because this targeted risk analysis was only there to support Requirement 11.6.1.

Scope: **The SAQ A scope definition and the Revision 1 change, in the Council's words.** SAQ A
is for card-not-present merchants with account-data functions *completely outsourced*, retaining
only paper, storing/processing/transmitting no account data electronically. SAQ A r1 *removed*
6.4.3, 11.6.1 and 12.3.1. This is the open-source basis for treating those three as absent from
the SAQ A r1 line-item table; the table itself was not read.

<span id="s6"></span>
> We also added an eligibility criteria for merchants to confirm that their site is not susceptible to attacks from scripts that could affect the merchant's e-commerce systems.

Scope: Confirms the Revision 1 *addition*: the script-attack eligibility criterion (quoted
verbatim from FAQ 1588 on the earlier card). Removal of the two requirements and addition of the
criterion are the two halves of the same revision.

<span id="s7"></span>
> Now, these techniques may be deployed by the merchant, or they could be deployed by a third party. Alternatively, the merchant can obtain confirmation from the merchant's PCI DSS compliant third-party service provider, or payment processor, that is providing the embedded iframe.

Scope: Confirms the two ways to satisfy the criterion — deploy the 6.4.3/11.6.1 techniques
(oneself or via a third party), or obtain the embedding processor's written confirmation. It is
the same content as FAQ 1588 [s4], from a second Council surface.

<span id="s8"></span>
> Now, it's important to note that these requirements were only removed from SAQ A, and they are still in the standard.

Scope: The load-bearing boundary statement: 6.4.3 and 11.6.1 remain in PCI DSS v4.0.1 for every
other assessment instrument (SAQ A-EP, SAQ D, ROC, service providers). An SAQ A merchant's
*processor* is still assessed against them; the merchant's exposure is through the eligibility
criterion and its processor's confirmation, not through a direct line item.
