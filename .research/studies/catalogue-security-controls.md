# Catalogue of Application and Infrastructure Security Controls: OWASP ASVS 5.0.0, NIST CSF 2.0 and NIST SP 800-53 Rev. 5, with the Official Open Crosswalks to ISO/IEC 27001:2022, CIS Controls v8.1 and PCI DSS v4.0.1, and the Gated SOC 2 Trust Services Criteria

## Question and Bounds

This study asks what the *complete* control content of three open primary frameworks is — OWASP ASVS 5.0.0, NIST CSF 2.0 and NIST SP 800-53 Rev. 5 — and which official, open crosswalks connect those frameworks to each other and to four standards whose full text is registration- or paywall-gated: the AICPA Trust Services Criteria (SOC 2), ISO/IEC 27001:2022, CIS Critical Security Controls v8.1 and PCI DSS v4.0.1. It is a reference catalogue, not an assessment.

**Bounds.**

- **Zero applicability filtering.** Nothing is omitted, downgraded, or advised to be skipped on account of any organization's size, launch stage or technology stack. Levels (ASVS L1–L3), Implementation Groups (CIS IG1–IG3), Tiers (CSF) and withdrawn-status flags are recorded as the sources define them and are not applied to any adopter.
- **Primary sources only, pinned and fetched on 2026-12-27 UTC**: the ASVS 5.0.0 release CSV; NIST CSWP 29 (CSF 2.0) and the CSF 2.0 Reference Tool export of all Informative References; the NIST OSCAL catalog of SP 800-53 Rev. 5; five NIST OLIR catalog records covering the four export crosswalks, including two ISO/IEC submissions; and the PCI Security Standards Council's announcement of its own PCI DSS v4.0.1 ↔ CSF 2.0 mapping. Earlier verified cards for the AICPA, ISO/IEC and CIS public pages are cited where they carry the gating evidence; they were not edited.
- **Gated texts are not read.** For the four gated standards only the *identifiers* that official open mappings carry are catalogued, with each mapping's provenance; no criterion, Annex A control, Safeguard or requirement text is quoted, and drop-in slots are specified for the case where local copies are later supplied.
- **Stopping condition.** All three open catalogues complete and programmatically verified against the raw files; all four gated-standard crosswalks recorded with their OLIR provenance; and the structural, scope, numbering, version and verification-model divergences among the frameworks recorded in one place.

**Evidence provenance.**

