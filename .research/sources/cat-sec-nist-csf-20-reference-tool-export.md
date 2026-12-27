---
kind: source
fetched: 2026-12-27T21:20:53Z
version: "CSF 2.0 Reference Tool export, 'Download English (xlsx)' of all CSF 2.0 Informative References, Generated Date serial 46383.68 (= 2026-12-27), Change Log 'Final' (sha256 a4381f9fdff73849d2cd53c6df16eb18caac533eba4062c3f7853abd0ca7d7d7)"
source_url: https://csrc.nist.gov/extensions/nudp/services/json/csf/download?olirids=all
status: active
provenance: source-direct
---

# NIST CSF 2.0 Reference Tool export — all Informative References (xlsx)

The NIST page "CSF 2.0 Informative References" offers "Directly download all the Informative References for CSF 2.0 — Download English (xlsx)"; its link target is the `source_url` above (the path says `json` but the server returns an Excel 2007+ workbook, HTTP 200, 146,546 bytes, fetched 2026-12-27 UTC). The workbook has two sheets, `Introduction` (5 rows) and `CSF 2.0` (233 rows) with columns `Function | Category | Subcategory | Implementation Examples | Informative References`. Cells are quoted verbatim; a multi-line cell is shown as successive quoted lines. The Introduction sheet's own "Read Me" qualifies the export's status relative to the PDF, and that statement is quoted first.

**How the export is read in the study.** Rows whose Subcategory cell contains "[Withdrawn: …]" are CSF 1.1 Subcategories that CSF 2.0 relocated; the 106 rows without that marker are the CSF 2.0 Core and are identical in ID set to the PDF's Appendix A. The "Informative References" column names each reference by a short source label and an element identifier (for example `SP 800-53 Rev 5.2.0: AC-01`); the label for PCI DSS carries no version, and the ISO/IEC 27001:2022 labels appear in two spellings — see the measurements below.

<span id="s1"></span>
> This is a download from the CSF 2.0 Reference Tool, which assists users in exploring the CSF 2.0 Core. This export is a user generated version of the Core versus an official NIST publication. In this download, each of the Functions is collapsible for ease of use in focusing on specific Functions, Categories, and Subcategories. This tool is in its initial phase and intended to stimulate public comment. NIST invites feedback via cprt@nist.gov.

Scope: Verbatim `Introduction!Read Me` cell. Establishes, in NIST's own words, that the export is a tool-generated view of the Core and not the official publication; the official publication is the PDF quoted in the companion card.

<span id="s2"></span>
> Title: The NIST Cybersecurity Framework (CSF) 2.0
> Change Log: Final
> Generated Date: 46383.68116337963

Scope: Verbatim `Introduction` cells (title, change log and the Excel serial date, which is 2026-12-27). Establishes the export's title, that the tool reports its change log as 'Final', and the generation date.

<span id="s3"></span>
> GOVERN (GV): The organization's cybersecurity risk management strategy, expectations, and policy are established, communicated, and monitored
> IDENTIFY (ID): The organization's current cybersecurity risks are understood
> PROTECT (PR): Safeguards to manage the organization's cybersecurity risks are used
> DETECT (DE): Possible cybersecurity attacks and compromises are found and analyzed
> RESPOND (RS): Actions regarding a detected cybersecurity incident are taken
> RECOVER (RC): Assets and operations affected by a cybersecurity incident are restored

