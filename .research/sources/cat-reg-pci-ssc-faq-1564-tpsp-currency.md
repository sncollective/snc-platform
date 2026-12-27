---
kind: source
fetched: 2026-12-27T21:23:40Z
published: 2023-03
source_url: https://www.pcisecuritystandards.org/faqs/1564
status: active
provenance: source-direct
---

# PCI SSC FAQ 1564 — How does an entity report the results of a PCI DSS assessment for new requirements that are noted in PCI DSS as best practices until a future date?

Retrieval note: Fetched directly as HTML from the PCI Security Standards Council FAQ site on
2026-12-27 UTC (HTTP 200). Article Number 1564; date line "March 2023". Quoted verbatim. Its
future-dating mechanics have lapsed (all v4.x requirements have been required since 31 March 2025);
it is cited for the TPSP-assessment-currency rule, which is undated.

<span id="s1"></span>
> Where an entity relies on a third-party service provider (TPSP) to meet PCI DSS requirements on the entity's behalf, and:
> The TPSP has not yet been assessed against the new version of the standard,
> Or
> The TPSP has been assessed to the new version of the standard, but the assessment was prior to the effective date of new requirements that the TPSP is meeting on the entity's behalf, and did not include those new requirements,
> Then, providing that the TPSP has a current PCI DSS assessment (within the last 12 months) against a version that was current at the time of the assessment, the entity's assessor may mark those requirements upon which the entity relies as "Not Applicable."

Scope: Establishes the **12-month currency rule for a TPSP's assessment**: an entity may rely on
a TPSP to meet requirements on its behalf only where the TPSP's assessment is current — "within
the last 12 months". This is the basis for the annual AOC/SAQ refresh cadence applied to the
*processor's* evidence as well as the merchant's own attestation. The "Not Applicable" marking
mechanic it describes applied only during the future-dated transition.

<span id="s2"></span>
> In all cases, commencing on the effective date of new PCI DSS requirements, all new requirements applicable to an entity's assessment (including those met by a TPSP on the entity's behalf) must be fully considered as part of the entity's PCI DSS assessment.

Scope: Confirms that, after the effective date, requirements met by a TPSP on the entity's behalf
are still "fully considered" as part of the entity's assessment — the entity does not escape them
by outsourcing. It is the general form of the SAQ A position stated on the Coffee with the Council
card.
