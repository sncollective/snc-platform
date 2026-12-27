---
kind: source
fetched: 2026-12-27T21:20:30Z
version: "docs.stripe.com/security/guide — undated living document fetched 2026-12-27 (HTTP 200)"
source_url: https://docs.stripe.com/security/guide
status: active
provenance: source-direct
---

# Stripe — Security integration guide: additional spans (what is and is not card data; direct PAN handling; TLS on sub-resources)

Retrieval note: Fetched directly as HTML from Stripe's developer documentation on 2026-12-27 UTC
(HTTP 200). The earlier card `compliance-regimes-stripe-security-integration-guide.md` (fetched
2026-12-26) carries the shared-responsibility, low-risk-integration, TLS-1.2-floor,
third-party-JavaScript, webhook-hygiene and CSP-directive spans; those are cited from that card.
This card adds three scope-boundary spans that card does not carry. Stripe's text is Stripe's
guidance to merchants, not a PCI SSC requirement.

<span id="s1"></span>
> Stripe returns non-sensitive card information in the response to a charge request. This includes the card type, the last four digits of the card, and the expiration date. This information isn't subject to PCI compliance, so you can store any of these properties in your database. Additionally, you can store anything returned by our API.

Scope: Stripe's statement of the cardholder-data-environment boundary from the merchant's side:
the brand, last four digits and expiry returned by the API are non-sensitive and not subject to
PCI compliance, so storing them does not bring the merchant's database into the CDE. It is
Stripe's characterisation; the PCI SSC definition of account data (which excludes truncated PAN
under its own rules) is in the gated Standard.

<span id="s2"></span>
> Some business models require the intake of untokenized PANs on a payment page. If your business handles sensitive credit card data directly when accepting payments, you might be required to meet more than 300 security controls in PCI DSS. This might require you to purchase, implement, and maintain dedicated security software and hardware, and hire external auditors to support your annual assessment requirements.

Scope: Stripe's quantification of the cost of crossing the boundary (direct PAN intake → "more
than 300 security controls" and external auditors). It is the contrast that gives the
outsourced-model SAQ A its meaning; the "more than 300" figure is Stripe's, not PCI SSC's
requirement count.

<span id="s3"></span>
> Make sure any resources (for example, JavaScript, CSS, and images) are also served over TLS to avoid your customers seeing a mixed content warning in their browser.

Scope: Extends Stripe's TLS expectation from the page to its sub-resources. It does not mention
HSTS, certificate pinning or any specific TLS configuration beyond the 1.2+ floor on the earlier
card.
