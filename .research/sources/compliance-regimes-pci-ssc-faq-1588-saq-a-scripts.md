---
kind: source
fetched: 2026-12-26T13:50:00Z
published: 2025-02
source_url: https://www.pcisecuritystandards.org/faqs/1588
status: active
---

# PCI SSC FAQ 1588 — How does an e-commerce merchant meet the SAQ A eligibility criteria for scripts?

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council FAQ site on
2026-12-26 UTC (HTTP 200). The page carries the article number 1588 and the date line "February
2025". The PCI SSC's SAQ A v4.0.1 Revision 1 PDF itself is served from
`docs-prv.pcisecuritystandards.org`, which returned HTTP 403 to an anonymous fetch (the document
library is login-gated); the Revision 1 eligibility criterion is therefore quoted here from the
Council's own FAQ, which reproduces it verbatim, rather than from the PDF.

<span id="s1"></span>
> This FAQ is only intended to clarify the specific SAQ A eligibility criteria called out below. The contents of this FAQ should not be interpreted to impact or contradict any other eligibility criteria in SAQ A or in any other SAQ.
>
> PCI DSS v4.0.1 Self-Assessment Questionnaire (SAQ) A r1 includes the following eligibility criteria for e-commerce channels:
>
> The merchant has confirmed that their site is not susceptible to attacks from scripts that could affect the merchant's e-commerce system(s). *

Scope: Establishes the exact wording of the new script-attack eligibility criterion that SAQ A
Revision 1 adds for e-commerce channels. It does not by itself say which numbered PCI DSS
requirements remain as line items inside SAQ A r1; see [s4](#s4) for how the FAQ positions
6.4.3 and 11.6.1 relative to the criterion.

<span id="s2"></span>
> The above SAQ A eligibility criteria only applies to e-commerce merchants with a webpage that includes a TPSP's/payment processor's embedded payment page/form (for example, one or more inline frame(s) (iframes)).

Scope: Limits the new criterion's applicability to merchants who embed the payment page or form
(an iframe) inside their own webpage. It does not address any other SAQ A eligibility criterion
(e.g. fully outsourced cardholder-data functions).

<span id="s3"></span>
> The above SAQ A eligibility criteria does not apply to e-commerce merchants with a webpage that redirects customers from the merchant's webpage to a TPSP/payment processor (for example, including but not limited to, with an HTTP 30x redirect, a meta redirect tag, or a JavaScript redirect) or e-commerce merchants that fully outsource payment functions to a TPSP/payment processor (for example, by providing customers with an email with a link to a TPSP's website to pay).

Scope: Confirms that a merchant whose own page redirects the customer to a third-party-hosted
payment page (HTTP 30x, meta refresh, or JavaScript redirect) is outside the script-attack
criterion entirely. The carve-out speaks only to this one criterion, not to SAQ A eligibility as
a whole.

<span id="s4"></span>
> The merchant can confirm that the merchant's webpage is not susceptible to script attacks by either:
>
> Using techniques such as, but not limited to, those detailed in PCI DSS Requirements 6.4.3 and 11.6.1 to protect the merchant's webpage from scripts targeting account data. These techniques may be deployed by the merchant or a third party.
>
> Or
>
> Obtaining confirmation from the merchant's PCI DSS compliant TPSP/payment processor providing the embedded payment page/form(s) that, when implemented according to the TPSP's/payment processor's instructions, the TPSP's/payment processor's solution includes techniques that protect the merchant's payment page from script attacks.

Scope: Shows that Requirements 6.4.3 (script management) and 11.6.1 (payment-page script
tamper detection) are referenced in SAQ A r1 as *techniques* an embedding merchant may use, or
may inherit from its processor, to satisfy the criterion. The FAQ does not print the SAQ A
requirement table, so the exact disposition of 6.4.3/11.6.1 as line items must be confirmed
against the PDF or the acquirer rather than inferred from this text.

<span id="s5"></span>
> A provider of third-party scripts is not considered a third-party service provider (TPSP) for purposes of SAQ A, if the provider's only service is providing scripts not related to payment processing and where those scripts cannot impact the security of cardholder data and/or sensitive authentication data.

Scope: Defines when a non-payment script vendor (e.g. an analytics or chat widget) falls
outside the TPSP definition for SAQ A purposes — only when its scripts cannot impact the
security of cardholder data. It does not relieve the merchant of the underlying script-attack
criterion in [s1](#s1).

<span id="s6"></span>
> Merchants should continue to consult with their compliance-accepting entity, the entity to which the SAQ will be submitted (typically, an acquirer (merchant bank) or the payment brands), to determine if the merchant is required to submit an SAQ, and if so, which SAQ is appropriate for the merchant's environment.

Scope: Establishes that the obligation to submit an SAQ at all, and which one, is set by the
merchant's acquirer or the payment brands, not by PCI SSC. Does not specify any brand's
validation thresholds (see the Stripe guide card for Stripe's summary).
