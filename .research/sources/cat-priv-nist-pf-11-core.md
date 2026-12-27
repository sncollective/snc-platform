---
kind: source
fetched: 2026-12-27T21:20:53Z
published: 2026-12-08
source_url: https://www.nist.gov/document/privacy-framework-11-core-xlsx
status: active
provenance: source-direct
---

# NIST Privacy Framework 1.1 Core — XLSX (NIST Privacy Framework Version 1.1 Core, December 8, 2026)

The machine-readable Core spreadsheet that NIST's programme page links as "Version 1.1 Core
(XLSX)". Fetched 2026-12-27 UTC from `https://www.nist.gov/document/privacy-framework-11-core-xlsx`,
which redirects to `https://www.nist.gov/system/files/documents/2026/12/08/NIST-Privacy-Framework-V1.1-Core.xlsx`
(HTTP 200, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, 119,019 bytes). The
workbook has one sheet ("Privacy Framework Core") whose header row is `Function | Category |
Subcategory`. A separate cell to the right of each Category carries the legend letter "A"
(CSF 2.0 text aligned with and adapted for the Privacy Framework — see the CSWP 40 card's legend
span) on 13 of the 24 Category rows (ID.BE-P, ID.RA-P, GV.PO-P, GV.RM-P, GV.OV-P, GV.RR-P,
GV.DE-P, GV.AT-P, PR.PO-P, PR.AA-P, PR.DS-P, PR.PS-P, PR.IR-P); the official Core PDF prints the
same letter beside both the Category and its first Subcategory. The Function rows IDENTIFY-P and
PROTECT-P also carry "A" beside the Function text (GOVERN-P, CONTROL-P and COMMUNICATE-P do not).
No Subcategory carries a marker other than those first-row letters. Parsed with Python `zipfile` +
`xml.etree` (no spreadsheet library). NIST's cell text contains word-processor soft hyphens
(U+00AD) and non-breaking spaces (U+00A0); these two invisible characters are normalised below
(removed / replaced by a space) and nothing else is changed. The PDF rendering of the Core
(`privacy-framework-11-core-pdf`, fetched the same minute) carries the identical 24 Category IDs
and 138 Subcategory IDs; the XLSX is quoted because its text is unline-broken.

**Counts verified from the sheet:** 5 Functions; 24 Category rows, of which 4 are withdrawn
(ID.DE-P, PR.AC-P, PR.MA-P, PR.PT-P), leaving 20 active Categories; 138 Subcategory rows, of
which 35 are withdrawn or "Moved to" pointers, leaving **103 active Subcategories**. Numbering is
intentionally non-sequential (CSWP 40 card, s8). Each Function is one span; within a span each
line is one sheet row in sheet order.

