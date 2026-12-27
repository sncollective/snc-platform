---
kind: source
fetched: 2026-12-27T21:21:05Z
published: 2025-03-10
source_url: https://blog.pcisecuritystandards.org/new-information-supplement-payment-page-security-and-preventing-e-skimming
status: active
provenance: source-direct
---

# PCI Perspectives — New Information Supplement: Payment Page Security and Preventing E-Skimming

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-27 UTC (HTTP 200). Posted by Alicia Malone on 10 Mar, 2025. Announces the information
supplement "Payment Page Security and Preventing E-Skimming – Guidance for PCI DSS Requirements
6.4.3 and 11.6.1". The supplement PDF itself sits in the login-gated Document Library and was
not read; this post is the Council's open description of it. Quoted verbatim.

<span id="s1"></span>
> The PCI Security Standards Council (PCI SSC) has introduced a new information supplement: “Payment Page Security and Preventing E-Skimming – Guidance for PCI DSS Requirements 6.4.3 and 11.6.1”. This document provides direction for merchants and service providers implementing controls to protect payment card data during e-commerce transactions.

Scope: Identifies the supplement by its exact title and purpose. It does not reproduce the
requirements or the guidance.

<span id="s2"></span>
> To combat these risks, PCI DSS v4.x includes Requirements 6.4.3 and 11.6.1, which aim to reduce the risk during e-commerce transactions. These requirements focus on ensuring that payment page scripts are properly authorized, checked for integrity, and monitored for tampering. Additionally, they address the need for careful management of both scripts and security-impacting HTTP headers to prevent unauthorized changes to webpages, whether in the server environment or as rendered in the consumer’s browser.

Scope: The Council's most detailed open description of 6.4.3 and 11.6.1 — adding, to the
authorisation/integrity/tamper triad, the management of **security-impacting HTTP headers** and
unauthorised changes to pages "as rendered in the consumer's browser". This is the textual basis
for treating CSP and other header integrity, and rendered-DOM tamper detection, as the subject
matter of 11.6.1. The requirement wording itself is in the gated Standard.

<span id="s3"></span>
> This guidance is intended for any entity that processes payment card transactions through e-commerce or with a webpage that can impact the security of e-commerce payments by using embedded iframes. The information supplement provides specific guidance for merchants and third-party service providers (TPSPs) working to meet PCI DSS Requirements 6.4.3 and 11.6.1.

Scope: The supplement's stated audience — e-commerce entities and web pages with embedded iframes
that can impact payment security. Read with FAQ 1588, a redirect-only merchant is outside the
SAQ A script criterion but its processor is inside 6.4.3/11.6.1 as the embedded-page provider.

<span id="s4"></span>
> It is important to note that the Council does not enforce compliance or determine whether specific implementations are compliant. Entities should collaborate with the organizations managing their compliance programs, such as acquirers or payment brands, to understand any specific compliance validation and reporting responsibilities.

Scope: Establishes that PCI SSC does not enforce compliance or rule on specific implementations;
the acquirer or payment brand does. It is why every catalogue entry resolves to "confirm with
the acquirer" rather than to a Council determination.

<span id="s5"></span>
> This information supplement provides supplemental guidance and does not add, extend, replace, or supersede requirements in any PCI SSC standard. While the current version of PCI DSS is v4.0.1 at the time of publication, the principles and practices outlined in this document may also apply to future versions.

Scope: Establishes the supplement's status as non-normative guidance and confirms v4.0.1 as the
current version at publication (March 2025). Guidance cannot be cited as a requirement.

<span id="s6"></span>
> In recent years, data breaches during e-commerce transactions, commonly known as e-skimming attacks, have increased significantly. As e-commerce platforms have become more complex and businesses have grown more reliant on external scripts, these attacks have become more common. Scripts running in consumers’ browsers are now a significant target for attackers seeking to steal payment card data.

Scope: The Council's threat rationale (browser-side script compromise) for the payment-page
requirements. Contextual; imposes no obligation.