- **OWASP ASVS 5.0.0.** The official release CSV, 345 requirements in 17 chapters ([ASVS CSV](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s1), [census](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s19)); framework text on scope, levels and the 4.0.3 → 5.0.0 changes from the earlier card ([ASVS framework](../sources/compliance-soc-owasp-asvs-5-framework.md#s5)).
- **NIST CSF 2.0.** The official publication's CSF Core ([CSF 2.0 Core](../sources/cat-sec-nist-csf-20-core-pdf.md#s1)) and the Reference Tool export that carries the Informative References ([export](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1)), cross-verified statement by statement ([comparison](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)).
- **NIST SP 800-53 Rev. 5.** The OSCAL catalog at version 5.2.0 ([OSCAL metadata](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1)), with its withdrawal markers checked against the 2020 print PDF ([withdrawal census](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)).
- **OLIR records.** referenceId 183 (PCI DSS), 185 (CIS), 186 (SP 800-53), and 154 plus 218 (two ISO/IEC 27001 submissions) ([183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1), [185](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s2), [186](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s3), [154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4), [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5)); NIST's listing and disclaimer page ([page](../sources/cat-sec-nist-csf-informative-references-page.md#s2)).
- **PCI SSC.** The Council's blog announcement of its Board of Advisors mapping ([PCI blog](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s2)).
- **Gating evidence for AICPA, ISO/IEC and CIS** is carried by the earlier cards ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8), [ISO/IEC](../sources/compliance-soc-iso-27001-2022.md#s1), [CIS](../sources/compliance-soc-cis-controls-v8-1.md#s1)).

## 1. Scope, Provenance & Open vs. Gated Source Matrix

### 1.1 What this catalogue is and is not

It is a stack-agnostic inventory: every ASVS requirement, every CSF 2.0 Function, Category and Subcategory, and every SP 800-53 Rev. 5 base control, each with its exact identifier, its text as the source prints it, and its level or status as the source assigns it; plus every crosswalk identifier that NIST's export attaches to a CSF 2.0 Subcategory for SP 800-53, ISO/IEC 27001:2022, PCI DSS and CIS Controls v8.1. It is not a mapping among ASVS, CSF and SP 800-53 beyond what NIST itself publishes (CSF ↔ SP 800-53), and it is not an applicability guide: where a source defines levels, groups or tiers, they are reproduced without recommendation.

### 1.2 Source matrix

| Source | Status | Surface fetched (exact) | Version pin | Card |
|---|---|---|---|---|
| OWASP ASVS 5.0.0 — release CSV | **Open** | `raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv` (HTTP 200, 105,100 B, sha256 `98c8fe91…`) | git blob `4b643b43…`, identical on branch `v5.0.0` and tag `v5.0.0_release`; the URL's `v5.0.0` is a *branch* whose head moved on 2026-12-02, so the tag or blob is the durable pin ([ref](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s1)) | [spans s1–s19](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s1) |
| NIST CSF 2.0 — NIST CSWP 29 (PDF) | **Open** (official publication) | `nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf` (HTTP 200, 1,518,858 B, sha256 `3c31f46f…`) | February 26, 2024 ([Appendix A](../sources/cat-sec-nist-csf-20-core-pdf.md#s1)) | [spans s1–s8](../sources/cat-sec-nist-csf-20-core-pdf.md#s1) |
| NIST CSF 2.0 — Reference Tool export, "all Informative References" (xlsx) | **Open**, tool-generated | `csrc.nist.gov/extensions/nudp/services/json/csf/download?olirids=all` (HTTP 200, 146,546 B, sha256 `a4381f9f…`; served as Excel despite the path) | "Generated Date" serial 46383.68 = 2026-12-27, "Change Log: Final"; NIST calls it "a user generated version of the Core versus an official NIST publication" ([Read Me](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1), [title](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s2)) | [spans s1–s11](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1) |
| NIST SP 800-53 Rev. 5 — OSCAL catalog (JSON) | **Open** | `raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json` (HTTP 200, 10,448,237 B, sha256 `64ca6b41…`) | `metadata.version` 5.2.0, last-modified 2026-10-22, OSCAL 1.2.3 ([metadata](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1), [revisions](../sources/cat-sec-nist-sp800-53r5-oscal.md#s2)) | [spans s1–s25](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1) |
| NIST OLIR catalog — records 183, 185, 186, 154, 218 | **Open** (REST behind the public catalog page) | `csrc.nist.gov/extensions/nudp/services/json/olir/informative-reference-catalog/details/{183,185,186,154,218}` (HTTP 200 each) | records as posted 2025-07-18 to 2026-07-09 ([summary](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s6)) | [spans s1–s6](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1) |
| NIST "CSF 2.0 Informative References" page | **Open** | `www.nist.gov/cyberframework/informative-references` (HTTP 200) | "Created February 15, 2024, Updated November 9, 2026" ([footer](../sources/cat-sec-nist-csf-informative-references-page.md#s5)) | [spans s1–s6](../sources/cat-sec-nist-csf-informative-references-page.md#s1) |
| PCI SSC blog — "Mapping PCI DSS v4.0.1 to the NIST Cybersecurity Framework 2.0" | **Open** (announcement) | `blog.pcisecuritystandards.org/mapping-pci-dss-v4.0.1-to-the-nist-cybersecurity-framework-2.0` (HTTP 200) | posted 23 Jul 2026 ([byline](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s1)) | [spans s1–s5](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s1) |
| AICPA 2017 Trust Services Criteria (SOC 2) | **Gated** (registration) | not fetched — download renders a registration wall; the AICPA's own TSC-to-ISO-27001 and TSC-to-CSF mappings (xlsx, May 2018) are likewise gated ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)) | 2017 TSC with 2022 revised points of focus is current; a 2027 TSC is in exposure draft ([2017 TSC](../sources/compliance-soc-aicpa-soc2-public-pages.md#s1), [2027](../sources/compliance-soc-aicpa-soc2-public-pages.md#s4)) | earlier card only |
| ISO/IEC 27001:2022 (+ 27002:2022) | **Gated** (paywall) | not fetched — only the IEC Webstore abstracts ([ISO/IEC](../sources/compliance-soc-iso-27001-2022.md#s1), [27002](../sources/compliance-soc-iso-27001-2022.md#s2)) | Ed. 3.0, 2022-10-25; AMD1:2024 | earlier card only |
| CIS Critical Security Controls v8.1 | **Gated** (download form) | not fetched — only public pages ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s1), [v8.1](../sources/compliance-soc-cis-controls-v8-1.md#s4)) | v8.1; 153 Safeguards | earlier card only |
| PCI DSS v4.0.1 | **Gated** (Document Library) | not fetched; the Council's mapping document is in its Document Library with no direct link in the post ([where](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s5)) | v4.0.1; new requirements effective 1 April 2025 ([effective date](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s2)) | earlier card + blog |

### 1.3 How the content was verified

Every quoted line in the seven `cat-sec-*` source cards (1,142 lines across 80 spans) was checked programmatically against the raw file it cites — CSV lines byte-for-byte, PDF text after whitespace joining and two disclosed text-layer normalizations, xlsx cell values, JSON field values — and the study's tables are rendered by the same scripts from the same files, so no identifier or statement in Appendices A–D is hand-typed. Three independent cross-checks were run between surfaces: the PDF and the export agree on all 106 Subcategory IDs and on 101 statements character-for-character, the other five differing only in dash or apostrophe glyph ([comparison](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)); every one of the export's 213 SP 800-53 identifiers resolves to a control in the OSCAL catalog ([SP refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8)); and the OSCAL catalog's 182 withdrawal markers (24 base controls, 158 enhancements) equal the 2020 print PDF's 182 `[Withdrawn` markers, with all 24 withdrawn base controls confirmed by name and successor ([withdrawals](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)).

### 1.4 Drop-in slots for the gated texts

Each slot states what local copy would close it and what the catalogue would then gain. Nothing below is quoted from memory; until a copy is supplied the identifier lists in Appendix D are the whole of what this catalogue asserts about the gated standards.

| Slot | Supply | Closes |
|---|---|---|
| **AICPA 2017 TSC PDF** (`Trust-services-criteria.pdf`, 554.3 KB per the AICPA page, [AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s1)) and, if approved, the 2027 TSC | local PDF | titles and points of focus for the CC, A, PI, C and P criteria; a TSC column for Appendix B once an official TSC ↔ CSF 2.0 mapping exists (none does today — see §2.5) |
| **AICPA TSC-to-ISO-27001 and TSC-to-NIST-CSF mappings** (xlsx, May 2018) | local xlsx | the AICPA's own criteria-level crosswalk — but to CSF 1.1 and ISO/IEC 27001:2013-era numbering, so of historical value only for CSF 2.0 ([AICPA mappings](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)) |
| **ISO/IEC 27001:2022 and ISO/IEC 27002:2022 PDFs** | local PDF | Annex A titles for the 93 control numbers in §6.5.1 and the clause text behind the 26 labels in §6.5.2; 27002 guidance for each |
| **CIS Controls v8.1 PDF** | local PDF | Safeguard titles for the 49 numbers in §6.5.4 and the other 104 of the 153, with their IG assignment |
| **PCI DSS v4.0.1 (full standard or SAQ) PDF** and the **PCI SSC Board of Advisors mapping** (Executive Brief, At-A-Glance Summary, full mapping) | local PDF/xlsx from the Document Library | requirement titles for the 133 numbers in §6.5.3, and a comparison of the Council's own CSF 2.0 mapping ([PCI blog](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s3)) with the third-party OLIR record ([OLIR 183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)) |

## 2. Cross-Framework Control Taxonomy Overview & Official Crosswalk Summary

### 2.1 Unit of work and verification model, in each framework's own terms

| Framework | Unit | Verification model (as the source states it) | Who vouches |
|---|---|---|---|
| **OWASP ASVS 5.0.0** | Requirement (345), in sections and chapters, each at L1, L2 or L3 | "The requirement must be verifiable, and the verification must result in a 'fail' or 'pass' decision" ([ASVS](../sources/compliance-soc-owasp-asvs-5-framework.md#s5)); levels are cumulative and chosen by the organization's risk analysis ([levels](../sources/compliance-soc-owasp-asvs-5-framework.md#s6), [which level](../sources/compliance-soc-owasp-asvs-5-framework.md#s12)) | Nobody: "OWASP, as a vendor-neutral nonprofit, does not certify any vendors, verifiers, or software" ([ASVS](../sources/compliance-soc-owasp-asvs-5-framework.md#s16)) |
| **NIST CSF 2.0** | Outcome — Subcategory (106) in Category (22) in Function (6) | "These outcomes are not a checklist of actions to perform"; NIST "does not prescribe outcomes nor how they may be achieved" ([CSF](../sources/compliance-soc-nist-csf-20.md#s6), [CSF](../sources/compliance-soc-nist-csf-20.md#s4)); Current/Target Profiles and Tiers are the self-assessment mechanism ([CSF](../sources/compliance-soc-nist-csf-20.md#s9)) | No third party; adoption "voluntarily and through governmental policies and mandates" ([CSF](../sources/compliance-soc-nist-csf-20.md#s19)) |
| **NIST SP 800-53 Rev. 5** | Control (324 base, 872 enhancements) with `[Assignment: …]` parameters; organization- or system-level | A template the organization tailors; the OSCAL catalog also bundles the SP 800-53A assessment objectives and methods ([OSCAL](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1), [AC-6](../sources/cat-sec-nist-sp800-53r5-oscal.md#s25)) | NIST as catalog owner; assessment is the adopter's or an assessor's |
| **AICPA TSC / SOC 2** | Criterion with points of focus (gated) | "An examination performed by a licensed, independent CPA under the AICPA Attestation Standards" ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s2)); criteria must be relevant, objective, measurable and complete ([AT-C](../sources/compliance-soc-aicpa-atc-sections.md#s7)); Type 1 at a date, Type 2 over a period ([AT-C](../sources/compliance-soc-aicpa-atc-sections.md#s2)) | A licensed CPA firm |
| **ISO/IEC 27001:2022** | ISMS clause (4–10, all mandatory) + Annex A control (gated) | Conformity claim: "Excluding any of the requirements specified in Clauses 4 to 10 is not acceptable" ([ISO/IEC](../sources/compliance-soc-iso-27001-2022.md#s1)) | Not established from the fetched record |
| **CIS Controls v8.1** | Safeguard (153) in Controls, in Implementation Group (3) | "Safeguards that each require you to do one thing"; "must be specific and practical to implement" and "measurable" ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s5), [CIS](../sources/compliance-soc-cis-controls-v8-1.md#s3)); IG1–IG3 chosen by risk profile and resources ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s1)) | CIS as publisher; no voucher named |
| **PCI DSS v4.0.1** | Requirement ("Defined Approach Requirement" per OLIR record 183, [183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)) | Prescriptive for payment environments; "not interchangeable" with CSF and "neither one is a replacement for the other" ([PCI](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s4)) | PCI SSC publishes the standard and its Board of Advisors developed the Council's mapping; the fetched announcement does not establish assessor qualifications ([publication](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s2), [authorship](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s3)) |

### 2.2 Size and structure

| Framework | Top level | Mid level | Leaf | Deprecated elements recorded |
|---|---|---|---|---|
| ASVS 5.0.0 | 17 chapters | 80 sections | **345 requirements** (L1 70 / L2 183 / L3 92) ([census](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s19)) | none in 5.0.0 itself; the 4.0.3 numbering (278 requirements, 128 at L1) does not carry forward ([4.0.3](../sources/compliance-soc-owasp-asvs-5-framework.md#s21), [renumbering](../sources/compliance-soc-owasp-asvs-5-framework.md#s22)) |
| CSF 2.0 | 6 Functions | 22 Categories | **106 Subcategories** ([measurement](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)) | 12 withdrawn Categories and 79 withdrawn Subcategories, printed only in the export ([withdrawn](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s5)) |
| SP 800-53 Rev. 5 (OSCAL 5.2.0) | 20 families | 324 base controls | 872 enhancements ([census](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)) | **24 base controls and 158 enhancements withdrawn**, 182 in all ([census](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)) |
| ISO/IEC 27001:2022 (via export only) | clauses 4–10 | — | 93 Annex A control numbers named ([ISO refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)) | not readable from open sources |
| CIS Controls v8.1 | 16 Controls named by the export (1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17) | — | 153 Safeguards exist; 49 named by the export ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s1), [CIS refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)) | v8.0 label also present in the export (60 lines) |
| PCI DSS v4.0.1 (via export only) | top-level requirement numbers 1–12 as named by the export | — | 133 requirement numbers named ([PCI refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10)) | not readable from open sources |

### 2.3 The official crosswalks that exist, and their provenance

NIST's page lists the Informative References for CSF 2.0 and states that "NIST conducts limited conformance testing of OLIR submission to IR 8278A, Revision 1" but "does not conduct correctness testing on non-NIST submitted mappings, and the listing for non-NIST mappings in the catalog does not imply NIST endorsement" ([page](../sources/cat-sec-nist-csf-informative-references-page.md#s2)). Five records sit behind the four export mappings, including two distinct ISO/IEC submissions; their provenance and self-described coverage differ sharply:

| Crosswalk (CSF 2.0 ↔ …) | OLIR record | Developer / authority | Status, posted | Self-described coverage | Elements named in the export | CSF 2.0 Subcategories carrying it |
|---|---|---|---|---|---|---|
| **SP 800-53 Rev 5.2.0** | [186](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s3) | NIST / **Owner** | Final, 2025-11-17 | "comprehensive: No" | 193 base controls + 17 enhancements, + 3 family-level (CP, IR, PT) ([refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8)) | 106/106 |
| **CIS Controls v8.1** | [185](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s2) | Center for Internet Security / **Owner** | Final, 2025-12-23 | "comprehensive: Yes" | 49 Safeguards ([refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)) | 48/106 |
| **PCI DSS 4.0.1** | [183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1) | "Independent" / **Non-Owner** | Final, 2025-12-23 | "comprehensive: Yes" | 133 requirement numbers ([refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10)) | 101/106 |
| **ISO/IEC 27001:2022** — two submissions | [154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4); [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5) | 154: "Razilio" / **Non-Owner**; 218: "Independent" / **Non-Owner** | 154: Final, 2025-07-18; 218: Final, 2026-07-09 | 154: "comprehensive: No", "an initial mapping"; 218: "comprehensive: Yes" | The export's single undifferentiated ISO label names 93 Annex A numbers + 26 clause labels; it does not identify the contributing submission(s) ([refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9), [summary](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s6)) | 106/106 |

Two further official-but-gated mappings bear on the same standards: **PCI SSC's own** PCI DSS v4.0.1 ↔ CSF 2.0 mapping, "developed by the PCI SSC Board of Advisors" and updating a 2019 PCI SSC mapping, is announced on the Council's blog and held in its Document Library ([PCI blog](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s3), [where](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s5)); and the **AICPA's** TSC-to-ISO-27001 and TSC-to-CSF spreadsheets, dated May 2018 and registration-gated ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)). Neither's content was retrieved. The export itself carries two SP 800-53 labels — "Rev 5.2.0" (740 lines) and "Rev 5.1.1" (734 lines) — and two CIS labels, v8.1 (62) and v8.0 (60) ([label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7)); this catalogue uses the 5.2.0 and v8.1 labels throughout.

### 2.4 Coverage by Function

Number of the Function's Subcategories carrying at least one reference of each source, per the export (full per-Subcategory lists in Appendix B):

| Function | Subcategories | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---:|---:|---:|---:|---:|
| GV | 31 | 31 | 31 | 29 | 12 |
| ID | 21 | 21 | 21 | 19 | 10 |
| PR | 22 | 22 | 22 | 21 | 14 |
| DE | 11 | 11 | 11 | 11 | 5 |
| RS | 13 | 13 | 13 | 13 | 5 |
| RC | 8 | 8 | 8 | 8 | 2 |
| **All** | **106** | **106** | **106** | **101** | **48** |

### 2.5 What has no official crosswalk

- **ASVS ↔ anything.** ASVS 5.0.0 removed its direct mappings: "Direct mappings to CWE and NIST are no longer maintained", with the OWASP CRE project named as the intended route ([ASVS](../sources/compliance-soc-owasp-asvs-5-framework.md#s22)). NIST's export contains no ASVS label — the only OWASP entry is "OWASP Top 10 LLM Applications" ([label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7)). Any ASVS-to-CSF or ASVS-to-SP 800-53 correspondence is therefore the adopter's own construction, and none is offered here.
- **TSC ↔ CSF 2.0.** No AICPA or Trust Services entry appears in the export or on NIST's Informative References page ([page](../sources/cat-sec-nist-csf-informative-references-page.md#s4), [label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7)); the AICPA's own mapping predates CSF 2.0 ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)).
- **CIS ↔ SP 800-53, ISO ↔ PCI, etc.** Only the CSF-centred mappings above were fetched; no direct pairwise mapping among the gated standards was retrieved, and the OLIR "Derived Relationship Mapping" tool that could compute them was not exercised.

## 3. Appendix A: OWASP ASVS 5.0.0 — All 345 Requirements (All 17 Chapters, L1/L2/L3)

Source: the official release CSV ([header](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s1)), rendered row for row — `req_id`, `req_description` and `L` exactly as printed, grouped by `chapter_id` and `section_id`. Census: 345 requirements, 17 chapters, 80 sections; L1 = 70, L2 = 183, L3 = 92 ([census](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s19)). Levels are cumulative — an L2 application must meet all L1 and L2 requirements ([levels](../sources/compliance-soc-owasp-asvs-5-framework.md#s6)). Each chapter's section names and first requirement are anchored in the source card: [V1](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s2), [V2](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s3), [V3](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s4), [V4](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s5), [V5](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s6), [V6](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s7), [V7](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s8), [V8](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s9), [V9](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s10), [V10](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s11), [V11](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s12), [V12](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s13), [V13](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s14), [V14](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s15), [V15](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s16), [V16](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s17), [V17](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s18).

| Chapter | Name | Sections | Requirements | L1 | L2 | L3 |
|---|---|---:|---:|---:|---:|---:|
| V1 | Encoding and Sanitization | 5 | 30 | 8 | 19 | 3 |
| V2 | Validation and Business Logic | 4 | 13 | 4 | 7 | 2 |
| V3 | Web Frontend Security | 7 | 31 | 8 | 11 | 12 |
| V4 | API and Web Service | 4 | 16 | 2 | 8 | 6 |
| V5 | File Handling | 4 | 13 | 4 | 5 | 4 |
| V6 | Authentication | 8 | 47 | 13 | 22 | 12 |
| V7 | Session Management | 6 | 19 | 6 | 12 | 1 |
| V8 | Authorization | 4 | 13 | 4 | 3 | 6 |
| V9 | Self-contained Tokens | 2 | 7 | 4 | 3 | 0 |
| V10 | OAuth and OIDC | 7 | 36 | 5 | 24 | 7 |
| V11 | Cryptography | 7 | 24 | 3 | 11 | 10 |
| V12 | Secure Communication | 3 | 12 | 3 | 6 | 3 |
| V13 | Configuration | 4 | 21 | 1 | 12 | 8 |
| V14 | Data Protection | 3 | 13 | 2 | 7 | 4 |
| V15 | Secure Coding and Architecture | 4 | 21 | 3 | 10 | 8 |
| V16 | Security Logging and Error Handling | 5 | 17 | 0 | 16 | 1 |
| V17 | WebRTC | 3 | 12 | 0 | 7 | 5 |
| **Total** | **17 chapters** | **80** | **345** | **70** | **183** | **92** |

### 3.1 V1 — Encoding and Sanitization (30 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s2))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V1.1.1 | V1.1 Encoding and Sanitization Architecture | 2 | Verify that input is decoded or unescaped into a canonical form only once, it is only decoded when encoded data in that form is expected, and that this is done before processing the input further, for example it is not performed after input validation or sanitization. |
| V1.1.2 | V1.1 Encoding and Sanitization Architecture | 2 | Verify that the application performs output encoding and escaping either as a final step before being used by the interpreter for which it is intended or by the interpreter itself. |
| V1.2.1 | V1.2 Injection Prevention | 1 | Verify that output encoding for an HTTP response, HTML document, or XML document is relevant for the context required, such as encoding the relevant characters for HTML elements, HTML attributes, HTML comments, CSS, or HTTP header fields, to avoid changing the message or document structure. |
| V1.2.2 | V1.2 Injection Prevention | 1 | Verify that when dynamically building URLs, untrusted data is encoded according to its context (e.g., URL encoding or base64url encoding for query or path parameters). Ensure that only safe URL protocols are permitted (e.g., disallow javascript: or data:). |
| V1.2.3 | V1.2 Injection Prevention | 1 | Verify that output encoding or escaping is used when dynamically building JavaScript content (including JSON), to avoid changing the message or document structure (to avoid JavaScript and JSON injection). |
| V1.2.4 | V1.2 Injection Prevention | 1 | Verify that data selection or database queries (e.g., SQL, HQL, NoSQL, Cypher) use parameterized queries, ORMs, entity frameworks, or are otherwise protected from SQL Injection and other database injection attacks. This is also relevant when writing stored procedures. |
| V1.2.5 | V1.2 Injection Prevention | 1 | Verify that the application protects against OS command injection and that operating system calls use parameterized OS queries or use contextual command line output encoding. |
| V1.2.6 | V1.2 Injection Prevention | 2 | Verify that the application protects against LDAP injection vulnerabilities, or that specific security controls to prevent LDAP injection have been implemented. |
| V1.2.7 | V1.2 Injection Prevention | 2 | Verify that the application is protected against XPath injection attacks by using query parameterization or precompiled queries. |
| V1.2.8 | V1.2 Injection Prevention | 2 | Verify that LaTeX processors are configured securely (such as not using the "--shell-escape" flag) and an allowlist of commands is used to prevent LaTeX injection attacks. |
| V1.2.9 | V1.2 Injection Prevention | 2 | Verify that the application escapes special characters in regular expressions (typically using a backslash) to prevent them from being misinterpreted as metacharacters. |
| V1.2.10 | V1.2 Injection Prevention | 3 | Verify that the application is protected against CSV and Formula Injection. The application must follow the escaping rules defined in RFC 4180 sections 2.6 and 2.7 when exporting CSV content. Additionally, when exporting to CSV or other spreadsheet formats (such as XLS, XLSX, or ODF), special characters (including '=', '+', '-', '@', '\t' (tab), and '\0' (null character)) must be escaped with a single quote if they appear as the first character in a field value. |
| V1.3.1 | V1.3 Sanitization | 1 | Verify that all untrusted HTML input from WYSIWYG editors or similar is sanitized using a well-known and secure HTML sanitization library or framework feature. |
| V1.3.2 | V1.3 Sanitization | 1 | Verify that the application avoids the use of eval() or other dynamic code execution features such as Spring Expression Language (SpEL). Where there is no alternative, any user input being included must be sanitized before being executed. |
| V1.3.3 | V1.3 Sanitization | 2 | Verify that data being passed to a potentially dangerous context is sanitized beforehand to enforce safety measures, such as only allowing characters which are safe for this context and trimming input which is too long. |
| V1.3.4 | V1.3 Sanitization | 2 | Verify that user-supplied Scalable Vector Graphics (SVG) scriptable content is validated or sanitized to contain only tags and attributes (such as draw graphics) that are safe for the application, e.g., do not contain scripts and foreignObject. |
| V1.3.5 | V1.3 Sanitization | 2 | Verify that the application sanitizes or disables user-supplied scriptable or expression template language content, such as Markdown, CSS or XSL stylesheets, BBCode, or similar. |
| V1.3.6 | V1.3 Sanitization | 2 | Verify that the application protects against Server-side Request Forgery (SSRF) attacks, by validating untrusted data against an allowlist of protocols, domains, paths and ports and sanitizing potentially dangerous characters before using the data to call another service. |
| V1.3.7 | V1.3 Sanitization | 2 | Verify that the application protects against template injection attacks by not allowing templates to be built based on untrusted input. Where there is no alternative, any untrusted input being included dynamically during template creation must be sanitized or strictly validated. |
| V1.3.8 | V1.3 Sanitization | 2 | Verify that the application appropriately sanitizes untrusted input before use in Java Naming and Directory Interface (JNDI) queries and that JNDI is configured securely to prevent JNDI injection attacks. |
| V1.3.9 | V1.3 Sanitization | 2 | Verify that the application sanitizes content before it is sent to memcache to prevent injection attacks. |
| V1.3.10 | V1.3 Sanitization | 2 | Verify that format strings which might resolve in an unexpected or malicious way when used are sanitized before being processed. |
| V1.3.11 | V1.3 Sanitization | 2 | Verify that the application sanitizes user input before passing to mail systems to protect against SMTP or IMAP injection. |
| V1.3.12 | V1.3 Sanitization | 3 | Verify that regular expressions are free from elements causing exponential backtracking, and ensure untrusted input is sanitized to mitigate ReDoS or Runaway Regex attacks. |
| V1.4.1 | V1.4 Memory, String, and Unmanaged Code | 2 | Verify that the application uses memory-safe string, safer memory copy and pointer arithmetic to detect or prevent stack, buffer, or heap overflows. |
| V1.4.2 | V1.4 Memory, String, and Unmanaged Code | 2 | Verify that sign, range, and input validation techniques are used to prevent integer overflows. |
| V1.4.3 | V1.4 Memory, String, and Unmanaged Code | 2 | Verify that dynamically allocated memory and resources are released, and that references or pointers to freed memory are removed or set to null to prevent dangling pointers and use-after-free vulnerabilities. |
| V1.5.1 | V1.5 Safe Deserialization | 1 | Verify that the application configures XML parsers to use a restrictive configuration and that unsafe features such as resolving external entities are disabled to prevent XML eXternal Entity (XXE) attacks. |
| V1.5.2 | V1.5 Safe Deserialization | 2 | Verify that deserialization of untrusted data enforces safe input handling, such as using an allowlist of object types or restricting client-defined object types, to prevent deserialization attacks. Deserialization mechanisms that are explicitly defined as insecure must not be used with untrusted input. |
| V1.5.3 | V1.5 Safe Deserialization | 3 | Verify that different parsers used in the application for the same data type (e.g., JSON parsers, XML parsers, URL parsers), perform parsing in a consistent way and use the same character encoding mechanism to avoid issues such as JSON Interoperability vulnerabilities or different URI or file parsing behavior being exploited in Remote File Inclusion (RFI) or Server-side Request Forgery (SSRF) attacks. |

### 3.2 V2 — Validation and Business Logic (13 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s3))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V2.1.1 | V2.1 Validation and Business Logic Documentation | 1 | Verify that the application's documentation defines input validation rules for how to check the validity of data items against an expected structure. This could be common data formats such as credit card numbers, email addresses, telephone numbers, or it could be an internal data format. |
| V2.1.2 | V2.1 Validation and Business Logic Documentation | 2 | Verify that the application's documentation defines how to validate the logical and contextual consistency of combined data items, such as checking that suburb and ZIP code match. |
| V2.1.3 | V2.1 Validation and Business Logic Documentation | 2 | Verify that expectations for business logic limits and validations are documented, including both per-user and globally across the application. |
| V2.2.1 | V2.2 Input Validation | 1 | Verify that input is validated to enforce business or functional expectations for that input. This should either use positive validation against an allow list of values, patterns, and ranges, or be based on comparing the input to an expected structure and logical limits according to predefined rules. For L1, this can focus on input which is used to make specific business or security decisions. For L2 and up, this should apply to all input. |
| V2.2.2 | V2.2 Input Validation | 1 | Verify that the application is designed to enforce input validation at a trusted service layer. While client-side validation improves usability and should be encouraged, it must not be relied upon as a security control. |
| V2.2.3 | V2.2 Input Validation | 2 | Verify that the application ensures that combinations of related data items are reasonable according to the pre-defined rules. |
| V2.3.1 | V2.3 Business Logic Security | 1 | Verify that the application will only process business logic flows for the same user in the expected sequential step order and without skipping steps. |
| V2.3.2 | V2.3 Business Logic Security | 2 | Verify that business logic limits are implemented per the application's documentation to avoid business logic flaws being exploited. |
| V2.3.3 | V2.3 Business Logic Security | 2 | Verify that transactions are being used at the business logic level such that either a business logic operation succeeds in its entirety or it is rolled back to the previous correct state. |
| V2.3.4 | V2.3 Business Logic Security | 2 | Verify that business logic level locking mechanisms are used to ensure that limited quantity resources (such as theater seats or delivery slots) cannot be double-booked by manipulating the application's logic. |
| V2.3.5 | V2.3 Business Logic Security | 3 | Verify that high-value business logic flows require multi-user approval to prevent unauthorized or accidental actions. This could include but is not limited to large monetary transfers, contract approvals, access to classified information, or safety overrides in manufacturing. |
| V2.4.1 | V2.4 Anti-automation | 2 | Verify that anti-automation controls are in place to protect against excessive calls to application functions that could lead to data exfiltration, garbage-data creation, quota exhaustion, rate-limit breaches, denial-of-service, or overuse of costly resources. |
| V2.4.2 | V2.4 Anti-automation | 3 | Verify that business logic flows require realistic human timing, preventing excessively rapid transaction submissions. |

### 3.3 V3 — Web Frontend Security (31 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s4))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V3.1.1 | V3.1 Web Frontend Security Documentation | 3 | Verify that application documentation states the expected security features that browsers using the application must support (such as HTTPS, HTTP Strict Transport Security (HSTS), Content Security Policy (CSP), and other relevant HTTP security mechanisms). It must also define how the application must behave when some of these features are not available (such as warning the user or blocking access). |
| V3.2.1 | V3.2 Unintended Content Interpretation | 1 | Verify that security controls are in place to prevent browsers from rendering content or functionality in HTTP responses in an incorrect context (e.g., when an API, a user-uploaded file or other resource is requested directly). Possible controls could include: not serving the content unless HTTP request header fields (such as Sec-Fetch-\*) indicate it is the correct context, using the sandbox directive of the Content-Security-Policy header field or using the attachment disposition type in the Content-Disposition header field. |
| V3.2.2 | V3.2 Unintended Content Interpretation | 1 | Verify that content intended to be displayed as text, rather than rendered as HTML, is handled using safe rendering functions (such as createTextNode or textContent) to prevent unintended execution of content such as HTML or JavaScript. |
| V3.2.3 | V3.2 Unintended Content Interpretation | 3 | Verify that the application avoids DOM clobbering when using client-side JavaScript by employing explicit variable declarations, performing strict type checking, avoiding storing global variables on the document object, and implementing namespace isolation. |
| V3.3.1 | V3.3 Cookie Setup | 1 | Verify that cookies have the 'Secure' attribute set, and if the '\__Host-' prefix is not used for the cookie name, the '__Secure-' prefix must be used for the cookie name. |
| V3.3.2 | V3.3 Cookie Setup | 2 | Verify that each cookie's 'SameSite' attribute value is set according to the purpose of the cookie, to limit exposure to user interface redress attacks and browser-based request forgery attacks, commonly known as cross-site request forgery (CSRF). |
| V3.3.3 | V3.3 Cookie Setup | 2 | Verify that cookies have the '__Host-' prefix for the cookie name unless they are explicitly designed to be shared with other hosts. |
| V3.3.4 | V3.3 Cookie Setup | 2 | Verify that if the value of a cookie is not meant to be accessible to client-side scripts (such as a session token), the cookie must have the 'HttpOnly' attribute set and the same value (e. g. session token) must only be transferred to the client via the 'Set-Cookie' header field. |
| V3.3.5 | V3.3 Cookie Setup | 3 | Verify that when the application writes a cookie, the cookie name and value length combined are not over 4096 bytes. Overly large cookies will not be stored by the browser and therefore not sent with requests, preventing the user from using application functionality which relies on that cookie. |
| V3.4.1 | V3.4 Browser Security Mechanism Headers | 1 | Verify that a Strict-Transport-Security header field is included on all responses to enforce an HTTP Strict Transport Security (HSTS) policy. A maximum age of at least 1 year must be defined, and for L2 and up, the policy must apply to all subdomains as well. |
| V3.4.2 | V3.4 Browser Security Mechanism Headers | 1 | Verify that the Cross-Origin Resource Sharing (CORS) Access-Control-Allow-Origin header field is a fixed value by the application, or if the Origin HTTP request header field value is used, it is validated against an allowlist of trusted origins. When 'Access-Control-Allow-Origin: *' needs to be used, verify that the response does not include any sensitive information. |
| V3.4.3 | V3.4 Browser Security Mechanism Headers | 2 | Verify that HTTP responses include a Content-Security-Policy response header field which defines directives to ensure the browser only loads and executes trusted content or resources, in order to limit execution of malicious JavaScript. As a minimum, a global policy must be used which includes the directives object-src 'none' and base-uri 'none' and defines either an allowlist or uses nonces or hashes. For an L3 application, a per-response policy with nonces or hashes must be defined. |
| V3.4.4 | V3.4 Browser Security Mechanism Headers | 2 | Verify that all HTTP responses contain an 'X-Content-Type-Options: nosniff' header field. This instructs browsers not to use content sniffing and MIME type guessing for the given response, and to require the response's Content-Type header field value to match the destination resource. For example, the response to a request for a style is only accepted if the response's Content-Type is 'text/css'. This also enables the use of the Cross-Origin Read Blocking (CORB) functionality by the browser. |
| V3.4.5 | V3.4 Browser Security Mechanism Headers | 2 | Verify that the application sets a referrer policy to prevent leakage of technically sensitive data to third-party services via the 'Referer' HTTP request header field. This can be done using the Referrer-Policy HTTP response header field or via HTML element attributes. Sensitive data could include path and query data in the URL, and for internal non-public applications also the hostname. |
| V3.4.6 | V3.4 Browser Security Mechanism Headers | 2 | Verify that the web application uses the frame-ancestors directive of the Content-Security-Policy header field for every HTTP response to ensure that it cannot be embedded by default and that embedding of specific resources is allowed only when necessary. Note that the X-Frame-Options header field, although supported by browsers, is obsolete and may not be relied upon. |
| V3.4.7 | V3.4 Browser Security Mechanism Headers | 3 | Verify that the Content-Security-Policy header field specifies a location to report violations. |
| V3.4.8 | V3.4 Browser Security Mechanism Headers | 3 | Verify that all HTTP responses that initiate a document rendering (such as responses with Content-Type text/html), include the Cross‑Origin‑Opener‑Policy header field with the same-origin directive or the same-origin-allow-popups directive as required. This prevents attacks that abuse shared access to Window objects, such as tabnabbing and frame counting. |
| V3.5.1 | V3.5 Browser Origin Separation | 1 | Verify that, if the application does not rely on the CORS preflight mechanism to prevent disallowed cross-origin requests to use sensitive functionality, these requests are validated to ensure they originate from the application itself. This may be done by using and validating anti-forgery tokens or requiring extra HTTP header fields that are not CORS-safelisted request-header fields. This is to defend against browser-based request forgery attacks, commonly known as cross-site request forgery (CSRF). |
| V3.5.2 | V3.5 Browser Origin Separation | 1 | Verify that, if the application relies on the CORS preflight mechanism to prevent disallowed cross-origin use of sensitive functionality, it is not possible to call the functionality with a request which does not trigger a CORS-preflight request. This may require checking the values of the 'Origin' and 'Content-Type' request header fields or using an extra header field that is not a CORS-safelisted header-field. |
| V3.5.3 | V3.5 Browser Origin Separation | 1 | Verify that HTTP requests to sensitive functionality use appropriate HTTP methods such as POST, PUT, PATCH, or DELETE, and not methods defined by the HTTP specification as "safe" such as HEAD, OPTIONS, or GET. Alternatively, strict validation of the Sec-Fetch-* request header fields can be used to ensure that the request did not originate from an inappropriate cross-origin call, a navigation request, or a resource load (such as an image source) where this is not expected. |
| V3.5.4 | V3.5 Browser Origin Separation | 2 | Verify that separate applications are hosted on different hostnames to leverage the restrictions provided by same-origin policy, including how documents or scripts loaded by one origin can interact with resources from another origin and hostname-based restrictions on cookies. |
| V3.5.5 | V3.5 Browser Origin Separation | 2 | Verify that messages received by the postMessage interface are discarded if the origin of the message is not trusted, or if the syntax of the message is invalid. |
| V3.5.6 | V3.5 Browser Origin Separation | 3 | Verify that JSONP functionality is not enabled anywhere across the application to avoid Cross-Site Script Inclusion (XSSI) attacks. |
| V3.5.7 | V3.5 Browser Origin Separation | 3 | Verify that data requiring authorization is not included in script resource responses, like JavaScript files, to prevent Cross-Site Script Inclusion (XSSI) attacks. |
| V3.5.8 | V3.5 Browser Origin Separation | 3 | Verify that authenticated resources (such as images, videos, scripts, and other documents) can be loaded or embedded on behalf of the user only when intended. This can be accomplished by strict validation of the Sec-Fetch-* HTTP request header fields to ensure that the request did not originate from an inappropriate cross-origin call, or by setting a restrictive Cross-Origin-Resource-Policy HTTP response header field to instruct the browser to block returned content. |
| V3.6.1 | V3.6 External Resource Integrity | 3 | Verify that client-side assets, such as JavaScript libraries, CSS, or web fonts, are only hosted externally (e.g., on a Content Delivery Network) if the resource is static and versioned and Subresource Integrity (SRI) is used to validate the integrity of the asset. If this is not possible, there should be a documented security decision to justify this for each resource. |
| V3.7.1 | V3.7 Other Browser Security Considerations | 2 | Verify that the application only uses client-side technologies which are still supported and considered secure. Examples of technologies which do not meet this requirement include NSAPI plugins, Flash, Shockwave, ActiveX, Silverlight, NACL, or client-side Java applets. |
| V3.7.2 | V3.7 Other Browser Security Considerations | 2 | Verify that the application will only automatically redirect the user to a different hostname or domain (which is not controlled by the application) where the destination appears on an allowlist. |
| V3.7.3 | V3.7 Other Browser Security Considerations | 3 | Verify that the application shows a notification when the user is being redirected to a URL outside of the application's control, with an option to cancel the navigation. |
| V3.7.4 | V3.7 Other Browser Security Considerations | 3 | Verify that the application's top-level domain (e.g., site.tld) is added to the public preload list for HTTP Strict Transport Security (HSTS). This ensures that the use of TLS for the application is built directly into the main browsers, rather than relying only on the Strict-Transport-Security response header field. |
| V3.7.5 | V3.7 Other Browser Security Considerations | 3 | Verify that the application behaves as documented (such as warning the user or blocking access) if the browser used to access the application does not support the expected security features. |

### 3.4 V4 — API and Web Service (16 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s5))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V4.1.1 | V4.1 Generic Web Service Security | 1 | Verify that every HTTP response with a message body contains a Content-Type header field that matches the actual content of the response, including the charset parameter to specify safe character encoding (e.g., UTF-8, ISO-8859-1) according to IANA Media Types, such as "text/", "/+xml" and "/xml". |
| V4.1.2 | V4.1 Generic Web Service Security | 2 | Verify that only user-facing endpoints (intended for manual web-browser access) automatically redirect from HTTP to HTTPS, while other services or endpoints do not implement transparent redirects. This is to avoid a situation where a client is erroneously sending unencrypted HTTP requests, but since the requests are being automatically redirected to HTTPS, the leakage of sensitive data goes undiscovered. |
| V4.1.3 | V4.1 Generic Web Service Security | 2 | Verify that any HTTP header field used by the application and set by an intermediary layer, such as a load balancer, a web proxy, or a backend-for-frontend service, cannot be overridden by the end-user. Example headers might include X-Real-IP, X-Forwarded-*, or X-User-ID. |
| V4.1.4 | V4.1 Generic Web Service Security | 3 | Verify that only HTTP methods that are explicitly supported by the application or its API (including OPTIONS during preflight requests) can be used and that unused methods are blocked. |
| V4.1.5 | V4.1 Generic Web Service Security | 3 | Verify that per-message digital signatures are used to provide additional assurance on top of transport protections for requests or transactions which are highly sensitive or which traverse a number of systems. |
| V4.2.1 | V4.2 HTTP Message Structure Validation | 2 | Verify that all application components (including load balancers, firewalls, and application servers) determine boundaries of incoming HTTP messages using the appropriate mechanism for the HTTP version to prevent HTTP request smuggling. In HTTP/1.x, if a Transfer-Encoding header field is present, the Content-Length header must be ignored per RFC 2616. When using HTTP/2 or HTTP/3, if a Content-Length header field is present, the receiver must ensure that it is consistent with the length of the DATA frames. |
| V4.2.2 | V4.2 HTTP Message Structure Validation | 3 | Verify that when generating HTTP messages, the Content-Length header field does not conflict with the length of the content as determined by the framing of the HTTP protocol, in order to prevent request smuggling attacks. |
| V4.2.3 | V4.2 HTTP Message Structure Validation | 3 | Verify that the application does not send nor accept HTTP/2 or HTTP/3 messages with connection-specific header fields such as Transfer-Encoding to prevent response splitting and header injection attacks. |
| V4.2.4 | V4.2 HTTP Message Structure Validation | 3 | Verify that the application only accepts HTTP/2 and HTTP/3 requests where the header fields and values do not contain any CR (\r), LF (\n), or CRLF (\r\n) sequences, to prevent header injection attacks. |
| V4.2.5 | V4.2 HTTP Message Structure Validation | 3 | Verify that, if the application (backend or frontend) builds and sends requests, it uses validation, sanitization, or other mechanisms to avoid creating URIs (such as for API calls) or HTTP request header fields (such as Authorization or Cookie), which are too long to be accepted by the receiving component. This could cause a denial of service, such as when sending an overly long request (e.g., a long cookie header field), which results in the server always responding with an error status. |
| V4.3.1 | V4.3 GraphQL | 2 | Verify that a query allowlist, depth limiting, amount limiting, or query cost analysis is used to prevent GraphQL or data layer expression Denial of Service (DoS) as a result of expensive, nested queries. |
| V4.3.2 | V4.3 GraphQL | 2 | Verify that GraphQL introspection queries are disabled in the production environment unless the GraphQL API is meant to be used by other parties. |
| V4.4.1 | V4.4 WebSocket | 1 | Verify that WebSocket over TLS (WSS) is used for all WebSocket connections. |
| V4.4.2 | V4.4 WebSocket | 2 | Verify that, during the initial HTTP WebSocket handshake, the Origin header field is checked against a list of origins allowed for the application. |
| V4.4.3 | V4.4 WebSocket | 2 | Verify that, if the application's standard session management cannot be used, dedicated tokens are being used for this, which comply with the relevant Session Management security requirements. |
| V4.4.4 | V4.4 WebSocket | 2 | Verify that dedicated WebSocket session management tokens are initially obtained or validated through the previously authenticated HTTPS session when transitioning an existing HTTPS session to a WebSocket channel. |

### 3.5 V5 — File Handling (13 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s6))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V5.1.1 | V5.1 File Handling Documentation | 2 | Verify that the documentation defines the permitted file types, expected file extensions, and maximum size (including unpacked size) for each upload feature. Additionally, ensure that the documentation specifies how files are made safe for end-users to download and process, such as how the application behaves when a malicious file is detected. |
| V5.2.1 | V5.2 File Upload and Content | 1 | Verify that the application will only accept files of a size which it can process without causing a loss of performance or a denial of service attack. |
| V5.2.2 | V5.2 File Upload and Content | 1 | Verify that when the application accepts a file, either on its own or within an archive such as a zip file, it checks if the file extension matches an expected file extension and validates that the contents correspond to the type represented by the extension. This includes, but is not limited to, checking the initial 'magic bytes', performing image re-writing, and using specialized libraries for file content validation. For L1, this can focus just on files which are used to make specific business or security decisions. For L2 and up, this must apply to all files being accepted. |
| V5.2.3 | V5.2 File Upload and Content | 2 | Verify that the application checks compressed files (e.g., zip, gz, docx, odt) against maximum allowed uncompressed size and against maximum number of files before uncompressing the file. |
| V5.2.4 | V5.2 File Upload and Content | 3 | Verify that a file size quota and maximum number of files per user are enforced to ensure that a single user cannot fill up the storage with too many files, or excessively large files. |
| V5.2.5 | V5.2 File Upload and Content | 3 | Verify that the application does not allow uploading compressed files containing symlinks unless this is specifically required (in which case it will be necessary to enforce an allowlist of the files that can be symlinked to). |
| V5.2.6 | V5.2 File Upload and Content | 3 | Verify that the application rejects uploaded images with a pixel size larger than the maximum allowed, to prevent pixel flood attacks. |
| V5.3.1 | V5.3 File Storage | 1 | Verify that files uploaded or generated by untrusted input and stored in a public folder, are not executed as server-side program code when accessed directly with an HTTP request. |
| V5.3.2 | V5.3 File Storage | 1 | Verify that when the application creates file paths for file operations, instead of user-submitted filenames, it uses internally generated or trusted data, or if user-submitted filenames or file metadata must be used, strict validation and sanitization must be applied. This is to protect against path traversal, local or remote file inclusion (LFI, RFI), and server-side request forgery (SSRF) attacks. |
| V5.3.3 | V5.3 File Storage | 3 | Verify that server-side file processing, such as file decompression, ignores user-provided path information to prevent vulnerabilities such as zip slip. |
| V5.4.1 | V5.4 File Download | 2 | Verify that the application validates or ignores user-submitted filenames, including in a JSON, JSONP, or URL parameter and specifies a filename in the Content-Disposition header field in the response. |
| V5.4.2 | V5.4 File Download | 2 | Verify that file names served (e.g., in HTTP response header fields or email attachments) are encoded or sanitized (e.g., following RFC 6266) to preserve document structure and prevent injection attacks. |
| V5.4.3 | V5.4 File Download | 2 | Verify that files obtained from untrusted sources are scanned by antivirus scanners to prevent serving of known malicious content. |

### 3.6 V6 — Authentication (47 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s7))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V6.1.1 | V6.1 Authentication Documentation | 1 | Verify that application documentation defines how controls such as rate limiting, anti-automation, and adaptive response, are used to defend against attacks such as credential stuffing and password brute force. The documentation must make clear how these controls are configured and prevent malicious account lockout. |
| V6.1.2 | V6.1 Authentication Documentation | 2 | Verify that a list of context-specific words is documented in order to prevent their use in passwords. The list could include permutations of organization names, product names, system identifiers, project codenames, department or role names, and similar. |
| V6.1.3 | V6.1 Authentication Documentation | 2 | Verify that, if the application includes multiple authentication pathways, these are all documented together with the security controls and authentication strength which must be consistently enforced across them. |
| V6.2.1 | V6.2 Password Security | 1 | Verify that user set passwords are at least 8 characters in length although a minimum of 15 characters is strongly recommended. |
| V6.2.2 | V6.2 Password Security | 1 | Verify that users can change their password. |
| V6.2.3 | V6.2 Password Security | 1 | Verify that password change functionality requires the user's current and new password. |
| V6.2.4 | V6.2 Password Security | 1 | Verify that passwords submitted during account registration or password change are checked against an available set of, at least, the top 3000 passwords which match the application's password policy, e.g. minimum length. |
| V6.2.5 | V6.2 Password Security | 1 | Verify that passwords of any composition can be used, without rules limiting the type of characters permitted. There must be no requirement for a minimum number of upper or lower case characters, numbers, or special characters. |
| V6.2.6 | V6.2 Password Security | 1 | Verify that password input fields use type=password to mask the entry. Applications may allow the user to temporarily view the entire masked password, or the last typed character of the password. |
| V6.2.7 | V6.2 Password Security | 1 | Verify that "paste" functionality, browser password helpers, and external password managers are permitted. |
| V6.2.8 | V6.2 Password Security | 1 | Verify that the application verifies the user's password exactly as received from the user, without any modifications such as truncation or case transformation. |
| V6.2.9 | V6.2 Password Security | 2 | Verify that passwords of at least 64 characters are permitted. |
| V6.2.10 | V6.2 Password Security | 2 | Verify that a user's password stays valid until it is discovered to be compromised or the user rotates it. The application must not require periodic credential rotation. |
| V6.2.11 | V6.2 Password Security | 2 | Verify that the documented list of context specific words is used to prevent easy to guess passwords being created. |
| V6.2.12 | V6.2 Password Security | 2 | Verify that passwords submitted during account registration or password changes are checked against a set of breached passwords. |
| V6.3.1 | V6.3 General Authentication Security | 1 | Verify that controls to prevent attacks such as credential stuffing and password brute force are implemented according to the application's security documentation. |
| V6.3.2 | V6.3 General Authentication Security | 1 | Verify that default user accounts (e.g., "root", "admin", or "sa") are not present in the application or are disabled. |
| V6.3.3 | V6.3 General Authentication Security | 2 | Verify that either a multi-factor authentication mechanism or a combination of single-factor authentication mechanisms, must be used in order to access the application. For L3, one of the factors must be a hardware-based authentication mechanism which provides compromise and impersonation resistance against phishing attacks while verifying the intent to authenticate by requiring a user-initiated action (such as a button press on a FIDO hardware key or a mobile phone). Relaxing any of the considerations in this requirement requires a fully documented rationale and a comprehensive set of mitigating controls. |
| V6.3.4 | V6.3 General Authentication Security | 2 | Verify that, if the application includes multiple authentication pathways, there are no undocumented pathways and that security controls and authentication strength are enforced consistently. |
| V6.3.5 | V6.3 General Authentication Security | 3 | Verify that users are notified of suspicious authentication attempts (successful or unsuccessful). This may include authentication attempts from an unusual location or client, partially successful authentication (only one of multiple factors), an authentication attempt after a long period of inactivity or a successful authentication after several unsuccessful attempts. |
| V6.3.6 | V6.3 General Authentication Security | 3 | Verify that email is not used as either a single-factor or multi-factor authentication mechanism. |
| V6.3.7 | V6.3 General Authentication Security | 3 | Verify that users are notified after updates to authentication details, such as credential resets or modification of the username or email address. |
| V6.3.8 | V6.3 General Authentication Security | 3 | Verify that valid users cannot be deduced from failed authentication challenges, such as by basing on error messages, HTTP response codes, or different response times. Registration and forgot password functionality must also have this protection. |
| V6.4.1 | V6.4 Authentication Factor Lifecycle and Recovery | 1 | Verify that system generated initial passwords or activation codes are securely randomly generated, follow the existing password policy, and expire after a short period of time or after they are initially used. These initial secrets must not be permitted to become the long term password. |
| V6.4.2 | V6.4 Authentication Factor Lifecycle and Recovery | 1 | Verify that password hints or knowledge-based authentication (so-called "secret questions") are not present. |
| V6.4.3 | V6.4 Authentication Factor Lifecycle and Recovery | 2 | Verify that a secure process for resetting a forgotten password is implemented, that does not bypass any enabled multi-factor authentication mechanisms. |
| V6.4.4 | V6.4 Authentication Factor Lifecycle and Recovery | 2 | Verify that if a multi-factor authentication factor is lost, evidence of identity proofing is performed at the same level as during enrollment. |
| V6.4.5 | V6.4 Authentication Factor Lifecycle and Recovery | 3 | Verify that renewal instructions for authentication mechanisms which expire are sent with enough time to be carried out before the old authentication mechanism expires, configuring automated reminders if necessary. |
| V6.4.6 | V6.4 Authentication Factor Lifecycle and Recovery | 3 | Verify that administrative users can initiate the password reset process for the user, but that this does not allow them to change or choose the user's password. This prevents a situation where they know the user's password. |
| V6.5.1 | V6.5 General Multi-factor authentication requirements | 2 | Verify that lookup secrets, out-of-band authentication requests or codes, and time-based one-time passwords (TOTPs) are only successfully usable once. |
| V6.5.2 | V6.5 General Multi-factor authentication requirements | 2 | Verify that, when being stored in the application's backend, lookup secrets with less than 112 bits of entropy (19 random alphanumeric characters or 34 random digits) are hashed with an approved password storage hashing algorithm that incorporates a 32-bit random salt. A standard hash function can be used if the secret has 112 bits of entropy or more. |
| V6.5.3 | V6.5 General Multi-factor authentication requirements | 2 | Verify that lookup secrets, out-of-band authentication code, and time-based one-time password seeds, are generated using a Cryptographically Secure Pseudorandom Number Generator (CSPRNG) to avoid predictable values. |
| V6.5.4 | V6.5 General Multi-factor authentication requirements | 2 | Verify that lookup secrets and out-of-band authentication codes have a minimum of 20 bits of entropy (typically 4 random alphanumeric characters or 6 random digits is sufficient). |
| V6.5.5 | V6.5 General Multi-factor authentication requirements | 2 | Verify that out-of-band authentication requests, codes, or tokens, as well as time-based one-time passwords (TOTPs) have a defined lifetime. Out of band requests must have a maximum lifetime of 10 minutes and for TOTP a maximum lifetime of 30 seconds. |
| V6.5.6 | V6.5 General Multi-factor authentication requirements | 3 | Verify that any authentication factor (including physical devices) can be revoked in case of theft or other loss. |
| V6.5.7 | V6.5 General Multi-factor authentication requirements | 3 | Verify that biometric authentication mechanisms are only used as secondary factors together with either something you have or something you know. |
| V6.5.8 | V6.5 General Multi-factor authentication requirements | 3 | Verify that time-based one-time passwords (TOTPs) are checked based on a time source from a trusted service and not from an untrusted or client provided time. |
| V6.6.1 | V6.6 Out-of-Band authentication mechanisms | 2 | Verify that authentication mechanisms using the Public Switched Telephone Network (PSTN) to deliver One-time Passwords (OTPs) via phone or SMS are offered only when the phone number has previously been validated, alternate stronger methods (such as Time based One-time Passwords) are also offered, and the service provides information on their security risks to users. For L3 applications, phone and SMS must not be available as options. |
| V6.6.2 | V6.6 Out-of-Band authentication mechanisms | 2 | Verify that out-of-band authentication requests, codes, or tokens are bound to the original authentication request for which they were generated and are not usable for a previous or subsequent one. |
| V6.6.3 | V6.6 Out-of-Band authentication mechanisms | 2 | Verify that a code based out-of-band authentication mechanism is protected against brute force attacks by using rate limiting. Consider also using a code with at least 64 bits of entropy. |
| V6.6.4 | V6.6 Out-of-Band authentication mechanisms | 3 | Verify that, where push notifications are used for multi-factor authentication, rate limiting is used to prevent push bombing attacks. Number matching may also mitigate this risk. |
| V6.7.1 | V6.7 Cryptographic authentication mechanism | 3 | Verify that the certificates used to verify cryptographic authentication assertions are stored in a way protects them from modification. |
| V6.7.2 | V6.7 Cryptographic authentication mechanism | 3 | Verify that the challenge nonce is at least 64 bits in length, and statistically unique or unique over the lifetime of the cryptographic device. |
| V6.8.1 | V6.8 Authentication with an Identity Provider | 2 | Verify that, if the application supports multiple identity providers (IdPs), the user's identity cannot be spoofed via another supported identity provider (eg. by using the same user identifier). The standard mitigation would be for the application to register and identify the user using a combination of the IdP ID (serving as a namespace) and the user's ID in the IdP. |
| V6.8.2 | V6.8 Authentication with an Identity Provider | 2 | Verify that the presence and integrity of digital signatures on authentication assertions (for example on JWTs or SAML assertions) are always validated, rejecting any assertions that are unsigned or have invalid signatures. |
| V6.8.3 | V6.8 Authentication with an Identity Provider | 2 | Verify that SAML assertions are uniquely processed and used only once within the validity period to prevent replay attacks. |
| V6.8.4 | V6.8 Authentication with an Identity Provider | 2 | Verify that, if an application uses a separate Identity Provider (IdP) and expects specific authentication strength, methods, or recentness for specific functions, the application verifies this using the information returned by the IdP. For example, if OIDC is used, this might be achieved by validating ID Token claims such as 'acr', 'amr', and 'auth_time' (if present). If the IdP does not provide this information, the application must have a documented fallback approach that assumes that the minimum strength authentication mechanism was used (for example, single-factor authentication using username and password). |

### 3.7 V7 — Session Management (19 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s8))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V7.1.1 | V7.1 Session Management Documentation | 2 | Verify that the user's session inactivity timeout and absolute maximum session lifetime are documented, are appropriate in combination with other controls, and that the documentation includes justification for any deviations from NIST SP 800-63B re-authentication requirements. |
| V7.1.2 | V7.1 Session Management Documentation | 2 | Verify that the documentation defines how many concurrent (parallel) sessions are allowed for one account as well as the intended behaviors and actions to be taken when the maximum number of active sessions is reached. |
| V7.1.3 | V7.1 Session Management Documentation | 2 | Verify that all systems that create and manage user sessions as part of a federated identity management ecosystem (such as SSO systems) are documented along with controls to coordinate session lifetimes, termination, and any other conditions that require re-authentication. |
| V7.2.1 | V7.2 Fundamental Session Management Security | 1 | Verify that the application performs all session token verification using a trusted, backend service. |
| V7.2.2 | V7.2 Fundamental Session Management Security | 1 | Verify that the application uses either self-contained or reference tokens that are dynamically generated for session management, i.e. not using static API secrets and keys. |
| V7.2.3 | V7.2 Fundamental Session Management Security | 1 | Verify that if reference tokens are used to represent user sessions, they are unique and generated using a cryptographically secure pseudo-random number generator (CSPRNG) and possess at least 128 bits of entropy. |
| V7.2.4 | V7.2 Fundamental Session Management Security | 1 | Verify that the application generates a new session token on user authentication, including re-authentication, and terminates the current session token. |
| V7.3.1 | V7.3 Session Timeout | 2 | Verify that there is an inactivity timeout such that re-authentication is enforced according to risk analysis and documented security decisions. |
| V7.3.2 | V7.3 Session Timeout | 2 | Verify that there is an absolute maximum session lifetime such that re-authentication is enforced according to risk analysis and documented security decisions. |
| V7.4.1 | V7.4 Session Termination | 1 | Verify that when session termination is triggered (such as logout or expiration), the application disallows any further use of the session. For reference tokens or stateful sessions, this means invalidating the session data at the application backend. Applications using self-contained tokens will need a solution such as maintaining a list of terminated tokens, disallowing tokens produced before a per-user date and time or rotating a per-user signing key. |
| V7.4.2 | V7.4 Session Termination | 1 | Verify that the application terminates all active sessions when a user account is disabled or deleted (such as an employee leaving the company). |
| V7.4.3 | V7.4 Session Termination | 2 | Verify that the application gives the option to terminate all other active sessions after a successful change or removal of any authentication factor (including password change via reset or recovery and, if present, an MFA settings update). |
| V7.4.4 | V7.4 Session Termination | 2 | Verify that all pages that require authentication have easy and visible access to logout functionality. |
| V7.4.5 | V7.4 Session Termination | 2 | Verify that application administrators are able to terminate active sessions for an individual user or for all users. |
| V7.5.1 | V7.5 Defenses Against Session Abuse | 2 | Verify that the application requires full re-authentication before allowing modifications to sensitive account attributes which may affect authentication such as email address, phone number, MFA configuration, or other information used in account recovery. |
| V7.5.2 | V7.5 Defenses Against Session Abuse | 2 | Verify that users are able to view and (having authenticated again with at least one factor) terminate any or all currently active sessions. |
| V7.5.3 | V7.5 Defenses Against Session Abuse | 3 | Verify that the application requires further authentication with at least one factor or secondary verification before performing highly sensitive transactions or operations. |
| V7.6.1 | V7.6 Federated Re-authentication | 2 | Verify that session lifetime and termination between Relying Parties (RPs) and Identity Providers (IdPs) behave as documented, requiring re-authentication as necessary such as when the maximum time between IdP authentication events is reached. |
| V7.6.2 | V7.6 Federated Re-authentication | 2 | Verify that creation of a session requires either the user's consent or an explicit action, preventing the creation of new application sessions without user interaction. |

### 3.8 V8 — Authorization (13 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s9))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V8.1.1 | V8.1 Authorization Documentation | 1 | Verify that authorization documentation defines rules for restricting function-level and data-specific access based on consumer permissions and resource attributes. |
| V8.1.2 | V8.1 Authorization Documentation | 2 | Verify that authorization documentation defines rules for field-level access restrictions (both read and write) based on consumer permissions and resource attributes. Note that these rules might depend on other attribute values of the relevant data object, such as state or status. |
| V8.1.3 | V8.1 Authorization Documentation | 3 | Verify that the application's documentation defines the environmental and contextual attributes (including but not limited to, time of day, user location, IP address, or device) that are used in the application to make security decisions, including those pertaining to authentication and authorization. |
| V8.1.4 | V8.1 Authorization Documentation | 3 | Verify that authentication and authorization documentation defines how environmental and contextual factors are used in decision-making, in addition to function-level, data-specific, and field-level authorization. This should include the attributes evaluated, thresholds for risk, and actions taken (e.g., allow, challenge, deny, step-up authentication). |
| V8.2.1 | V8.2 General Authorization Design | 1 | Verify that the application ensures that function-level access is restricted to consumers with explicit permissions. |
| V8.2.2 | V8.2 General Authorization Design | 1 | Verify that the application ensures that data-specific access is restricted to consumers with explicit permissions to specific data items to mitigate insecure direct object reference (IDOR) and broken object level authorization (BOLA). |
| V8.2.3 | V8.2 General Authorization Design | 2 | Verify that the application ensures that field-level access is restricted to consumers with explicit permissions to specific fields to mitigate broken object property level authorization (BOPLA). |
| V8.2.4 | V8.2 General Authorization Design | 3 | Verify that adaptive security controls based on a consumer's environmental and contextual attributes (such as time of day, location, IP address, or device) are implemented for authentication and authorization decisions, as defined in the application's documentation. These controls must be applied when the consumer tries to start a new session and also during an existing session. |
| V8.3.1 | V8.3 Operation Level Authorization | 1 | Verify that the application enforces authorization rules at a trusted service layer and doesn't rely on controls that an untrusted consumer could manipulate, such as client-side JavaScript. |
| V8.3.2 | V8.3 Operation Level Authorization | 3 | Verify that changes to values on which authorization decisions are made are applied immediately. Where changes cannot be applied immediately, (such as when relying on data in self-contained tokens), there must be mitigating controls to alert when a consumer performs an action when they are no longer authorized to do so and revert the change. Note that this alternative would not mitigate information leakage. |
| V8.3.3 | V8.3 Operation Level Authorization | 3 | Verify that access to an object is based on the originating subject's (e.g. consumer's) permissions, not on the permissions of any intermediary or service acting on their behalf. For example, if a consumer calls a web service using a self-contained token for authentication, and the service then requests data from a different service, the second service will use the consumer's token, rather than a machine-to-machine token from the first service, to make permission decisions. |
| V8.4.1 | V8.4 Other Authorization Considerations | 2 | Verify that multi-tenant applications use cross-tenant controls to ensure consumer operations will never affect tenants with which they do not have permissions to interact. |
| V8.4.2 | V8.4 Other Authorization Considerations | 3 | Verify that access to administrative interfaces incorporates multiple layers of security, including continuous consumer identity verification, device security posture assessment, and contextual risk analysis, ensuring that network location or trusted endpoints are not the sole factors for authorization even though they may reduce the likelihood of unauthorized access. |

### 3.9 V9 — Self-contained Tokens (7 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s10))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V9.1.1 | V9.1 Token source and integrity | 1 | Verify that self-contained tokens are validated using their digital signature or MAC to protect against tampering before accepting the token's contents. |
| V9.1.2 | V9.1 Token source and integrity | 1 | Verify that only algorithms on an allowlist can be used to create and verify self-contained tokens, for a given context. The allowlist must include the permitted algorithms, ideally only either symmetric or asymmetric algorithms, and must not include the 'None' algorithm. If both symmetric and asymmetric must be supported, additional controls will be needed to prevent key confusion. |
| V9.1.3 | V9.1 Token source and integrity | 1 | Verify that key material that is used to validate self-contained tokens is from trusted pre-configured sources for the token issuer, preventing attackers from specifying untrusted sources and keys. For JWTs and other JWS structures, headers such as 'jku', 'x5u', and 'jwk' must be validated against an allowlist of trusted sources. |
| V9.2.1 | V9.2 Token content | 1 | Verify that, if a validity time span is present in the token data, the token and its content are accepted only if the verification time is within this validity time span. For example, for JWTs, the claims 'nbf' and 'exp' must be verified. |
| V9.2.2 | V9.2 Token content | 2 | Verify that the service receiving a token validates the token to be the correct type and is meant for the intended purpose before accepting the token's contents. For example, only access tokens can be accepted for authorization decisions and only ID Tokens can be used for proving user authentication. |
| V9.2.3 | V9.2 Token content | 2 | Verify that the service only accepts tokens which are intended for use with that service (audience). For JWTs, this can be achieved by validating the 'aud' claim against an allowlist defined in the service. |
| V9.2.4 | V9.2 Token content | 2 | Verify that, if a token issuer uses the same private key for issuing tokens to different audiences, the issued tokens contain an audience restriction that uniquely identifies the intended audiences. This will prevent a token from being reused with an unintended audience. If the audience identifier is dynamically provisioned, the token issuer must validate these audiences in order to make sure that they do not result in audience impersonation. |

### 3.10 V10 — OAuth and OIDC (36 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s11))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V10.1.1 | V10.1 Generic OAuth and OIDC Security | 2 | Verify that tokens are only sent to components that strictly need them. For example, when using a backend-for-frontend pattern for browser-based JavaScript applications, access and refresh tokens shall only be accessible for the backend. |
| V10.1.2 | V10.1 Generic OAuth and OIDC Security | 2 | Verify that the client only accepts values from the authorization server (such as the authorization code or ID Token) if these values result from an authorization flow that was initiated by the same user agent session and transaction. This requires that client-generated secrets, such as the proof key for code exchange (PKCE) 'code_verifier', 'state' or OIDC 'nonce', are not guessable, are specific to the transaction, and are securely bound to both the client and the user agent session in which the transaction was started. |
| V10.2.1 | V10.2 OAuth Client | 2 | Verify that, if the code flow is used, the OAuth client has protection against browser-based request forgery attacks, commonly known as cross-site request forgery (CSRF), which trigger token requests, either by using proof key for code exchange (PKCE) functionality or checking the 'state' parameter that was sent in the authorization request. |
| V10.2.2 | V10.2 OAuth Client | 2 | Verify that, if the OAuth client can interact with more than one authorization server, it has a defense against mix-up attacks. For example, it could require that the authorization server return the 'iss' parameter value and validate it in the authorization response and the token response. |
| V10.2.3 | V10.2 OAuth Client | 3 | Verify that the OAuth client only requests the required scopes (or other authorization parameters) in requests to the authorization server. |
| V10.3.1 | V10.3 OAuth Resource Server | 2 | Verify that the resource server only accepts access tokens that are intended for use with that service (audience). The audience may be included in a structured access token (such as the 'aud' claim in JWT), or it can be checked using the token introspection endpoint. |
| V10.3.2 | V10.3 OAuth Resource Server | 2 | Verify that the resource server enforces authorization decisions based on claims from the access token that define delegated authorization. If claims such as 'sub', 'scope', and 'authorization_details' are present, they must be part of the decision. |
| V10.3.3 | V10.3 OAuth Resource Server | 2 | Verify that if an access control decision requires identifying a unique user from an access token (JWT or related token introspection response), the resource server identifies the user from claims that cannot be reassigned to other users. Typically, it means using a combination of 'iss' and 'sub' claims. |
| V10.3.4 | V10.3 OAuth Resource Server | 2 | Verify that, if the resource server requires specific authentication strength, methods, or recentness, it verifies that the presented access token satisfies these constraints. For example, if present, using the OIDC 'acr', 'amr' and 'auth_time' claims respectively. |
| V10.3.5 | V10.3 OAuth Resource Server | 3 | Verify that the resource server prevents the use of stolen access tokens or replay of access tokens (from unauthorized parties) by requiring sender-constrained access tokens, either Mutual TLS for OAuth 2 or OAuth 2 Demonstration of Proof of Possession (DPoP). |
| V10.4.1 | V10.4 OAuth Authorization Server | 1 | Verify that the authorization server validates redirect URIs based on a client-specific allowlist of pre-registered URIs using exact string comparison. |
| V10.4.2 | V10.4 OAuth Authorization Server | 1 | Verify that, if the authorization server returns the authorization code in the authorization response, it can be used only once for a token request. For the second valid request with an authorization code that has already been used to issue an access token, the authorization server must reject a token request and revoke any issued tokens related to the authorization code. |
| V10.4.3 | V10.4 OAuth Authorization Server | 1 | Verify that the authorization code is short-lived. The maximum lifetime can be up to 10 minutes for L1 and L2 applications and up to 1 minute for L3 applications. |
| V10.4.4 | V10.4 OAuth Authorization Server | 1 | Verify that for a given client, the authorization server only allows the usage of grants that this client needs to use. Note that the grants 'token' (Implicit flow) and 'password' (Resource Owner Password Credentials flow) must no longer be used. |
| V10.4.5 | V10.4 OAuth Authorization Server | 1 | Verify that the authorization server mitigates refresh token replay attacks for public clients, preferably using sender-constrained refresh tokens, i.e., Demonstrating Proof of Possession (DPoP) or Certificate-Bound Access Tokens using mutual TLS (mTLS). For L1 and L2 applications, refresh token rotation may be used. If refresh token rotation is used, the authorization server must invalidate the refresh token after usage, and revoke all refresh tokens for that authorization if an already used and invalidated refresh token is provided. |
| V10.4.6 | V10.4 OAuth Authorization Server | 2 | Verify that, if the code grant is used, the authorization server mitigates authorization code interception attacks by requiring proof key for code exchange (PKCE). For authorization requests, the authorization server must require a valid 'code_challenge' value and must not accept a 'code_challenge_method' value of 'plain'. For a token request, it must require validation of the 'code_verifier' parameter. |
| V10.4.7 | V10.4 OAuth Authorization Server | 2 | Verify that if the authorization server supports unauthenticated dynamic client registration, it mitigates the risk of malicious client applications. It must validate client metadata such as any registered URIs, ensure the user's consent, and warn the user before processing an authorization request with an untrusted client application. |
| V10.4.8 | V10.4 OAuth Authorization Server | 2 | Verify that refresh tokens have an absolute expiration, including if sliding refresh token expiration is applied. |
| V10.4.9 | V10.4 OAuth Authorization Server | 2 | Verify that refresh tokens and reference access tokens can be revoked by an authorized user using the authorization server user interface, to mitigate the risk of malicious clients or stolen tokens. |
| V10.4.10 | V10.4 OAuth Authorization Server | 2 | Verify that confidential client is authenticated for client-to-authorized server backchannel requests such as token requests, pushed authorization requests (PAR), and token revocation requests. |
| V10.4.11 | V10.4 OAuth Authorization Server | 2 | Verify that the authorization server configuration only assigns the required scopes to the OAuth client. |
| V10.4.12 | V10.4 OAuth Authorization Server | 3 | Verify that for a given client, the authorization server only allows the 'response_mode' value that this client needs to use. For example, by having the authorization server validate this value against the expected values or by using pushed authorization request (PAR) or JWT-secured Authorization Request (JAR). |
| V10.4.13 | V10.4 OAuth Authorization Server | 3 | Verify that grant type 'code' is always used together with pushed authorization requests (PAR). |
| V10.4.14 | V10.4 OAuth Authorization Server | 3 | Verify that the authorization server issues only sender-constrained (Proof-of-Possession) access tokens, either with certificate-bound access tokens using mutual TLS (mTLS) or DPoP-bound access tokens (Demonstration of Proof of Possession). |
| V10.4.15 | V10.4 OAuth Authorization Server | 3 | Verify that, for a server-side client (which is not executed on the end-user device), the authorization server ensures that the 'authorization_details' parameter value is from the client backend and that the user has not tampered with it. For example, by requiring the usage of pushed authorization request (PAR) or JWT-secured Authorization Request (JAR). |
| V10.4.16 | V10.4 OAuth Authorization Server | 3 | Verify that the client is confidential and the authorization server requires the use of strong client authentication methods (based on public-key cryptography and resistant to replay attacks), such as mutual TLS ('tls_client_auth', 'self_signed_tls_client_auth') or private key JWT ('private_key_jwt'). |
| V10.5.1 | V10.5 OIDC Client | 2 | Verify that the client (as the relying party) mitigates ID Token replay attacks. For example, by ensuring that the 'nonce' claim in the ID Token matches the 'nonce' value sent in the authentication request to the OpenID Provider (in OAuth2 refereed to as the authorization request sent to the authorization server). |
| V10.5.2 | V10.5 OIDC Client | 2 | Verify that the client uniquely identifies the user from ID Token claims, usually the 'sub' claim, which cannot be reassigned to other users (for the scope of an identity provider). |
| V10.5.3 | V10.5 OIDC Client | 2 | Verify that the client rejects attempts by a malicious authorization server to impersonate another authorization server through authorization server metadata. The client must reject authorization server metadata if the issuer URL in the authorization server metadata does not exactly match the pre-configured issuer URL expected by the client. |
| V10.5.4 | V10.5 OIDC Client | 2 | Verify that the client validates that the ID Token is intended to be used for that client (audience) by checking that the 'aud' claim from the token is equal to the 'client_id' value for the client. |
| V10.5.5 | V10.5 OIDC Client | 2 | Verify that, when using OIDC back-channel logout, the relying party mitigates denial of service through forced logout and cross-JWT confusion in the logout flow. The client must verify that the logout token is correctly typed with a value of 'logout+jwt', contains the 'event' claim with the correct member name, and does not contain a 'nonce' claim. Note that it is also recommended to have a short expiration (e.g., 2 minutes). |
| V10.6.1 | V10.6 OpenID Provider | 2 | Verify that the OpenID Provider only allows values 'code', 'ciba', 'id_token', or 'id_token code' for response mode. Note that 'code' is preferred over 'id_token code' (the OIDC Hybrid flow), and 'token' (any Implicit flow) must not be used. |
| V10.6.2 | V10.6 OpenID Provider | 2 | Verify that the OpenID Provider mitigates denial of service through forced logout. By obtaining explicit confirmation from the end-user or, if present, validating parameters in the logout request (initiated by the relying party), such as the 'id_token_hint'. |
| V10.7.1 | V10.7 Consent Management | 2 | Verify that the authorization server ensures that the user consents to each authorization request. If the identity of the client cannot be assured, the authorization server must always explicitly prompt the user for consent. |
| V10.7.2 | V10.7 Consent Management | 2 | Verify that when the authorization server prompts for user consent, it presents sufficient and clear information about what is being consented to. When applicable, this should include the nature of the requested authorizations (typically based on scope, resource server, Rich Authorization Requests (RAR) authorization details), the identity of the authorized application, and the lifetime of these authorizations. |
| V10.7.3 | V10.7 Consent Management | 2 | Verify that the user can review, modify, and revoke consents which the user has granted through the authorization server. |

### 3.11 V11 — Cryptography (24 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s12))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V11.1.1 | V11.1 Cryptographic Inventory and Documentation | 2 | Verify that there is a documented policy for management of cryptographic keys and a cryptographic key lifecycle that follows a key management standard such as NIST SP 800-57. This should include ensuring that keys are not overshared (for example, with more than two entities for shared secrets and more than one entity for private keys). |
| V11.1.2 | V11.1 Cryptographic Inventory and Documentation | 2 | Verify that a cryptographic inventory is performed, maintained, regularly updated, and includes all cryptographic keys, algorithms, and certificates used by the application. It must also document where keys can and cannot be used in the system, and the types of data that can and cannot be protected using the keys. |
| V11.1.3 | V11.1 Cryptographic Inventory and Documentation | 3 | Verify that cryptographic discovery mechanisms are employed to identify all instances of cryptography in the system, including encryption, hashing, and signing operations. |
| V11.1.4 | V11.1 Cryptographic Inventory and Documentation | 3 | Verify that a cryptographic inventory is maintained. This must include a documented plan that outlines the migration path to new cryptographic standards, such as post-quantum cryptography, in order to react to future threats. |
| V11.2.1 | V11.2 Secure Cryptography Implementation | 2 | Verify that industry-validated implementations (including libraries and hardware-accelerated implementations) are used for cryptographic operations. |
| V11.2.2 | V11.2 Secure Cryptography Implementation | 2 | Verify that the application is designed with crypto agility such that random number, authenticated encryption, MAC, or hashing algorithms, key lengths, rounds, ciphers and modes can be reconfigured, upgraded, or swapped at any time, to protect against cryptographic breaks. Similarly, it must also be possible to replace keys and passwords and re-encrypt data. This will allow for seamless upgrades to post-quantum cryptography (PQC), once high-assurance implementations of approved PQC schemes or standards are widely available. |
| V11.2.3 | V11.2 Secure Cryptography Implementation | 2 | Verify that all cryptographic primitives utilize a minimum of 128-bits of security based on the algorithm, key size, and configuration. For example, a 256-bit ECC key provides roughly 128 bits of security where RSA requires a 3072-bit key to achieve 128 bits of security. |
| V11.2.4 | V11.2 Secure Cryptography Implementation | 3 | Verify that all cryptographic operations are constant-time, with no 'short-circuit' operations in comparisons, calculations, or returns, to avoid leaking information. |
| V11.2.5 | V11.2 Secure Cryptography Implementation | 3 | Verify that all cryptographic modules fail securely, and errors are handled in a way that does not enable vulnerabilities, such as Padding Oracle attacks. |
| V11.3.1 | V11.3 Encryption Algorithms | 1 | Verify that insecure block modes (e.g., ECB) and weak padding schemes (e.g., PKCS#1 v1.5) are not used. |
| V11.3.2 | V11.3 Encryption Algorithms | 1 | Verify that only approved ciphers and modes such as AES with GCM are used. |
| V11.3.3 | V11.3 Encryption Algorithms | 2 | Verify that encrypted data is protected against unauthorized modification preferably by using an approved authenticated encryption method or by combining an approved encryption method with an approved MAC algorithm. |
| V11.3.4 | V11.3 Encryption Algorithms | 3 | Verify that nonces, initialization vectors, and other single-use numbers are not used for more than one encryption key and data-element pair. The method of generation must be appropriate for the algorithm being used. |
| V11.3.5 | V11.3 Encryption Algorithms | 3 | Verify that any combination of an encryption algorithm and a MAC algorithm is operating in encrypt-then-MAC mode. |
| V11.4.1 | V11.4 Hashing and Hash-based Functions | 1 | Verify that only approved hash functions are used for general cryptographic use cases, including digital signatures, HMAC, KDF, and random bit generation. Disallowed hash functions, such as MD5, must not be used for any cryptographic purpose. |
| V11.4.2 | V11.4 Hashing and Hash-based Functions | 2 | Verify that passwords are stored using an approved, computationally intensive, key derivation function (also known as a "password hashing function"), with parameter settings configured based on current guidance. The settings should balance security and performance to make brute-force attacks sufficiently challenging for the required level of security. |
| V11.4.3 | V11.4 Hashing and Hash-based Functions | 2 | Verify that hash functions used in digital signatures, as part of data authentication or data integrity are collision resistant and have appropriate bit-lengths. If collision resistance is required, the output length must be at least 256 bits. If only resistance to second pre-image attacks is required, the output length must be at least 128 bits. |
| V11.4.4 | V11.4 Hashing and Hash-based Functions | 2 | Verify that the application uses approved key derivation functions with key stretching parameters when deriving secret keys from passwords. The parameters in use must balance security and performance to prevent brute-force attacks from compromising the resulting cryptographic key. |
| V11.5.1 | V11.5 Random Values | 2 | Verify that all random numbers and strings which are intended to be non-guessable must be generated using a cryptographically secure pseudo-random number generator (CSPRNG) and have at least 128 bits of entropy. Note that UUIDs do not respect this condition. |
| V11.5.2 | V11.5 Random Values | 3 | Verify that the random number generation mechanism in use is designed to work securely, even under heavy demand. |
| V11.6.1 | V11.6 Public Key Cryptography | 2 | Verify that only approved cryptographic algorithms and modes of operation are used for key generation and seeding, and digital signature generation and verification. Key generation algorithms must not generate insecure keys vulnerable to known attacks, for example, RSA keys which are vulnerable to Fermat factorization. |
| V11.6.2 | V11.6 Public Key Cryptography | 3 | Verify that approved cryptographic algorithms are used for key exchange (such as Diffie-Hellman) with a focus on ensuring that key exchange mechanisms use secure parameters. This will prevent attacks on the key establishment process which could lead to adversary-in-the-middle attacks or cryptographic breaks. |
| V11.7.1 | V11.7 In-Use Data Cryptography | 3 | Verify that full memory encryption is in use that protects sensitive data while it is in use, preventing access by unauthorized users or processes. |
| V11.7.2 | V11.7 In-Use Data Cryptography | 3 | Verify that data minimization ensures the minimal amount of data is exposed during processing, and ensure that data is encrypted immediately after use or as soon as feasible. |

### 3.12 V12 — Secure Communication (12 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s13))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V12.1.1 | V12.1 General TLS Security Guidance | 1 | Verify that only the latest recommended versions of the TLS protocol are enabled, such as TLS 1.2 and TLS 1.3. The latest version of the TLS protocol must be the preferred option. |
| V12.1.2 | V12.1 General TLS Security Guidance | 2 | Verify that only recommended cipher suites are enabled, with the strongest cipher suites set as preferred. L3 applications must only support cipher suites which provide forward secrecy. |
| V12.1.3 | V12.1 General TLS Security Guidance | 2 | Verify that the application validates that mTLS client certificates are trusted before using the certificate identity for authentication or authorization. |
| V12.1.4 | V12.1 General TLS Security Guidance | 3 | Verify that proper certification revocation, such as Online Certificate Status Protocol (OCSP) Stapling, is enabled and configured. |
| V12.1.5 | V12.1 General TLS Security Guidance | 3 | Verify that Encrypted Client Hello (ECH) is enabled in the application's TLS settings to prevent exposure of sensitive metadata, such as the Server Name Indication (SNI), during TLS handshake processes. |
| V12.2.1 | V12.2 HTTPS Communication with External Facing Services | 1 | Verify that TLS is used for all connectivity between a client and external facing, HTTP-based services, and does not fall back to insecure or unencrypted communications. |
| V12.2.2 | V12.2 HTTPS Communication with External Facing Services | 1 | Verify that external facing services use publicly trusted TLS certificates. |
| V12.3.1 | V12.3 General Service to Service Communication Security | 2 | Verify that an encrypted protocol such as TLS is used for all inbound and outbound connections to and from the application, including monitoring systems, management tools, remote access and SSH, middleware, databases, mainframes, partner systems, or external APIs. The server must not fall back to insecure or unencrypted protocols. |
| V12.3.2 | V12.3 General Service to Service Communication Security | 2 | Verify that TLS clients validate certificates received before communicating with a TLS server. |
| V12.3.3 | V12.3 General Service to Service Communication Security | 2 | Verify that TLS or another appropriate transport encryption mechanism used for all connectivity between internal, HTTP-based services within the application, and does not fall back to insecure or unencrypted communications. |
| V12.3.4 | V12.3 General Service to Service Communication Security | 2 | Verify that TLS connections between internal services use trusted certificates. Where internally generated or self-signed certificates are used, the consuming service must be configured to only trust specific internal CAs and specific self-signed certificates. |
| V12.3.5 | V12.3 General Service to Service Communication Security | 3 | Verify that services communicating internally within a system (intra-service communications) use strong authentication to ensure that each endpoint is verified. Strong authentication methods, such as TLS client authentication, must be employed to ensure identity, using public-key infrastructure and mechanisms that are resistant to replay attacks. For microservice architectures, consider using a service mesh to simplify certificate management and enhance security. |

### 3.13 V13 — Configuration (21 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s14))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V13.1.1 | V13.1 Configuration Documentation | 2 | Verify that all communication needs for the application are documented. This must include external services which the application relies upon and cases where an end user might be able to provide an external location to which the application will then connect. |
| V13.1.2 | V13.1 Configuration Documentation | 3 | Verify that for each service the application uses, the documentation defines the maximum number of concurrent connections (e.g., connection pool limits) and how the application behaves when that limit is reached, including any fallback or recovery mechanisms, to prevent denial of service conditions. |
| V13.1.3 | V13.1 Configuration Documentation | 3 | Verify that the application documentation defines resource‑management strategies for every external system or service it uses (e.g., databases, file handles, threads, HTTP connections). This should include resource‑release procedures, timeout settings, failure handling, and where retry logic is implemented, specifying retry limits, delays, and back‑off algorithms. For synchronous HTTP request–response operations it should mandate short timeouts and either disable retries or strictly limit retries to prevent cascading delays and resource exhaustion. |
| V13.1.4 | V13.1 Configuration Documentation | 3 | Verify that the application's documentation defines the secrets that are critical for the security of the application and a schedule for rotating them, based on the organization's threat model and business requirements. |
| V13.2.1 | V13.2 Backend Communication Configuration | 2 | Verify that communications between backend application components that don't support the application's standard user session mechanism, including APIs, middleware, and data layers, are authenticated. Authentication must use individual service accounts, short-term tokens, or certificate-based authentication and not unchanging credentials such as passwords, API keys, or shared accounts with privileged access. |
| V13.2.2 | V13.2 Backend Communication Configuration | 2 | Verify that communications between backend application components, including local or operating system services, APIs, middleware, and data layers, are performed with accounts assigned the least necessary privileges. |
| V13.2.3 | V13.2 Backend Communication Configuration | 2 | Verify that if a credential has to be used for service authentication, the credential being used by the consumer is not a default credential (e.g., root/root or admin/admin). |
| V13.2.4 | V13.2 Backend Communication Configuration | 2 | Verify that an allowlist is used to define the external resources or systems with which the application is permitted to communicate (e.g., for outbound requests, data loads, or file access). This allowlist can be implemented at the application layer, web server, firewall, or a combination of different layers. |
| V13.2.5 | V13.2 Backend Communication Configuration | 2 | Verify that the web or application server is configured with an allowlist of resources or systems to which the server can send requests or load data or files from. |
| V13.2.6 | V13.2 Backend Communication Configuration | 3 | Verify that where the application connects to separate services, it follows the documented configuration for each connection, such as maximum parallel connections, behavior when maximum allowed connections is reached, connection timeouts, and retry strategies. |
| V13.3.1 | V13.3 Secret Management | 2 | Verify that a secrets management solution, such as a key vault, is used to securely create, store, control access to, and destroy backend secrets. These could include passwords, key material, integrations with databases and third-party systems, keys and seeds for time-based tokens, other internal secrets, and API keys. Secrets must not be included in application source code or included in build artifacts. For an L3 application, this must involve a hardware-backed solution such as an HSM. |
| V13.3.2 | V13.3 Secret Management | 2 | Verify that access to secret assets adheres to the principle of least privilege. |
| V13.3.3 | V13.3 Secret Management | 3 | Verify that all cryptographic operations are performed using an isolated security module (such as a vault or hardware security module) to securely manage and protect key material from exposure outside of the security module. |
| V13.3.4 | V13.3 Secret Management | 3 | Verify that secrets are configured to expire and be rotated based on the application's documentation. |
| V13.4.1 | V13.4 Unintended Information Leakage | 1 | Verify that the application is deployed either without any source control metadata, including the .git or .svn folders, or in a way that these folders are inaccessible both externally and to the application itself. |
| V13.4.2 | V13.4 Unintended Information Leakage | 2 | Verify that debug modes are disabled for all components in production environments to prevent exposure of debugging features and information leakage. |
| V13.4.3 | V13.4 Unintended Information Leakage | 2 | Verify that web servers do not expose directory listings to clients unless explicitly intended. |
| V13.4.4 | V13.4 Unintended Information Leakage | 2 | Verify that using the HTTP TRACE method is not supported in production environments, to avoid potential information leakage. |
| V13.4.5 | V13.4 Unintended Information Leakage | 2 | Verify that documentation (such as for internal APIs) and monitoring endpoints are not exposed unless explicitly intended. |
| V13.4.6 | V13.4 Unintended Information Leakage | 3 | Verify that the application does not expose detailed version information of backend components. |
| V13.4.7 | V13.4 Unintended Information Leakage | 3 | Verify that the web tier is configured to only serve files with specific file extensions to prevent unintentional information, configuration, and source code leakage. |

### 3.14 V14 — Data Protection (13 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s15))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V14.1.1 | V14.1 Data Protection Documentation | 2 | Verify that all sensitive data created and processed by the application has been identified and classified into protection levels. This includes data that is only encoded and therefore easily decoded, such as Base64 strings or the plaintext payload inside a JWT. Protection levels need to take into account any data protection and privacy regulations and standards which the application is required to comply with. |
| V14.1.2 | V14.1 Data Protection Documentation | 2 | Verify that all sensitive data protection levels have a documented set of protection requirements. This must include (but not be limited to) requirements related to general encryption, integrity verification, retention, how the data is to be logged, access controls around sensitive data in logs, database-level encryption, privacy and privacy-enhancing technologies to be used, and other confidentiality requirements. |
| V14.2.1 | V14.2 General Data Protection | 1 | Verify that sensitive data is only sent to the server in the HTTP message body or header fields, and that the URL and query string do not contain sensitive information, such as an API key or session token. |
| V14.2.2 | V14.2 General Data Protection | 2 | Verify that the application prevents sensitive data from being cached in server components, such as load balancers and application caches, or ensures that the data is securely purged after use. |
| V14.2.3 | V14.2 General Data Protection | 2 | Verify that defined sensitive data is not sent to untrusted parties (e.g., user trackers) to prevent unwanted collection of data outside of the application's control. |
| V14.2.4 | V14.2 General Data Protection | 2 | Verify that controls around sensitive data related to encryption, integrity verification, retention, how the data is to be logged, access controls around sensitive data in logs, privacy and privacy-enhancing technologies, are implemented as defined in the documentation for the specific data's protection level. |
| V14.2.5 | V14.2 General Data Protection | 3 | Verify that caching mechanisms are configured to only cache responses which have the expected content type for that resource and do not contain sensitive, dynamic content. The web server should return a 404 or 302 response when a non-existent file is accessed rather than returning a different, valid file. This should prevent Web Cache Deception attacks. |
| V14.2.6 | V14.2 General Data Protection | 3 | Verify that the application only returns the minimum required sensitive data for the application's functionality. For example, only returning some of the digits of a credit card number and not the full number. If the complete data is required, it should be masked in the user interface unless the user specifically views it. |
| V14.2.7 | V14.2 General Data Protection | 3 | Verify that sensitive information is subject to data retention classification, ensuring that outdated or unnecessary data is deleted automatically, on a defined schedule, or as the situation requires. |
| V14.2.8 | V14.2 General Data Protection | 3 | Verify that sensitive information is removed from the metadata of user-submitted files unless storage is consented to by the user. |
| V14.3.1 | V14.3 Client-side Data Protection | 1 | Verify that authenticated data is cleared from client storage, such as the browser DOM, after the client or session is terminated. The 'Clear-Site-Data' HTTP response header field may be able to help with this but the client-side should also be able to clear up if the server connection is not available when the session is terminated. |
| V14.3.2 | V14.3 Client-side Data Protection | 2 | Verify that the application sets sufficient anti-caching HTTP response header fields (i.e., Cache-Control: no-store) so that sensitive data is not cached in browsers. |
| V14.3.3 | V14.3 Client-side Data Protection | 2 | Verify that data stored in browser storage (such as localStorage, sessionStorage, IndexedDB, or cookies) does not contain sensitive data, with the exception of session tokens. |

### 3.15 V15 — Secure Coding and Architecture (21 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s16))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V15.1.1 | V15.1 Secure Coding and Architecture Documentation | 1 | Verify that application documentation defines risk based remediation time frames for 3rd party component versions with vulnerabilities and for updating libraries in general, to minimize the risk from these components. |
| V15.1.2 | V15.1 Secure Coding and Architecture Documentation | 2 | Verify that an inventory catalog, such as software bill of materials (SBOM), is maintained of all third-party libraries in use, including verifying that components come from pre-defined, trusted, and continually maintained repositories. |
| V15.1.3 | V15.1 Secure Coding and Architecture Documentation | 2 | Verify that the application documentation identifies functionality which is time-consuming or resource-demanding. This must include how to prevent a loss of availability due to overusing this functionality and how to avoid a situation where building a response takes longer than the consumer's timeout. Potential defenses may include asynchronous processing, using queues, and limiting parallel processes per user and per application. |
| V15.1.4 | V15.1 Secure Coding and Architecture Documentation | 3 | Verify that application documentation highlights third-party libraries which are considered to be "risky components". |
| V15.1.5 | V15.1 Secure Coding and Architecture Documentation | 3 | Verify that application documentation highlights parts of the application where "dangerous functionality" is being used. |
| V15.2.1 | V15.2 Security Architecture and Dependencies | 1 | Verify that the application only contains components which have not breached the documented update and remediation time frames. |
| V15.2.2 | V15.2 Security Architecture and Dependencies | 2 | Verify that the application has implemented defenses against loss of availability due to functionality which is time-consuming or resource-demanding, based on the documented security decisions and strategies for this. |
| V15.2.3 | V15.2 Security Architecture and Dependencies | 2 | Verify that the production environment only includes functionality that is required for the application to function, and does not expose extraneous functionality such as test code, sample snippets, and development functionality. |
| V15.2.4 | V15.2 Security Architecture and Dependencies | 3 | Verify that third-party components and all of their transitive dependencies are included from the expected repository, whether internally owned or an external source, and that there is no risk of a dependency confusion attack. |
| V15.2.5 | V15.2 Security Architecture and Dependencies | 3 | Verify that the application implements additional protections around parts of the application which are documented as containing "dangerous functionality" or using third-party libraries considered to be "risky components". This could include techniques such as sandboxing, encapsulation, containerization or network level isolation to delay and deter attackers who compromise one part of an application from pivoting elsewhere in the application. |
| V15.3.1 | V15.3 Defensive Coding | 1 | Verify that the application only returns the required subset of fields from a data object. For example, it should not return an entire data object, as some individual fields should not be accessible to users. |
| V15.3.2 | V15.3 Defensive Coding | 2 | Verify that where the application backend makes calls to external URLs, it is configured to not follow redirects unless it is intended functionality. |
| V15.3.3 | V15.3 Defensive Coding | 2 | Verify that the application has countermeasures to protect against mass assignment attacks by limiting allowed fields per controller and action, e.g., it is not possible to insert or update a field value when it was not intended to be part of that action. |
| V15.3.4 | V15.3 Defensive Coding | 2 | Verify that all proxying and middleware components transfer the user's original IP address correctly using trusted data fields that cannot be manipulated by the end user, and the application and web server use this correct value for logging and security decisions such as rate limiting, taking into account that even the original IP address may not be reliable due to dynamic IPs, VPNs, or corporate firewalls. |
| V15.3.5 | V15.3 Defensive Coding | 2 | Verify that the application explicitly ensures that variables are of the correct type and performs strict equality and comparator operations. This is to avoid type juggling or type confusion vulnerabilities caused by the application code making an assumption about a variable type. |
| V15.3.6 | V15.3 Defensive Coding | 2 | Verify that JavaScript code is written in a way that prevents prototype pollution, for example, by using Set() or Map() instead of object literals. |
| V15.3.7 | V15.3 Defensive Coding | 2 | Verify that the application has defenses against HTTP parameter pollution attacks, particularly if the application framework makes no distinction about the source of request parameters (query string, body parameters, cookies, or header fields). |
| V15.4.1 | V15.4 Safe Concurrency | 3 | Verify that shared objects in multi-threaded code (such as caches, files, or in-memory objects accessed by multiple threads) are accessed safely by using thread-safe types and synchronization mechanisms like locks or semaphores to avoid race conditions and data corruption. |
| V15.4.2 | V15.4 Safe Concurrency | 3 | Verify that checks on a resource's state, such as its existence or permissions, and the actions that depend on them are performed as a single atomic operation to prevent time-of-check to time-of-use (TOCTOU) race conditions. For example, checking if a file exists before opening it, or verifying a user’s access before granting it. |
| V15.4.3 | V15.4 Safe Concurrency | 3 | Verify that locks are used consistently to avoid threads getting stuck, whether by waiting on each other or retrying endlessly, and that locking logic stays within the code responsible for managing the resource to ensure locks cannot be inadvertently or maliciously modified by external classes or code. |
| V15.4.4 | V15.4 Safe Concurrency | 3 | Verify that resource allocation policies prevent thread starvation by ensuring fair access to resources, such as by leveraging thread pools, allowing lower-priority threads to proceed within a reasonable timeframe. |

### 3.16 V16 — Security Logging and Error Handling (17 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s17))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V16.1.1 | V16.1 Security Logging Documentation | 2 | Verify that an inventory exists documenting the logging performed at each layer of the application's technology stack, what events are being logged, log formats, where that logging is stored, how it is used, how access to it is controlled, and for how long logs are kept. |
| V16.2.1 | V16.2 General Logging | 2 | Verify that each log entry includes necessary metadata (such as when, where, who, what) that would allow for a detailed investigation of the timeline when an event happens. |
| V16.2.2 | V16.2 General Logging | 2 | Verify that time sources for all logging components are synchronized, and that timestamps in security event metadata use UTC or include an explicit time zone offset. UTC is recommended to ensure consistency across distributed systems and to prevent confusion during daylight saving time transitions. |
| V16.2.3 | V16.2 General Logging | 2 | Verify that the application only stores or broadcasts logs to the files and services that are documented in the log inventory. |
| V16.2.4 | V16.2 General Logging | 2 | Verify that logs can be read and correlated by the log processor that is in use, preferably by using a common logging format. |
| V16.2.5 | V16.2 General Logging | 2 | Verify that when logging sensitive data, the application enforces logging based on the data's protection level. For example, it may not be allowed to log certain data, such as credentials or payment details. Other data, such as session tokens, may only be logged by being hashed or masked, either in full or partially. |
| V16.3.1 | V16.3 Security Events | 2 | Verify that all authentication operations are logged, including successful and unsuccessful attempts. Additional metadata, such as the type of authentication or factors used, should also be collected. |
| V16.3.2 | V16.3 Security Events | 2 | Verify that failed authorization attempts are logged. For L3, this must include logging all authorization decisions, including logging when sensitive data is accessed (without logging the sensitive data itself). |
| V16.3.3 | V16.3 Security Events | 2 | Verify that the application logs the security events that are defined in the documentation and also logs attempts to bypass the security controls, such as input validation, business logic, and anti-automation. |
| V16.3.4 | V16.3 Security Events | 2 | Verify that the application logs unexpected errors and security control failures such as backend TLS failures. |
| V16.4.1 | V16.4 Log Protection | 2 | Verify that all logging components appropriately encode data to prevent log injection. |
| V16.4.2 | V16.4 Log Protection | 2 | Verify that logs are protected from unauthorized access and cannot be modified. |
| V16.4.3 | V16.4 Log Protection | 2 | Verify that logs are securely transmitted to a logically separate system for analysis, detection, alerting, and escalation. The aim is to ensure that if the application is breached, the logs are not compromised. |
| V16.5.1 | V16.5 Error Handling | 2 | Verify that a generic message is returned to the consumer when an unexpected or security-sensitive error occurs, ensuring no exposure of sensitive internal system data such as stack traces, queries, secret keys, and tokens. |
| V16.5.2 | V16.5 Error Handling | 2 | Verify that the application continues to operate securely when external resource access fails, for example, by using patterns such as circuit breakers or graceful degradation. |
| V16.5.3 | V16.5 Error Handling | 2 | Verify that the application fails gracefully and securely, including when an exception occurs, preventing fail-open conditions such as processing a transaction despite errors resulting from validation logic. |
| V16.5.4 | V16.5 Error Handling | 3 | Verify that a "last resort" error handler is defined which will catch all unhandled exceptions. This is both to avoid losing error details that must go to log files and to ensure that an error does not take down the entire application process, leading to a loss of availability. |

### 3.17 V17 — WebRTC (12 requirements; [source span](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s18))

| ID | Section | L | Requirement (verbatim) |
|---|---|:-:|---|
| V17.1.1 | V17.1 TURN Server | 2 | Verify that the Traversal Using Relays around NAT (TURN) service only allows access to IP addresses that are not reserved for special purposes (e.g., internal networks, broadcast, loopback). Note that this applies to both IPv4 and IPv6 addresses. |
| V17.1.2 | V17.1 TURN Server | 3 | Verify that the Traversal Using Relays around NAT (TURN) service is not susceptible to resource exhaustion when legitimate users attempt to open a large number of ports on the TURN server. |
| V17.2.1 | V17.2 Media | 2 | Verify that the key for the Datagram Transport Layer Security (DTLS) certificate is managed and protected based on the documented policy for management of cryptographic keys. |
| V17.2.2 | V17.2 Media | 2 | Verify that the media server is configured to use and support approved Datagram Transport Layer Security (DTLS) cipher suites and a secure protection profile for the DTLS Extension for establishing keys for the Secure Real-time Transport Protocol (DTLS-SRTP). |
| V17.2.3 | V17.2 Media | 2 | Verify that Secure Real-time Transport Protocol (SRTP) authentication is checked at the media server to prevent Real-time Transport Protocol (RTP) injection attacks from leading to either a Denial of Service condition or audio or video media insertion into media streams. |
| V17.2.4 | V17.2 Media | 2 | Verify that the media server is able to continue processing incoming media traffic when encountering malformed Secure Real-time Transport Protocol (SRTP) packets. |
| V17.2.5 | V17.2 Media | 3 | Verify that the media server is able to continue processing incoming media traffic during a flood of Secure Real-time Transport Protocol (SRTP) packets from legitimate users. |
| V17.2.6 | V17.2 Media | 3 | Verify that the media server is not susceptible to the "ClientHello" Race Condition vulnerability in Datagram Transport Layer Security (DTLS) by checking if the media server is publicly known to be vulnerable or by performing the race condition test. |
| V17.2.7 | V17.2 Media | 3 | Verify that any audio or video recording mechanisms associated with the media server are able to continue processing incoming media traffic during a flood of Secure Real-time Transport Protocol (SRTP) packets from legitimate users. |
| V17.2.8 | V17.2 Media | 3 | Verify that the Datagram Transport Layer Security (DTLS) certificate is checked against the Session Description Protocol (SDP) fingerprint attribute, terminating the media stream if the check fails, to ensure the authenticity of the media stream. |
| V17.3.1 | V17.3 Signaling | 2 | Verify that the signaling server is able to continue processing legitimate incoming signaling messages during a flood attack. This should be achieved by implementing rate limiting at the signaling level. |
| V17.3.2 | V17.3 Signaling | 2 | Verify that the signaling server is able to continue processing legitimate signaling messages when encountering malformed signaling message that could cause a denial of service condition. This could include implementing input validation, safely handling integer overflows, preventing buffer overflows, and employing other robust error-handling techniques. |


## 4. Appendix B: NIST CSF 2.0 — All 6 Functions, 22 Categories, and 106 Subcategories

Source: Appendix A (CSF Core) of NIST CSWP 29, the official publication; every Function definition, Category description and Subcategory statement below comes verbatim from it, subject only to the source card's two disclosed PDF text-layer normalizations (removal of next-category bullet artifacts and restoration of `incident-related` in RC.RP-06) ([Appendix A introduction](../sources/cat-sec-nist-csf-20-core-pdf.md#s1), [measurement](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)). The four crosswalk columns are the Informative References that NIST's CSF 2.0 Reference Tool export attaches to each Subcategory ([export](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s6)); the export is a tool-generated view of the Core, not the publication ([Read Me](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1)), and its 106 statements are identical in ID set to the PDF's: 101 are character-identical and five differ only typographically ([comparison](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)).

**How to read the crosswalk columns.** `SP 800-53` lists the elements the export labels *SP 800-53 Rev 5.2.0*, converted from its zero-padded form (`AC-01`, `CP-02(08)`) to the catalog's label form (`AC-1`, `CP-2(8)`) used in Appendix C; all 213 resolve to the OSCAL catalog, and one (RA-4) is withdrawn there ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8)). `ISO/IEC 27001` lists *ISO/IEC 27001:2022* elements as `A n.m` (Annex A control) or `Cl n.m` (Mandatory Clause), with the export's `None` placeholders and bare labels dropped ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)). `PCI DSS` lists requirement numbers as printed — the export's label carries no version; the OLIR catalog record for the PCI mapping names 4.0.1 ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10), [OLIR record](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)). `CIS v8.1` lists Safeguard numbers ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)). A dash means the export attaches no entry of that source to the Subcategory. **These are mappings as listed by NIST's tool; NIST correctness-tests only its own submissions and does not endorse non-NIST mappings** ([disclaimer](../sources/cat-sec-nist-csf-informative-references-page.md#s2)).

| Function | Categories | Subcategories | Span |
|---|---:|---:|---|
| **GOVERN (GV)** — The organization’s cybersecurity risk management strategy, expectations, and policy are established, communicated, and monitored | 6 | 31 | [s2](../sources/cat-sec-nist-csf-20-core-pdf.md#s2) |
| **IDENTIFY (ID)** — The organization’s current cybersecurity risks are understood | 3 | 21 | [s3](../sources/cat-sec-nist-csf-20-core-pdf.md#s3) |
| **PROTECT (PR)** — Safeguards to manage the organization’s cybersecurity risks are used | 5 | 22 | [s4](../sources/cat-sec-nist-csf-20-core-pdf.md#s4) |
| **DETECT (DE)** — Possible cybersecurity attacks and compromises are found and analyzed | 2 | 11 | [s5](../sources/cat-sec-nist-csf-20-core-pdf.md#s5) |
| **RESPOND (RS)** — Actions regarding a detected cybersecurity incident are taken | 4 | 13 | [s6](../sources/cat-sec-nist-csf-20-core-pdf.md#s6) |
| **RECOVER (RC)** — Assets and operations affected by a cybersecurity incident are restored | 2 | 8 | [s7](../sources/cat-sec-nist-csf-20-core-pdf.md#s7) |
| **Total** | **22** | **106** | |

Withdrawn CSF 1.1 elements: the PDF conveys relocation only through numbering gaps ([intro](../sources/cat-sec-nist-csf-20-core-pdf.md#s1)); the export prints 12 withdrawn Categories and 79 withdrawn Subcategories explicitly with their successors ([withdrawn rows](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s5)). They are not part of the 106 and are not catalogued here.

### 4.1 GOVERN (GV) — 6 Categories, 31 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s2))

> GOVERN (GV): The organization’s cybersecurity risk management strategy, expectations, and policy are established, communicated, and monitored

#### 4.1.1 Organizational Context (GV.OC) — 5 Subcategories

> Organizational Context (GV.OC): The circumstances — mission, stakeholder expectations, dependencies, and legal, regulatory, and contractual requirements — surrounding the organization’s cybersecurity risk management decisions are understood

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.OC-01 | The organizational mission is understood and informs cybersecurity risk management | PM-11 | Cl 4.1, Cl 6.1,, Cl 8.1, Cl 8.2, Cl 8.3 | 12.1.1 | — |
| GV.OC-02 | Internal and external stakeholders are understood, and their needs and expectations regarding cybersecurity risk management are understood and considered | PM-9, PM-18, PM-30, SR-3, SR-5, SR-6, SR-8 | Cl 4.1, Cl 4.2, Cl 4.4, Cl 6.1, Cl 8.1, Cl 8.2, Cl 8.3 | 12.1.4, 12.8.1, 12.8.5, 12.9.1, 12.9.2 | — |
| GV.OC-03 | Legal, regulatory, and contractual requirements regarding cybersecurity — including privacy and civil liberties obligations — are understood and managed | AC-1, AT-1, AU-1, CA-1, CM-1, CP-1, IA-1, IR-1, MA-1, MP-1, PE-1, PL-1, PM-1, PM-28, PS-1, PT-1, RA-1, SA-1, SC-1, SI-1, SR-1, PT | A 5.20, A 5.31, Cl 4.2(a), Cl 4.2(b) | 3.2.1, 9.4.6, 9.4.7, 12.8.1, 12.8.2, 12.8.4, 12.8.5, 12.9.1, 12.9.2 | — |
| GV.OC-04 | Critical objectives, capabilities, and services that external stakeholders depend on or expect from the organization are understood and communicated | CP-2(8), PM-8, PM-11, PM-30(1), RA-9 | A 5.20, A 5.31, Cl 4.2(a), Cl 4.2(b) | 12.5.1, 12.5.2, 12.10.1 | — |
| GV.OC-05 | Outcomes, capabilities, and services that the organization depends on are understood and communicated | PM-11, PM-30, RA-7, SA-9, SR-5 | A 5.3, A 5.8 | 1.2.3, 1.2.4, 12.5.1, 12.5.2, 12.8.1, 12.8.4, 12.9.1, 12.9.2 | — |

#### 4.1.2 Risk Management Strategy (GV.RM) — 7 Subcategories

> Risk Management Strategy (GV.RM): The organization’s priorities, constraints, risk tolerance and appetite statements, and assumptions are established, communicated, and used to support operational risk decisions

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.RM-01 | Risk management objectives are established and agreed to by organizational stakeholders | PM-9, RA-7, SR-2 | A 5.1, Cl 6.1.1, Cl 6.1.2 | 12.1.1, 12.1.2, 12.1.4 | — |
| GV.RM-02 | Risk appetite and risk tolerance statements are established, communicated, and maintained | PM-9 | A 5.1, Cl 6.1.2 | — | — |
| GV.RM-03 | Cybersecurity risk management activities and outcomes are included in enterprise risk management processes | PM-3, PM-9, PM-30, RA-7, SA-24, SR-2 | A 5.1, Cl 6.1.3 | 5.2.3.1, 5.3.2.1, 6.3.1, 6.3.3, 7.2.5.1, 8.6.3, 9.5.1.2.1, 10.4.2.1, 11.3.1.1, 11.6.1, 12.3.3, 12.3.4, 12.5.3, 12.8.3, 12.10.4.1 | — |
| GV.RM-04 | Strategic direction that describes appropriate risk response options is established and communicated | PM-9, PM-28, PM-30, SR-2 | A 5.1, Cl 6.1.3 | 12.10.1, 12.10.2, 12.10.6 | — |
| GV.RM-05 | Lines of communication across the organization are established for cybersecurity risks, including risks from suppliers and other third parties | PM-9, PM-30 | A 5.1, A 5.19, Cl 6.1.1, Cl 6.1.3 | 10.7.1, 10.7.2, 12.5.3, 12.8.2, 12.8.4, 12.8.5, 12.9.1, 12.9.2, 12.10.1 | — |
| GV.RM-06 | A standardized method for calculating, documenting, categorizing, and prioritizing cybersecurity risks is established and communicated | PM-9, PM-18, PM-28, PM-30, RA-3 | A 5.1, Cl 6.1.2 | 5.2.3.1, 5.3.2.1, 6.3.1, 6.3.3, 7.2.5.1, 8.6.3, 9.5.1.2.1, 10.4.2.1, 11.3.1.1, 11.6.1, 12.3.1, 12.3.2, 12.3.3, 12.3.4, 12.8.3, 12.10.4.1 | — |
| GV.RM-07 | Strategic opportunities (i.e., positive risks) are characterized and are included in organizational cybersecurity risk discussions | PM-9, PM-18, PM-28, PM-30, RA-3 | Cl 6.11 | — | — |

#### 4.1.3 Roles, Responsibilities, and Authorities (GV.RR) — 4 Subcategories

> Roles, Responsibilities, and Authorities (GV.RR): Cybersecurity roles, responsibilities, and authorities to foster accountability, performance assessment, and continuous improvement are established and communicated

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.RR-01 | Organizational leadership is responsible and accountable for cybersecurity risk and fosters a culture that is risk-aware, ethical, and continually improving | PM-2, PM-19, PM-23, PM-24, PM-29 | A 5.4, Cl 7.2 | 6.2.2, 12.1.3, 12.1.4, 12.6.1, 12.10.6 | 14.1 |
| GV.RR-02 | Roles, responsibilities, and authorities related to cybersecurity risk management are established, communicated, understood, and enforced | PM-2, PM-13, PM-19, PM-23, PM-24, PM-29 | A 5.2, A 5.3, Cl 7.2 | 1.1.2, 2.1.2, 3.1.2, 4.1.2, 5.1.2, 6.1.2, 7.1.2, 8.1.2, 9.1.2, 10.1.2, 11.1.2, 12.1.3 | 14.9 |
| GV.RR-03 | Adequate resources are allocated commensurate with the cybersecurity risk strategy, roles, responsibilities, and policies | PM-3 | A 6.6, Cl 7.1,7.2 | 12.1.4, 12.10.3 | — |
| GV.RR-04 | Cybersecurity is included in human resources practices | PM-13, PS-1, PS-7, PS-9 | A 6.1, A 6.2, A 6.3, A 6.4, A 6.5, A 6.6, A 6.7, A 6.8, Cl 7.3 | 7.2.2, 8.2.5, 9.3.1.1, 12.6.3, 12.7.1 | 6.1, 6.2 |

#### 4.1.4 Policy (GV.PO) — 2 Subcategories

> Policy (GV.PO): Organizational cybersecurity policy is established, communicated, and enforced

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.PO-01 | Policy for managing cybersecurity risks is established based on organizational context, cybersecurity strategy, and priorities and is communicated and enforced | AC-1, AT-1, AU-1, CA-1, CM-1, CP-1, IA-1, IR-1, MA-1, MP-1, PE-1, PL-1, PM-1, PS-1, PT-1, RA-1, SA-1, SC-1, SI-1, SR-1 | A 5.1, A 5.37, A 6.1, A 6.2, A 6.4, A 6.5, A 6.7, A 6.8, Cl 5.2 | 12.1.1, 12.1.2, 12.1.3, 12.1.4, 12.6.1 | — |
| GV.PO-02 | Policy for managing cybersecurity risks is reviewed, updated, communicated, and enforced to reflect changes in requirements, threats, technology, and organizational mission | AC-1, AT-1, AU-1, CA-1, CM-1, CP-1, IA-1, IR-1, MA-1, MP-1, PE-1, PL-1, PM-1, PS-1, PT-1, RA-1, SA-1, SC-1, SI-1, SR-1 | A 5.1, A 5.31, A 5.32, A 5.34, Cl 5.2 | 1.1.1, 2.1.1, 3.1.1, 4.1.1, 5.1.1, 6.1.1, 7.1.1, 8.1.1, 9.1.1, 10.1.1, 11.1.1, 12.1.2 | — |

#### 4.1.5 Oversight (GV.OV) — 3 Subcategories

> Oversight (GV.OV): Results of organization-wide cybersecurity risk management activities and performance are used to inform, improve, and adjust the risk management strategy

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.OV-01 | Cybersecurity risk management strategy outcomes are reviewed to inform and adjust strategy and direction | AC-1, AT-1, AU-1, CA-1, CM-1, CP-1, IA-1, IR-1, MA-1, MP-1, PE-1, PL-1, PM-1, PM-9, PM-18, PM-30, PM-31, PS-1, PT-1, RA-1, RA-7, SA-1, SC-1, SI-1, SR-1, SR-6 | A 5.1, A 5.5, A 5.6, A 5.19, A 5.24, Cl 9.1 | 10.7.1, 10.7.2, 12.3.1, 12.4.2, 12.4.2.1, 12.10.2, 12.10.6 | — |
| GV.OV-02 | The cybersecurity risk management strategy is reviewed and adjusted to ensure coverage of organizational requirements and risks | PM-9, PM-19, PM-30, PM-31, RA-7, SR-6 | A 5.1, A 5.19, A 5.27, A 5.35, A 5.36, Cl 9.1 | 10.7.1, 10.7.2, 11.4.4, 12.3.4, 12.4.2, 12.4.2.1, 12.5.2, 12.5.3, 12.8.4, 12.10.2, 12.10.6 | — |
| GV.OV-03 | Organizational cybersecurity risk management performance is evaluated and reviewed for adjustments needed | PM-4, PM-6, RA-7, SR-6 | A 5.1, A 5.19, A 5.20, A 8.30, A 8.32, A 8.34, Cl 9.1 | 7.2.5.1, 10.7.2, 11.3.1, 11.3.2, 11.4.4, 12.3.1, 12.3.4, 12.4.2 | — |

#### 4.1.6 Cybersecurity Supply Chain Risk Management (GV.SC) — 10 Subcategories

> Cybersecurity Supply Chain Risk Management (GV.SC): Cyber supply chain risk management processes are identified, established, managed, monitored, and improved by organizational stakeholders

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| GV.SC-01 | A cybersecurity supply chain risk management program, strategy, objectives, policies, and processes are established and agreed to by organizational stakeholders | PM-30, SR-2, SR-3 | A 5.1, A 5.19, A 5.20, A 5.21, A 5.22, Cl 8.1 | 1.2.3, 1.2.4, 6.3.1, 6.3.2, 6.4.3, 11.6.1, 12.1.4, 12.8.1, 12.8.3, 12.8.4, 12.8.5, 12.9.1, 12.9.2 | 15.2 |
| GV.SC-02 | Cybersecurity roles and responsibilities for suppliers, customers, and partners are established, communicated, and coordinated internally and externally | SR-2, SR-3, SR-5 | A 5.2, A 5.4, Cl 5.3 | 12.1.4, 12.8.3, 12.8.4, 12.10.1 | 15.4 |
| GV.SC-03 | Cybersecurity supply chain risk management is integrated into cybersecurity and enterprise risk management, risk assessment, and improvement processes | AC-1, AT-1, AU-1, CA-1, CM-1, CP-1, IA-1, IR-1, MA-1, MP-1, PE-1, PL-1, PM-1, PM-9, PM-18, PM-30, PM-31, PS-1, PT-1, RA-1, RA-3, RA-7, SA-1, SC-1, SI-1, SR-1, SR-2, SR-3 | A 5.1, A 5.19, A 5.20, A 5.21, Cl 8.1 | 6.2.3, 6.3.1, 6.3.2, 6.4.3, 11.6.1, 12.3.4, 12.8.3 | — |
| GV.SC-04 | Suppliers are known and prioritized by criticality | RA-9, SA-9, SR-6 | A 5.19, A 5.22, Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 1.2.4, 6.3.2, 12.5.2, 12.8.1, 12.8.2, 12.8.3, 12.8.4, 12.8.5 | 15.1, 15.3 |
| GV.SC-05 | Requirements to address cybersecurity risks in supply chains are established, prioritized, and integrated into contracts and other types of agreements with suppliers and other relevant third parties | SA-4, SA-9, SR-3, SR-5, SR-6, SR-10 | A 5.19, A 5.20, A 5.31, Cl 4.2(a) | 12.8.1, 12.8.2, 12.8.3, 12.8.5, 12.9.1, 12.9.2 | 15.4 |
| GV.SC-06 | Planning and due diligence are performed to reduce risks before entering into formal supplier or other third-party relationships | SA-4, SA-9, SR-5, SR-6 | A 5.19, A 5.20, A 5.31, Cl 4.2(a) | 1.2.3, 1.2.4, 12.5.2, 12.8.1, 12.8.2, 12.8.3, 12.8.5 | 15.5 |
| GV.SC-07 | The risks posed by a supplier, their products and services, and other third parties are understood, recorded, prioritized, assessed, responded to, and monitored over the course of the relationship | RA-9, SA-4, SA-9, SR-3, SR-6 | A 5.19, A 5.20, A 5.22, A 5.31, Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 1.2.4, 6.3.1, 6.3.2, 6.4.3, 11.6.1, 12.5.2, 12.8.1, 12.8.2, 12.8.3, 12.8.4, 12.8.5, 12.9.1, 12.9.2 | 15.6 |
| GV.SC-08 | Relevant suppliers and other third parties are included in incident planning, response, and recovery activities | CP-1, IR-1, SA-4, SA-9, SR-2, SR-3, SR-8 | A 5.26 | 1.2.3, 1.2.4, 12.8.1, 12.8.2, 12.8.5, 12.9.1, 12.10.1, 12.10.2, 12.10.5, 12.10.6 | 15.4 |
| GV.SC-09 | Supply chain security practices are integrated into cybersecurity and enterprise risk management programs, and their performance is monitored throughout the technology product and service life cycle | PM-9, PM-19, PM-28, PM-30, PM-31, RA-3, RA-7, SA-4, SA-9, SR-2, SR-3, SR-5, SR-6 | A 5.19, A 5.20, A 5.21, A 5.22, Cl 6.1.1, Cl 6.1.2 | 6.2.3, 6.3.1, 6.3.2, 6.3.3, 6.4.3, 9.5.1.1, 9.5.1.2, 9.5.1.2.1, 11.6.1, 12.3.4, 12.8.1, 12.8.4, 12.8.5 | 15.6 |
| GV.SC-10 | Cybersecurity supply chain risk management plans include provisions for activities that occur after the conclusion of a partnership or service agreement | PM-31, RA-3, RA-5, RA-7, SA-4, SA-9, SR-2, SR-3, SR-5, SR-6 | A 5.19, A 5.20, A 5.21, A 5.22, Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 1.2.3, 1.2.4, 3.2.1, 6.4.3, 8.2.5, 9.3.1.1, 9.4.6, 9.4.7, 12.3.4, 12.5.2, 12.8.2, 12.8.3, 12.8.5, 12.10.1 | 15.7 |

### 4.2 IDENTIFY (ID) — 3 Categories, 21 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s3))

> IDENTIFY (ID): The organization’s current cybersecurity risks are understood

#### 4.2.1 Asset Management (ID.AM) — 7 Subcategories

> Asset Management (ID.AM): Assets (e.g., data, hardware, software, systems, facilities, services, people) that enable the organization to achieve business purposes are identified and managed consistent with their relative importance to organizational objectives and the organization’s risk strategy

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| ID.AM-01 | Inventories of hardware managed by the organization are maintained | CM-8, PM-5 | A 5.9 | 1.2.3, 9.5.1.1, 9.5.1.2, 12.5.1 | 1.1 |
| ID.AM-02 | Inventories of software, services, and systems managed by the organization are maintained | AC-20, CM-8, PM-5, SA-5, SA-9 | A 5.9 | 6.3.2, 6.4.3, 12.5.1, 12.8.1 | 2.1 |
| ID.AM-03 | Representations of the organization’s authorized network communication and internal and external network data flows are maintained | AC-4, CA-3, CA-9, PL-2, PL-8, PM-7 | A 5.14, A 8.20, A 8.21, A 8.22 | 1.2.3, 1.2.4, 12.5.2 | 3.8 |
| ID.AM-04 | Inventories of services provided by suppliers are maintained | AC-20, SA-9, SR-2 | A 5.22 | 12.8.1, 12.8.3, 12.8.4, 12.8.5 | 15.1 |
| ID.AM-05 | Assets are prioritized based on classification, criticality, resources, and impact on the mission | RA-2, RA-3, RA-9 | A 5.9, A 5.12, A 5.13 | 6.3.1, 9.5.1.2.1, 10.4.2.1, 11.6.1, 12.3.1 | 3.7 |
| ID.AM-07 | Inventories of data and corresponding metadata for designated data types are maintained | CM-12, CM-13, SI-12 | A 5.9 | 3.2.1, 3.4.1, 3.4.2, 12.5.2, 12.10.7 | 3.2 |
| ID.AM-08 | Systems, hardware, software, services, and data are managed throughout their life cycles | CM-9, CM-13, MA-2, MA-6, PL-2, PM-22, PM-23, SA-3, SA-4, SA-8, SA-22, SI-12, SI-18, SR-5, SR-12 | A 5.8, A 5.9, A 5.11, A 5.12, A 5.13, A 5.19, A 5.22, A 7.10, A 7.13, A 7.14 | 6.2.1, 6.2.2, 6.2.3, 6.2.3.1, 6.2.4, 6.3.1, 6.3.3, 11.6.1, 12.3.4 | 1.1, 3.5 |

#### 4.2.2 Risk Assessment (ID.RA) — 10 Subcategories

> Risk Assessment (ID.RA): The cybersecurity risk to the organization, assets, and individuals is understood by the organization

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| ID.RA-01 | Vulnerabilities in assets are identified, validated, and recorded | CA-2, CA-7, CA-8, RA-3, RA-5, SA-11(2), SA-15(7), SA-15(8), SI-4, SI-5 | A 8.8 | 6.3.1, 6.3.2, 11.3.1, 11.3.2, 11.4.4 | 7.1 |
| ID.RA-02 | Cyber threat intelligence is received from information sharing forums and sources | PM-15, PM-16, SI-5 | A 5.7, A 5.22, A 8.16 | — | — |
| ID.RA-03 | Internal and external threats to the organization are identified and recorded | PM-12, PM-16, RA-3, SI-5 | A 5.7, A 5.22, A 8.16, Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 12.3.1 | — |
| ID.RA-04 | Potential impacts and likelihoods of threats exploiting vulnerabilities are identified and recorded | PM-9, PM-11, RA-2, RA-3, RA-8, RA-9 | Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 12.3.1 | — |
| ID.RA-05 | Threats, vulnerabilities, likelihoods, and impacts are used to understand inherent risk and inform risk response prioritization | PM-16, RA-2, RA-3, RA-7 | A 5.7, Cl 6.1.1, Cl 6.1.2, Cl 6.1.3 | 6.3.1, 6.3.3, 11.3.1.1, 12.3.1 | — |
| ID.RA-06 | Risk responses are chosen, prioritized, planned, tracked, and communicated | PM-9, PM-18, PM-30, RA-7 | A 5.7, Cl 6.13 | 6.3.3, 11.3.1, 11.3.2, 12.10.1 | — |
| ID.RA-07 | Changes and exceptions are managed, assessed for risk impact, recorded, and tracked | CA-7, CM-3, CM-4 | A 8.32, Cl 6.1.3 | 8.6.3, 9.5.1.2.1, 10.4.2.1, 12.3.1, 12.3.2 | — |
| ID.RA-08 | Processes for receiving, analyzing, and responding to vulnerability disclosures are established | RA-5 | Cl 6.1.2 | — | 7.2 |
| ID.RA-09 | The authenticity and integrity of hardware and software are assessed prior to acquisition and use | SA-4, SA-5, SA-10, SA-11, SA-15, SA-17, SI-7, SR-5, SR-6, SR-10, SR-11 | A 5.19, A 5.20, A 5.22 | 6.4.3, 9.5.1.1 | — |
| ID.RA-10 | Critical suppliers are assessed prior to acquisition | SR-6 | A 5.19, A 5.20, A 5.22 | 12.8.1, 12.8.2, 12.8.3 | — |

#### 4.2.3 Improvement (ID.IM) — 4 Subcategories

> Improvement (ID.IM): Improvements to organizational cybersecurity risk management processes, procedures and activities are identified across all CSF Functions

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| ID.IM-01 | Improvements are identified from evaluations | AC-1, AT-1, AU-1, CA-1, CA-2, CA-5, CA-7, CA-8, CM-1, CP-1, CP-2, IA-1, IR-1, IR-4, IR-8, MA-1, MP-1, PE-1, PL-1, PL-2, PM-1, PS-1, PT-1, RA-1, RA-3, RA-5, RA-7, SA-1, SA-8, SA-11, SA-17(6), SC-1, SI-1, SI-2, SI-4, SR-1, SR-5 | A 5.35, Cl 9.2, Cl 10.1, Cl 10.2 | 12.3.1, 12.3.4, 12.4.2, 12.4.2.1 | — |
| ID.IM-02 | Improvements are identified from security tests and exercises, including those done in coordination with suppliers and relevant third parties | AC-1, AT-1, AU-1, CA-1, CA-2, CA-5, CA-7, CA-8, CM-1, CP-1, CP-2, CP-4, IA-1, IR-1, IR-3, IR-4, IR-8, MA-1, MP-1, PE-1, PL-1, PL-2, PM-1, PM-4, PM-31, PS-1, PT-1, RA-1, RA-3, RA-5, RA-7, SA-1, SA-8, SA-11, SC-1, SI-1, SI-2, SI-4, SR-1, SR-5 | A 5.19, A 5.35, Cl 9.2, Cl 9.3, Cl 10.1, Cl 10.2 | 11.4.4, 12.8.4, 12.10.2, 12.10.6 | 17.7 |
| ID.IM-03 | Improvements are identified from execution of operational processes, procedures, and activities | AC-1, AT-1, AU-1, CA-1, CA-2, CA-5, CA-7, CA-8, CM-1, CP-1, CP-2, IA-1, IR-1, IR-4, IR-8, MA-1, MP-1, PE-1, PL-1, PL-2, PM-1, PM-4, PM-31, PS-1, PT-1, RA-1, RA-3, RA-5, RA-7, SA-1, SA-4, SA-8, SA-11, SC-1, SI-1, SI-2, SI-4, SR-1, SR-5 | A 5.27, Cl 9.1 | 6.3.3, 10.7.1, 10.7.2, 11.3.1, 11.3.2 | — |
| ID.IM-04 | Incident response plans and other cybersecurity plans that affect operations are established, communicated, maintained, and improved | CP-2, IR-8, PL-2, SR-2 | A 5.24, A 5.26, A 5.27, Cl 9.1 | 12.10.1, 12.10.2, 12.10.3, 12.10.6 | — |

### 4.3 PROTECT (PR) — 5 Categories, 22 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s4))

> PROTECT (PR): Safeguards to manage the organization’s cybersecurity risks are used

#### 4.3.1 Identity Management, Authentication, and Access Control (PR.AA) — 6 Subcategories

> Identity Management, Authentication, and Access Control (PR.AA): Access to physical and logical assets is limited to authorized users, services, and hardware and managed commensurate with the assessed risk of unauthorized access

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| PR.AA-01 | Identities and credentials for authorized users, services, and hardware are managed by the organization | AC-1, AC-2, AC-14, IA-1, IA-2, IA-3, IA-4, IA-5, IA-6, IA-7, IA-8, IA-9, IA-10, IA-11 | A 5.15, A 5.16, A 5.18, A 8.2, A 8.5 | 3.6.1, 3.6.1.1, 3.6.1.2, 3.6.1.3, 3.6.1.4, 8.2.1, 8.6.2, 8.6.3, 9.5.1.1, 12.5.1 | 5.1, 5.6, 6.7 |
| PR.AA-02 | Identities are proofed and bound to credentials based on the context of interactions | IA-12 | A 8.2, A 8.3, A 8.5 | 8.2.1, 8.2.2, 8.3.5, 12.7.1 | — |
| PR.AA-03 | Users, services, and hardware are authenticated | AC-7, AC-12, IA-2, IA-3, IA-5, IA-7, IA-8, IA-9, IA-10, IA-11 | A 5.15, A 5.16, A 5.17, A 5.18, A 8.5 | 2.2.2, 2.3.1, 3.5.1.3, 8.2.8, 8.3.1, 8.3.6, 8.3.7, 8.3.8, 8.3.9, 8.3.10, 8.3.10.1, 9.2.4 | — |
| PR.AA-04 | Identity assertions are protected, conveyed, and verified | IA-13 | A 5.16 | 3.6.1, 3.6.1.1, 3.6.1.2, 3.6.1.3, 3.6.1.4, 4.2.1, 12.3.3 | — |
| PR.AA-05 | Access permissions, entitlements, and authorizations are defined in a policy, managed, enforced, and reviewed, and incorporate the principles of least privilege and separation of duties | AC-1, AC-2, AC-3, AC-5, AC-6, AC-10, AC-16, AC-17, AC-18, AC-19, AC-24, IA-13 | A 5.1, A 5.3, A 5.14, A 5.15, A 5.16, A 5.17, A 5.18, A 8.2, A 8.3, A 8.4, A 8.5, A 8.18 | 7.1.1, 7.2.1, 7.2.2, 7.2.4, 7.2.5.1, 8.1.1, 8.2.6, 12.1.3 | 3.3, 5.1, 6.8 |
| PR.AA-06 | Physical access to assets is managed, monitored, and enforced commensurate with risk | PE-2, PE-3, PE-4, PE-5, PE-6, PE-8, PE-18, PE-19, PE-20 | A 7.1, A 7.2, A 7.3, A 7.4, A 7.12 | 9.2.3, 9.2.4, 9.3.1.1, 9.5.1.2 | — |

#### 4.3.2 Awareness and Training (PR.AT) — 2 Subcategories

> Awareness and Training (PR.AT): The organization’s personnel are provided with cybersecurity awareness and training so that they can perform their cybersecurity-related tasks

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| PR.AT-01 | Personnel are provided with awareness and training so that they possess the knowledge and skills to perform general tasks with cybersecurity risks in mind | AT-2, AT-3 | A 6.3, Cl 7.3 | 12.6.1, 12.6.3 | 14.1 |
| PR.AT-02 | Individuals in specialized roles are provided with awareness and training so that they possess the knowledge and skills to perform relevant tasks with cybersecurity risks in mind | AT-3 | A 5.2, A 6.3, Cl 7.3 | 6.2.2, 12.10.4, 12.10.4.1 | 14.9 |

#### 4.3.3 Data Security (PR.DS) — 4 Subcategories

> Data Security (PR.DS): Data are managed consistent with the organization’s risk strategy to protect the confidentiality, integrity, and availability of information

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| PR.DS-01 | The confidentiality, integrity, and availability of data-at-rest are protected | CA-3, CP-9, MP-8, SC-4, SC-7, SC-12, SC-13, SC-28, SC-32, SC-39, SC-43, SI-3, SI-4, SI-7 | A 5.1, A 5.3, A 5.10, A 5.12, A 5.13, A 5.14, A 5.15, A 5.33, A 6.1, A 6.2, A 6.5, A 7.7, A 7.9, A 7.10, A 8.2, A 8.3, A 8.4, A 8.7, A 8.8, A 8.10, A 8.11, A 8.12, A 8.13, A 8.17, A 8.19, A 8.22, A 8.26, A 8.33, Cl 4.2(b), Cl 5.2 | 3.3.1, 3.5.1, 3.5.1.3, 3.6.1, 3.6.1.1, 3.6.1.2, 3.6.1.3, 3.6.1.4, 9.4.6, 9.4.7 | 3.11 |
| PR.DS-02 | The confidentiality, integrity, and availability of data-in-transit are protected | AU-16, CA-3, SC-4, SC-7, SC-8, SC-11, SC-12, SC-13, SC-16, SC-40, SC-43, SI-3, SI-4, SI-7 | A 5.3, A 5.10, A 5.13, A 5.14, A 5.15, A 6.1, A 6.2, A 6.5, A 8.2, A 8.3, A 8.4, A 8.17, A 8.20, A 8.22, A 8.24, A 8.26, Cl 4.2(b), Cl 5.2 | 2.3.1, 4.2.1, 12.3.3 | 3.10 |
| PR.DS-10 | The confidentiality, integrity, and availability of data-in-use are protected | AC-2, AC-3, AC-4, AU-9, AU-13, CA-3, CP-9, SA-8, SC-4, SC-7, SC-11, SC-13, SC-24, SC-32, SC-39, SC-40, SC-43, SI-3, SI-4, SI-7, SI-10, SI-16 | A 5.3, A 5.10, A 5.13, A 5.14, A 5.15, A 5.23, A 6.1, A 6.2, A 6.5, A 8.2, A 8.3, A 8.4, A 8.17, A 8.22, A 8.26, Cl 4.2(b), Cl 5.2 | 3.2.1, 3.4.1, 7.2.2, 8.2.8 | — |
| PR.DS-11 | Backups of data are created, protected, maintained, and tested | CP-6, CP-9 | A 8.13 | 9.3.1.1, 9.4.1.1, 9.4.1.2, 9.4.7, 12.10.1 | 11.2, 11.3, 11.5 |

#### 4.3.4 Platform Security (PR.PS) — 6 Subcategories

> Platform Security (PR.PS): The hardware, software (e.g., firmware, operating systems, applications), and services of physical and virtual platforms are managed consistent with the organization’s risk strategy to protect their confidentiality, integrity, and availability

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| PR.PS-01 | Configuration management practices are established and applied | CM-1, CM-2, CM-3, CM-4, CM-5, CM-6, CM-7, CM-8, CM-9, CM-10, CM-11 | A 8.8, A 8.9, Cl 9.3 | 2.2.1, 2.2.2 | 4.1, 4.2 |
| PR.PS-02 | Software is maintained, replaced, and removed commensurate with risk | CM-11, MA-3(6), SA-10(1), SI-2, SI-7 | A 5.9, A 8.7 | 6.3.1, 6.3.2, 6.3.3, 12.3.4 | 2.2, 2.3 |
| PR.PS-03 | Hardware is maintained, replaced, and removed commensurate with risk | CM-7(9), SA-10(3), SC-3(1), SC-39(1), SC-49, SC-51 | A 5.9, A 8.1 | 9.4.7, 9.5.1.1, 12.3.4 | 1.2 |
| PR.PS-04 | Log records are generated and made available for continuous monitoring | AU-2, AU-3, AU-6, AU-7, AU-11, AU-12, SA-15(13) | A 8.15, A 8.17 | 10.2.1, 10.3.1, 10.3.2, 10.3.3, 10.3.4, 10.4.2.1, 10.6.1, 10.6.3 | 8.2 |
| PR.PS-05 | Installation and execution of unauthorized software are prevented | CM-7(2), CM-7(4), CM-7(5), SC-34 | A 8.19 | 2.2.1, 5.3.2, 6.4.3 | 2.5 |
| PR.PS-06 | Secure software development practices are integrated, and their performance is monitored throughout the software development life cycle | SA-3, SA-8, SA-10, SA-11, SA-15, SA-15(13), SA-17, SA-24 | A 8.25, A 8.26, A 8.28, A 8.29, A 8.31 | 6.2.2, 6.2.3, 6.3.2, 11.4.4 | 16.1 |

#### 4.3.5 Technology Infrastructure Resilience (PR.IR) — 4 Subcategories

> Technology Infrastructure Resilience (PR.IR): Security architectures are managed with the organization’s risk strategy to protect asset confidentiality, integrity, and availability, and organizational resilience

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| PR.IR-01 | Networks and environments are protected from unauthorized logical access and usage | AC-3, AC-4, SC-4, SC-5, SC-7 | A 8.20, A 8.21, A 8.22, A 8.23 | 1.2.3, 1.2.4, 5.2.1, 5.2.2, 5.2.3, 5.2.3.1, 10.2.1, 11.2.1 | 3.12, 12.2 |
| PR.IR-02 | The organization’s technology assets are protected from environmental threats | CP-2, PE-9, PE-10, PE-11, PE-12, PE-13, PE-14, PE-15, PE-18, PE-23 | A 7.5, A 7.6, A 7.7, A 7.8, A 7.11, A 7.12, A 7.13, A 7.14 | 9.1.1, 9.1.2, 12.10.1 | — |
| PR.IR-03 | Mechanisms are implemented to achieve resilience requirements in normal and adverse situations | SA-8, SA-24, SC-6, SC-24, SC-36, SC-39, SI-13, IR, CP | A 5.29, A 8.14, A 8.17, A 8.27, Cl 4.2(b), Cl 6.1.1 | 12.10.1, 12.10.2, 12.10.6 | — |
| PR.IR-04 | Adequate resource capacity to ensure availability is maintained | CP-6, CP-7, CP-8, PM-3, PM-9 | A 8.6 | — | — |

### 4.4 DETECT (DE) — 2 Categories, 11 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s5))

> DETECT (DE): Possible cybersecurity attacks and compromises are found and analyzed

#### 4.4.1 Continuous Monitoring (DE.CM) — 5 Subcategories

> Continuous Monitoring (DE.CM): Assets are monitored to find anomalies, indicators of compromise, and other potentially adverse events

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| DE.CM-01 | Networks and network services are monitored to find potentially adverse events | AC-2, AU-12, CA-7, CM-3, SC-5, SC-7, SI-4 | A 8.15, A 8.16 | 1.2.4, 10.2.1, 10.4.1, 11.2.1 | 13.1 |
| DE.CM-02 | The physical environment is monitored to find potentially adverse events | CA-7, PE-3, PE-6, PE-20 | A 7.4 | 9.3.1.1, 9.4.1.2, 9.5.1.2 | — |
| DE.CM-03 | Personnel activity and technology usage are monitored to find potentially adverse events | AC-2, AU-12, AU-13, CA-7, CM-10, CM-11 | A 7.4, A 8.16, Cl 9.1 | 8.2.2, 10.2.1, 10.4.1, 10.6.1 | 10.7 |
| DE.CM-06 | External service provider activities and services are monitored to find potentially adverse events | CA-7, PS-7, SA-4, SA-9, SI-4 | A 5.22, A 8.16 | 7.2.4, 10.2.1, 12.8.4 | 15.2, 15.6 |
| DE.CM-09 | Computing hardware and software, runtime environments, and their data are monitored to find potentially adverse events | AC-4, AC-9, AU-12, CA-7, CM-3, CM-6, CM-10, CM-11, SC-34, SC-35, SI-4, SI-7 | A 8.6, A 8.16 | 5.2.1, 5.2.2, 5.3.2, 6.4.3, 10.3.4, 11.3.1, 11.3.2 | 10.1 |

#### 4.4.2 Adverse Event Analysis (DE.AE) — 6 Subcategories

> Adverse Event Analysis (DE.AE): Anomalies, indicators of compromise, and other potentially adverse events are analyzed to characterize the events and detect cybersecurity incidents

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| DE.AE-02 | Potentially adverse events are analyzed to better understand associated activities | AU-6, CA-7, IR-4, SI-4 | A 5.24, A 5.25 | 6.3.1, 10.2.1, 10.3.3, 10.3.4, 10.4.1, 10.4.2.1 | 8.11 |
| DE.AE-03 | Information is correlated from multiple sources | AU-6, CA-7, IR-4, IR-5, IR-8, PM-16, SI-4 | A 8.15, A 8.16 | 1.2.4, 10.2.1, 10.3.3, 10.4.1, 12.5.1 | — |
| DE.AE-04 | The estimated impact and scope of adverse events are understood | PM-9, PM-11, PM-18, PM-28, PM-30 | A 5.25 | 1.2.3, 1.2.4, 10.2.1, 10.4.1, 12.5.1 | — |
| DE.AE-06 | Information on adverse events is provided to authorized staff and tools | IR-4, PM-15, PM-16, RA-4, RA-10 | A 5.26 | 10.3.1, 10.3.3, 12.10.1, 12.10.3 | — |
| DE.AE-07 | Cyber threat intelligence and other contextual information are integrated into the analysis | PM-16, RA-3, RA-10 | A 5.7 | 6.3.1, 6.4.3, 12.3.4, 12.5.1 | — |
| DE.AE-08 | Incidents are declared when adverse events meet the defined incident criteria | IR-4, IR-8 | A 5.25, A 5.26 | 12.10.1, 12.10.2, 12.10.4 | — |

### 4.5 RESPOND (RS) — 4 Categories, 13 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s6))

> RESPOND (RS): Actions regarding a detected cybersecurity incident are taken

#### 4.5.1 Incident Management (RS.MA) — 5 Subcategories

> Incident Management (RS.MA): Responses to detected cybersecurity incidents are managed

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RS.MA-01 | The incident response plan is executed in coordination with relevant third parties once an incident is declared | IR-6, IR-7, IR-8, SR-3, SR-8 | A 5.26, A 5.27, A 5.28 | 12.8.2, 12.10.1, 12.10.2, 12.10.3 | 17.4 |
| RS.MA-02 | Incident reports are triaged and validated | IR-4, IR-5, IR-6 | A 5.24, A 5.26, A 5.27, A 5.28, A 6.8 | 10.2.1, 10.4.1, 12.10.1, 12.10.4 | — |
| RS.MA-03 | Incidents are categorized and prioritized | IR-4, IR-5, IR-6 | A 5.25 | 10.4.1, 12.10.1, 12.10.2, 12.10.6 | — |
| RS.MA-04 | Incidents are escalated or elevated as needed | IR-4, IR-5, IR-6, IR-7 | A 5.26 | 12.10.1, 12.10.2, 12.10.3 | — |
| RS.MA-05 | The criteria for initiating incident recovery are applied | IR-4, IR-8 | A 5.25 | 12.10.1, 12.10.2, 12.10.6 | 17.9 |

#### 4.5.2 Incident Analysis (RS.AN) — 4 Subcategories

> Incident Analysis (RS.AN): Investigations are conducted to ensure effective response and support forensics and recovery activities

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RS.AN-03 | Analysis is performed to establish what has taken place during an incident and the root cause of the incident | AU-7, IR-4, SI-2(7) | A 5.25, A 5.27 | 6.3.1, 10.2.1, 10.2.2, 10.4.1 | 17.8 |
| RS.AN-06 | Actions performed during an investigation are recorded, and the records’ integrity and provenance are preserved | AU-7, IR-4, IR-6 | A 5.28 | 10.3.1, 10.3.2, 10.3.3, 10.3.4, 10.5.1, 10.6.1 | — |
| RS.AN-07 | Incident data and metadata are collected, and their integrity and provenance are preserved | AU-7, IR-4, IR-6 | A 5.28 | 10.2.1, 10.2.2, 10.3.2, 10.3.3, 10.6.1 | — |
| RS.AN-08 | An incident’s magnitude is estimated and validated | IR-4, IR-8, RA-3, RA-7 | A 5.25 | 1.2.3, 1.2.4, 10.4.1, 12.5.1 | — |

#### 4.5.3 Incident Response Reporting and Communication (RS.CO) — 2 Subcategories

> Incident Response Reporting and Communication (RS.CO): Response activities are coordinated with internal and external stakeholders as required by laws, regulations, or policies

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RS.CO-02 | Internal and external stakeholders are notified of incidents | IR-4, IR-6, IR-7, SR-3, SR-8 | A 5.26, Cl 7.4 | 12.8.2, 12.8.5, 12.10.1, 12.10.3 | 17.2 |
| RS.CO-03 | Information is shared with designated internal and external stakeholders | IR-4, IR-6, IR-7, SR-3, SR-8 | A 5.26, Cl 7.4 | 12.8.2, 12.8.4, 12.10.1, 12.10.6 | 17.2 |

#### 4.5.4 Incident Mitigation (RS.MI) — 2 Subcategories

> Incident Mitigation (RS.MI): Activities are performed to prevent expansion of an event and mitigate its effects

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RS.MI-01 | Incidents are contained | IR-4 | A 5.26 | 5.2.1, 5.2.2, 5.3.2, 12.10.1 | — |
| RS.MI-02 | Incidents are eradicated | IR-4 | A 5.26 | 2.2.1, 5.2.2, 6.2.3, 6.3.3, 12.10.1 | — |

### 4.6 RECOVER (RC) — 2 Categories, 8 Subcategories ([source span](../sources/cat-sec-nist-csf-20-core-pdf.md#s7))

> RECOVER (RC): Assets and operations affected by a cybersecurity incident are restored

#### 4.6.1 Incident Recovery Plan Execution (RC.RP) — 6 Subcategories

> Incident Recovery Plan Execution (RC.RP): Restoration activities are performed to ensure operational availability of systems and services affected by cybersecurity incidents

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RC.RP-01 | The recovery portion of the incident response plan is executed once initiated from the incident response process | CP-10, IR-4, IR-8 | A 5.26, A 5.29 | 12.10.1, 12.10.2, 12.10.3 | — |
| RC.RP-02 | Recovery actions are selected, scoped, prioritized, and performed | CP-10, IR-4, IR-8 | A 5.26, A 5.30 | 1.2.3, 1.2.4, 12.10.1, 12.10.2, 12.10.6 | — |
| RC.RP-03 | The integrity of backups and other restoration assets is verified before using them for restoration | CP-2, CP-4, CP-9 | A 8.13 | 5.3.2, 9.4.1.1, 9.4.1.2, 12.10.1 | 11.5 |
| RC.RP-04 | Critical mission functions and cybersecurity risk management are considered to establish post-incident operational norms | IR-1, IR-8, PM-8, PM-9, PM-11 | Cl 8.1 | 1.2.3, 1.2.4, 10.2.1, 12.5.1, 12.10.1 | — |
| RC.RP-05 | The integrity of restored assets is verified, systems and services are restored, and normal operating status is confirmed | CP-10 | A 5.26 | 6.2.3, 10.4.1, 11.4.4 | — |
| RC.RP-06 | The end of incident recovery is declared based on criteria, and incident-related documentation is completed | IR-4, IR-8 | A 5.27, A 8.13 | 10.5.1, 12.10.2, 12.10.6 | — |

#### 4.6.2 Incident Recovery Communication (RC.CO) — 2 Subcategories

> Incident Recovery Communication (RC.CO): Restoration activities are coordinated with internal and external parties

| ID | Statement (verbatim) | SP 800-53 Rev 5.2.0 | ISO/IEC 27001:2022 | PCI DSS | CIS v8.1 |
|---|---|---|---|---|---|
| RC.CO-03 | Recovery activities and progress in restoring operational capabilities are communicated to designated internal and external stakeholders | IR-4, IR-6, SR-8 | A 5.28, Cl 7.4 | 12.8.2, 12.8.4, 12.10.1, 12.10.3 | — |
| RC.CO-04 | Public updates on incident recovery are shared using approved methods and messaging | CP-2, IR-4 | Cl 7.4 | 12.10.1, 12.10.3 | 17.2, 17.6 |


## 5. Appendix C: NIST SP 800-53 Rev. 5 — All 20 Control Families & Complete Base Control Index

Source: NIST's official OSCAL catalog, whose `metadata.version` is 5.2.0 (modified 2026-10-22) — an electronic revision newer than the September 2020 print document ([metadata](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1), [revision history](../sources/cat-sec-nist-sp800-53r5-oscal.md#s2)). Every base control in every family is listed with its catalog label, title, withdrawal status and implementation level; each family's list is anchored verbatim in the source card. Control statements are templates with `[Assignment: …]` and `[Selection: …]` parameters that the adopting organization fills in — see, for example, the AC-6 statement ([AC-6](../sources/cat-sec-nist-sp800-53r5-oscal.md#s25)) and the PS-4, AU-12, CM-3 and CP-9 statements quoted in the earlier controls card ([statements](../sources/compliance-soc-nist-sp800-53r5-controls.md#s1)).

**Census (computed from the fetched catalog).** 324 base controls in 20 families, numbered contiguously within each family; 872 control enhancements; **24 base controls and 158 enhancements are withdrawn** (182 items), leaving 1014 active items ([census](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)). Active base-control implementation levels are 212 organization-only, 56 system-only and 32 both organization and system; the table and every control row preserve all three classes. Withdrawal is encoded as `status = withdrawn` with `incorporated-into` or `moved-to` links to the successor ([AC-13 fragment](../sources/cat-sec-nist-sp800-53r5-oscal.md#s24)); the 2020 print PDF carries the same 182 `[Withdrawn` markers and the same 24 withdrawn base controls with matching successors ([census](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)). The `CSF 2.0` column lists only CSF 2.0 Subcategories whose *SP 800-53 Rev 5.2.0* informative references directly name that base control, per the export ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8)); the 193-of-324 count likewise includes direct base-control references only and excludes the export's 17 enhancement-level and 3 family-level references. The other 131 base controls have no direct base-control reference.

| Family | Base controls | Withdrawn | Enhancements | Withdrawn enh. | Active base: org-only / system-only / both | Referenced by CSF 2.0 | Span |
|---|---:|---:|---:|---:|---:|---:|---|
| AC | 25 | 2 | 122 | 14 | 14 / 8 / 1 | 17 | [s3](../sources/cat-sec-nist-sp800-53r5-oscal.md#s3) |
| AT | 6 | 1 | 11 | 1 | 5 / 0 / 0 | 3 | [s4](../sources/cat-sec-nist-sp800-53r5-oscal.md#s4) |
| AU | 16 | 1 | 53 | 12 | 6 / 8 / 1 | 10 | [s5](../sources/cat-sec-nist-sp800-53r5-oscal.md#s5) |
| CA | 9 | 1 | 23 | 6 | 8 / 0 / 0 | 7 | [s6](../sources/cat-sec-nist-sp800-53r5-oscal.md#s6) |
| CM | 14 | 0 | 52 | 10 | 11 / 0 / 3 | 13 | [s7](../sources/cat-sec-nist-sp800-53r5-oscal.md#s7) |
| CP | 13 | 1 | 43 | 6 | 10 / 1 / 1 | 8 | [s8](../sources/cat-sec-nist-sp800-53r5-oscal.md#s8) |
| IA | 13 | 0 | 61 | 15 | 4 / 4 / 5 | 13 | [s9](../sources/cat-sec-nist-sp800-53r5-oscal.md#s9) |
| IR | 10 | 1 | 32 | 1 | 9 / 0 / 0 | 7 | [s10](../sources/cat-sec-nist-sp800-53r5-oscal.md#s10) |
| MA | 7 | 0 | 23 | 2 | 7 / 0 / 0 | 3 | [s11](../sources/cat-sec-nist-sp800-53r5-oscal.md#s11) |
| MP | 8 | 0 | 22 | 10 | 8 / 0 / 0 | 2 | [s12](../sources/cat-sec-nist-sp800-53r5-oscal.md#s12) |
| PE | 23 | 1 | 36 | 7 | 22 / 0 / 0 | 18 | [s13](../sources/cat-sec-nist-sp800-53r5-oscal.md#s13) |
| PL | 11 | 3 | 6 | 3 | 8 / 0 / 0 | 3 | [s14](../sources/cat-sec-nist-sp800-53r5-oscal.md#s14) |
| PM | 32 | 0 | 5 | 0 | 32 / 0 / 0 | 23 | [s15](../sources/cat-sec-nist-sp800-53r5-oscal.md#s15) |
| PS | 9 | 0 | 9 | 1 | 9 / 0 / 0 | 3 | [s16](../sources/cat-sec-nist-sp800-53r5-oscal.md#s16) |
| PT | 8 | 0 | 13 | 0 | 8 / 0 / 0 | 1 | [s17](../sources/cat-sec-nist-sp800-53r5-oscal.md#s17) |
| RA | 10 | 1 | 16 | 3 | 8 / 0 / 1 | 9 | [s18](../sources/cat-sec-nist-sp800-53r5-oscal.md#s18) |
| SA | 24 | 7 | 123 | 32 | 17 / 0 / 0 | 12 | [s19](../sources/cat-sec-nist-sp800-53r5-oscal.md#s19) |
| SC | 51 | 4 | 111 | 19 | 8 / 29 / 10 | 21 | [s20](../sources/cat-sec-nist-sp800-53r5-oscal.md#s20) |
| SI | 23 | 1 | 96 | 16 | 7 / 6 / 9 | 11 | [s21](../sources/cat-sec-nist-sp800-53r5-oscal.md#s21) |
| SR | 12 | 0 | 15 | 0 | 11 / 0 / 1 | 9 | [s22](../sources/cat-sec-nist-sp800-53r5-oscal.md#s22) |
| **Total** | **324** | **24** | **872** | **158** | **212 / 56 / 32** | **193** | |

Family titles are the OSCAL group `class = family` identifiers; NIST's family names are given in the section headings below as the catalog's group id and the commonly used family name.

### 5.1 AC — Access Control (25 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s3))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| AC-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03, PR.AA-01, PR.AA-05 |
| AC-2 | Account Management | active | organization | — | 13 (1) | DE.CM-01, DE.CM-03, PR.AA-01, PR.AA-05, PR.DS-10 |
| AC-3 | Access Enforcement | active | system | — | 15 (2) | PR.AA-05, PR.DS-10, PR.IR-01 |
| AC-4 | Information Flow Enforcement | active | system | — | 32 (2) | DE.CM-09, ID.AM-03, PR.DS-10, PR.IR-01 |
| AC-5 | Separation of Duties | active | organization | — | 0 | PR.AA-05 |
| AC-6 | Least Privilege | active | organization | — | 10 | PR.AA-05 |
| AC-7 | Unsuccessful Logon Attempts | active | system | — | 4 (1) | PR.AA-03 |
| AC-8 | System Use Notification | active | organization, system | — | 0 | — |
| AC-9 | Previous Logon Notification | active | system | — | 4 | DE.CM-09 |
| AC-10 | Concurrent Session Control | active | system | — | 0 | PR.AA-05 |
| AC-11 | Device Lock | active | system | — | 1 | — |
| AC-12 | Session Termination | active | system | — | 3 | PR.AA-03 |
| AC-13 | Supervision and Review — Access Control | **withdrawn** | — | AC-2 (incorporated-into); AU-6 (incorporated-into) | 0 | — |
| AC-14 | Permitted Actions Without Identification or Authentication | active | organization | — | 1 (1) | PR.AA-01 |
| AC-15 | Automated Marking | **withdrawn** | — | MP-3 (incorporated-into) | 0 | — |
| AC-16 | Security and Privacy Attributes | active | organization | — | 10 | PR.AA-05 |
| AC-17 | Remote Access | active | organization | — | 10 (3) | PR.AA-05 |
| AC-18 | Wireless Access | active | organization | — | 5 (1) | PR.AA-05 |
| AC-19 | Access Control for Mobile Devices | active | organization | — | 5 (3) | PR.AA-05 |
| AC-20 | Use of External Systems | active | organization | — | 5 | ID.AM-02, ID.AM-04 |
| AC-21 | Information Sharing | active | organization | — | 2 | — |
| AC-22 | Publicly Accessible Content | active | organization | — | 0 | — |
| AC-23 | Data Mining Protection | active | organization | — | 0 | — |
| AC-24 | Access Control Decisions | active | organization | — | 2 | PR.AA-05 |
| AC-25 | Reference Monitor | active | system | — | 0 | — |

### 5.2 AT — Awareness and Training (6 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s4))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| AT-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| AT-2 | Literacy Training and Awareness | active | organization | — | 6 | PR.AT-01 |
| AT-3 | Role-based Training | active | organization | — | 5 (1) | PR.AT-01, PR.AT-02 |
| AT-4 | Training Records | active | organization | — | 0 | — |
| AT-5 | Contacts with Security Groups and Associations | **withdrawn** | — | PM-15 (incorporated-into) | 0 | — |
| AT-6 | Training Feedback | active | organization | — | 0 | — |

### 5.3 AU — Audit and Accountability (16 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s5))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| AU-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| AU-2 | Event Logging | active | organization | — | 4 (4) | PR.PS-04 |
| AU-3 | Content of Audit Records | active | system | — | 3 (1) | PR.PS-04 |
| AU-4 | Audit Log Storage Capacity | active | organization, system | — | 1 | — |
| AU-5 | Response to Audit Logging Process Failures | active | system | — | 5 | — |
| AU-6 | Audit Record Review, Analysis, and Reporting | active | organization | — | 10 (2) | DE.AE-02, DE.AE-03, PR.PS-04 |
| AU-7 | Audit Record Reduction and Report Generation | active | system | — | 2 (1) | PR.PS-04, RS.AN-03, RS.AN-06, RS.AN-07 |
| AU-8 | Time Stamps | active | system | — | 2 (2) | — |
| AU-9 | Protection of Audit Information | active | system | — | 7 | PR.DS-10 |
| AU-10 | Non-repudiation | active | system | — | 5 (1) | — |
| AU-11 | Audit Record Retention | active | organization | — | 1 | PR.PS-04 |
| AU-12 | Audit Record Generation | active | system | — | 4 | DE.CM-01, DE.CM-03, DE.CM-09, PR.PS-04 |
| AU-13 | Monitoring for Information Disclosure | active | organization | — | 3 | DE.CM-03, PR.DS-10 |
| AU-14 | Session Audit | active | system | — | 3 (1) | — |
| AU-15 | Alternate Audit Logging Capability | **withdrawn** | — | AU-5.5 (moved-to) | 0 | — |
| AU-16 | Cross-organizational Audit Logging | active | organization | — | 3 | PR.DS-02 |

### 5.4 CA — Assessment, Authorization and Monitoring (9 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s6))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| CA-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| CA-2 | Control Assessments | active | organization | — | 3 | ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01 |
| CA-3 | Information Exchange | active | organization | — | 7 (5) | ID.AM-03, PR.DS-01, PR.DS-02, PR.DS-10 |
| CA-4 | Security Certification | **withdrawn** | — | CA-2 (incorporated-into) | 0 | — |
| CA-5 | Plan of Action and Milestones | active | organization | — | 1 | ID.IM-01, ID.IM-02, ID.IM-03 |
| CA-6 | Authorization | active | organization | — | 2 | — |
| CA-7 | Continuous Monitoring | active | organization | — | 6 (1) | DE.AE-02, DE.AE-03, DE.CM-01, DE.CM-02, DE.CM-03, DE.CM-06, DE.CM-09, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01, ID.RA-07 |
| CA-8 | Penetration Testing | active | organization | — | 3 | ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01 |
| CA-9 | Internal System Connections | active | organization | — | 1 | ID.AM-03 |

### 5.5 CM — Configuration Management (14 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s7))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| CM-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03, PR.PS-01 |
| CM-2 | Baseline Configuration | active | organization | — | 7 (3) | PR.PS-01 |
| CM-3 | Configuration Change Control | active | organization | — | 8 | DE.CM-01, DE.CM-09, ID.RA-07, PR.PS-01 |
| CM-4 | Impact Analyses | active | organization | — | 2 | ID.RA-07, PR.PS-01 |
| CM-5 | Access Restrictions for Change | active | organization | — | 7 (3) | PR.PS-01 |
| CM-6 | Configuration Settings | active | organization, system | — | 4 (2) | DE.CM-09, PR.PS-01 |
| CM-7 | Least Functionality | active | organization, system | — | 9 | PR.PS-01 |
| CM-8 | System Component Inventory | active | organization | — | 9 (1) | ID.AM-01, ID.AM-02, PR.PS-01 |
| CM-9 | Configuration Management Plan | active | organization | — | 1 | ID.AM-08, PR.PS-01 |
| CM-10 | Software Usage Restrictions | active | organization | — | 1 | DE.CM-03, DE.CM-09, PR.PS-01 |
| CM-11 | User-installed Software | active | organization | — | 3 (1) | DE.CM-03, DE.CM-09, PR.PS-01, PR.PS-02 |
| CM-12 | Information Location | active | organization | — | 1 | ID.AM-07 |
| CM-13 | Data Action Mapping | active | organization | — | 0 | ID.AM-07, ID.AM-08 |
| CM-14 | Signed Components | active | organization, system | — | 0 | — |

### 5.6 CP — Contingency Planning (13 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s8))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| CP-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, GV.SC-08, ID.IM-01, ID.IM-02, ID.IM-03 |
| CP-2 | Contingency Plan | active | organization | — | 8 (1) | ID.IM-01, ID.IM-02, ID.IM-03, ID.IM-04, PR.IR-02, RC.CO-04, RC.RP-03 |
| CP-3 | Contingency Training | active | organization | — | 2 | — |
| CP-4 | Contingency Plan Testing | active | organization | — | 5 | ID.IM-02, RC.RP-03 |
| CP-5 | Contingency Plan Update | **withdrawn** | — | CP-2 (incorporated-into) | 0 | — |
| CP-6 | Alternate Storage Site | active | organization | — | 3 | PR.DS-11, PR.IR-04 |
| CP-7 | Alternate Processing Site | active | organization | — | 6 (1) | PR.IR-04 |
| CP-8 | Telecommunications Services | active | organization | — | 5 | PR.IR-04 |
| CP-9 | System Backup | active | organization | — | 8 (1) | PR.DS-01, PR.DS-10, PR.DS-11, RC.RP-03 |
| CP-10 | System Recovery and Reconstitution | active | organization | — | 6 (3) | RC.RP-01, RC.RP-02, RC.RP-05 |
| CP-11 | Alternate Communications Protocols | active | organization | — | 0 | — |
| CP-12 | Safe Mode | active | system | — | 0 | — |
| CP-13 | Alternative Security Mechanisms | active | organization, system | — | 0 | — |

### 5.7 IA — Identification and Authentication (13 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s9))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| IA-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03, PR.AA-01 |
| IA-2 | Identification and Authentication (Organizational Users) | active | organization, system | — | 13 (5) | PR.AA-01, PR.AA-03 |
| IA-3 | Device Identification and Authentication | active | system | — | 4 (1) | PR.AA-01, PR.AA-03 |
| IA-4 | Identifier Management | active | organization | — | 9 (3) | PR.AA-01 |
| IA-5 | Authenticator Management | active | organization, system | — | 18 (3) | PR.AA-01, PR.AA-03 |
| IA-6 | Authentication Feedback | active | system | — | 0 | PR.AA-01 |
| IA-7 | Cryptographic Module Authentication | active | system | — | 0 | PR.AA-01, PR.AA-03 |
| IA-8 | Identification and Authentication (Non-organizational Users) | active | system | — | 6 (1) | PR.AA-01, PR.AA-03 |
| IA-9 | Service Identification and Authentication | active | organization, system | — | 2 (2) | PR.AA-01, PR.AA-03 |
| IA-10 | Adaptive Authentication | active | organization | — | 0 | PR.AA-01, PR.AA-03 |
| IA-11 | Re-authentication | active | organization, system | — | 0 | PR.AA-01, PR.AA-03 |
| IA-12 | Identity Proofing | active | organization | — | 6 | PR.AA-02 |
| IA-13 | Identity Providers and Authorization Servers | active | organization, system | — | 3 | PR.AA-04, PR.AA-05 |

### 5.8 IR — Incident Response (10 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s10))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| IR-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, GV.SC-08, ID.IM-01, ID.IM-02, ID.IM-03, RC.RP-04 |
| IR-2 | Incident Response Training | active | organization | — | 3 | — |
| IR-3 | Incident Response Testing | active | organization | — | 3 | ID.IM-02 |
| IR-4 | Incident Handling | active | organization | — | 15 | DE.AE-02, DE.AE-03, DE.AE-06, DE.AE-08, ID.IM-01, ID.IM-02, ID.IM-03, RC.CO-03, RC.CO-04, RC.RP-01, RC.RP-02, RC.RP-06, RS.AN-03, RS.AN-06, RS.AN-07, RS.AN-08, RS.CO-02, RS.CO-03, RS.MA-02, RS.MA-03, RS.MA-04, RS.MA-05, RS.MI-01, RS.MI-02 |
| IR-5 | Incident Monitoring | active | organization | — | 1 | DE.AE-03, RS.MA-02, RS.MA-03, RS.MA-04 |
| IR-6 | Incident Reporting | active | organization | — | 3 | RC.CO-03, RS.AN-06, RS.AN-07, RS.CO-02, RS.CO-03, RS.MA-01, RS.MA-02, RS.MA-03, RS.MA-04 |
| IR-7 | Incident Response Assistance | active | organization | — | 2 | RS.CO-02, RS.CO-03, RS.MA-01, RS.MA-04 |
| IR-8 | Incident Response Plan | active | organization | — | 1 | DE.AE-03, DE.AE-08, ID.IM-01, ID.IM-02, ID.IM-03, ID.IM-04, RC.RP-01, RC.RP-02, RC.RP-04, RC.RP-06, RS.AN-08, RS.MA-01, RS.MA-05 |
| IR-9 | Information Spillage Response | active | organization | — | 4 (1) | — |
| IR-10 | Integrated Information Security Analysis Team | **withdrawn** | — | IR-4.11 (moved-to) | 0 | — |

### 5.9 MA — Maintenance (7 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s11))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| MA-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| MA-2 | Controlled Maintenance | active | organization | — | 2 (1) | ID.AM-08 |
| MA-3 | Maintenance Tools | active | organization | — | 6 | — |
| MA-4 | Nonlocal Maintenance | active | organization | — | 7 (1) | — |
| MA-5 | Maintenance Personnel | active | organization | — | 5 | — |
| MA-6 | Timely Maintenance | active | organization | — | 3 | ID.AM-08 |
| MA-7 | Field Maintenance | active | organization | — | 0 | — |

### 5.10 MP — Media Protection (8 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s12))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| MP-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| MP-2 | Media Access | active | organization | — | 2 (2) | — |
| MP-3 | Media Marking | active | organization | — | 0 | — |
| MP-4 | Media Storage | active | organization | — | 2 (1) | — |
| MP-5 | Media Transport | active | organization | — | 4 (3) | — |
| MP-6 | Media Sanitization | active | organization | — | 8 (3) | — |
| MP-7 | Media Use | active | organization | — | 2 (1) | — |
| MP-8 | Media Downgrading | active | organization | — | 4 | PR.DS-01 |

### 5.11 PE — Physical and Environmental Protection (23 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s13))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| PE-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| PE-2 | Physical Access Authorizations | active | organization | — | 3 | PR.AA-06 |
| PE-3 | Physical Access Control | active | organization | — | 8 (1) | DE.CM-02, PR.AA-06 |
| PE-4 | Access Control for Transmission | active | organization | — | 0 | PR.AA-06 |
| PE-5 | Access Control for Output Devices | active | organization | — | 3 (2) | PR.AA-06 |
| PE-6 | Monitoring Physical Access | active | organization | — | 4 | DE.CM-02, PR.AA-06 |
| PE-7 | Visitor Control | **withdrawn** | — | PE-2 (incorporated-into); PE-3 (incorporated-into) | 0 | — |
| PE-8 | Visitor Access Records | active | organization | — | 3 (1) | PR.AA-06 |
| PE-9 | Power Equipment and Cabling | active | organization | — | 2 | PR.IR-02 |
| PE-10 | Emergency Shutoff | active | organization | — | 1 (1) | PR.IR-02 |
| PE-11 | Emergency Power | active | organization | — | 2 | PR.IR-02 |
| PE-12 | Emergency Lighting | active | organization | — | 1 | PR.IR-02 |
| PE-13 | Fire Protection | active | organization | — | 4 (1) | PR.IR-02 |
| PE-14 | Environmental Controls | active | organization | — | 2 | PR.IR-02 |
| PE-15 | Water Damage Protection | active | organization | — | 1 | PR.IR-02 |
| PE-16 | Delivery and Removal | active | organization | — | 0 | — |
| PE-17 | Alternate Work Site | active | organization | — | 0 | — |
| PE-18 | Location of System Components | active | organization | — | 1 (1) | PR.AA-06, PR.IR-02 |
| PE-19 | Information Leakage | active | organization | — | 1 | PR.AA-06 |
| PE-20 | Asset Monitoring and Tracking | active | organization | — | 0 | DE.CM-02, PR.AA-06 |
| PE-21 | Electromagnetic Pulse Protection | active | organization | — | 0 | — |
| PE-22 | Component Marking | active | organization | — | 0 | — |
| PE-23 | Facility Location | active | organization | — | 0 | PR.IR-02 |

### 5.12 PL — Planning (11 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s14))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| PL-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| PL-2 | System Security and Privacy Plans | active | organization | — | 3 (3) | ID.AM-03, ID.AM-08, ID.IM-01, ID.IM-02, ID.IM-03, ID.IM-04 |
| PL-3 | System Security Plan Update | **withdrawn** | — | PL-2 (incorporated-into) | 0 | — |
| PL-4 | Rules of Behavior | active | organization | — | 1 | — |
| PL-5 | Privacy Impact Assessment | **withdrawn** | — | RA-8 (incorporated-into) | 0 | — |
| PL-6 | Security-related Activity Planning | **withdrawn** | — | PL-2 (incorporated-into) | 0 | — |
| PL-7 | Concept of Operations | active | organization | — | 0 | — |
| PL-8 | Security and Privacy Architectures | active | organization | — | 2 | ID.AM-03 |
| PL-9 | Central Management | active | organization | — | 0 | — |
| PL-10 | Baseline Selection | active | organization | — | 0 | — |
| PL-11 | Baseline Tailoring | active | organization | — | 0 | — |

### 5.13 PM — Program Management (32 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s15))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| PM-1 | Information Security Program Plan | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| PM-2 | Information Security Program Leadership Role | active | organization | — | 0 | GV.RR-01, GV.RR-02 |
| PM-3 | Information Security and Privacy Resources | active | organization | — | 0 | GV.RM-03, GV.RR-03, PR.IR-04 |
| PM-4 | Plan of Action and Milestones Process | active | organization | — | 0 | GV.OV-03, ID.IM-02, ID.IM-03 |
| PM-5 | System Inventory | active | organization | — | 1 | ID.AM-01, ID.AM-02 |
| PM-6 | Measures of Performance | active | organization | — | 0 | GV.OV-03 |
| PM-7 | Enterprise Architecture | active | organization | — | 1 | ID.AM-03 |
| PM-8 | Critical Infrastructure Plan | active | organization | — | 0 | GV.OC-04, RC.RP-04 |
| PM-9 | Risk Management Strategy | active | organization | — | 0 | DE.AE-04, GV.OC-02, GV.OV-01, GV.OV-02, GV.RM-01, GV.RM-02, GV.RM-03, GV.RM-04, GV.RM-05, GV.RM-06, GV.RM-07, GV.SC-03, GV.SC-09, ID.RA-04, ID.RA-06, PR.IR-04, RC.RP-04 |
| PM-10 | Authorization Process | active | organization | — | 0 | — |
| PM-11 | Mission and Business Process Definition | active | organization | — | 0 | DE.AE-04, GV.OC-01, GV.OC-04, GV.OC-05, ID.RA-04, RC.RP-04 |
| PM-12 | Insider Threat Program | active | organization | — | 0 | ID.RA-03 |
| PM-13 | Security and Privacy Workforce | active | organization | — | 0 | GV.RR-02, GV.RR-04 |
| PM-14 | Testing, Training, and Monitoring | active | organization | — | 0 | — |
| PM-15 | Security and Privacy Groups and Associations | active | organization | — | 0 | DE.AE-06, ID.RA-02 |
| PM-16 | Threat Awareness Program | active | organization | — | 1 | DE.AE-03, DE.AE-06, DE.AE-07, ID.RA-02, ID.RA-03, ID.RA-05 |
| PM-17 | Protecting Controlled Unclassified Information on External Systems | active | organization | — | 0 | — |
| PM-18 | Privacy Program Plan | active | organization | — | 0 | DE.AE-04, GV.OC-02, GV.OV-01, GV.RM-06, GV.RM-07, GV.SC-03, ID.RA-06 |
| PM-19 | Privacy Program Leadership Role | active | organization | — | 0 | GV.OV-02, GV.RR-01, GV.RR-02, GV.SC-09 |
| PM-20 | Dissemination of Privacy Program Information | active | organization | — | 1 | — |
| PM-21 | Accounting of Disclosures | active | organization | — | 0 | — |
| PM-22 | Personally Identifiable Information Quality Management | active | organization | — | 0 | ID.AM-08 |
| PM-23 | Data Governance Body | active | organization | — | 0 | GV.RR-01, GV.RR-02, ID.AM-08 |
| PM-24 | Data Integrity Board | active | organization | — | 0 | GV.RR-01, GV.RR-02 |
| PM-25 | Minimization of Personally Identifiable Information Used in Testing, Training, and Research | active | organization | — | 0 | — |
| PM-26 | Complaint Management | active | organization | — | 0 | — |
| PM-27 | Privacy Reporting | active | organization | — | 0 | — |
| PM-28 | Risk Framing | active | organization | — | 0 | DE.AE-04, GV.OC-03, GV.RM-04, GV.RM-06, GV.RM-07, GV.SC-09 |
| PM-29 | Risk Management Program Leadership Roles | active | organization | — | 0 | GV.RR-01, GV.RR-02 |
| PM-30 | Supply Chain Risk Management Strategy | active | organization | — | 1 | DE.AE-04, GV.OC-02, GV.OC-05, GV.OV-01, GV.OV-02, GV.RM-03, GV.RM-04, GV.RM-05, GV.RM-06, GV.RM-07, GV.SC-01, GV.SC-03, GV.SC-09, ID.RA-06 |
| PM-31 | Continuous Monitoring Strategy | active | organization | — | 0 | GV.OV-01, GV.OV-02, GV.SC-03, GV.SC-09, GV.SC-10, ID.IM-02, ID.IM-03 |
| PM-32 | Purposing | active | organization | — | 0 | — |

### 5.14 PS — Personnel Security (9 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s16))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| PS-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.RR-04, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| PS-2 | Position Risk Designation | active | organization | — | 0 | — |
| PS-3 | Personnel Screening | active | organization | — | 4 | — |
| PS-4 | Personnel Termination | active | organization | — | 2 | — |
| PS-5 | Personnel Transfer | active | organization | — | 0 | — |
| PS-6 | Access Agreements | active | organization | — | 3 (1) | — |
| PS-7 | External Personnel Security | active | organization | — | 0 | DE.CM-06, GV.RR-04 |
| PS-8 | Personnel Sanctions | active | organization | — | 0 | — |
| PS-9 | Position Descriptions | active | organization | — | 0 | GV.RR-04 |

### 5.15 PT — PII Processing (8 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s17))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| PT-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| PT-2 | Authority to Process Personally Identifiable Information | active | organization | — | 2 | — |
| PT-3 | Personally Identifiable Information Processing Purposes | active | organization | — | 2 | — |
| PT-4 | Consent | active | organization | — | 3 | — |
| PT-5 | Privacy Notice | active | organization | — | 2 | — |
| PT-6 | System of Records Notice | active | organization | — | 2 | — |
| PT-7 | Specific Categories of Personally Identifiable Information | active | organization | — | 2 | — |
| PT-8 | Computer Matching Requirements | active | organization | — | 0 | — |

### 5.16 RA — Risk Assessment (10 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s18))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| RA-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| RA-2 | Security Categorization | active | organization | — | 1 | ID.AM-05, ID.RA-04, ID.RA-05 |
| RA-3 | Risk Assessment | active | organization | — | 4 | DE.AE-07, GV.RM-06, GV.RM-07, GV.SC-03, GV.SC-09, GV.SC-10, ID.AM-05, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01, ID.RA-03, ID.RA-04, ID.RA-05, RS.AN-08 |
| RA-4 | Risk Assessment Update | **withdrawn** | — | RA-3 (incorporated-into) | 0 | DE.AE-06 |
| RA-5 | Vulnerability Monitoring and Scanning | active | organization | — | 11 (3) | GV.SC-10, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01, ID.RA-08 |
| RA-6 | Technical Surveillance Countermeasures Survey | active | organization | — | 0 | — |
| RA-7 | Risk Response | active | organization | — | 0 | GV.OC-05, GV.OV-01, GV.OV-02, GV.OV-03, GV.RM-01, GV.RM-03, GV.SC-03, GV.SC-09, GV.SC-10, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-05, ID.RA-06, RS.AN-08 |
| RA-8 | Privacy Impact Assessments | active | organization | — | 0 | ID.RA-04 |
| RA-9 | Criticality Analysis | active | organization | — | 0 | GV.OC-04, GV.SC-04, GV.SC-07, ID.AM-05, ID.RA-04 |
| RA-10 | Threat Hunting | active | organization, system | — | 0 | DE.AE-06, DE.AE-07 |

### 5.17 SA — System and Services Acquisition (24 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s19))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| SA-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| SA-2 | Allocation of Resources | active | organization | — | 0 | — |
| SA-3 | System Development Life Cycle | active | organization | — | 3 | ID.AM-08, PR.PS-06 |
| SA-4 | Acquisition Process | active | organization | — | 12 (1) | DE.CM-06, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-09, GV.SC-10, ID.AM-08, ID.IM-03, ID.RA-09 |
| SA-5 | System Documentation | active | organization | — | 5 (5) | ID.AM-02, ID.RA-09 |
| SA-6 | Software Usage Restrictions | **withdrawn** | — | CM-10 (incorporated-into); SI-7 (incorporated-into) | 0 | — |
| SA-7 | User-installed Software | **withdrawn** | — | CM-11 (incorporated-into); SI-7 (incorporated-into) | 0 | — |
| SA-8 | Security and Privacy Engineering Principles | active | organization | — | 33 | ID.AM-08, ID.IM-01, ID.IM-02, ID.IM-03, PR.DS-10, PR.IR-03, PR.PS-06 |
| SA-9 | External System Services | active | organization | — | 8 | DE.CM-06, GV.OC-05, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-09, GV.SC-10, ID.AM-02, ID.AM-04 |
| SA-10 | Developer Configuration Management | active | organization | — | 7 | ID.RA-09, PR.PS-06 |
| SA-11 | Developer Testing and Evaluation | active | organization | — | 9 | ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-09, PR.PS-06 |
| SA-12 | Supply Chain Protection | **withdrawn** | — | SR (incorporated-into) | 15 (15) | — |
| SA-13 | Trustworthiness | **withdrawn** | — | SA-8 (incorporated-into) | 0 | — |
| SA-14 | Criticality Analysis | **withdrawn** | — | RA-9 (incorporated-into) | 1 (1) | — |
| SA-15 | Development Process, Standards, and Tools | active | organization | — | 13 (2) | ID.RA-09, PR.PS-06 |
| SA-16 | Developer-provided Training | active | organization | — | 0 | — |
| SA-17 | Developer Security and Privacy Architecture and Design | active | organization | — | 9 | ID.RA-09, PR.PS-06 |
| SA-18 | Tamper Resistance and Detection | **withdrawn** | — | SR-9 (moved-to) | 2 (2) | — |
| SA-19 | Component Authenticity | **withdrawn** | — | SR-11 (moved-to) | 4 (4) | — |
| SA-20 | Customized Development of Critical Components | active | organization | — | 0 | — |
| SA-21 | Developer Screening | active | organization | — | 1 (1) | — |
| SA-22 | Unsupported System Components | active | organization | — | 1 (1) | ID.AM-08 |
| SA-23 | Specialization | active | organization | — | 0 | — |
| SA-24 | Design For Cyber Resiliency | active | organization | — | 0 | GV.RM-03, PR.IR-03, PR.PS-06 |

### 5.18 SC — System and Communications Protection (51 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s20))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| SC-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| SC-2 | Separation of System and User Functionality | active | system | — | 2 | — |
| SC-3 | Security Function Isolation | active | system | — | 5 | — |
| SC-4 | Information in Shared System Resources | active | system | — | 2 (1) | PR.DS-01, PR.DS-02, PR.DS-10, PR.IR-01 |
| SC-5 | Denial-of-service Protection | active | system | — | 3 | DE.CM-01, PR.IR-01 |
| SC-6 | Resource Availability | active | system | — | 0 | PR.IR-03 |
| SC-7 | Boundary Protection | active | system | — | 29 (3) | DE.CM-01, PR.DS-01, PR.DS-02, PR.DS-10, PR.IR-01 |
| SC-8 | Transmission Confidentiality and Integrity | active | system | — | 5 | PR.DS-02 |
| SC-9 | Transmission Confidentiality | **withdrawn** | — | SC-8 (incorporated-into) | 0 | — |
| SC-10 | Network Disconnect | active | system | — | 0 | — |
| SC-11 | Trusted Path | active | system | — | 1 | PR.DS-02, PR.DS-10 |
| SC-12 | Cryptographic Key Establishment and Management | active | organization, system | — | 6 (2) | PR.DS-01, PR.DS-02 |
| SC-13 | Cryptographic Protection | active | system | — | 4 (4) | PR.DS-01, PR.DS-02, PR.DS-10 |
| SC-14 | Public Access Protections | **withdrawn** | — | AC-2 (incorporated-into); AC-3 (incorporated-into); AC-5 (incorporated-into); AC-6 (incorporated-into); SI-3 (incorporated-into); SI-4 (incorporated-into); SI-5 (incorporated-into); SI-7 (incorporated-into); SI-10 (incorporated-into) | 0 | — |
| SC-15 | Collaborative Computing Devices and Applications | active | system | — | 4 (1) | — |
| SC-16 | Transmission of Security and Privacy Attributes | active | system | — | 3 | PR.DS-02 |
| SC-17 | Public Key Infrastructure Certificates | active | organization, system | — | 0 | — |
| SC-18 | Mobile Code | active | organization | — | 5 | — |
| SC-19 | Voice Over Internet Protocol | **withdrawn** | — | — (no successor link) | 0 | — |
| SC-20 | Secure Name/Address Resolution Service (Authoritative Source) | active | system | — | 2 (1) | — |
| SC-21 | Secure Name/Address Resolution Service (Recursive or Caching Resolver) | active | system | — | 1 (1) | — |
| SC-22 | Architecture and Provisioning for Name/Address Resolution Service | active | system | — | 0 | — |
| SC-23 | Session Authenticity | active | system | — | 5 (2) | — |
| SC-24 | Fail in Known State | active | system | — | 0 | PR.DS-10, PR.IR-03 |
| SC-25 | Thin Nodes | active | system | — | 0 | — |
| SC-26 | Decoys | active | system | — | 1 (1) | — |
| SC-27 | Platform-independent Applications | active | system | — | 0 | — |
| SC-28 | Protection of Information at Rest | active | system | — | 3 | PR.DS-01 |
| SC-29 | Heterogeneity | active | organization | — | 1 | — |
| SC-30 | Concealment and Misdirection | active | organization | — | 5 (1) | — |
| SC-31 | Covert Channel Analysis | active | organization | — | 3 | — |
| SC-32 | System Partitioning | active | organization, system | — | 1 | PR.DS-01, PR.DS-10 |
| SC-33 | Transmission Preparation Integrity | **withdrawn** | — | SC-8 (incorporated-into) | 0 | — |
| SC-34 | Non-modifiable Executable Programs | active | system | — | 3 (1) | DE.CM-09, PR.PS-05 |
| SC-35 | External Malicious Code Identification | active | system | — | 0 | DE.CM-09 |
| SC-36 | Distributed Processing and Storage | active | organization | — | 2 | PR.IR-03 |
| SC-37 | Out-of-band Channels | active | organization | — | 1 | — |
| SC-38 | Operations Security | active | organization | — | 0 | — |
| SC-39 | Process Isolation | active | system | — | 2 | PR.DS-01, PR.DS-10, PR.IR-03 |
| SC-40 | Wireless Link Protection | active | system | — | 4 | PR.DS-02, PR.DS-10 |
| SC-41 | Port and I/O Device Access | active | organization, system | — | 0 | — |
| SC-42 | Sensor Capability and Data | active | system | — | 5 (1) | — |
| SC-43 | Usage Restrictions | active | organization, system | — | 0 | PR.DS-01, PR.DS-02, PR.DS-10 |
| SC-44 | Detonation Chambers | active | system | — | 0 | — |
| SC-45 | System Time Synchronization | active | system | — | 2 | — |
| SC-46 | Cross Domain Policy Enforcement | active | system | — | 0 | — |
| SC-47 | Alternate Communications Paths | active | organization, system | — | 0 | — |
| SC-48 | Sensor Relocation | active | organization, system | — | 1 | — |
| SC-49 | Hardware-enforced Separation and Policy Enforcement | active | organization, system | — | 0 | PR.PS-03 |
| SC-50 | Software-enforced Separation and Policy Enforcement | active | organization, system | — | 0 | — |
| SC-51 | Hardware-based Protection | active | organization, system | — | 0 | PR.PS-03 |

### 5.19 SI — System and Information Integrity (23 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s21))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| SI-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| SI-2 | Flaw Remediation | active | organization | — | 7 (1) | ID.IM-01, ID.IM-02, ID.IM-03, PR.PS-02 |
| SI-3 | Malicious Code Protection | active | organization, system | — | 10 (6) | PR.DS-01, PR.DS-02, PR.DS-10 |
| SI-4 | System Monitoring | active | organization, system | — | 25 (2) | DE.AE-02, DE.AE-03, DE.CM-01, DE.CM-06, DE.CM-09, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-01, PR.DS-01, PR.DS-02, PR.DS-10 |
| SI-5 | Security Alerts, Advisories, and Directives | active | organization | — | 1 | ID.RA-01, ID.RA-02, ID.RA-03 |
| SI-6 | Security and Privacy Function Verification | active | system | — | 3 (1) | — |
| SI-7 | Software, Firmware, and Information Integrity | active | organization, system | — | 17 (4) | DE.CM-09, ID.RA-09, PR.DS-01, PR.DS-02, PR.DS-10, PR.PS-02 |
| SI-8 | Spam Protection | active | organization | — | 3 (1) | — |
| SI-9 | Information Input Restrictions | **withdrawn** | — | AC-2 (incorporated-into); AC-3 (incorporated-into); AC-5 (incorporated-into); AC-6 (incorporated-into) | 0 | — |
| SI-10 | Information Input Validation | active | system | — | 6 | PR.DS-10 |
| SI-11 | Error Handling | active | system | — | 0 | — |
| SI-12 | Information Management and Retention | active | organization | — | 3 | ID.AM-07, ID.AM-08 |
| SI-13 | Predictable Failure Prevention | active | organization | — | 5 (1) | PR.IR-03 |
| SI-14 | Non-persistence | active | organization | — | 3 | — |
| SI-15 | Information Output Filtering | active | system | — | 0 | — |
| SI-16 | Memory Protection | active | system | — | 0 | PR.DS-10 |
| SI-17 | Fail-safe Procedures | active | system | — | 0 | — |
| SI-18 | Personally Identifiable Information Quality Operations | active | organization, system | — | 5 | ID.AM-08 |
| SI-19 | De-identification | active | organization, system | — | 8 | — |
| SI-20 | Tainting | active | organization, system | — | 0 | — |
| SI-21 | Information Refresh | active | organization, system | — | 0 | — |
| SI-22 | Information Diversity | active | organization, system | — | 0 | — |
| SI-23 | Information Fragmentation | active | organization, system | — | 0 | — |

### 5.20 SR — Supply Chain Risk Management (12 base controls; [source span](../sources/cat-sec-nist-sp800-53r5-oscal.md#s22))

| Control | Title | Status | Level | Withdrawn → successor | Enhancements (withd.) | CSF 2.0 Subcategories referencing it |
|---|---|---|---|---|---:|---|
| SR-1 | Policy and Procedures | active | organization | — | 0 | GV.OC-03, GV.OV-01, GV.PO-01, GV.PO-02, GV.SC-03, ID.IM-01, ID.IM-02, ID.IM-03 |
| SR-2 | Supply Chain Risk Management Plan | active | organization | — | 1 | GV.RM-01, GV.RM-03, GV.RM-04, GV.SC-01, GV.SC-02, GV.SC-03, GV.SC-08, GV.SC-09, GV.SC-10, ID.AM-04, ID.IM-04 |
| SR-3 | Supply Chain Controls and Processes | active | organization, system | — | 3 | GV.OC-02, GV.SC-01, GV.SC-02, GV.SC-03, GV.SC-05, GV.SC-07, GV.SC-08, GV.SC-09, GV.SC-10, RS.CO-02, RS.CO-03, RS.MA-01 |
| SR-4 | Provenance | active | organization | — | 4 | — |
| SR-5 | Acquisition Strategies, Tools, and Methods | active | organization | — | 2 | GV.OC-02, GV.OC-05, GV.SC-02, GV.SC-05, GV.SC-06, GV.SC-09, GV.SC-10, ID.AM-08, ID.IM-01, ID.IM-02, ID.IM-03, ID.RA-09 |
| SR-6 | Supplier Assessments and Reviews | active | organization | — | 1 | GV.OC-02, GV.OV-01, GV.OV-02, GV.OV-03, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-09, GV.SC-10, ID.RA-09, ID.RA-10 |
| SR-7 | Supply Chain Operations Security | active | organization | — | 0 | — |
| SR-8 | Notification Agreements | active | organization | — | 0 | GV.OC-02, GV.SC-08, RC.CO-03, RS.CO-02, RS.CO-03, RS.MA-01 |
| SR-9 | Tamper Resistance and Detection | active | organization | — | 1 | — |
| SR-10 | Inspection of Systems or Components | active | organization | — | 0 | GV.SC-05, ID.RA-09 |
| SR-11 | Component Authenticity | active | organization | — | 3 | ID.RA-09 |
| SR-12 | Component Disposal | active | organization | — | 0 | ID.AM-08 |


## 6. Appendix D: Gated Standards & Official Open Crosswalks (SOC 2 TSC, ISO/IEC 27001:2022, CIS Controls v8.1, PCI DSS v4.0.1)

### 6.0 What is open and what is gated

For each of the four standards two things are separable: the *text* of the standard (gated) and the *identifiers* that an official open mapping attaches to CSF 2.0 Subcategories (open, via the export, with the provenance in §2.3). This appendix catalogues the second and specifies drop-in slots for the first (§1.4). Where a mapping's author is not the standard's owner, that is stated, because NIST does not correctness-test or endorse such mappings ([page](../sources/cat-sec-nist-csf-informative-references-page.md#s2)).

### 6.1 SOC 2 — AICPA Trust Services Criteria

**Status.** The current criteria are the 2017 TSC "with Revised Points of Focus — 2022", defined as "control criteria established by the AICPA's Assurance Services Executive Committee (ASEC) for use in attestation or consulting engagements" over security, availability, processing integrity, confidentiality or privacy ([2017 TSC](../sources/compliance-soc-aicpa-soc2-public-pages.md#s1)). SOC 2 is "an examination performed by a licensed, independent CPA" ([SOC 2](../sources/compliance-soc-aicpa-soc2-public-pages.md#s2)). A **proposed 2027 TSC** is in exposure draft: it would restructure criteria — "consolidating duplicative concepts, removing criteria where appropriate, adding new criteria" — and add AI-related points of focus; comment runs through Jan. 15, 2027 and, "if approved", it would be effective for engagements beginning on or after Dec. 31, 2027 with early adoption permitted ([2027 TSC](../sources/compliance-soc-aicpa-soc2-public-pages.md#s3), [dates](../sources/compliance-soc-aicpa-soc2-public-pages.md#s4), [exposure drafts](../sources/compliance-soc-aicpa-soc2-public-pages.md#s5)).

**Open crosswalk.** None to CSF 2.0. The AICPA publishes "Trust Services Mapping to ISO 27001" and "Trust Services Mapping to NIST CSF" spreadsheets dated May 3, 2018 — before CSF 2.0 (2024) and ISO/IEC 27001:2022 — and both are registration- or member-gated ([AICPA mappings](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)). No AICPA or Trust Services label occurs in NIST's export ([label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7)).

**Drop-in slot.** A local copy of `Trust-services-criteria.pdf` would yield the criteria titles and points of focus; a TSC column for Appendix B must wait for an official TSC ↔ CSF 2.0 mapping, which does not exist today and should in any case be built against the 2027 TSC once final.

### 6.2 ISO/IEC 27001:2022

**Status.** The standard "specifies the requirements for establishing, implementing, maintaining and continually improving an information security management system"; Clauses 4 to 10 are mandatory in full for a conformity claim; the companion ISO/IEC 27002:2022 is "a reference set of generic information security controls including implementation guidance" ([27001](../sources/compliance-soc-iso-27001-2022.md#s1), [27002](../sources/compliance-soc-iso-27001-2022.md#s2)). The text is paywalled; ISO's own site blocked automated reads and the abstracts come from the IEC Webstore (co-publisher).

**Open crosswalks — two Non-Owner submissions.** OLIR record 154 — "ISO/IEC-27001:2022-to-Cybersecurity-Framework-v2.0", version 1.0.0, Final, posted 2025-07-18, developer "Razilio", authority **Non-Owner**, "comprehensive: No", self-described as "an initial mapping" ([OLIR 154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4)). OLIR record 218 — "ISO/IEC-27001:2022-to-NIST-Cybersecurity-Framework-v2.0", version 1.0.0, Final, posted 2026-07-09, developer "Independent", authority **Non-Owner**, "comprehensive: Yes", with a summary describing use of the OLIR Crosswalk template ([OLIR 218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5)). They are separate records, not alternative titles for one mapping ([page entries](../sources/cat-sec-nist-csf-informative-references-page.md#s4), [decoded IDs](../sources/cat-sec-nist-csf-informative-references-page.md#s6)). The export carries one undifferentiated ISO/IEC 27001:2022 label on all 106 Subcategories and names 93 Annex A control numbers (theme 5: 37, 6: 8, 7: 14, 8: 34) and 26 clause labels, with irregular labels ("Control 5.1" beside "Annex A Controls: 5.1"; "None" placeholders; "6.11" and "6.13"; a bare "Annex A Controls:"; GV.OC-01's trailing-comma "6.1,") ([ISO refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)). No fetched export surface attributes a line to record 154, record 218, or both, so this study makes no such attribution. The reverse index is §6.5.1–6.5.2.

**Drop-in slot.** Local PDFs of 27001:2022 and 27002:2022 would supply Annex A titles for the 93 numbers and the clause text behind the 26 labels.

### 6.3 CIS Critical Security Controls v8.1

**Status.** "A prescriptive, prioritized, and simplified set of best practices" whose "Safeguards … each require you to do one thing"; 153 Safeguards in v8 and v8.1, grouped into three cumulative Implementation Groups selected by "risk profile and resources", with IG1 "essential cyber hygiene" the universal starting point ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s5), [IGs](../sources/compliance-soc-cis-controls-v8-1.md#s1), [IG guide](../sources/compliance-soc-cis-controls-v8-1.md#s2)). v8.1 "includes … the addition of the 'Govern' security function introduced in" CSF 2.0 ([v8.1](../sources/compliance-soc-cis-controls-v8-1.md#s4)). The full PDF is distributed through a download form; Safeguard texts were not retrieved.

**Open crosswalk.** OLIR record 185 — "CIS-Controls-8.1-to-Cybersecurity-Framework-v2.0", version 1.0.0, Final, posted 2025-12-23, developer "Center for Internet Security (CIS)", authority **Owner**, "comprehensive: Yes", reference dated 11/21/2025 ([OLIR 185](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s2)). In the export it is present on 48 of 106 Subcategories and names 49 distinct Safeguards ([CIS refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)); the reverse index is §6.5.4. The submitter's "comprehensive" and the export's partial reach are both recorded as found (see Contradictions, §9).

**Drop-in slot.** A local CIS Controls v8.1 PDF would supply Safeguard titles and IG assignments for the 49 named and the 104 unnamed Safeguards.

### 6.4 PCI DSS v4.0.1

**Status.** "PCI DSS defines security requirements specific for the protection of payment data" and is "designed to protect environments for organizations that are involved in storing, processing, or transmitting payment data"; the Council states that PCI DSS and NIST CSF "are not interchangeable, and neither one is a replacement for the other" ([PCI](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s4)). The v4.0.1 requirements described as new took effect on 1 April 2025 ([effective date](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s2)). The standard is distributed through the PCI SSC Document Library.

**Two mappings, two authors.** (a) OLIR record 183 — "PCI-DSS-4.0.1-to-CSF-v2.0", version 1.0.0, Final, posted 2025-12-23, developer "Independent", authority **Non-Owner**, "comprehensive: Yes", reference dated 06/30/2024; the record describes a "Set Theory mapping" from "NIST CSF 2.0 Subcategories (focal)" to "PCI DSS v4.0.1 Defined Approach Requirements" ([OLIR 183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)). In the export the PCI DSS label is present on 101 of 106 Subcategories with 133 distinct requirement numbers and carries no version in the cell ([PCI refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10)); the reverse index is §6.5.3. (b) The **PCI SSC's own** mapping, "developed by the PCI SSC Board of Advisors" as "an update to work that PCI SSC published in 2019", announced 23 Jul 2026 and held in the Document Library with an Executive Brief and an At-A-Glance Summary ([PCI blog](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s2), [authorship](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s3), [where](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s5)). No fetched surface states whether the export's "PCI DSS" entries derive from (a), (b), or both; the identifiers in §6.5.3 are therefore attributed to the export and to record (a) only.

**Drop-in slot.** Local copies of the PCI DSS v4.0.1 standard and of the Board of Advisors mapping would supply requirement titles for the 133 numbers and allow the two mappings to be compared line by line.

### 6.5 Crosswalk identifier indexes (as carried by the CSF 2.0 Reference Tool export)

These tables invert Appendix B: for each identifier of a gated standard that the export names, the CSF 2.0 Subcategories that name it. Identifiers only; no text from any gated standard.

#### 6.5.1 ISO/IEC 27001:2022 — Annex A control numbers named by the export, and the CSF 2.0 Subcategories naming each

93 distinct Annex A control numbers (theme 5: 37, 6: 8, 7: 14, 8: 34), from the export's two label spellings ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)). Only the identifiers are reproduced; the Annex A control titles are in the paywalled standard and are not quoted.

| Annex A | CSF 2.0 Subcategories |
|---|---|
| A 5.1 | GV.OV-01, GV.OV-02, GV.OV-03, GV.PO-01, GV.PO-02, GV.RM-01, GV.RM-02, GV.RM-03, GV.RM-04, GV.RM-05, GV.RM-06, GV.SC-01, GV.SC-03, PR.AA-05, PR.DS-01 |
| A 5.2 | GV.RR-02, GV.SC-02, PR.AT-02 |
| A 5.3 | GV.OC-05, GV.RR-02, PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 5.4 | GV.RR-01, GV.SC-02 |
| A 5.5 | GV.OV-01 |
| A 5.6 | GV.OV-01 |
| A 5.7 | DE.AE-07, ID.RA-02, ID.RA-03, ID.RA-05, ID.RA-06 |
| A 5.8 | GV.OC-05, ID.AM-08 |
| A 5.9 | ID.AM-01, ID.AM-02, ID.AM-05, ID.AM-07, ID.AM-08, PR.PS-02, PR.PS-03 |
| A 5.10 | PR.DS-01, PR.DS-02, PR.DS-10 |
| A 5.11 | ID.AM-08 |
| A 5.12 | ID.AM-05, ID.AM-08, PR.DS-01 |
| A 5.13 | ID.AM-05, ID.AM-08, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 5.14 | ID.AM-03, PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 5.15 | PR.AA-01, PR.AA-03, PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 5.16 | PR.AA-01, PR.AA-03, PR.AA-04, PR.AA-05 |
| A 5.17 | PR.AA-03, PR.AA-05 |
| A 5.18 | PR.AA-01, PR.AA-03, PR.AA-05 |
| A 5.19 | GV.OV-01, GV.OV-02, GV.OV-03, GV.RM-05, GV.SC-01, GV.SC-03, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-09, GV.SC-10, ID.AM-08, ID.IM-02, ID.RA-09, ID.RA-10 |
| A 5.20 | GV.OC-03, GV.OC-04, GV.OV-03, GV.SC-01, GV.SC-03, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-09, GV.SC-10, ID.RA-09, ID.RA-10 |
| A 5.21 | GV.SC-01, GV.SC-03, GV.SC-09, GV.SC-10 |
| A 5.22 | DE.CM-06, GV.SC-01, GV.SC-04, GV.SC-07, GV.SC-09, GV.SC-10, ID.AM-04, ID.AM-08, ID.RA-02, ID.RA-03, ID.RA-09, ID.RA-10 |
| A 5.23 | PR.DS-10 |
| A 5.24 | DE.AE-02, GV.OV-01, ID.IM-04, RS.MA-02 |
| A 5.25 | DE.AE-02, DE.AE-04, DE.AE-08, RS.AN-03, RS.AN-08, RS.MA-03, RS.MA-05 |
| A 5.26 | DE.AE-06, DE.AE-08, GV.SC-08, ID.IM-04, RC.RP-01, RC.RP-02, RC.RP-05, RS.CO-02, RS.CO-03, RS.MA-01, RS.MA-02, RS.MA-04, RS.MI-01, RS.MI-02 |
| A 5.27 | GV.OV-02, ID.IM-03, ID.IM-04, RC.RP-06, RS.AN-03, RS.MA-01, RS.MA-02 |
| A 5.28 | RC.CO-03, RS.AN-06, RS.AN-07, RS.MA-01, RS.MA-02 |
| A 5.29 | PR.IR-03, RC.RP-01 |
| A 5.30 | RC.RP-02 |
| A 5.31 | GV.OC-03, GV.OC-04, GV.PO-02, GV.SC-05, GV.SC-06, GV.SC-07 |
| A 5.32 | GV.PO-02 |
| A 5.33 | PR.DS-01 |
| A 5.34 | GV.PO-02 |
| A 5.35 | GV.OV-02, ID.IM-01, ID.IM-02 |
| A 5.36 | GV.OV-02 |
| A 5.37 | GV.PO-01 |
| A 6.1 | GV.PO-01, GV.RR-04, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 6.2 | GV.PO-01, GV.RR-04, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 6.3 | GV.RR-04, PR.AT-01, PR.AT-02 |
| A 6.4 | GV.PO-01, GV.RR-04 |
| A 6.5 | GV.PO-01, GV.RR-04, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 6.6 | GV.RR-03, GV.RR-04 |
| A 6.7 | GV.PO-01, GV.RR-04 |
| A 6.8 | GV.PO-01, GV.RR-04, RS.MA-02 |
| A 7.1 | PR.AA-06 |
| A 7.2 | PR.AA-06 |
| A 7.3 | PR.AA-06 |
| A 7.4 | DE.CM-02, DE.CM-03, PR.AA-06 |
| A 7.5 | PR.IR-02 |
| A 7.6 | PR.IR-02 |
| A 7.7 | PR.DS-01, PR.IR-02 |
| A 7.8 | PR.IR-02 |
| A 7.9 | PR.DS-01 |
| A 7.10 | ID.AM-08, PR.DS-01 |
| A 7.11 | PR.IR-02 |
| A 7.12 | PR.AA-06, PR.IR-02 |
| A 7.13 | ID.AM-08, PR.IR-02 |
| A 7.14 | ID.AM-08, PR.IR-02 |
| A 8.1 | PR.PS-03 |
| A 8.2 | PR.AA-01, PR.AA-02, PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 8.3 | PR.AA-02, PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 8.4 | PR.AA-05, PR.DS-01, PR.DS-02, PR.DS-10 |
| A 8.5 | PR.AA-01, PR.AA-02, PR.AA-03, PR.AA-05 |
| A 8.6 | DE.CM-09, PR.IR-04 |
| A 8.7 | PR.DS-01, PR.PS-02 |
| A 8.8 | ID.RA-01, PR.DS-01, PR.PS-01 |
| A 8.9 | PR.PS-01 |
| A 8.10 | PR.DS-01 |
| A 8.11 | PR.DS-01 |
| A 8.12 | PR.DS-01 |
| A 8.13 | PR.DS-01, PR.DS-11, RC.RP-03, RC.RP-06 |
| A 8.14 | PR.IR-03 |
| A 8.15 | DE.AE-03, DE.CM-01, PR.PS-04 |
| A 8.16 | DE.AE-03, DE.CM-01, DE.CM-03, DE.CM-06, DE.CM-09, ID.RA-02, ID.RA-03 |
| A 8.17 | PR.DS-01, PR.DS-02, PR.DS-10, PR.IR-03, PR.PS-04 |
| A 8.18 | PR.AA-05 |
| A 8.19 | PR.DS-01, PR.PS-05 |
| A 8.20 | ID.AM-03, PR.DS-02, PR.IR-01 |
| A 8.21 | ID.AM-03, PR.IR-01 |
| A 8.22 | ID.AM-03, PR.DS-01, PR.DS-02, PR.DS-10, PR.IR-01 |
| A 8.23 | PR.IR-01 |
| A 8.24 | PR.DS-02 |
| A 8.25 | PR.PS-06 |
| A 8.26 | PR.DS-01, PR.DS-02, PR.DS-10, PR.PS-06 |
| A 8.27 | PR.IR-03 |
| A 8.28 | PR.PS-06 |
| A 8.29 | PR.PS-06 |
| A 8.30 | GV.OV-03 |
| A 8.31 | PR.PS-06 |
| A 8.32 | GV.OV-03, ID.RA-07 |
| A 8.33 | PR.DS-01 |
| A 8.34 | GV.OV-03 |

#### 6.5.2 ISO/IEC 27001:2022 — Mandatory Clause labels named by the export

26 distinct clause labels ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)); the labels `6.11` and `6.13` are reproduced as the export prints them and do not follow the dotted sub-clause form of the others. GV.OC-01's `6.1,` retains the export's trailing-comma typo rather than being silently corrected.

| Clause label | CSF 2.0 Subcategories |
|---|---|
| Cl 4.1 | GV.OC-01, GV.OC-02 |
| Cl 4.2 | GV.OC-02 |
| Cl 4.2(a) | GV.OC-03, GV.OC-04, GV.SC-05, GV.SC-06 |
| Cl 4.2(b) | GV.OC-03, GV.OC-04, PR.DS-01, PR.DS-02, PR.DS-10, PR.IR-03 |
| Cl 4.4 | GV.OC-02 |
| Cl 5.2 | GV.PO-01, GV.PO-02, PR.DS-01, PR.DS-02, PR.DS-10 |
| Cl 5.3 | GV.SC-02 |
| Cl 6.1 | GV.OC-02 |
| Cl 6.1, | GV.OC-01 |
| Cl 6.1.1 | GV.RM-01, GV.RM-05, GV.SC-04, GV.SC-07, GV.SC-09, GV.SC-10, ID.RA-03, ID.RA-04, ID.RA-05, PR.IR-03 |
| Cl 6.1.2 | GV.RM-01, GV.RM-02, GV.RM-06, GV.SC-04, GV.SC-07, GV.SC-09, GV.SC-10, ID.RA-03, ID.RA-04, ID.RA-05, ID.RA-08 |
| Cl 6.1.3 | GV.RM-03, GV.RM-04, GV.RM-05, GV.SC-04, GV.SC-07, GV.SC-10, ID.RA-03, ID.RA-04, ID.RA-05, ID.RA-07 |
| Cl 6.11 | GV.RM-07 |
| Cl 6.13 | ID.RA-06 |
| Cl 7.1,7.2 | GV.RR-03 |
| Cl 7.2 | GV.RR-01, GV.RR-02 |
| Cl 7.3 | GV.RR-04, PR.AT-01, PR.AT-02 |
| Cl 7.4 | RC.CO-03, RC.CO-04, RS.CO-02, RS.CO-03 |
| Cl 8.1 | GV.OC-01, GV.OC-02, GV.SC-01, GV.SC-03, RC.RP-04 |
| Cl 8.2 | GV.OC-01, GV.OC-02 |
| Cl 8.3 | GV.OC-01, GV.OC-02 |
| Cl 9.1 | DE.CM-03, GV.OV-01, GV.OV-02, GV.OV-03, ID.IM-03, ID.IM-04 |
| Cl 9.2 | ID.IM-01, ID.IM-02 |
| Cl 9.3 | ID.IM-02, PR.PS-01 |
| Cl 10.1 | ID.IM-01, ID.IM-02 |
| Cl 10.2 | ID.IM-01, ID.IM-02 |

#### 6.5.3 PCI DSS — requirement numbers named by the export, and the CSF 2.0 Subcategories naming each

133 distinct requirement numbers in N.N.N / N.N.N.N form ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10)). The export's label is the bare `PCI DSS`; version 4.0.1 comes from the OLIR record ([OLIR](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)). Requirement text is not reproduced.

| PCI DSS req. | CSF 2.0 Subcategories |
|---|---|
| 1.1.1 | GV.PO-02 |
| 1.1.2 | GV.RR-02 |
| 1.2.3 | DE.AE-04, GV.OC-05, GV.SC-01, GV.SC-06, GV.SC-08, GV.SC-10, ID.AM-01, ID.AM-03, PR.IR-01, RC.RP-02, RC.RP-04, RS.AN-08 |
| 1.2.4 | DE.AE-03, DE.AE-04, DE.CM-01, GV.OC-05, GV.SC-01, GV.SC-04, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-10, ID.AM-03, PR.IR-01, RC.RP-02, RC.RP-04, RS.AN-08 |
| 2.1.1 | GV.PO-02 |
| 2.1.2 | GV.RR-02 |
| 2.2.1 | PR.PS-01, PR.PS-05, RS.MI-02 |
| 2.2.2 | PR.AA-03, PR.PS-01 |
| 2.3.1 | PR.AA-03, PR.DS-02 |
| 3.1.1 | GV.PO-02 |
| 3.1.2 | GV.RR-02 |
| 3.2.1 | GV.OC-03, GV.SC-10, ID.AM-07, PR.DS-10 |
| 3.3.1 | PR.DS-01 |
| 3.4.1 | ID.AM-07, PR.DS-10 |
| 3.4.2 | ID.AM-07 |
| 3.5.1 | PR.DS-01 |
| 3.5.1.3 | PR.AA-03, PR.DS-01 |
| 3.6.1 | PR.AA-01, PR.AA-04, PR.DS-01 |
| 3.6.1.1 | PR.AA-01, PR.AA-04, PR.DS-01 |
| 3.6.1.2 | PR.AA-01, PR.AA-04, PR.DS-01 |
| 3.6.1.3 | PR.AA-01, PR.AA-04, PR.DS-01 |
| 3.6.1.4 | PR.AA-01, PR.AA-04, PR.DS-01 |
| 4.1.1 | GV.PO-02 |
| 4.1.2 | GV.RR-02 |
| 4.2.1 | PR.AA-04, PR.DS-02 |
| 5.1.1 | GV.PO-02 |
| 5.1.2 | GV.RR-02 |
| 5.2.1 | DE.CM-09, PR.IR-01, RS.MI-01 |
| 5.2.2 | DE.CM-09, PR.IR-01, RS.MI-01, RS.MI-02 |
| 5.2.3 | PR.IR-01 |
| 5.2.3.1 | GV.RM-03, GV.RM-06, PR.IR-01 |
| 5.3.2 | DE.CM-09, PR.PS-05, RC.RP-03, RS.MI-01 |
| 5.3.2.1 | GV.RM-03, GV.RM-06 |
| 6.1.1 | GV.PO-02 |
| 6.1.2 | GV.RR-02 |
| 6.2.1 | ID.AM-08 |
| 6.2.2 | GV.RR-01, ID.AM-08, PR.AT-02, PR.PS-06 |
| 6.2.3 | GV.SC-03, GV.SC-09, ID.AM-08, PR.PS-06, RC.RP-05, RS.MI-02 |
| 6.2.3.1 | ID.AM-08 |
| 6.2.4 | ID.AM-08 |
| 6.3.1 | DE.AE-02, DE.AE-07, GV.RM-03, GV.RM-06, GV.SC-01, GV.SC-03, GV.SC-07, GV.SC-09, ID.AM-05, ID.AM-08, ID.RA-01, ID.RA-05, PR.PS-02, RS.AN-03 |
| 6.3.2 | GV.SC-01, GV.SC-03, GV.SC-04, GV.SC-07, GV.SC-09, ID.AM-02, ID.RA-01, PR.PS-02, PR.PS-06 |
| 6.3.3 | GV.RM-03, GV.RM-06, GV.SC-09, ID.AM-08, ID.IM-03, ID.RA-05, ID.RA-06, PR.PS-02, RS.MI-02 |
| 6.4.3 | DE.AE-07, DE.CM-09, GV.SC-01, GV.SC-03, GV.SC-07, GV.SC-09, GV.SC-10, ID.AM-02, ID.RA-09, PR.PS-05 |
| 7.1.1 | GV.PO-02, PR.AA-05 |
| 7.1.2 | GV.RR-02 |
| 7.2.1 | PR.AA-05 |
| 7.2.2 | GV.RR-04, PR.AA-05, PR.DS-10 |
| 7.2.4 | DE.CM-06, PR.AA-05 |
| 7.2.5.1 | GV.OV-03, GV.RM-03, GV.RM-06, PR.AA-05 |
| 8.1.1 | GV.PO-02, PR.AA-05 |
| 8.1.2 | GV.RR-02 |
| 8.2.1 | PR.AA-01, PR.AA-02 |
| 8.2.2 | DE.CM-03, PR.AA-02 |
| 8.2.5 | GV.RR-04, GV.SC-10 |
| 8.2.6 | PR.AA-05 |
| 8.2.8 | PR.AA-03, PR.DS-10 |
| 8.3.1 | PR.AA-03 |
| 8.3.5 | PR.AA-02 |
| 8.3.6 | PR.AA-03 |
| 8.3.7 | PR.AA-03 |
| 8.3.8 | PR.AA-03 |
| 8.3.9 | PR.AA-03 |
| 8.3.10 | PR.AA-03 |
| 8.3.10.1 | PR.AA-03 |
| 8.6.2 | PR.AA-01 |
| 8.6.3 | GV.RM-03, GV.RM-06, ID.RA-07, PR.AA-01 |
| 9.1.1 | GV.PO-02, PR.IR-02 |
| 9.1.2 | GV.RR-02, PR.IR-02 |
| 9.2.3 | PR.AA-06 |
| 9.2.4 | PR.AA-03, PR.AA-06 |
| 9.3.1.1 | DE.CM-02, GV.RR-04, GV.SC-10, PR.AA-06, PR.DS-11 |
| 9.4.1.1 | PR.DS-11, RC.RP-03 |
| 9.4.1.2 | DE.CM-02, PR.DS-11, RC.RP-03 |
| 9.4.6 | GV.OC-03, GV.SC-10, PR.DS-01 |
| 9.4.7 | GV.OC-03, GV.SC-10, PR.DS-01, PR.DS-11, PR.PS-03 |
| 9.5.1.1 | GV.SC-09, ID.AM-01, ID.RA-09, PR.AA-01, PR.PS-03 |
| 9.5.1.2 | DE.CM-02, GV.SC-09, ID.AM-01, PR.AA-06 |
| 9.5.1.2.1 | GV.RM-03, GV.RM-06, GV.SC-09, ID.AM-05, ID.RA-07 |
| 10.1.1 | GV.PO-02 |
| 10.1.2 | GV.RR-02 |
| 10.2.1 | DE.AE-02, DE.AE-03, DE.AE-04, DE.CM-01, DE.CM-03, DE.CM-06, PR.IR-01, PR.PS-04, RC.RP-04, RS.AN-03, RS.AN-07, RS.MA-02 |
| 10.2.2 | RS.AN-03, RS.AN-07 |
| 10.3.1 | DE.AE-06, PR.PS-04, RS.AN-06 |
| 10.3.2 | PR.PS-04, RS.AN-06, RS.AN-07 |
| 10.3.3 | DE.AE-02, DE.AE-03, DE.AE-06, PR.PS-04, RS.AN-06, RS.AN-07 |
| 10.3.4 | DE.AE-02, DE.CM-09, PR.PS-04, RS.AN-06 |
| 10.4.1 | DE.AE-02, DE.AE-03, DE.AE-04, DE.CM-01, DE.CM-03, RC.RP-05, RS.AN-03, RS.AN-08, RS.MA-02, RS.MA-03 |
| 10.4.2.1 | DE.AE-02, GV.RM-03, GV.RM-06, ID.AM-05, ID.RA-07, PR.PS-04 |
| 10.5.1 | RC.RP-06, RS.AN-06 |
| 10.6.1 | DE.CM-03, PR.PS-04, RS.AN-06, RS.AN-07 |
| 10.6.3 | PR.PS-04 |
| 10.7.1 | GV.OV-01, GV.OV-02, GV.RM-05, ID.IM-03 |
| 10.7.2 | GV.OV-01, GV.OV-02, GV.OV-03, GV.RM-05, ID.IM-03 |
| 11.1.1 | GV.PO-02 |
| 11.1.2 | GV.RR-02 |
| 11.2.1 | DE.CM-01, PR.IR-01 |
| 11.3.1 | DE.CM-09, GV.OV-03, ID.IM-03, ID.RA-01, ID.RA-06 |
| 11.3.1.1 | GV.RM-03, GV.RM-06, ID.RA-05 |
| 11.3.2 | DE.CM-09, GV.OV-03, ID.IM-03, ID.RA-01, ID.RA-06 |
| 11.4.4 | GV.OV-02, GV.OV-03, ID.IM-02, ID.RA-01, PR.PS-06, RC.RP-05 |
| 11.6.1 | GV.RM-03, GV.RM-06, GV.SC-01, GV.SC-03, GV.SC-07, GV.SC-09, ID.AM-05, ID.AM-08 |
| 12.1.1 | GV.OC-01, GV.PO-01, GV.RM-01 |
| 12.1.2 | GV.PO-01, GV.PO-02, GV.RM-01 |
| 12.1.3 | GV.PO-01, GV.RR-01, GV.RR-02, PR.AA-05 |
| 12.1.4 | GV.OC-02, GV.PO-01, GV.RM-01, GV.RR-01, GV.RR-03, GV.SC-01, GV.SC-02 |
| 12.3.1 | GV.OV-01, GV.OV-03, GV.RM-06, ID.AM-05, ID.IM-01, ID.RA-03, ID.RA-04, ID.RA-05, ID.RA-07 |
| 12.3.2 | GV.RM-06, ID.RA-07 |
| 12.3.3 | GV.RM-03, GV.RM-06, PR.AA-04, PR.DS-02 |
| 12.3.4 | DE.AE-07, GV.OV-02, GV.OV-03, GV.RM-03, GV.RM-06, GV.SC-03, GV.SC-09, GV.SC-10, ID.AM-08, ID.IM-01, PR.PS-02, PR.PS-03 |
| 12.4.2 | GV.OV-01, GV.OV-02, GV.OV-03, ID.IM-01 |
| 12.4.2.1 | GV.OV-01, GV.OV-02, ID.IM-01 |
| 12.5.1 | DE.AE-03, DE.AE-04, DE.AE-07, GV.OC-04, GV.OC-05, ID.AM-01, ID.AM-02, PR.AA-01, RC.RP-04, RS.AN-08 |
| 12.5.2 | GV.OC-04, GV.OC-05, GV.OV-02, GV.SC-04, GV.SC-06, GV.SC-07, GV.SC-10, ID.AM-03, ID.AM-07 |
| 12.5.3 | GV.OV-02, GV.RM-03, GV.RM-05 |
| 12.6.1 | GV.PO-01, GV.RR-01, PR.AT-01 |
| 12.6.3 | GV.RR-04, PR.AT-01 |
| 12.7.1 | GV.RR-04, PR.AA-02 |
| 12.8.1 | GV.OC-02, GV.OC-03, GV.OC-05, GV.SC-01, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-09, ID.AM-02, ID.AM-04, ID.RA-10 |
| 12.8.2 | GV.OC-03, GV.RM-05, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-10, ID.RA-10, RC.CO-03, RS.CO-02, RS.CO-03, RS.MA-01 |
| 12.8.3 | GV.RM-03, GV.RM-06, GV.SC-01, GV.SC-02, GV.SC-03, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-10, ID.AM-04, ID.RA-10 |
| 12.8.4 | DE.CM-06, GV.OC-03, GV.OC-05, GV.OV-02, GV.RM-05, GV.SC-01, GV.SC-02, GV.SC-04, GV.SC-07, GV.SC-09, ID.AM-04, ID.IM-02, RC.CO-03, RS.CO-03 |
| 12.8.5 | GV.OC-02, GV.OC-03, GV.RM-05, GV.SC-01, GV.SC-04, GV.SC-05, GV.SC-06, GV.SC-07, GV.SC-08, GV.SC-09, GV.SC-10, ID.AM-04, RS.CO-02 |
| 12.9.1 | GV.OC-02, GV.OC-03, GV.OC-05, GV.RM-05, GV.SC-01, GV.SC-05, GV.SC-07, GV.SC-08 |
| 12.9.2 | GV.OC-02, GV.OC-03, GV.OC-05, GV.RM-05, GV.SC-01, GV.SC-05, GV.SC-07 |
| 12.10.1 | DE.AE-06, DE.AE-08, GV.OC-04, GV.RM-04, GV.RM-05, GV.SC-02, GV.SC-08, GV.SC-10, ID.IM-04, ID.RA-06, PR.DS-11, PR.IR-02, PR.IR-03, RC.CO-03, RC.CO-04, RC.RP-01, RC.RP-02, RC.RP-03, RC.RP-04, RS.CO-02, RS.CO-03, RS.MA-01, RS.MA-02, RS.MA-03, RS.MA-04, RS.MA-05, RS.MI-01, RS.MI-02 |
| 12.10.2 | DE.AE-08, GV.OV-01, GV.OV-02, GV.RM-04, GV.SC-08, ID.IM-02, ID.IM-04, PR.IR-03, RC.RP-01, RC.RP-02, RC.RP-06, RS.MA-01, RS.MA-03, RS.MA-04, RS.MA-05 |
| 12.10.3 | DE.AE-06, GV.RR-03, ID.IM-04, RC.CO-03, RC.CO-04, RC.RP-01, RS.CO-02, RS.MA-01, RS.MA-04 |
| 12.10.4 | DE.AE-08, PR.AT-02, RS.MA-02 |
| 12.10.4.1 | GV.RM-03, GV.RM-06, PR.AT-02 |
| 12.10.5 | GV.SC-08 |
| 12.10.6 | GV.OV-01, GV.OV-02, GV.RM-04, GV.RR-01, GV.SC-08, ID.IM-02, ID.IM-04, PR.IR-03, RC.RP-02, RC.RP-06, RS.CO-03, RS.MA-03, RS.MA-05 |
| 12.10.7 | ID.AM-07 |

#### 6.5.4 CIS Controls v8.1 — Safeguard numbers named by the export, and the CSF 2.0 Subcategories naming each

49 distinct Safeguard numbers across CIS Controls 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17 ([measurement](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)); CIS states 153 Safeguards exist in v8 and v8.1 ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s1)), so 104 are not named by the export. Safeguard text is not reproduced.

| CIS v8.1 Safeguard | CSF 2.0 Subcategories |
|---|---|
| 1.1 | ID.AM-01, ID.AM-08 |
| 1.2 | PR.PS-03 |
| 2.1 | ID.AM-02 |
| 2.2 | PR.PS-02 |
| 2.3 | PR.PS-02 |
| 2.5 | PR.PS-05 |
| 3.2 | ID.AM-07 |
| 3.3 | PR.AA-05 |
| 3.5 | ID.AM-08 |
| 3.7 | ID.AM-05 |
| 3.8 | ID.AM-03 |
| 3.10 | PR.DS-02 |
| 3.11 | PR.DS-01 |
| 3.12 | PR.IR-01 |
| 4.1 | PR.PS-01 |
| 4.2 | PR.PS-01 |
| 5.1 | PR.AA-01, PR.AA-05 |
| 5.6 | PR.AA-01 |
| 6.1 | GV.RR-04 |
| 6.2 | GV.RR-04 |
| 6.7 | PR.AA-01 |
| 6.8 | PR.AA-05 |
| 7.1 | ID.RA-01 |
| 7.2 | ID.RA-08 |
| 8.2 | PR.PS-04 |
| 8.11 | DE.AE-02 |
| 10.1 | DE.CM-09 |
| 10.7 | DE.CM-03 |
| 11.2 | PR.DS-11 |
| 11.3 | PR.DS-11 |
| 11.5 | PR.DS-11, RC.RP-03 |
| 12.2 | PR.IR-01 |
| 13.1 | DE.CM-01 |
| 14.1 | GV.RR-01, PR.AT-01 |
| 14.9 | GV.RR-02, PR.AT-02 |
| 15.1 | GV.SC-04, ID.AM-04 |
| 15.2 | DE.CM-06, GV.SC-01 |
| 15.3 | GV.SC-04 |
| 15.4 | GV.SC-02, GV.SC-05, GV.SC-08 |
| 15.5 | GV.SC-06 |
| 15.6 | DE.CM-06, GV.SC-07, GV.SC-09 |
| 15.7 | GV.SC-10 |
| 16.1 | PR.PS-06 |
| 17.2 | RC.CO-04, RS.CO-02, RS.CO-03 |
| 17.4 | RS.MA-01 |
| 17.6 | RC.CO-04 |
| 17.7 | ID.IM-02 |
| 17.8 | RS.AN-03 |
| 17.9 | RS.MA-05 |


## Contradictions

The frameworks in this catalogue were written by different bodies for different purposes, and the surfaces that carry them do not fully agree with each other. The divergences below are genuine — they are differences in what the sources say or in how they are published, not errors in this catalogue — and each is recorded with its evidence and its resolution.

### 1. Pass/fail requirements versus non-prescriptive outcomes versus parameterised controls versus attestation criteria

ASVS requires that "the verification must result in a 'fail' or 'pass' decision" for every requirement ([ASVS](../sources/compliance-soc-owasp-asvs-5-framework.md#s5)). CSF 2.0 says the opposite about itself: its outcomes "are not a checklist of actions to perform" and NIST "does not prescribe outcomes nor how they may be achieved" ([CSF](../sources/compliance-soc-nist-csf-20.md#s6), [CSF](../sources/compliance-soc-nist-csf-20.md#s4)). SP 800-53 states controls as templates with organization-defined assignments — "within [Assignment: organization-defined time period]" — so the same control text yields different requirements in different organizations ([SP 800-53](../sources/compliance-soc-nist-sp800-53r5-controls.md#s1)). The TSC are written as measurable criteria for a CPA's opinion ([AT-C](../sources/compliance-soc-aicpa-atc-sections.md#s7), [Type 2](../sources/compliance-soc-aicpa-atc-sections.md#s2)); CIS Safeguards "each require you to do one thing" ([CIS](../sources/compliance-soc-cis-controls-v8-1.md#s5)); PCI SSC itself says CSF "defin[es] high-level cybersecurity outcomes rather than prescribing specific controls" while "PCI DSS provides specific direction and guidance" ([PCI](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s4)). *Resolution:* these are different unit types, not competing accounts of the same thing. The catalogue keeps them in separate appendices, reproduces each in its own grammar, and does not convert one into another or rank them.

### 2. Application scope versus operational scope

ASVS is scoped to "the software product being developed"; "ASVS does not prescribe development lifecycle activities or dictate how the application should be built via a CI/CD pipeline", and "backing up the application or its data is usually the responsibility of an external process and is not controlled by the application" ([scope](../sources/compliance-soc-owasp-asvs-5-framework.md#s4)); "alerting and correlation (e.g., SIEM rules or monitoring infrastructure) are considered out of scope" ([logging scope](../sources/compliance-soc-owasp-asvs-5-controls.md#s2)), and a text search of the 345 requirements finds none on backup, incident response, disaster recovery, change management, periodic access review, audit trails or the build pipeline ([ASVS census](../sources/compliance-soc-owasp-asvs-5-controls.md#s10)). CSF 2.0 and SP 800-53 put exactly those topics in scope: "PR.DS-11: Backups of data are created, protected, maintained, and tested" and "RS.MA-01: The incident response plan is executed" ([CSF](../sources/compliance-soc-nist-csf-20.md#s15)); CP-9 SYSTEM BACKUP and IR-4 INCIDENT HANDLING ([SP 800-53](../sources/compliance-soc-nist-sp800-53r5-controls.md#s5), [IR](../sources/compliance-soc-nist-sp800-53r5-controls.md#s4)). *Resolution:* the two scopes are complementary and neither is a superset. An application can satisfy every ASVS requirement while its operator meets no CSF RECOVER outcome and no SP 800-53 CP control. The catalogue therefore lists all three in full and applies no framework's scope boundary to another's.

### 3. ASVS 4.0.3 → 5.0.0 renumbering, and a "pinned" URL that is a branch

ASVS 5.0.0 is a "Major release - Full reorganization, almost everything may have changed, including requirement numbers"; in 4.0.3 there were 128 L1 requirements of 278, in 5.0.0 70 of 345; and "Direct mappings to other standards have been removed" ([renumbering](../sources/compliance-soc-owasp-asvs-5-framework.md#s22), [4.0.3](../sources/compliance-soc-owasp-asvs-5-framework.md#s21)). Separately, the CSV URL named for this study uses `v5.0.0`, which the GitHub API shows to be a *branch* (head commit dated 2026-12-02), while the release *tag* is `v5.0.0_release` (2025-05-30); the CSV blob is identical on both today ([ref](../sources/cat-sec-owasp-asvs-5.0.0-csv.md#s1)). *Resolution:* Appendix A is generated from the fetched file and its sha256 and blob id are recorded, so the content is fixed even though the URL is not; a durable citation should name the tag or blob. No 4.0.3 identifier is used anywhere in this catalogue, and no ASVS crosswalk is asserted.

### 4. "106 Subcategories" — the publication prints gaps, the export prints the withdrawn rows

The PDF prints 106 Subcategories and explains that "the numbering of the Subcategories is intentionally not sequential; gaps in numbering indicate CSF 1.1 Subcategories that were relocated in CSF 2.0" ([Appendix A](../sources/cat-sec-nist-csf-20-core-pdf.md#s1)); its text contains no "Withdrawn" marker ([measurement](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)). The Reference Tool export prints the same 106 plus 12 Categories and 79 Subcategories explicitly marked "[Withdrawn: Incorporated into …]" or "Moved to …" — 185 rows in all — and the two surfaces differ typographically on five statements ([withdrawn](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s5), [comparison](../sources/cat-sec-nist-csf-20-core-pdf.md#s8)). The export also describes itself as "a user generated version of the Core versus an official NIST publication" ([Read Me](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1)). *Resolution:* the PDF is treated as the publication of record for the 106 statements (Appendix B quotes it); the export is used only for the crosswalk columns and for the withdrawn-element list, with its status stated. The withdrawn rows are catalogued as evidence of relocation, not as controls.

### 5. "SP 800-53 Rev. 5" is two artifacts at two dates

The earlier controls card's header prose identifies the print document as Revision 5, September 2020, with updates through 2020-12-10; its quoted control statements include AC-6 and PS-4 ([statements](../sources/compliance-soc-nist-sp800-53r5-controls.md#s1)). The OSCAL catalog fetched for this study declares `version` 5.2.0, last-modified 2026-10-22, with a revision history running 5.1.1 (2023-10-12) → 5.2.0 (2025-08-26, re-stamped 2026-05-11) ([metadata](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1), [revisions](../sources/cat-sec-nist-sp800-53r5-oscal.md#s2)). NIST's own CSF ↔ SP 800-53 mapping targets 5.2.0 and is marked "comprehensive: No" ([OLIR 186](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s3)), while the export still carries a "Rev 5.1.1" label alongside "Rev 5.2.0" ([label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7)). *Resolution:* Appendix C uses the OSCAL 5.2.0 catalog as the current electronic form and records that its 182 withdrawal markers and 24 withdrawn base controls agree exactly with the 2020 print PDF, with matching successors ([withdrawals](../sources/cat-sec-nist-sp800-53r5-oscal.md#s23)); the 5.1.1 label in the export is noted and not used.

### 6. 2017 versus proposed 2027 Trust Services Criteria — and no CSF 2.0 mapping either way

The 2017 TSC (2022 points of focus) is current ([2017 TSC](../sources/compliance-soc-aicpa-soc2-public-pages.md#s1)); the proposed 2027 TSC would "consolidat[e] duplicative concepts, remov[e] criteria where appropriate, add[] new criteria" and add AI-related points of focus, with comment open through Jan. 15, 2027 and effectiveness "for engagements beginning on or after Dec. 31, 2027" if approved ([2027 TSC](../sources/compliance-soc-aicpa-soc2-public-pages.md#s3), [dates](../sources/compliance-soc-aicpa-soc2-public-pages.md#s4)). The only AICPA crosswalk to CSF is dated May 2018 — to CSF 1.1 — and is gated ([AICPA mappings](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)); NIST's export and page carry no TSC entry ([label census](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s7), [page](../sources/cat-sec-nist-csf-informative-references-page.md#s4)). *Resolution:* the TSC is catalogued only as a gated slot (§6.1). Any TSC ↔ CSF 2.0 crosswalk built now would need to be redone against the 2027 criteria, so none is attempted; the transition itself is recorded as an open dependency.

### 7. Crosswalk provenance: owner-authored versus third-party, and two PCI mappings with different authors

Of the five OLIR records, two are "Owner" authority (CIS for 185, NIST for 186) and three are "Non-Owner": an "Independent" submitter for PCI record 183, "Razilio" for ISO record 154 (which calls itself "an initial mapping" and "comprehensive: No"), and an "Independent" submitter for ISO record 218 ("comprehensive: Yes") ([summary](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s6), [154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4), [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5)). The two ISO records are genuinely separate submissions on the NIST page ([page entries](../sources/cat-sec-nist-csf-informative-references-page.md#s4), [decoded IDs](../sources/cat-sec-nist-csf-informative-references-page.md#s6)). NIST "does not conduct correctness testing on non-NIST submitted mappings, and the listing for non-NIST mappings in the catalog does not imply NIST endorsement" ([page](../sources/cat-sec-nist-csf-informative-references-page.md#s2)). PCI SSC has separately published its own Board of Advisors mapping ([authorship](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s3)), and no fetched surface says which mapping the export's "PCI DSS" entries reflect. *Resolution:* every crosswalk column in Appendix B and every index in §6.5 is labelled with its OLIR authority in §2.3 and §6, and the PCI and ISO/IEC identifiers are never presented as standards-body-endorsed. The two ISO submissions' differing coverage flags are preserved without choosing one as authoritative; comparing the two PCI mappings remains a named open question.

### 8. Label inconsistencies inside the export

The export's PCI label is the bare "PCI DSS" with no version, although its OLIR record names 4.0.1 ([PCI refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10), [183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1)). Its ISO/IEC labels mix "Annex A Controls: n.m" and "Control n.m", include 54 "Mandatory Clause: None", 6 "Annex A Controls: None", 3 bare "Annex A Controls:", a combined "7.1, 7.2", the non-conforming "6.11" and "6.13", and GV.OC-01's trailing-comma typo "Mandatory Clause:  6.1," ([ISO refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9)). The export also has a single ISO/IEC 27001:2022 label despite two distinct OLIR submissions (154 and 218), so its entries cannot be attributed to one submission from the fetched workbook ([154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4), [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5)). Its SP 800-53 labels are zero-padded ("AC-01", "CP-02(08)") while the catalog's own labels are not ("AC-1", "CP-2(8)") ([SP refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8), [metadata](../sources/cat-sec-nist-sp800-53r5-oscal.md#s1)). *Resolution:* Appendix B states one normalization rule per column (version from OLIR; `A`/`Cl` prefixes with "None" dropped; zero-padding removed) and the source card preserves every raw form; "6.11", "6.13" and "6.1," are reproduced as printed rather than silently corrected, and the two ISO submissions remain separately carded.

### 9. "Comprehensive" is the submitter's claim; coverage is measured

The CIS record is "comprehensive: Yes" yet the export attaches a CIS v8.1 reference to 48 of 106 Subcategories and names 49 of 153 Safeguards; the PCI record is "comprehensive: Yes" yet reaches 101 of 106; the NIST SP 800-53 record is "comprehensive: No" yet reaches 106 of 106 and names 193 of 324 base controls; ISO record 154 is "comprehensive: No" while the separate ISO record 218 is "comprehensive: Yes", and the export's unattributed ISO label reaches 106 of 106 and names 93 Annex A numbers ([183](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s1), [185](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s2), [186](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s3), [154](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s4), [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5), [refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s8), [refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s9), [refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s10), [refs](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s11)). *Resolution:* the flags are quoted as the submitters' self-descriptions; the coverage figures are this study's measurements and are the ones to rely on. The asymmetry also means that 131 SP 800-53 base controls — including 23 of the 24 withdrawn ones, but also active controls such as AT-4, MP-2 through MP-7, PE-16, PL-4, PS-2 through PS-6 and SC-41 — have no CSF 2.0 reference at all, so CSF 2.0 cannot be used as a proxy for SP 800-53 coverage.

### 10. The gated texts bound what any open crosswalk can verify

Because the TSC, ISO/IEC 27001, CIS v8.1 and PCI DSS texts were not read, the identifiers catalogued in §6.5 cannot be checked for title, scope or version against their own standards, and the three Non-Owner submissions covering PCI DSS and ISO/IEC 27001 cannot be spot-checked. *Resolution:* the catalogue quotes no gated text, attributes every identifier to the export, records all five OLIR submissions' provenance without assigning the shared ISO label to one submission, and provides the drop-in slots in §1.4 so that the verification can be done once copies exist. No search found an official open surface that supplies the gated texts.

## Evidence Limits and Open Questions

- **Gated texts unread.** No criterion, Annex A control, Safeguard or PCI requirement text was available; the ISO/IEC and AICPA pages themselves are JavaScript applications and the AICPA downloads are registration-walled (earlier cards: [AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8), [ISO/IEC](../sources/compliance-soc-iso-27001-2022.md#s1)). All statements about those standards' content are confined to their identifiers and to the public abstracts already carded.
- **The export's status.** NIST calls the Reference Tool export "a user generated version of the Core versus an official NIST publication" ([Read Me](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s1)); its "Generated Date" is an Excel serial and its "Change Log" reads "Final" ([title](../sources/cat-sec-nist-csf-20-reference-tool-export.md#s2)). It is the only NIST surface that carries the Informative References in bulk, so it is used for the crosswalks and cross-checked against the PDF for the Core.
- **The OLIR REST endpoint** is the data source behind the public catalog page; the human-facing `details?referenceId=` URL is the listed source and the JSON is what was actually fetched. Four catalog links on the NIST page (referenceIds 198, 209, 218, 238) are SafeLinks-wrapped; decoding their `url` parameters recovered all four IDs and titles, and record 218 was fetched and carded because it is the second ISO/IEC submission. Records 198, 209 and 238 were not fetched because they are outside this study's four export mappings ([refIds](../sources/cat-sec-nist-csf-informative-references-page.md#s6), [218](../sources/cat-sec-nist-olir-csf2-crosswalks.md#s5)).
- **Dead ends.** Two guessed CSF 2.0 export JSON paths under `csrc.nist.gov/CSWF/…` and `…/CSRC/media/…` returned 404; `/options/focal-documents` on the OLIR API returned 404; the OLIR catalog page itself is a single-page application with no static text worth quoting; the PCI SSC mapping PDF is not linked from the announcement post ([where](../sources/cat-sec-pci-ssc-pci-dss-to-csf-mapping-blog.md#s5)). Web search was not used.
- **Open questions.** (a) Whether PCI SSC's Board of Advisors mapping and OLIR record 183 name the same requirement-to-Subcategory pairs. (b) Whether NIST or PCI SSC will publish an Owner-authority PCI DSS ↔ CSF 2.0 mapping, and whether an Owner ISO/IEC 27001:2022 mapping will supersede either Non-Owner record (154 or 218), and which submission(s) produced the export's single ISO label. (c) The outcome of the 2027 TSC exposure draft and any AICPA TSC ↔ CSF 2.0 mapping that follows it. (d) The titles behind the 93 ISO Annex A numbers, 49 CIS Safeguards and 133 PCI requirements, each awaiting a local copy (§1.4). (e) Whether OWASP's CRE project will publish an ASVS ↔ CSF or ASVS ↔ SP 800-53 mapping; none exists today ([ASVS](../sources/compliance-soc-owasp-asvs-5-framework.md#s22)).
- **What this study did not do.** It did not evaluate, score or prioritise any control for any organization, did not map ASVS to CSF or SP 800-53, and did not exercise the OLIR Derived Relationship Mapping tool.