Scope: Verbatim column A for the six Function rows of sheet `CSF 2.0`. Establishes the six Function identifiers and descriptions as the export prints them (hyphen where the PDF prints an em-dash in GV.SC's description is not in these rows; see the category rows).

<span id="s4"></span>
> Organizational Context (GV.OC): The circumstances - mission, stakeholder expectations, dependencies, and legal, regulatory, and contractual requirements - surrounding the organization's cybersecurity risk management decisions are understood
> Risk Management Strategy (GV.RM): The organization's priorities, constraints, risk tolerance and appetite statements, and assumptions are established, communicated, and used to support operational risk decisions
> Roles, Responsibilities, and Authorities (GV.RR): Cybersecurity roles, responsibilities, and authorities to foster accountability, performance assessment, and continuous improvement are established and communicated
> Policy (GV.PO): Organizational cybersecurity policy is established, communicated, and enforced
> Oversight (GV.OV): Results of organization-wide cybersecurity risk management activities and performance are used to inform, improve, and adjust the risk management strategy
> Cybersecurity Supply Chain Risk Management (GV.SC): Cyber supply chain risk management processes are identified, established, managed, monitored, and improved by organizational stakeholders
> Asset Management (ID.AM): Assets (e.g., data, hardware, software, systems, facilities, services, people) that enable the organization to achieve business purposes are identified and managed consistent with their relative importance to organizational objectives and the organization's risk strategy
> Risk Assessment (ID.RA): The cybersecurity risk to the organization, assets, and individuals is understood by the organization
> Improvement (ID.IM): Improvements to organizational cybersecurity risk management processes, procedures and activities are identified across all CSF Functions
> Identity Management, Authentication, and Access Control (PR.AA): Access to physical and logical assets is limited to authorized users, services, and hardware and  managed commensurate with the assessed risk of unauthorized access
> Awareness and Training (PR.AT): The organization's personnel are provided with cybersecurity awareness and training so that they can perform their cybersecurity-related tasks
> Data Security (PR.DS): Data are managed consistent with the organization's risk strategy to protect the confidentiality, integrity, and availability of information
> Platform Security (PR.PS): The hardware, software (e.g., firmware, operating systems, applications), and services of physical and virtual platforms are managed consistent with the organization's risk strategy to protect their confidentiality, integrity, and availability
> Technology Infrastructure Resilience (PR.IR): Security architectures are managed with the organization's risk strategy to protect asset confidentiality, integrity, and availability, and organizational resilience
> Continuous Monitoring (DE.CM): Assets are monitored to find anomalies, indicators of compromise, and other potentially adverse events
> Adverse Event Analysis (DE.AE): Anomalies, indicators of compromise, and other potentially adverse events are analyzed to characterize the events and detect cybersecurity incidents
> Incident Management (RS.MA): Responses to detected cybersecurity incidents are managed
> Incident Analysis (RS.AN): Investigations are conducted to ensure effective response and support forensics and recovery activities
> Incident Response Reporting and Communication (RS.CO): Response activities are coordinated with internal and external stakeholders as required by laws, regulations, or policies
> Incident Mitigation (RS.MI): Activities are performed to prevent expansion of an event and mitigate its effects
> Incident Recovery Plan Execution (RC.RP): Restoration activities are performed to ensure operational availability of systems and services affected by cybersecurity incidents
> Incident Recovery Communication (RC.CO): Restoration activities are coordinated with internal and external parties

Scope: Verbatim column B for the 22 Category rows not marked withdrawn. Establishes every CSF 2.0 Category identifier and description as the export prints them; the export uses ASCII hyphens where the PDF prints em-dashes (for example GV.OC and GV.RM).

<span id="s5"></span>
> Business Environment (ID.BE): [Withdrawn: Incorporated into GV.OC]
> Governance (ID.GV): [Withdrawn: Incorporated into GV]
> Risk Management Strategy (ID.RM): [Withdrawn: Incorporated into GV.RM]
> Supply Chain Risk Management (ID.SC): [Withdrawn: Incorporated into GV.SC]
> Identity Management, Authentication and Access Control (PR.AC): [Withdrawn: Moved to PR.AA]
> Information Protection Processes and Procedures (PR.IP): [Withdrawn: Incorporated into other Categories and Functions]
> Maintenance (PR.MA): [Withdrawn: Incorporated into ID.AM-08]
> Protective Technology (PR.PT): [Withdrawn: Incorporated into other Protect Categories]
> Detection Processes (DE.DP): [Withdrawn: Incorporated into other Categories and Functions]
> Response Planning (RS.RP): [Withdrawn: Incorporated into RS.MA]
> Improvements (RS.IM): [Withdrawn: Incorporated into ID.IM]
> Improvements (RC.IM): [Withdrawn: Incorporated into ID.IM]
> [withdrawn Subcategory rows under IDENTIFY, column C:]
> ID.AM-06: [Withdrawn: Incorporated into GV.RR-02, GV.SC-02]
> ID.BE-01: [Withdrawn: Incorporated into GV.OC-05]
> ID.BE-02: [Withdrawn: Incorporated into GV.OC-01]
> ID.BE-03: [Withdrawn: Incorporated into GV.OC-01]
> ID.BE-04: [Withdrawn: Incorporated into GV.OC-04, GV.OC-05]
> ID.BE-05: [Withdrawn: Incorporated into GV.OC-04]
> ID.GV-01: [Withdrawn: Incorporated into GV.PO, GV.PO-01, GV.PO-02]
> ID.GV-02: [Withdrawn: Incorporated into GV.OC-02, GV.RR, GV.RR-02]
> ID.GV-03: [Withdrawn: Moved to GV.OC-03]
> ID.GV-04: [Withdrawn: Moved to GV.RM-04]
> ID.RM-01: [Withdrawn: Incorporated into GV.RM-01, GV.RM-06, GV.RR-03]
> ID.RM-02: [Withdrawn: Incorporated into GV.RM-02, GV.RM-04]
> ID.RM-03: [Withdrawn: Moved into GV.RM-02]
> ID.SC-01: [Withdrawn: Incorporated into GV.RM-05, GV.SC-01, GV.SC-06, GV.SC-09, GV.SC-10]
> ID.SC-02: [Withdrawn: Incorporated into GV.OC-02, GV.SC-03, GV.SC-04, GV.SC-07, ID.RA-10]
> ID.SC-03: [Withdrawn: Moved to GV.SC-05]
> ID.SC-04: [Withdrawn: Incorporated into GV.SC-07, ID.RA-10]
> ID.SC-05: [Withdrawn: Incorporated into GV.SC-08, ID.IM-02]

Scope: Verbatim column B for the 12 Category rows and the column C rows for the 18 withdrawn Subcategory rows of the IDENTIFY Function, all marked "[Withdrawn: …]" with the CSF 2.0 location each was moved to. Establishes that the export, unlike the PDF, prints the relocated CSF 1.1 elements explicitly and names their successors.

<span id="s6"></span>
> [GV.OC-01 — Subcategory cell] GV.OC-01: The organizational mission is understood and informs cybersecurity risk management
> [GV.OC-01 — Informative References cell]
> BXAIOS: Chapter 2 - Unify the Vision
> CCMv4.0: BCR-01
> CCMv4.0: BCR-07
> CRI Profile v2.0: GV.OC-01
> CRI Profile v2.0: GV.OC-01.01
> CSF v1.1: ID.BE-2
> CSF v1.1: ID.BE-3
> CoP: A3
> IRP: IRP-Sec-1
> ISO/IEC 27001:2022: Mandatory Clause:  4.1
> ISO/IEC 27001:2022: Mandatory Clause:  6.1,
> ISO/IEC 27001:2022: Mandatory Clause: 8.1
> ISO/IEC 27001:2022: Mandatory Clause: 8.2
> ISO/IEC 27001:2022: Mandatory Clause: 8.3
> ISO/IEC 27001:2022: Annex A Controls:
> NICE Framework: OG-WRL-002
> NICE Framework: OG-WRL-006
> NICE Framework: OG-WRL-007
> NICE Framework: OG-WRL-010
> NICE Framework: OG-WRL-015
> OWASP Top 10 LLM Applications: LLM06-2025
> OWASP Top 10 LLM Applications: LLM09-2025
> PCI DSS: 12.1.1
> SCF: RSK-01.1
> SCF: TDA-06.2
> SP 800-221A: GV.CT-5
> SP 800-221A: GV.CT-3
> SP 800-53 Rev 5.1.1: PM-11
> SP 800-53 Rev 5.2.0: PM-11
> SP-800-37 Rev 2: RMF Prepare Step (Organization & Mission/Business Levels): TASK P-2 Risk Management Strategy
> SP-800-37 Rev 2: RMF Prepare Step (Organization & Mission/Business Levels): TASK P-3 Risk Assessment—Organization
> SP-800-37 Rev 2: RMF Prepare Step (System Level): TASK P-8 Mission or Business Focus
> [PR.AA-05 — Subcategory cell] PR.AA-05: Access permissions, entitlements, and authorizations are defined in a policy, managed, enforced, and reviewed, and incorporate the principles of least privilege and separation of duties
> [PR.AA-05 — Informative References cell]
> AISVS, Version 1.01: v1.01-C1.2.1
> AISVS, Version 1.01: v1.01-C5.2.1
> AISVS, Version 1.01: v1.01-C5.2.2
> AISVS, Version 1.01: v1.01-C5.2.3
> AISVS, Version 1.01: v1.01-C5.2.4
> AISVS, Version 1.01: v1.01-C5.2.5
> AISVS, Version 1.01: v1.01-C5.2.6
> AISVS, Version 1.01: v1.01-C5.2.7
> AISVS, Version 1.01: v1.01-C8.1.3
> AISVS, Version 1.01: v1.01-C9.2.1
> AISVS, Version 1.01: v1.01-C9.2.2
> AISVS, Version 1.01: v1.01-C9.2.3
> AISVS, Version 1.01: v1.01-C9.2.4
> AISVS, Version 1.01: v1.01-C9.2.5
> AISVS, Version 1.01: v1.01-C9.2.6
> AISVS, Version 1.01: v1.01-C9.2.8
> AISVS, Version 1.01: v1.01-C9.2.9
> AISVS, Version 1.01: v1.01-C9.2.10
> AISVS, Version 1.01: v1.01-C9.2.11
> AISVS, Version 1.01: v1.01-C9.3.1
> AISVS, Version 1.01: v1.01-C9.3.3
> AISVS, Version 1.01: v1.01-C9.3.4
> AISVS, Version 1.01: v1.01-C9.5.1
> AISVS, Version 1.01: v1.01-C9.5.2
> AISVS, Version 1.01: v1.01-C9.5.3
> AISVS, Version 1.01: v1.01-C9.5.5
> AISVS, Version 1.01: v1.01-C9.5.6
> AISVS, Version 1.01: v1.01-C9.5.7
> AISVS, Version 1.01: v1.01-C9.6.2
> AISVS, Version 1.01: v1.01-C10.1.3
> AISVS, Version 1.01: v1.01-C10.2.4
> AISVS, Version 1.01: v1.01-C10.2.5
> AISVS, Version 1.01: v1.01-C10.4.9
> AISVS, Version 1.01: v1.01-C10.4.10
> AISVS, Version 1.01: v1.01-C10.4.20
> AISVS, Version 1.01: v1.01-C12.4.1
> BXAIOS: Chapter 6 - Install the Router
> CCMv4.0: CCC-04
> CCMv4.0: CEK-10
> CCMv4.0: CEK-11
> CCMv4.0: CEK-12
> CCMv4.0: CEK-13
> CCMv4.0: CEK-14
> CCMv4.0: CEK-15
> CCMv4.0: CEK-16
> CCMv4.0: CEK-17
> CCMv4.0: CEK-18
> CCMv4.0: CEK-19
> CCMv4.0: CEK-20
> CCMv4.0: CEK-21
> CCMv4.0: IAM-01
> CCMv4.0: IAM-03
> CCMv4.0: IAM-04
> CCMv4.0: IAM-05
> CCMv4.0: IAM-06
> CCMv4.0: IAM-07
> CCMv4.0: IAM-08
> CCMv4.0: IAM-09
> CCMv4.0: IAM-10
> CCMv4.0: IAM-11
> CCMv4.0: IAM-12
> CCMv4.0: IAM-16
> CCMv4.0: IVS-03
> CCMv4.0: IVS-06
> CCMv4.0: LOG-02
> CCMv4.0: LOG-04
> CCMv4.0: LOG-09
> CCMv4.0: UEM-05
> CCMv4.0: UEM-14
> CIS Controls v8.0: 3.3
> CIS Controls v8.0: 6.8
> CIS Controls v8.1: 3.3
> CIS Controls v8.1: 5.1
> CIS Controls v8.1: 6.8
> CRI Profile v2.0: PR.AA-05
> CRI Profile v2.0: PR.AA-05.01
> CRI Profile v2.0: PR.AA-05.02
> CRI Profile v2.0: PR.AA-05.03
> CRI Profile v2.0: PR.AA-05.04
> CSF v1.1: PR.AC-1
> CSF v1.1: PR.AC-3
> CSF v1.1: PR.AC-4
> Five Laws: Law II — Binding at Dispatch
> ISO/IEC 27001:2022: Mandatory Clause: None
> ISO/IEC 27001:2022: Annex A Controls: 5.1
> ISO/IEC 27001:2022: Annex A Controls: 5.3
> ISO/IEC 27001:2022: Annex A Controls: 5.14
> ISO/IEC 27001:2022: Annex A Controls: 5.15
> ISO/IEC 27001:2022: Annex A Controls: 5.16
> ISO/IEC 27001:2022: Annex A Controls: 5.17
> ISO/IEC 27001:2022: Annex A Controls: 5.18
> ISO/IEC 27001:2022: Annex A Controls: 8.2
> ISO/IEC 27001:2022: Annex A Controls: 8.3
> ISO/IEC 27001:2022: Annex A Controls: 8.5
> ISO/IEC 27001:2022: Annex A Controls: 8.18
> ISO/IEC 27001:2022: Control 5.15
> ISO/IEC 27001:2022: Control 5.18
> ISO/IEC 27001:2022: Control 8.2
> ISO/IEC 27001:2022: Control 8.3
> ISO/IEC 27001:2022: Control 8.4
> ISO/IEC 27001:2022: Control 8.18
> NICE Framework: DD-WRL-001
> NICE Framework: DD-WRL-004
> NICE Framework: IO-WRL-003
> NICE Framework: IO-WRL-005
> NICE Framework: OG-WRL-002
> NICE Framework: OG-WRL-013
> NICE Framework: OG-WRL-014
> NICE Framework: PD-WRL-004
> OWASP Top 10 LLM Applications: LLM01-2025
> OWASP Top 10 LLM Applications: LLM02-2025
> OWASP Top 10 LLM Applications: LLM06-2025
> OWASP Top 10 LLM Applications: LLM07-2025
> OWASP Top 10 LLM Applications: LLM08-2025
> OWASP Top 10 LLM Applications: LLM10-2025
> PCI DSS: 7.2.2
> PCI DSS: 7.2.4
> PCI DSS: 7.2.5.1
> PCI DSS: 8.2.6
> PCI DSS: 12.1.3
> PCI DSS: 8.1.1
> PCI DSS: 7.1.1
> PCI DSS: 7.2.1
> SCF: HRS-02
> SCF: HRS-11
> SCF: IAC-01
> SCF: IAC-01.2
> SCF: IAC-02
> SCF: IAC-03
> SCF: IAC-04
> SCF: IAC-05
> SCF: IAC-08
> SCF: IAC-21
> SDOS: SDOS-AD-01
> SDOS: SDOS-EN-02
> SDOS: SDOS-GV-01
> SDOS: SDOS-GV-05
> SP 800-171 Rev 3: 03.01.01
> SP 800-171 Rev 3: 03.01.02
> SP 800-171 Rev 3: 03.01.04
> SP 800-171 Rev 3: 03.01.05
> SP 800-171 Rev 3: 03.01.06
> SP 800-171 Rev 3: 03.01.07
> SP 800-171 Rev 3: 03.01.12
> SP 800-171 Rev 3: 03.01.16
> SP 800-171 Rev 3: 03.01.18
> SP 800-171 Rev 3: 03.13.08
> SP 800-171 Rev 3: 03.15.01
> SP 800-53 Rev 5.1.1: AC-01
> SP 800-53 Rev 5.1.1: AC-02
> SP 800-53 Rev 5.1.1: AC-03
> SP 800-53 Rev 5.1.1: AC-05
> SP 800-53 Rev 5.1.1: AC-06
> SP 800-53 Rev 5.1.1: AC-10
> SP 800-53 Rev 5.1.1: AC-16
> SP 800-53 Rev 5.1.1: AC-17
> SP 800-53 Rev 5.1.1: AC-18
> SP 800-53 Rev 5.1.1: AC-19
> SP 800-53 Rev 5.1.1: AC-24
> SP 800-53 Rev 5.1.1: IA-13
> SP 800-53 Rev 5.2.0: AC-01
> SP 800-53 Rev 5.2.0: AC-02
> SP 800-53 Rev 5.2.0: AC-03
> SP 800-53 Rev 5.2.0: AC-05
> SP 800-53 Rev 5.2.0: AC-06
> SP 800-53 Rev 5.2.0: AC-10
> SP 800-53 Rev 5.2.0: AC-16
> SP 800-53 Rev 5.2.0: AC-17
> SP 800-53 Rev 5.2.0: AC-18
> SP 800-53 Rev 5.2.0: AC-19
> SP 800-53 Rev 5.2.0: AC-24
> SP 800-53 Rev 5.2.0: IA-13
> SP 800-81r3: 3.1.1
> SSDF: PO.5.2
> SSDF: PS.1.1
> [PR.DS-11 — Subcategory cell] PR.DS-11: Backups of data are created, protected, maintained, and tested
> [PR.DS-11 — Informative References cell]
> AISVS, Version 1.01: v1.01-C3.3.2
> CCMv4.0: BCR-08
> CCMv4.0: CEK-18
> CCMv4.0: DSP-16
> CCMv4.0: DSP-19
> CCMv4.0: LOG-02
> CCMv4.0: LOG-09
> CIS Controls v8.0: 11.2
> CIS Controls v8.0: 11.3
> CIS Controls v8.0: 11.5
> CIS Controls v8.1: 11.2
> CIS Controls v8.1: 11.3
> CIS Controls v8.1: 11.5
> CRI Profile v2.0: PR.DS-11
> CRI Profile v2.0: PR.DS-11.01
> CSF v1.1: PR.IP-4
> IRP: IRP-Sec-6
> ISO/IEC 27001:2022: Mandatory Clause: None
> ISO/IEC 27001:2022: Annex A Controls: 8.13
> NICE Framework: DD-WRL-007
> NICE Framework: IO-WRL-002
> NICE Framework: IO-WRL-005
> NICE Framework: IO-WRL-006
> NICE Framework: PD-WRL-001
> OWASP Top 10 LLM Applications: LLM04-2025
> PCI DSS: 12.10.1
> PCI DSS: 9.4.7
> PCI DSS: 9.3.1.1
> PCI DSS: 9.4.1.1
> PCI DSS: 9.4.1.2
> SCF: BCD-11
> SCF: BCD-11.1
> SCF: BCD-11.5
> SCF: BCD-11.6
> SDOS: SDOS-IN-01
> SDOS: SDOS-IN-02
> SP 800-171 Rev 3: 03.08.09
> SP 800-53 Rev 5.1.1: CP-06
> SP 800-53 Rev 5.1.1: CP-09
> SP 800-53 Rev 5.2.0: CP-06
> SP 800-53 Rev 5.2.0: CP-09
> SSDF: PS.3.1
> [RS.AN-06 — Subcategory cell] RS.AN-06: Actions performed during an investigation are recorded, and the records' integrity and provenance are preserved
> [RS.AN-06 — Informative References cell]
> AISVS, Version 1.01: v1.01-C12.4.3
> CRI Profile v2.0: RS.AN-06
> CRI Profile v2.0: RS.AN-06.01
> CSF v1.1: RS.AN-3
> Guardian-SDK: GS-CF-02
> ISO/IEC 27001:2022: Mandatory Clause: None
> ISO/IEC 27001:2022: Annex A Controls: 5.28
> NICE Framework: IO-WRL-001
> NICE Framework: IO-WRL-002
> NICE Framework: IO-WRL-003
> NICE Framework: IO-WRL-006
> NICE Framework: PD-WRL-002
> NICE Framework: PD-WRL-003
> NICE Framework: PD-WRL-004
> PCI DSS: 10.3.2
> PCI DSS: 10.3.1
> PCI DSS: 10.3.3
> PCI DSS: 10.3.4
> PCI DSS: 10.6.1
> PCI DSS: 10.5.1
> SCF: IRO-02
> SCF: IRO-08
> SCF: IRO-09
> SDOS: SDOS-AU-01
> SDOS: SDOS-AU-03
> SP 800-171 Rev 3: 03.03.06
> SP 800-171 Rev 3: 03.06.01
> SP 800-171 Rev 3: 03.06.02
> SP 800-53 Rev 5.1.1: AU-07
> SP 800-53 Rev 5.1.1: IR-04
> SP 800-53 Rev 5.1.1: IR-06
> SP 800-53 Rev 5.2.0: AU-07
> SP 800-53 Rev 5.2.0: IR-04
> SP 800-53 Rev 5.2.0: IR-06
> [RC.RP-03 — Subcategory cell] RC.RP-03: The integrity of backups and other restoration assets is verified before using them for restoration
> [RC.RP-03 — Informative References cell]
> AI-SOC: AI-SOC-25
> AI-SOC: AI-SOC-23
> CCMv4.0: BCR-08
> CIS Controls v8.0: 11.5
> CIS Controls v8.1: 11.5
> CRI Profile v2.0: RC.RP-03
> CRI Profile v2.0: RC.RP-03.01
> ISO/IEC 27001:2022: Mandatory Clause: None
> ISO/IEC 27001:2022: Annex A Controls: 8.13
> NICE Framework: DD-WRL-002
> NICE Framework: IO-WRL-002
> NICE Framework: IO-WRL-005
> NICE Framework: OG-WRL-014
> NICE Framework: OG-WRL-015
> NICE Framework: PD-WRL-003
> OWASP Top 10 LLM Applications: LLM04-2025
> PCI DSS: 12.10.1
> PCI DSS: 5.3.2
> PCI DSS: 9.4.1.1
> PCI DSS: 9.4.1.2
> SCF: BCD-13
> SDOS: SDOS-IN-01
> SDOS: SDOS-IN-02
> SP 800-171 Rev 3: 03.08.09
> SP 800-53 Rev 5.1.1: CP-02
> SP 800-53 Rev 5.1.1: CP-04
> SP 800-53 Rev 5.1.1: CP-09
> SP 800-53 Rev 5.2.0: CP-02
> SP 800-53 Rev 5.2.0: CP-04
> SP 800-53 Rev 5.2.0: CP-09

Scope: Verbatim Subcategory cells and the complete Informative References cells for five CSF 2.0 Subcategories (GV.OC-01, PR.AA-05, PR.DS-11, RS.AN-06, RC.RP-03), with bracketed labels added by the author. Establishes the form of every crosswalk entry in the export — source label, colon, element identifier — and shows which sources are attached to these outcomes; the PCI DSS entries carry no version in the cell and the ISO/IEC 27001:2022 entries distinguish 'Mandatory Clause' from 'Annex A Controls'.

<span id="s7"></span>
> Informative References column, census of source labels over the 106 CSF 2.0 Subcategory rows (computed 2026-12-27): SP 800-53 Rev 5.2.0 = 740; SP 800-53 Rev 5.1.1 = 734; CCMv4.0 = 657; NICE Framework = 647; PCI DSS = 551; ISO/IEC 27001:2022 = 488; CRI Profile v2.0 = 405; SCF = 363; SP 800-171 Rev 3 = 310; AISVS, Version 1.01 = 255; SDOS = 183; OWASP Top 10 LLM Applications = 169; SP-800-37 Rev 2 = 166; CSF v1.1 = 156; AI-SOC = 82; SP 800-221A = 74; CIS Controls v8.1 = 62; CoP = 60; CIS Controls v8.0 = 60; SP 800-81r3 = 60; Guardian-SDK = 40; SSDF = 33; IRP = 15; BXAIOS = 7; Five Laws = 6. Labels present in the workbook with zero CSF 2.0 rows attached: none beyond this list. The strings 'AICPA', 'Trust Services', 'SOC 2' and 'ASVS' do not occur anywhere in the workbook's shared-string table; 'OWASP' occurs only as the label 'OWASP Top 10 LLM Applications'.

Scope: This span is the author's measurement of the fetched workbook, quoted as such. Establishes which external standards NIST's export attaches to the CSF 2.0 Core and how many lines each contributes, and that no AICPA TSC or OWASP ASVS crosswalk is present in it.

<span id="s8"></span>
> SP 800-53 Rev 5.2.0 column entries (computed 2026-12-27): all 106 CSF 2.0 Subcategories carry at least one entry; there are 213 distinct element identifiers — 193 base controls and 17 control enhancements (written in the zero-padded form AC-01 / CP-02(08)) — plus three family-level entries (CP, IR, PT). Checked against the OSCAL catalog card: every identifier resolves to a control or enhancement in that file; 193 of its 324 base controls are referenced and 131 are not; exactly one referenced base control is withdrawn there (RA-4). Families referenced: all 20.

Scope: This span is the author's measurement, quoted as such. Establishes the completeness and the limits of the SP 800-53 side of the export and that it points to the 5.2.0 revision of the catalog, including one withdrawn control.

<span id="s9"></span>
> ISO/IEC 27001:2022 column entries (computed 2026-12-27): present on all 106 Subcategory rows; 488 lines. Two spellings are used for Annex A controls — 'Annex A Controls: 5.1' and 'Control 5.1' — and together they enumerate 93 distinct Annex A control numbers (theme 5: 37, theme 6: 8, theme 7: 14, theme 8: 34); 99 Subcategories carry at least one Annex A number. 'Mandatory Clause:' entries use 26 distinct labels across clauses 4 to 10 (for example 4.2(a), 6.1.2, 8.3, 9.3, 10.2) plus the non-labels 'None' (54 lines), '6.11' and '6.13' (which do not follow the dotted sub-clause form of the others and are reproduced as given), and one combined label '7.1, 7.2'. Six lines read 'Annex A Controls: None' and three read 'Annex A Controls:' with nothing after the colon. GV.OC-01 additionally carries the trailing-comma typo 'Mandatory Clause:  6.1,' (two spaces after the colon), reproduced rather than silently corrected in the study's clause indexes.

Scope: This span is the author's measurement of the export, quoted as such. It reports which ISO/IEC 27001:2022 elements the export names and the irregularities in how it names them; it does not convey the standard's text, which is paywalled and was not read.

<span id="s10"></span>
> PCI DSS column entries (computed 2026-12-27): 101 of the 106 CSF 2.0 Subcategories carry at least one; 551 lines; 133 distinct requirement numbers in the form N.N.N or N.N.N.N (for example 1.1.1, 3.2.1, 9.4.7, 12.10.1), spanning requirement families 1 to 12. Every cell label is the bare 'PCI DSS' with no version; the version 4.0.1 is supplied only by the OLIR catalog record for the PCI mapping (referenceId 183, quoted in the OLIR card), not by this workbook.

Scope: This span is the author's measurement of the export, quoted as such. Establishes the reach of the PCI DSS side of the export and that the workbook itself does not state which PCI DSS version its numbers belong to.

<span id="s11"></span>
> CIS Controls v8.1 column entries (computed 2026-12-27): 48 of the 106 Subcategories carry at least one; 62 lines; 49 distinct Safeguard numbers across CIS Controls 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17; Safeguards referenced: 1.1, 1.2, 2.1, 2.2, 2.3, 2.5, 3.2, 3.3, 3.5, 3.7, 3.8, 3.10, 3.11, 3.12, 4.1, 4.2, 5.1, 5.6, 6.1, 6.2, 6.7, 6.8, 7.1, 7.2, 8.2, 8.11, 10.1, 10.7, 11.2, 11.3, 11.5, 12.2, 13.1, 14.1, 14.9, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 16.1, 17.2, 17.4, 17.6, 17.7, 17.8, 17.9. A separate label 'CIS Controls v8.0' carries 60 lines. No CIS Safeguard text is present in the workbook.

Scope: This span is the author's measurement of the export, quoted as such. Establishes the partial reach of the CIS side of the export (fewer than half of the Subcategories) and that the workbook carries both v8.0 and v8.1 labels; the Safeguard texts are gated and were not read.
