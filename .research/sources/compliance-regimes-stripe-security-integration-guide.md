---
kind: source
fetched: 2026-12-26T13:50:00Z
version: "docs.stripe.com/security/guide — undated living document fetched 2026-12-26 (HTTP 200)"
source_url: https://docs.stripe.com/security/guide
status: active
---

# Stripe — Security integration guide (shared PCI responsibility, TLS, third-party scripts, webhooks, CSP)

Retrieval note: Fetched directly as HTML from Stripe's developer documentation on 2026-12-26 UTC
(HTTP 200). Undated living page. Quotes are Stripe's guidance to merchants integrating Stripe;
they are not PCI SSC requirements, but they describe the controls Stripe expects around its
hosted products.

<span id="s1"></span>
> PCI compliance is a shared responsibility and applies to both Stripe and your business:
> Stripe is certified annually by an independent PCI Qualified Security Assessor (QSA) as a PCI Level 1 Service Provider meeting all PCI requirements.
> As a business accepting payments, you must do so in a PCI-compliant manner, and annually attest to this compliance.

Scope: Establishes the two-sided responsibility — Stripe is a Level 1 service provider; the
merchant must still attest annually. Does not name the SAQ type; that is in Stripe's PCI guide
card.

<span id="s2"></span>
> Many business models don't need to handle sensitive card data. You can instead use one of our low risk payment integrations to securely collect and transmit payment information directly to Stripe without it passing through your servers, reducing your PCI obligations.

Scope: Establishes that "low risk" integrations route card data directly to Stripe so it never
passes through the merchant's servers, which is the property that reduces the merchant's PCI
obligations. Does not itself say which SAQ applies.

<span id="s3"></span>
> Payment pages must use a recent version (TLS 1.2 or above) because it significantly reduces the risk of man-in-the-middle attacks for both you and your customers.

Scope: Establishes the TLS floor Stripe states for payment pages. Applies to the merchant's own
pages that lead into payment; Stripe's hosted Checkout page is Stripe's responsibility.

<span id="s4"></span>
> Including JavaScript from other sites makes your security dependent on theirs and poses a security risk. If they're ever compromised, an attacker could execute arbitrary code on your page. In practice, many sites use JavaScript for services like Google Analytics, even on secure pages. Nonetheless, we recommend trying to minimize it.

Scope: Stripe's own rationale for minimising third-party JavaScript. It is advisory ("recommend"),
not a stated requirement, and does not say a site with zero third-party scripts is exempt from any
SAQ criterion.

<span id="s5"></span>
> If you're using webhooks, use TLS for the endpoint to avoid traffic being intercepted and having notifications altered (sensitive information is never included in a webhook event). You must also verify webhook signatures and allowlist Stripe's IP addresses to make sure that every Stripe webhook you receive is sent exclusively by Stripe.

Scope: Establishes webhook hygiene (TLS endpoint, signature verification, IP allowlist) as
Stripe's stated expectation. Does not specify an implementation library or rotation behaviour.

<span id="s6"></span>
> If you've deployed a Content Security Policy, the full set of directives for Stripe products are: Checkout … frame-src, https://checkout.stripe.com script-src, https://checkout.stripe.com img-src, https://*.stripe.com

Scope: Establishes the CSP directives Stripe lists for Checkout — relevant only if Checkout is
*embedded* in the merchant's page (frame-src/script-src on checkout.stripe.com). The source
renders this as a table whose columns (Checkout, Connect embedded components, Stripe.js, Link,
Crypto) and rows (connect-src, frame-src, script-src, img-src) are flattened here into text; the
directive hostnames are verbatim. A redirect to a Stripe-hosted page needs no such directives on
the merchant's origin; the quote does not say that, so the inference is the synthesis's and must
be flagged as such.
