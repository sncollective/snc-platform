---
kind: source
fetched: 2026-12-26T13:50:00Z
version: "PCI Perspectives post 'FAQ Clarifies New SAQ A Eligibility Criteria for E-Commerce Merchants' — undated in page metadata (HTTP Last-Modified 2026-12-14); references FAQ 1588 (February 2025) and requirements taking effect 1 April 2025"
source_url: https://blog.pcisecuritystandards.org/faq-clarifies-new-saq-a-eligibility-criteria-for-e-commerce-merchants
status: active
---

# PCI Perspectives — FAQ Clarifies New SAQ A Eligibility Criteria for E-Commerce Merchants

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-26 UTC (HTTP 200). The page exposes no publication date in its markup; its content ties it
to the January–February 2025 SAQ A r1 publication (the Council's document-library RSS feed lists
"SAQ A" as updated Thu, 30 Jan 2025). Treated as the Council's own announcement of the Revision 1
criterion, not as a substitute for the gated PDF.

<span id="s1"></span>
> Specifically, the eligibility criteria in PCI DSS v4.0.1 SAQ A r1 states:
>
> The merchant has confirmed that their site is not susceptible to attacks from scripts that could affect the merchant's e-commerce system(s).

Scope: Confirms, from a second PCI SSC surface, the verbatim wording of the SAQ A r1 script
criterion and that it belongs to the "PCI DSS v4.0.1 SAQ A r1" revision. Does not enumerate the
other SAQ A eligibility criteria.

<span id="s2"></span>
> This update reflects our commitment to supporting the e-commerce community by providing clear, actionable guidance to help businesses meet new requirements under PCI DSS v4.0.1, which take effect on 1 April 2025.

Scope: Establishes the 1 April 2025 effective date for the v4.0.1 requirements the blog describes
as new (the future-dated requirements that became mandatory on that date). It does not state the
SAQ A r1 publication date itself, nor a grace period for switching from the earlier SAQ A.

<span id="s3"></span>
> Note that the SAQ A eligibility criteria only applies to e-commerce merchants with a webpage that includes a TPSP's/payment processor's embedded payment page/form (for example, one or more inline frame(s) (iframes)).
>
> This SAQ A eligibility criteria does not apply to e-commerce merchants with a webpage that redirects customers from the merchant's webpage to a TPSP/payment processor (for example, including but not limited to, with an HTTP 30x redirect, a meta redirect tag, or a JavaScript redirect) or e-commerce merchants that fully outsource payment functions to a TPSP/payment processor (for example, by providing customers with an email with a link to a TPSP's website to pay).

Scope: Restates FAQ 1588's scope rule: embedded-iframe merchants are inside the criterion;
redirect-to-processor and fully-outsourced merchants are outside it. Same limits as the FAQ —
this scopes one criterion, not the whole SAQ A.

<span id="s4"></span>
> Merchants should work closely with their TPSPs to obtain guidance about how to implement the TPSP's solution securely. Merchants should also check with their acquirer or relevant payment brands to confirm if SAQ A is the appropriate self-assessment questionnaire for their environment.

Scope: Records the Council's instruction that SAQ selection is confirmed with the acquirer or
payment brands. Does not set thresholds.
