---
kind: source
fetched: 2026-12-27T21:23:20Z
published: 2026-06
source_url: https://www.pcisecuritystandards.org/faqs/1604
status: active
provenance: source-direct
---

# PCI SSC FAQ 1604 — Do ASV scans in SAQ A apply to merchants with webpages that redirect to TPSPs or include TPSPs' embedded iframes?

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council FAQ site on
2026-12-27 UTC (HTTP 200). The page carries the article number 1604 and the date line "June
2026". This FAQ resolves, from the Council itself, whether the SAQ A external-vulnerability-scan
requirement reaches a merchant that merely redirects to a processor. Quoted verbatim.

<span id="s1"></span>
> Do ASV scans in SAQ A apply to merchants with webpages that redirect to TPSPs or include TPSPs’ embedded iframes?
> Yes. SAQ A for PCI DSS v4.x includes requirements for external vulnerability scanning by a PCI SSC Approved Scanning Vendor (ASV) for merchant e-commerce webpages, even where payment processing is fully outsourced to a third party. Requirements 11.3.2 and 11.3.2.1 were added to SAQ A to address risks where a merchant’s webpage could be compromised and thereby result in compromise of the payment process.

Scope: **The authoritative open statement that SAQ A v4.x contains Requirements 11.3.2 and
11.3.2.1 (external ASV scanning) and that they apply even to a fully outsourced merchant**, with
the rationale that a compromised merchant page can compromise the payment process. It names the
requirement numbers but not their text (which is in the gated Standard).

<span id="s2"></span>
> Merchants with e-commerce webpages that complete SAQ A, even where payment processing is outsourced to TPSPs, still have responsibility for the PCI DSS requirements included in SAQ A, including the requirements for ASV scanning. This includes merchants with webpages that:
> Redirect transactions to a TPSP (or to another third-party redirection server which then redirects to a TPSP).
> Include a TPSP’s embedded iframe (or an iframe that includes another TPSP's iframe).

Scope: Establishes that **redirect merchants are inside the ASV-scan requirement**, not only
embedded-iframe merchants — including via an intermediate redirect server. This is the direct
contrast with the script-attack criterion (FAQ 1588), which excludes redirect merchants. A
redirect-based Checkout integration therefore still carries a quarterly-scan obligation.

<span id="s3"></span>
> PCI ASV scans for purposes of satisfying PCI DSS Requirement 11.3.2 must be performed by a PCI Approved Scan Vendor (ASV) listed as an Approved Scanning Vendor on the PCI SSC website, using the ASV scan solution from that vendor.

Scope: Establishes that the scan must be run by a PCI SSC-listed ASV using that vendor's solution —
not a self-run or non-listed scanner. It does not state the scan frequency here; the Council's
August 2024 blog states "at least once every three months".

<span id="s4"></span>
> The two-page ASV Resource Guide, created in 2024, provides information to help understand this requirement and how it applies to merchants, including those completing SAQ A.

Scope: Points to the Council's ASV Resource Guide (an open Document Library item not fetched
here) for application detail. The Guide's content is not quoted.