<span id="s1"></span>
> IDENTIFY-P (ID-P): Develop the organizational understanding to manage privacy risk for individuals arising from data processing.
> Inventory and Mapping (ID.IM-P): Data processing by systems, products, or services is understood and informs the management of privacy risk.
> ID.IM-P1: Systems/products/services that process data are inventoried.
> ID.IM-P2: Owners or operators (e.g., the organization or third parties such as service providers, partners, customers, and developers) and their roles with respect to the systems/products/services and components (e.g., internal or external) that process data are inventoried.
> ID.IM-P3: Categories of individuals (e.g., customers, employees or prospective employees, consumers) whose data are being processed are inventoried.
> ID.IM-P4: Data actions of the systems/products/services are inventoried.
> ID.IM-P5: The purposes for the data actions are inventoried.
> ID.IM-P6: Data elements within the data actions are inventoried.
> ID.IM-P7: The data processing environment is identified (e.g., geographic location, internal, cloud, third parties).
> ID.IM-P8: Data processing is mapped, illustrating the data actions and associated data elements for systems/products/services, including components; roles of the component owners/operators; and interactions of individuals or third parties with the systems/products/services.
> Business Environment (ID.BE-P): The organization’s mission, objectives, stakeholders, and activities are understood and prioritized; this information is used to inform privacy roles, responsibilities, and risk management decisions.
> ID.BE-P1: The organization’s role(s) in the data processing ecosystem are identified, communicated, and understood.
> ID.BE-P2: The organizational mission is identified, communicated, and understood and informs privacy risk management.
> ID.BE-P3: Systems/products/services that support organizational priorities are identified and key requirements communicated and understood.
> ID.BE-P4: Data processing ecosystem parties (e.g., service providers, customers, partners, product manufacturers, application developers) are identified and prioritized.
> ID.BE-P5: Objectives, capabilities, and services that stakeholders depend on or expect from the organization are identified, communicated, and understood.
> ID.BE-P6: Outcomes, capabilities, and services that the organization depends on are identified, communicated, and understood.
> Risk Assessment (ID.RA-P): The organization understands the privacy risks to individuals and how such privacy risks may create follow-on impacts on organizational operations, including mission, functions, other risk management priorities (e.g., compliance, financial), reputation, workforce, and culture.
> ID.RA-P1: Contextual factors related to the systems/products/services and the data actions are identified (e.g., demographic information and privacy interests or perceptions, data sensitivity and/or types, visibility of data processing to individuals and third parties).
> ID.RA-P2: This Subcategory has been WITHDRAWN to keep Privacy Framework 1.1 Core outcomes technology-neutral.
> ID.RA-P3: Potential problematic data actions and associated problems are identified and monitored.
> ID.RA-P4: Problematic data actions, likelihoods, and impacts are used to determine and prioritize risk.
> ID.RA-P5: Risk responses are identified, prioritized, and implemented.
> ID.RA-P6: Data processing ecosystem parties (e.g., service providers, customers, partners, product manufacturers, application developers) are assessed using a privacy risk assessment process.
> Data Processing Ecosystem Risk Management (ID.DE-P): Category is moved to Govern-P and renamed GV.DE-P.
> ID.DE-P1: Moved to GV.DE-P1
> ID.DE-P2: Moved to ID.BE-P4 and ID.RA-P6
> ID.DE-P3: Moved to GV.DE-P2
> ID.DE-P4: Moved to GV.DE-P3
> ID.DE-P5: Moved to GV.DE-P4

Scope: Function ID-P with its four Category rows (ID.IM-P, ID.BE-P, ID.RA-P and the withdrawn ID.DE-P) and 25 Subcategory rows, of which 19 are active outcomes; ID.RA-P2 is marked WITHDRAWN and the five ID.DE-P rows are 'Moved to' pointers. Establishes the inventory-and-risk-assessment outcomes that precede any privacy control selection. Subcategory wording is the XLSX text with soft hyphens and non-breaking spaces normalised.

