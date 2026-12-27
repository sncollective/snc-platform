---
kind: source
fetched: 2026-12-27T21:21:05Z
published: 2026-11-10
source_url: https://blog.pcisecuritystandards.org/pci-ssc-publishes-new-guidance-on-understanding-pci-dss-third-party-service-providers
status: active
provenance: source-direct
---

# PCI Perspectives — PCI SSC Publishes New Guidance on Understanding PCI DSS Third-Party Service Providers

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council blog on
2026-12-27 UTC (HTTP 200). Posted by Alicia Malone on 10 Nov, 2026. Announces the information
supplement "Understanding PCI DSS Service Providers". The supplement PDF sits in the login-gated
Document Library and was not read; this post is the Council's open summary of its highlights,
and it is the only open primary source in the fetch set that spells out the content of
Requirements 12.8 and 12.9. Quoted verbatim.

<span id="s1"></span>
> The PCI Security Standards Council (PCI SSC) has released a new information supplement, Understanding PCI DSS Service Providers, to help merchants, service providers, assessors, and acquirers understand PCI DSS requirements and expectations for relationships between customers and third-party service providers (TPSPs). The Council developed this guidance in partnership with the PCI SSC Board of Advisors and Global Executive Assessor Roundtable (GEAR) and in response to questions received about TPSP relationships.

Scope: Identifies the supplement and its audience. It does not reproduce requirements.

<span id="s2"></span>
> Explaining related PCI DSS Requirements – A customer using TPSPs has to manage and monitor them in accordance with Requirement 12.8. This requirement specifies maintaining lists of TPSPs, having written agreements with them, performing due diligence before engagement, monitoring TPSPs’ PCI DSS compliance status at least once every 12 months, and recording which PCI DSS requirements are managed by a TPSP, which are managed by the customer, and any shared requirements. In addition, Requirement 12.9 specifies that a TPSP acknowledges its responsibility to customers in writing and supports its customers’ requests for information. Requirements 12.8 and 12.9 are designed to work together.

Scope: **The open PCI SSC statement of what Requirements 12.8 and 12.9 require:** a TPSP list,
written agreements, pre-engagement due diligence, monitoring each TPSP's compliance status *at
least every 12 months*, and a written allocation of which requirements the TPSP, the customer, or
both manage; and the TPSP's written acknowledgement of responsibility to its customers with
support for information requests. The requirement wording is in the gated Standard; this is the
Council's summary. These requirements bind the *customer* of a TPSP — the operator — directly.

<span id="s3"></span>
> Clarifying expected evidence – When a TPSP meets one or more PCI DSS requirements for customers or can impact the security of a customer’s environment, the TPSP is expected to provide its customers evidence that the TPSP meets the PCI DSS requirements applicable to its service.

Scope: Establishes the evidence expectation: a processor that meets requirements on a merchant's
behalf is expected to give the merchant evidence (an AOC — see [s7](#s7) and the FAQ 1568 card)
that it meets the requirements applicable to its service. It is "expected", not "shall".

<span id="s4"></span>
> Defining "Impact Security" – This term applies to those TPSPs with services that operate within customer environments, for example managed network services, remote administration, hosting, or backup services. The guidance gives examples of services that can impact security and services that generally do not.

Scope: Defines "impact security" as services operating *within* the customer's environment (hosting,
managed network, remote admin, backup). A hosted payment page on the processor's own origin is not
in the customer environment; the examples of what generally does not impact security are in the
gated supplement and are not quoted.

<span id="s5"></span>
> Determining who is a TPSP – A decision flow for readers to walk through to help determine whether a given provider is a TPSP.

Scope: Notes that the supplement carries a TPSP decision flow (not reproduced). For SAQ A
purposes, FAQ 1588 supplies the non-payment-script-vendor exclusion.

<span id="s6"></span>
> Distinguishing Multi-Tenant Service Providers and Nested Service Providers – The guidance explains what distinguishes a multi-tenant service provider and how administrative control is the deciding factor, defines a nested TPSP and explains how responsibility flows when there are nested TPSPs.

Scope: Notes the multi-tenant and nested-TPSP concepts (administrative control as the deciding
factor; responsibility flow through nested providers). Relevant to a processor that itself
sub-contracts; the detail is in the gated supplement.

<span id="s7"></span>
> Outlining the TPSP Management Lifecycle – Sets out seven steps, including identifying TPSPs, determining which services can impact the security of the customer environment, documenting how responsibilities are allocated, and monitoring TPSPs’ PCI DSS compliance status.
> Identifying Customer and TPSP Responsibilities – Includes examples of how responsibilities can be split between a customer and a TPSP, and details about the TPSP's Attestation of Compliance (AOC).

Scope: The seven-step TPSP management lifecycle (identify → assess impact → allocate → monitor)
and the role of the TPSP's AOC as the artefact that evidences which requirements the TPSP meets.
The steps and examples are in the gated supplement.

<span id="s8"></span>
> This information supplement does not replace or supersede requirements in any PCI SSC standard. Organizations with questions about their own compliance obligations should contact their acquirer, payment brand, or the organization that manages their compliance program.

Scope: The supplement's non-normative status and the Council's standing direction to confirm
obligations with the acquirer or payment brand.
