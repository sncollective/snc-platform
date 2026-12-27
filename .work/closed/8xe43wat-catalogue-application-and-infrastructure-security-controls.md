---
id: "8xe43wat-catalogue-application-and-infrastructure-security-controls"
title: "Catalogue: Application and Infrastructure Security Controls"
created: "2026-12-27T21:18:06Z"
updated: "2026-12-27T22:03:23Z"
workflow: "research"
stage: "done"
rigor: "standard"
parent: "wyavfbg1-unified-compliance-and-security-control-catalogue"
kind: "study"
artifacts: [".research/studies/catalogue-security-controls.md"]
---
## Intent

Build an exhaustive, unfiltered, stack-agnostic **Application & Infrastructure Security Control Catalogue** in `.research/studies/catalogue-security-controls.md` backed by verbatim-span-cited source cards under `.research/sources/cat-sec-*.md` (reusing existing verified spans in `.research/sources/compliance-soc-*.md` where helpful).

## Acceptance

- A1. Fetch and verify the official pinned primary sources directly (saving raw copies under `.research/reference/input/cat-sec/`, gitignored):
  - **OWASP ASVS 5.0.0** full official CSV (`https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv`) — catalogue ALL 345 requirements across all 17 chapters (exact ID, chapter, section, level L1/L2/L3, and concise faithful requirement text; zero chapters skipped).
  - **NIST CSF 2.0** (`https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf` and/or official NIST CPRT/OLIR exports) — catalogue ALL 6 Functions, 22 Categories, and ALL 106 Subcategories (exact ID and outcome statement; zero subcategories omitted).
  - **NIST SP 800-53 Rev. 5** official OSCAL catalog JSON (`https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json`) — catalogue all 20 Control Families (AC, AT, AU, CA, CM, CP, IA, IR, MA, MP, PE, PL, PM, PS, PT, RA, SA, SC, SI, SR) with complete base control census (count + every base control ID and title across all 20 families, noting withdrawn controls accurately).
  - **Official Open Crosswalks (SOC 2 TSC, ISO/IEC 27001:2022 Annex A, CIS Controls v8.1, PCI-DSS v4.0.1):** fetch open NIST OLIR / CPRT / public official mapping pages (e.g., `https://www.nist.gov/cyberframework/informative-references`, `https://csrc.nist.gov/projects/olir/informative-reference-catalog/`, `https://blog.pcisecuritystandards.org/mapping-pci-dss-v4.0.1-to-the-nist-cybersecurity-framework-2.0`) to record verified crosswalk IDs/relationships where publicly available, while explicitly marking the 4 registration/paywall-gated standards (AICPA 2017/2027 TSC text, ISO/IEC 27001/27002 full text, CIS v8.1 Safeguard text, PCI-DSS v4.0.1 PDF) and providing clear drop-in slots if the operator supplies local PDFs later.
- A2. Zero applicability filtering: do NOT omit, downgrade, or advise skipping controls based on S/NC's size, launch stage, or stack.
- A3. Write compact, accurate verbatim source cards under `.research/sources/cat-sec-*.md` with exact current UTC `fetched:` timestamps (`2026-12-27T...Z`), `status: active`, `provenance: source-direct`, and `<span id="sN"></span>` anchors; cite claims with `[label](../sources/<handle>.md#sN)`. Include a thorough `## Contradictions` section analyzing genuine structural/scope divergences across ASVS 5.0, CSF 2.0, SP 800-53r5, SOC 2, ISO 27001, and CIS v8.1 (e.g., pass/fail requirements vs. non-prescriptive outcomes, application vs. operational scope boundaries, ASVS 4.0.3->5.0.0 renumbering, 2017 vs. proposed 2027 TSC transition, and gated-source crosswalk limits).
- A4. Pin `.research/studies/catalogue-security-controls.md` in `artifacts`; pass `citations`, `contradictions`, and cross-family `grounding` review.