<span id="s2"></span>
> GOVERN-P (GV-P): Develop and implement the organizational governance structure to enable an ongoing understanding of the organization’s risk management priorities that are informed by privacy risk.
> Governance Policies, Processes, and Procedures (GV.PO-P): The policies, processes, and procedures to manage and monitor the organization’s regulatory, legal, risk, environmental, and operational requirements are understood and inform the management of privacy risk.
> GV.PO-P1: Organizational privacy priorities and policies (e.g., conditions on data processing such as data uses or retention periods, individuals’ prerogatives with respect to data processing) are established, communicated, and enforced.
> GV.PO-P2: Processes to instill organizational privacy priorities within system/product/service development and operations are established and in place.
> GV.PO-P3: Moved to GV.RR-P2
> GV.PO-P4: Moved to GV.RR-P3
> GV.PO-P5: Legal, regulatory, and contractual requirements regarding privacy are understood and managed.
> GV.PO-P6: Governance and enterprise risk management policies, processes, and procedures address privacy risks.
> GV.PO-P7: Privacy procedures are included in human resources practices (e.g., deprovisioning, personnel screening).
> Risk Management Strategy (GV.RM-P): The organization’s priorities, constraints, risk tolerance and appetite, and assumptions are established and used to support operational risk decisions.
> GV.RM-P1: Risk management objectives and processes are established, managed, and agreed to by organizational stakeholders.
> GV.RM-P2: The organization’s risk appetite and risk tolerance are determined and communicated and are informed by the organization's role(s) in the data processing ecosystem.
> GV.RM-P3: Moved to GV.RM-P2
> GV.RM-P4: Strategic direction that describes appropriate risk response options is established and communicated.
> GV.RM-P5: Lines of communication across the organization are established for privacy risks, including risks from data processing ecosystem parties.
> GV.RM-P6: A standardized method for calculating, documenting, categorizing, and prioritizing privacy risks is established and communicated.
> GV.RM-P7: Strategic opportunities (i.e., positive risks) are characterized and included in organizational privacy risk discussions.
> Oversight (GV.OV-P): Results of organization-wide privacy risk management activities and performance are used to inform, improve, and adjust the risk management strategy.
> GV.OV-P1: Privacy risk management strategy outcomes are reviewed to inform and adjust strategy and direction.
> GV.OV-P2: The privacy risk management strategy is reviewed and adjusted to ensure coverage of organizational requirements and risks.
> GV.OV-P3: Organizational privacy risk management performance is measured and reviewed to confirm and adjust strategic direction.
> Roles, Responsibilities, and Authorities (GV.RR-P): Privacy roles, responsibilities, and authorities to foster accountability, performance assessment, and continuous improvement are established and communicated.
> GV.RR-P1: Organizational leadership is responsible and accountable for privacy risk and fosters a culture that is risk-aware, ethical, and continually improving.
> GV.RR-P2: Roles and responsibilities for the workforce are established with respect to privacy.
> GV.RR-P3: Privacy roles and responsibilities are established, communicated, understood, and coordinated with external stakeholders (e.g., service providers, customers, partners).
> GV.RR-P4: Adequate resources are allocated commensurate with privacy risk strategy, roles and responsibilities, and policies.
> Data Processing Ecosystem Risk Management (GV.DE-P): The organization’s priorities, constraints, risk tolerance, and assumptions are established and used to support processes and risk decisions associated with data processing ecosystem risk management.
> GV.DE-P1: Data processing ecosystem risk management strategy, objectives, policies, and processes are established and agreed to by organizational stakeholders.
> GV.DE-P2: Contracts with data processing ecosystem parties are used to implement appropriate measures designed to meet the objectives of an organization’s privacy program.
> GV.DE-P3: Interoperability frameworks or similar multi-party approaches are used to manage data processing ecosystem privacy risks.
> GV.DE-P4: Data processing ecosystem parties are routinely assessed using audits, test results, or other forms of evaluations to confirm they are meeting their contractual, interoperability framework, or other obligations.
> GV.DE-P5: Data processing ecosystem risk management is integrated into privacy and enterprise risk management, risk assessment, and improvement processes.
> Awareness and Training (GV.AT-P): The organization’s personnel are provided with privacy awareness and training so that they can perform their privacy-related tasks
> GV.AT-P1: Personnel are provided with awareness and training so that they possess the knowledge and skills to perform privacy-related tasks.
> GV.AT-P2: Individuals in specialized roles are provided with awareness and training so that they possess the knowledge and skills to perform privacy-related tasks.
> GV.AT-P3: Moved to GV.AT-P2
> GV.AT-P4: Moved to GV.AT-P2
> Monitoring and Review (GV.MT-P): The policies, processes, and procedures for ongoing review of the organization’s privacy posture are understood and inform the management of privacy risk.
> GV.MT-P1: Privacy risk is re-evaluated on an ongoing basis and as key factors, including the organization’s business environment (e.g., introduction of new technologies), governance (e.g., legal obligations, risk tolerance), data processing, and systems/products/services change.
> GV.MT-P2: Privacy priorities, policies, and training are reviewed, and any updates are communicated.
> GV.MT-P3: Policies, processes, and procedures for assessing compliance with legal requirements and privacy policies are established and in place.
> GV.MT-P4: Policies, processes, and procedures for communicating progress on managing privacy risks are established and in place.
> GV.MT-P5: Policies, processes, and procedures are established and in place to receive, analyze, and respond to problematic data actions disclosed to the organization from internal and external sources (e.g., internal discovery, privacy researchers, professional events).
> GV.MT-P6: Policies, processes, and procedures incorporate lessons learned from problematic data actions.
> GV.MT-P7: Policies, processes, and procedures for receiving, tracking, and responding to complaints, concerns, and questions from individuals about organizational privacy practices are established and in place.

