---
kind: source
fetched: 2026-12-26T13:58:00Z
version: "AICPA, U.S. Attestation Standards—AICPA (Clarified) [AT-C], copyright 2026, file ps-at-c-sections.pdf (5,000,359 bytes) from the 'AICPA SSAEs – currently effective' page dated Aug 30, 2026"
source_url: https://www.aicpa-cima.com/resources/download/aicpa-ssaes-currently-effective
status: active
provenance: source-direct
---

# AICPA clarified attestation standards (AT-C) — report types, management's description and assertion, report contents, suitable criteria

The PDF `ps-at-c-sections.pdf` was downloaded on 2026-12-26 UTC from the AICPA page "AICPA SSAEs – currently effective" (the file is served from `assets.ctfassets.net/rb9cdnjh59cm/5iAvJCRsZitbYGkL87ptLh/28734e53f84bfedcf278b5f70ba285a0/ps-at-c-sections.pdf`; the page is not registration-gated). The document is titled "U.S. Attestation Standards—AICPA (Clarified) [AT-C]", © 2026 American Institute of CPAs. Text was extracted with `pdftotext -layout`; line numbers below refer to that extraction. Glossary definitions of "type 1 report" and "type 2 report" are stated "in the context of section 320" (the service-organization ICFR reporting section). The AICPA's public pages separately describe SOC 2 as an examination under the AICPA Attestation Standards (see companion card `compliance-soc-aicpa-soc2-public-pages.md#s2`); this card quotes AT-C Section 205's general examination-report requirements. The AICPA's SOC 2 guide was not retrieved, so this card does not claim to supply the SOC 2-specific report structure.

<span id="s1"></span>
> Management’s description of a service organization’s system and a service auditor’s report on that description and on the suitability of the design of controls (referred to in the context of section 320 as a type 1 report). A service auditor’s report that comprises the following:
>
>        i.    Management’s description of the service organization’s system
>        ii.   A written assertion by management of the service organization about whether, based on the criteria
>              1.   management’s description of the service organization’s system fairly presents the service organization’s system that was designed and implemented as of a specified date
>              2.   the controls related to the control objectives stated in management’s description of the service organization’s system were suitably designed to achieve those control objectives as of the specified date
>
>        iii. A service auditor’s report that expresses an opinion on the matters in (ii)(1)–(ii)(2)

Scope: Verbatim AT-C Glossary definition (lines 923–942). Establishes what a Type 1 report contains: management's description, management's assertion, and the auditor's opinion on fair presentation of the description and suitability of control design **as of a specified date**; nothing is asserted about how controls operated.

<span id="s2"></span>
> Management’s description of a service organization’s system and a service auditor’s report on that description and on the suitability of the design and operating effectiveness of controls (referred to in the context of section 320 as a type 2 report). A service auditor’s report that comprises the following:
>
>      i.    Management’s description of the service organization’s system
>      ii.   A written assertion by management of the service organization about whether, based on the criteria
>            1.    management’s description of the service organization’s system fairly presents the service organization’s system that was designed and implemented throughout the specified period
>            2.    the controls related to the control objectives stated in management’s description of the service organization’s system were suitably designed throughout the specified period to achieve those control objectives
>            3.    the controls related to the control objectives stated in management’s description of the service organization’s system operated effectively throughout the specified period to achieve those control objectives
>
>      iii. A service auditor’s report that
>            1.    expresses an opinion on the matters in (ii)(1)–(ii)(3)
>            2.    includes a description of the tests of controls and the results thereof

Scope: Verbatim AT-C Glossary definition (lines 948–971). Establishes what a Type 2 report adds: an assertion and opinion that controls were suitably designed **throughout a specified period** and **operated effectively throughout** it, and a description of the tests of controls performed and their results. The length of the period is the auditor's and management's decision; the standard does not fix it here.

