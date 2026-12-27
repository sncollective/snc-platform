---
kind: source
fetched: 2026-12-27T21:49:45Z
version: "NIST Online Informative References (OLIR) catalog — REST details records referenceId 183 (PCI DSS 4.0.1 → CSF 2.0, primary), 185 (CIS Controls 8.1 → CSF 2.0), 186 (CSF 2.0 → SP 800-53 Rev 5.2.0), 154 and 218 (two ISO/IEC 27001:2022 → CSF 2.0 submissions), as returned 2026-12-27"
source_url: https://csrc.nist.gov/extensions/nudp/services/json/olir/informative-reference-catalog/details/183
status: active
provenance: source-direct
---

# NIST OLIR — five catalog records for the CSF 2.0 crosswalks to SP 800-53, PCI DSS, CIS Controls and ISO/IEC 27001

The public catalog page `https://csrc.nist.gov/projects/olir/informative-reference-catalog` is an Angular application; its "details" view (`…/details?referenceId=N`) loads a JSON record from the REST endpoint behind the page. Records 183, 185, 186 and 154 were fetched at 2026-12-27T21:22:47Z and record 218 at 2026-12-27T21:49:45Z (HTTP 200 each) from:

- `https://csrc.nist.gov/extensions/nudp/services/json/olir/informative-reference-catalog/details/183` (this card's `source_url`) — the "Recent Additions" entry titled "PCI-DSS-4.0.1-to-CSF-v2.0" on the CSF 2.0 Informative References page
- `…/details/185` — "CIS-Controls-8.1-to-CSF-v2.0"
- `…/details/186` — "CSFv2.0-to-SP-800-53-Rev-5-2-0"
- `…/details/154` — "ISO/IEC-27001:2022-to-Cybersecurity-Framework-v2.0 Informative Reference Details"
- `…/details/218` — "ISO/IEC-27001:2022-to-CSFv2.0 (1.0.0)", whose page link is SafeLinks-wrapped and decodes to referenceId 218

Each record is rendered below as `key: value` with every value verbatim from the JSON (HTML tags inside `summary` are kept as received).

<span id="s1"></span>
> frameworkVersionId: 183
> name: Payment-Card-Industry-Data-Security-Standards-(PCI-DSS)-4.0.1-to-Cybersecurity-Framework-v2.0
> shortName: PCI-DSS-4.0.1-to-CSF-v2.0
> version: 1.0.0
> status: Final
> developer: Independent
> authority: Non-Owner
> submissionType: Other
> comprehensive: Yes
> referenceAuthor: PCI Security Standards Council
> referenceName: Payment Card Industry Data Security Standards (PCI DSS)
> referenceDate: 06/30/2024
> referenceUrl: https://www.pcisecuritystandards.org/document_library/
> postedDate: 2025-12-23
> pointOfContact: Aleksei Panov
> webSite: https://github.com/Glimpz1/grc-mappings/tree/main/olir/csf-2.0_pci-4.0.1_supportive
> hash: B7FA11146E46DAF495B12F92CD510A723D0E9D8A9DDA66B00220256ED13EFA01
> focalDoc: NIST Cybersecurity Framework — Cybersecurity Framework v2.0
> refDoc: Payment Card Industry Data Security Standards (PCI DSS) — 4.0.1
> summary: <p>This OLIR provides a Set Theory mapping from NIST CSF 2.0 Subcategories (focal) to PCI DSS v4.0.1 Defined Approach Requirements (reference). Each relationship is expressed as supports / is supported by, with Relationship Property classified as example of, integral to, or precedes. PCI requirements are referenced by their official identifiers. Intended use: scoping, gap analysis, and traceability with CSF as the pivot.</p>

Scope: Verbatim fields of OLIR record referenceId 183 (PCI DSS). The PCI mapping: developed by an 'Independent' submitter with authority 'Non-Owner', status Final, posted 2025-12-23, comprehensive 'Yes'. The reference document is PCI DSS 4.0.1 dated 06/30/2024 with the PCI SSC document library as its URL. Establishes that NIST lists a PCI DSS 4.0.1 ↔ CSF 2.0 mapping but that it is not authored by PCI SSC; it does not establish that PCI SSC endorses it.

<span id="s2"></span>
> frameworkVersionId: 185
> name: CIS-Controls-8.1-to-Cybersecurity-Framework-v2.0
> shortName: CIS-Controls-8.1-to-CSF-v2.0
> version: 1.0.0
> status: Final
> developer: Center for Internet Security (CIS)
> authority: Owner
> submissionType: Private Sector
> comprehensive: Yes
> referenceAuthor: CIS Controls Team
> referenceName: CIS Controls
> referenceDate: 11/21/2025
> referenceUrl: https://www.cisecurity.org/controls/v8-1
> postedDate: 2025-12-23
> pointOfContact: controlsinfo@cisecurity.org
> webSite: https://www.cisecurity.org/insights/white-papers/cis-controls-v8-1-mapping-to-nist-csf-2-0
> hash: 5793B581EDC49EE3E71C6468DE842898F995F9D3B87504FA9336ACF45BDD8979
> focalDoc: NIST Cybersecurity Framework — Cybersecurity Framework v2.0
> refDoc: CIS Controls — 8.1
> summary: <p>A mapping of Cybersecurity Framework version 2.0 to CIS Controls v8.1</p>

Scope: Verbatim fields of OLIR record referenceId 185 (CIS Controls). The CIS mapping: developed by the Center for Internet Security with authority 'Owner', status Final, posted 2025-12-23, comprehensive 'Yes', reference dated 11/21/2025 and pointing at the v8.1 page. Establishes that the CIS Controls v8.1 ↔ CSF 2.0 mapping in OLIR is owner-authored.

<span id="s3"></span>
> frameworkVersionId: 186
> name: Cybersecurity-Framework-v2.0-to-SP-800-53-Rev-5-2-0
> shortName: CSFv2.0-to-SP-800-53-Rev-5-2-0
> version: 1.0.0
> status: Final
> developer: National Institute of Standards and Technology
> authority: Owner
> submissionType: Public Sector
> comprehensive: No
> referenceAuthor: National Institute of Standards and Technology
> referenceName: Security and Privacy Controls for Information Systems and Organizations
> referenceDate: 08/26/2025
> referenceUrl: https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final
> postedDate: 2025-11-17
> pointOfContact: sec-cert@nist.gov
> webSite: https://csrc.nist.gov/csrc/media/projects/olir/documents/submissions/Cybersecurity_Framework_v2-0_Concept_Crosswalk_800-53_5_2_0_draft.xlsx
> hash: FD71716B33ADB4323E0E493E19501F6413489FB533F9B741E8A462145385FCF2
> focalDoc: NIST Cybersecurity Framework — Cybersecurity Framework v2.0
> refDoc: Security and Privacy Controls for Information Systems and Organizations — 5.2.0
> summary: <p class="MsoNormal">A mapping between the security controls within NIST Special Publication 800-53r5 Revision 5.2.0 and the Cybersecurity Framework version 2.0.</p>

Scope: Verbatim fields of OLIR record referenceId 186 (SP 800-53). The NIST mapping from CSF 2.0 to SP 800-53 Rev 5.2.0: developed by NIST with authority 'Owner', status Final, posted 2025-11-17, comprehensive 'No'; the linked submission file is named 'Cybersecurity_Framework_v2-0_Concept_Crosswalk_800-53_5_2_0_draft.xlsx'. Establishes that the official CSF→SP 800-53 crosswalk targets revision 5.2.0 and that NIST itself labels it not comprehensive.

<span id="s4"></span>
> frameworkVersionId: 154
> name: ISO/IEC-27001:2022-to-Cybersecurity-Framework-v2.0
> shortName: ISO/IEC-27001:2022-to-CSF-v2.0
> version: 1.0.0
> status: Final
> developer: Razilio
> authority: Non-Owner
> submissionType: Private Sector
> comprehensive: No
> referenceAuthor: ISO-International Organization for Standardization / IEC-International Electrotechnical Commission
> referenceName: Information security, cybersecurity and privacy protection -- Information security management systems -- Requirements
> referenceDate: 10/2022
> referenceUrl: https://www.iso.org/obp/ui/#iso:std:iso-iec:27001:ed-3:v1:en
> postedDate: 2025-07-18
> pointOfContact: hello@razil.io
> webSite: https://www.razil.io/post/nist-csf-2-0-to-iso-27001-2022-annexure-a-mapping
> hash: F5A70D01F203FF4883CCBC3814B3DEBD105B24D6F82B7E6DEAD737B02383C3D9
> focalDoc: NIST Cybersecurity Framework — Cybersecurity Framework v2.0
> refDoc: Information security, cybersecurity and privacy protection -- Information security management systems -- Requirements — 2022
> summary: <p>This OLIR establishes an initial mapping between ISO/IEC 27001:2022 and the NIST Cybersecurity Framework (CSF) version 2.0. It provides a foundation for aligning the international information security standard with the CSF&rsquo;s functions, categories, and subcategories. The mapping is intended to evolve over time, supporting organisations that use both frameworks to improve their cybersecurity posture. It also encourages collaboration and discussion within the security community on how best to integrate and apply both standards in practice.</p>

Scope: Verbatim fields of OLIR record referenceId 154 (ISO/IEC 27001 — record 154). The first of two ISO/IEC 27001:2022 mappings: developed by 'Razilio' with authority 'Non-Owner', status Final, posted 2025-07-18, comprehensive 'No', reference version '2022' with the ISO OBP page as its URL, and the submitter describes it as 'an initial mapping' intended 'to evolve over time'. Establishes that this submission is third-party authored and self-described as initial and incomplete; it is not the only ISO/IEC record.

<span id="s5"></span>
> frameworkVersionId: 218
> name: ISO/IEC-27001:2022-to-NIST-Cybersecurity-Framework-v2.0
> shortName: ISO/IEC-27001:2022-to-CSFv2.0
> version: 1.0.0
> status: Final
> developer: Independent
> authority: Non-Owner
> submissionType: Other
> comprehensive: Yes
> referenceAuthor: ISO-International Organization for Standardization / IEC-International Electrotechnical Commission
> referenceName: Information security, cybersecurity and privacy protection -- Information security management systems -- Requirements
> referenceDate: 10/2022
> referenceUrl: https://www.iso.org/obp/ui/#iso:std:iso-iec:27001:ed-3:v1:en
> postedDate: 2026-07-09
> pointOfContact: Joerg Pauloweit M.Sc.; j.pauloweit@gmail.com
> webSite: https://github.com/JoergPauloweit/ISO27001-NIST-Mapping
> hash: B3E8BD1261EF9D10B734E073D1C099034B0E496E6D565AA2D9FA04DFB7FDC7F2
> focalDoc: NIST Cybersecurity Framework — Cybersecurity Framework v2.0
> refDoc: Information security, cybersecurity and privacy protection -- Information security management systems -- Requirements — 2022
> summary: <p>Mapping of ISO/IEC 27001:2022 controls to the NIST Cybersecurity Framework 2.0 using the OLIR Crosswalk template.</p>

Scope: Verbatim fields of OLIR record referenceId 218 (ISO/IEC 27001 — record 218). The second ISO/IEC 27001:2022 mapping: developed by 'Independent' with authority 'Non-Owner', status Final, posted 2026-07-09, comprehensive 'Yes', reference version '2022', with a summary describing use of the OLIR Crosswalk template. Establishes a distinct third-party submission with a different coverage claim; neither record is owner-authored.

<span id="s6"></span>
> Reading across the five records (computed 2026-12-27): all five have focal document 'NIST Cybersecurity Framework — Cybersecurity Framework v2.0' and status 'Final'; two carry authority 'Owner' (185 CIS, 186 NIST) and three 'Non-Owner' (183 PCI; 154 and 218 ISO/IEC); three are 'comprehensive: Yes' (183, 185, 218) and two 'No' (186, 154); posted dates run 2025-07-18 (154), 2025-11-17 (186), 2025-12-23 (183, 185), 2026-07-09 (218). Records 154 and 218 are distinct ISO/IEC 27001:2022 submissions with different developers and self-described coverage. The CSF 2.0 Informative References page states, in the companion page card, that NIST 'conducts limited conformance testing of OLIR submission to IR 8278A, Revision 1' and 'does not conduct correctness testing on non-NIST submitted mappings'.

Scope: This span is the author's summary of the five records above, quoted as such. Establishes the provenance split — owner-authored versus third-party — and the existence of two separate ISO/IEC submissions; it does not attribute the export's single ISO/IEC label to either submission.