Scope: Function GV-P with seven Category rows (GV.PO-P, GV.RM-P, GV.OV-P, GV.RR-P, GV.DE-P, GV.AT-P, GV.MT-P) and 37 Subcategory rows, of which 32 are active; GV.PO-P3, GV.PO-P4, GV.RM-P3, GV.AT-P3 and GV.AT-P4 are 'Moved to' pointers. Establishes the governance outcomes (policy, risk strategy, oversight, roles, third-party ecosystem contracts, training, monitoring) that correspond most closely to statutory accountability duties.

<span id="s3"></span>
> CONTROL-P (CT-P): Develop and implement appropriate activities to enable organizations or individuals to manage data with sufficient granularity to manage privacy risks.
> Data Processing Policies, Processes, and Procedures (CT.PO-P): Policies, processes, and procedures are maintained and used to manage data processing (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment) consistent with the organization’s risk strategy to protect individuals’ privacy.
> CT.PO-P1: Policies, processes, and procedures for authorizing data processing (e.g., organizational decisions, individual consent), revoking authorizations, and maintaining authorizations are established and in place.
> CT.PO-P2: Policies, processes, and procedures for enabling data review, transfer, sharing or disclosure, alteration, and deletion are established and in place (e.g., to maintain data quality, manage data retention).
> CT.PO-P3: Policies, processes, and procedures for enabling individuals’ data processing preferences and requests are established and in place.
> CT.PO-P4: A data life cycle is aligned with the system development lifecycle to support data management.
> Data Processing Management (CT.DM-P): Data are managed consistent with the organization’s risk strategy to protect individuals’ privacy, increase manageability, and enable the implementation of privacy principles (e.g., individual participation, data quality, data minimization).
> CT.DM-P1: Data elements can be accessed for review.
> CT.DM-P2: Data elements can be accessed for transmission or disclosure.
> CT.DM-P3: Data elements can be accessed for alteration.
> CT.DM-P4: Data elements can be accessed for deletion.
> CT.DM-P5: Data are destroyed according to policy.
> CT.DM-P6: Data are transmitted using standardized formats.
> CT.DM-P7: Mechanisms for transmitting processing permissions are established and in place.
> CT.DM-P8: Mechanisms for transmitting data elements in accordance with processing permissions are established and in place.
> CT.DM-P9: Log records are determined, documented, implemented, and reviewed in accordance with policy and incorporating the principle of data minimization.
> CT.DM-P10: Technical measures implemented to manage data processing are tested and assessed.
> CT.DM-P11: Stakeholder privacy preferences are included in algorithmic design objectives and outputs are evaluated against these preferences.
> Disassociated Processing (CT.DP-P): Data processing solutions increase disassociability consistent with the organization’s risk strategy to protect individuals’ privacy and enable implementation of privacy principles (e.g., data minimization).
> CT.DP-P1: Data are processed to limit observability, linkability, and singling out (e.g., data actions take place on local devices, privacy-preserving cryptography).
> CT.DP-P2: Data are processed to limit the identification of individuals (e.g., de-identification privacy techniques, tokenization).
> CT.DP-P3: Data are processed to limit the formulation of inferences about individuals’ behavior or activities (e.g., data processing is decentralized, distributed architectures).
> CT.DP-P4: System or device configurations permit selective collection or disclosure of data elements.
> CT.DP-P5: Attribute values are substituted with derived attribute values (e.g., providing an "age older than" statement rather than the actual age).