<span id="s3"></span>
> Service organization’s system (in the context of section 320). The policies and procedures designed, implemented, and documented by management of the service organization to provide user entities with the services covered by the service auditor’s report. Management’s description of the service organization’s system identifies the services covered, the period to which the description relates (or in the case of a type 1 report, the date to which the description relates), the control objectives specified by management or an outside party, the party specifying the control objectives (if not specified by management), and the related controls.
>
> In the context of section 320, the policies and procedures refer to the guidelines and activities for providing transaction processing and other services to user entities and include the infrastructure, software, people, and data that support the policies and procedures.

Scope: Verbatim AT-C Glossary definition (lines 1182–1191). Establishes that the system description — authored by management — defines the services covered, the period, the control objectives and their source, and that "system" includes infrastructure, software, people and data. The scope of an attestation is therefore bounded by management's own description, which readers must read to know what a report covers.

<span id="s4"></span>
> Service organization’s assertion (in the context of section 320). A written assertion about the matters referred to in item ii of the definition of Management’s description of a service organization’s system and a service auditor’s report on that description and on the suitability of the design and operating effectiveness of controls, for a type 2 report, and, for a type 1 report, the matters referred to in part (b) of the definition of Management’s description of a service organization’s system and a service auditor’s report on that description and on the suitability of the design of controls.

Scope: Verbatim AT-C Glossary definition (lines 1175–1181). Establishes that management's written assertion is a required component of either report type; the auditor opines on management's assertion and description.

<span id="s5"></span>
>       c.   An identification or description of the subject matter or assertion being reported on, including the point in time or period of time to which the measurement or evaluation of the subject matter or assertion relates.
>
>       d.   An identification of the criteria against which the subject matter was measured or evaluated. (Ref: par. .A86)

Scope: Verbatim AT-C Section 205 (Examination Engagements), paragraph .63 items c and d (lines 7693–7698), part of the required contents of a practitioner's examination report. Establishes that an examination report must state the point in time or period covered and the criteria used — the two facts a reader needs to judge what a SOC 2 report does and does not cover.

<span id="s6"></span>
>       g.   A statement that
>              i.    the practitioner’s examination was conducted in accordance with attestation standards established by the AICPA. (Ref: par. .A89)
>              ii.   those standards require that the practitioner plan and perform the examination to obtain reasonable assurance about whether [...]
>              iii. the practitioner believes the evidence the practitioner obtained is sufficient and appropriate to provide a reasonable basis for the practitioner’s opinion.
>
>       [...]
>
>       j.   A statement that describes significant inherent limitations, if any, associated with the measurement or evaluation of the subject matter against the criteria. (Ref: par. .A96)

Scope: Verbatim AT-C Section 205 paragraph .63 items g and j (lines 7711–7718 and 7736–7738), with item g(ii) elided. Establishes that an examination provides **reasonable** (not absolute) assurance, that the opinion rests on the evidence the practitioner obtained, and that the report must describe significant inherent limitations of measuring the subject matter against the criteria.

<span id="s7"></span>
> Suitable criteria. Criteria that exhibit all the following characteristics:
>
>        • Relevance. Criteria are relevant to the subject matter.
>        • Objectivity. Criteria are free from bias.
>        • Measurability. Criteria permit reasonably consistent measurements, qualitative or quantitative, of subject matter.
>        • Completeness. Criteria are complete when subject matter prepared in accordance with them does not omit relevant factors that could reasonably be expected to affect decisions of the intended users made on the basis of that subject matter.

Scope: Verbatim AT-C Glossary definition (lines 1235–1243). Establishes the four characteristics attestation criteria must exhibit — the properties that distinguish criteria written for consistent auditor measurement (such as the TSC) from guidance not written as criteria.

<span id="s8"></span>
> Test of controls (in the context of section 205). A procedure designed to evaluate the operating effectiveness of controls in preventing, or detecting and correcting, material misstatements in the subject matter.

Scope: Verbatim AT-C Glossary definition (lines 1245–1247). Establishes what "tests of controls" means in the standards under which SOC 2 is performed; combined with the Type 2 definition, it means operating-effectiveness evidence is produced by auditor-performed test procedures over the period, not by the mere existence of a control.