Scope: Function CT-P with three Category rows (CT.PO-P, CT.DM-P, CT.DP-P) and 20 active Subcategory rows; none withdrawn. Establishes the data-handling outcomes (authorisation, lifecycle, access/transmission, disassociability, de-identification) that correspond to data-minimisation, retention and individual-rights duties.

<span id="s4"></span>
> COMMUNICATE-P (CM-P): Develop and implement appropriate activities to enable organizations and individuals to have a reliable understanding and engage in a dialogue about how data are processed and associated privacy risks.
> Communication Policies, Processes, and Procedures (CM.PO-P): Policies, processes, and procedures are maintained and used to increase transparency of the organization’s data processing practices (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment) and associated privacy risks.
> CM.PO-P1: Transparency policies, processes, and procedures for communicating data processing purposes, practices, and associated privacy risks are established and in place.
> CM.PO-P2: Roles and responsibilities (e.g., public relations) for communicating data processing purposes, practices, and associated privacy risks are established.
> Data Processing Awareness (CM.AW-P): Individuals and organizations have reliable knowledge about data processing practices and associated privacy risks, and effective mechanisms are used and maintained to increase predictability consistent with the organization’s risk strategy to protect individuals’ privacy.
> CM.AW-P1: Mechanisms (e.g., notices, internal or public reports) for communicating data processing purposes, practices, associated privacy risks, and options for enabling individuals’ data processing preferences and requests are established and in place.
> CM.AW-P2: Mechanisms for obtaining feedback from individuals (e.g., surveys or focus groups) about data processing and associated privacy risks are established and in place.
> CM.AW-P3: System/product/service design enables data processing visibility.
> CM.AW-P4: Records of data disclosures and sharing are maintained and can be accessed for review or transmission/disclosure.
> CM.AW-P5: Data corrections or deletions can be communicated to individuals or organizations (e.g., data sources) in the data processing ecosystem.
> CM.AW-P6: Data provenance and lineage are maintained and can be accessed for review or transmission/disclosure.
> CM.AW-P7: Impacted individuals and organizations are notified about a privacy breach or event.
> CM.AW-P8: Individuals are provided with mitigation mechanisms (e.g., credit monitoring, consent withdrawal, data alteration or deletion) to address impacts of problematic data actions.

Scope: Function CM-P with two Category rows (CM.PO-P, CM.AW-P) and 10 active Subcategory rows; none withdrawn. Establishes the transparency and engagement outcomes (notices, feedback, individual participation in data processing) that correspond to privacy-notice and data-subject-request duties.

<span id="s5"></span>
> PROTECT-P (PR-P): Develop and implement appropriate data processing safeguards.
> Data Protection Policies, Processes, and Procedures (PR.PO-P): Security and privacy policies (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment), processes, and procedures are maintained and used to manage the protection of data.
> PR.PO-P1: Moved to PR.PS-P1
> PR.PO-P2: Moved to PR.PS-P1
> PR.PO-P3: Moved to PR.DS-P10
> PR.PO-P4: Moved to PR.IR-P2
> PR.PO-P5: Improvements to data protection policies, processes, and procedures are identified (e.g., from evaluations, security tests and exercises, execution of policies, processes, and procedures), communicated, and implemented.
> PR.PO-P6: Moved to PR.PO-P5
> PR.PO-P7: Incident response and recovery plans are established, communicated, tested, maintained, and improved.
> PR.PO-P8: Moved to PR.PO-P7
> PR.PO-P9: Moved to GV.PO-P7
> PR.PO-P10: Moved to PR.PS-P2
> Identity Management, Authentication, and Access Control (PR.AA-P): Access to data, devices, and systems is limited to authorized individuals, services, and hardware, and is managed commensurate with the assessed risk of unauthorized access.
> PR.AA-P1: Identities and credentials for authorized individuals, services, and hardware are managed by the organization.
> PR.AA-P2: Identities are proofed and bound to credentials based on the context of interactions.
> PR.AA-P3: Individuals, services, and hardware are authenticated commensurate with risk.
> PR.AA-P4: Identity assertions are protected, conveyed, and verified.
> PR.AA-P5: Access permissions, entitlements, and authorizations are defined in a policy, managed, enforced, and reviewed, and incorporate the principles of least privilege and separation of duties.
> PR.AA-P6: Physical access to data and devices is managed, monitored, and enforced commensurate with risk.
> Identity Management, Authentication, and Access Control (PR.AC-P): Category is withdrawn; Subcategories moved to PR.AA-P and PR.IR-P
> PR.AC-P1: Moved to PR.AA-P1
> PR.AC-P2: Moved to PR.AA-P6
> PR.AC-P3: Moved to PR.AA-P3, PR.AA-P5, and PR.IR-P1
> PR.AC-P4: Moved to PR.AA-P5
> PR.AC-P5: Moved to PR.IR-P1
> PR.AC-P6: Moved to PR.AA-P2
> Data Security (PR.DS-P): Data are managed consistent with the organization’s risk strategy to protect individuals’ privacy and maintain data confidentiality, integrity, and availability.
> PR.DS-P1: The confidentiality, integrity, and availability of data-at-rest are protected (e.g., encryption).
> PR.DS-P2: The confidentiality, integrity, and availability of data-in-transit are protected (e.g., encryption).
> PR.DS-P3: Systems/products/services and associated data are managed throughout their life cycle.
> PR.DS-P4: Moved to PR.IR-P4
> PR.DS-P5: Moved to PR.DS-P1, P2, and P9
> PR.DS-P6: Moved to PR.DS-P8
> PR.DS-P7: Moved to PR.IR-P1
> PR.DS-P8: The authenticity and integrity of hardware and software are assessed prior to acquisition and use.
> PR.DS-P9: The confidentiality, integrity, and availability of data-in-use are protected.
> PR.DS-P10: Backups of data are created, protected, maintained, and tested.
> Platform Security (PR.PS-P): The hardware, software (e.g., firmware, operating systems, applications), and services of physical and virtual platforms and associated data are managed consistent with the organization’s risk strategy to protect individuals' privacy and maintain data confidentiality, integrity, and availability.
> PR.PS-P1: Configuration management practices are established and applied.
> PR.PS-P2: Software is maintained, replaced, and removed commensurate with risk.
> PR.PS-P3: Hardware is maintained, replaced, and removed commensurate with risk.
> PR.PS-P4: Installation and execution of unauthorized software are prevented.
> Technology Infrastructure Resilience (PR.IR-P): Security architectures are managed with the organization’s risk strategy to protect individuals' privacy and maintain data confidentiality, integrity, and availability.
> PR.IR-P1: Networks and environments are protected from unauthorized logical access and usage.
> PR.IR-P2: The organization’s technology assets, including associated data, are protected from environmental threats.
> PR.IR-P3: Mechanisms are implemented to achieve resilience requirements in normal and adverse situations.
> PR.IR-P4: Adequate resource capacity to ensure availability is maintained.
> Maintenance (PR.MA-P): Category is withdrawn; Subcategories moved to PR.PS-P
> PR.MA-P1: Moved to PR.PS-P2 and P3
> PR.MA-P2: Moved to PR.PS-P2 and P3
> Protective Technology (PR.PT-P): Category is withdrawn; Subcategories moved to PR.AA-P, PR.PS-P, and PR.IR-P
> PR.PT-P1: Moved to PR.PS-P1
> PR.PT-P2: Moved to PR.PS-P1
> PR.PT-P3: Moved to PR.AA-P6 and PR.IR-P1
> PR.PT-P4: Moved to PR.IR-P3

Scope: Function PR-P with eight Category rows (PR.PO-P, PR.AA-P, PR.DS-P, PR.PS-P, PR.IR-P and the withdrawn PR.AC-P, PR.MA-P, PR.PT-P) and 46 Subcategory rows, of which 22 are active; 24 rows are 'Moved to' pointers. Establishes the safeguard outcomes (data protection management, identity/access control, data security, platform security, resilience) that correspond to security-of-processing and breach duties.
