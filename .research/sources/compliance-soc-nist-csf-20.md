---
kind: source
fetched: 2026-12-26T13:48:00Z
published: 2024-02-26
source_url: https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf
status: active
provenance: source-direct
---

# NIST Cybersecurity Framework (CSF) 2.0 — NIST CSWP 29

PDF fetched via HTTP on 2026-12-26 UTC from `https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf` (1,518,858 bytes; the DOI `https://doi.org/10.6028/NIST.CSWP.29` resolves to the same file). Text extracted with `pdftotext`; words hyphenated across line breaks in the PDF are rejoined below (for example "high-level", "one-size-fits-all"). Page references are PDF page numbers with the printed page number in parentheses where one exists.

<span id="s1"></span>
> The NIST Cybersecurity Framework (CSF) 2.0 provides guidance to industry, government agencies, and other organizations to manage cybersecurity risks. It offers a taxonomy of high-level cybersecurity outcomes that can be used by any organization — regardless of its size, sector, or maturity — to better understand, assess, prioritize, and communicate its cybersecurity efforts. The CSF does not prescribe how outcomes should be achieved. Rather, it links to online resources that provide additional guidance on practices and controls that could be used to achieve those outcomes.

Scope: Verbatim Abstract, PDF page 2 (printed page i). Establishes what CSF 2.0 is — an outcome taxonomy for any size of organization — and that it is non-prescriptive about how outcomes are achieved.

<span id="s2"></span>
> The Cybersecurity Framework (CSF) 2.0 is designed to help organizations of all sizes and sectors — including industry, government, academia, and nonprofit — to manage and reduce their cybersecurity risks. It is useful regardless of the maturity level and technical sophistication of an organization’s cybersecurity programs. Nevertheless, the CSF does not embrace a one-size-fits-all approach. Each organization has both common and unique risks, as well as varying risk appetites and tolerances, specific missions, and objectives to achieve those missions. By necessity, the way organizations implement the CSF will vary.

Scope: Verbatim Preface, PDF page 5 (printed page iv). Establishes NIST's stated applicability to small and nonprofit organizations and that implementation varies; it is a statement of intent, not evidence of outcome for any organization.

<span id="s3"></span>
> Although not prescriptive, the CSF assists its users in learning about and selecting specific outcomes. Suggestions for how specific outcomes may be achieved are provided in an expanding suite of online resources that complement the CSF, including a series of Quick Start Guides (QSGs). [...] Building on previous versions, CSF 2.0 contains new features that highlight the importance of governance and supply chains. Special attention is paid to the QSGs to ensure that the CSF is relevant and readily accessible by smaller organizations as well as their larger counterparts. NIST now provides Implementation Examples and Informative References, which are available online and updated regularly. Creating current and target state Organizational Profiles helps organizations to compare where they are versus where they want or need to be and allows them to implement and assess security controls more quickly.

Scope: Verbatim Preface, PDF page 5 (printed page iv), two passages with intervening sentences about tools and the "CSF portfolio" elided. Establishes that governance and supply chain are the 2.0 additions, that Quick Start Guides target smaller organizations, and that "how" lives in online resources rather than the PDF.

<span id="s4"></span>
> CSF Core, the nucleus of the CSF, which is a taxonomy of high-level cybersecurity outcomes that can help any organization manage its cybersecurity risks. The CSF Core components are a hierarchy of Functions, Categories, and Subcategories that detail each outcome. [...] CSF Organizational Profiles, which are a mechanism for describing an organization’s current and/or target cybersecurity posture in terms of the CSF Core’s outcomes. [...] CSF Tiers, which can be applied to CSF Organizational Profiles to characterize the rigor of an organization’s cybersecurity risk governance and management practices. [...] This document describes what desirable outcomes an organization can aspire to achieve. It does not prescribe outcomes nor how they may be achieved.

Scope: Verbatim Section 1, PDF page 6 (printed page 1), the three component bullets and the following paragraph, elided. Establishes the three components (Core, Profiles, Tiers) and that NIST prescribes neither outcomes nor methods.

<span id="s5"></span>
> The CSF should be used in conjunction with other resources (e.g., frameworks, standards, guidelines, leading practices) to better manage cybersecurity risks and inform the overall management of information and communications technology (ICT) risks at an enterprise level. The CSF is a flexible framework that is intended to be tailored for use by all organizations regardless of size.

Scope: Verbatim Section 1, PDF page 7 (printed page 2). Establishes NIST's position that the CSF is meant to be used alongside other frameworks and tailored per organization.

<span id="s6"></span>
> Appendix A is the CSF Core — a set of cybersecurity outcomes arranged by Function, then Category, and finally Subcategory, as depicted in Fig. 1. These outcomes are not a checklist of actions to perform; specific actions taken to achieve an outcome will vary by organization and use case, as will the individual responsible for those actions. Additionally, the order and size of Functions, Categories, and Subcategories in the Core does not imply the sequence or importance of achieving them.

Scope: Verbatim Section 2, PDF page 8 (printed page 3). Establishes that the Core outcomes are not a checklist and carry no inherent priority ordering.

<span id="s7"></span>
> The CSF Core Functions — GOVERN, IDENTIFY, PROTECT, DETECT, RESPOND, and RECOVER — organize cybersecurity outcomes at their highest level.
>
> GOVERN (GV) — The organization’s cybersecurity risk management strategy, expectations, and policy are established, communicated, and monitored.
>
> PROTECT (PR) — Safeguards to manage the organization’s cybersecurity risks are used. [...] Outcomes covered by this Function include identity management, authentication, and access control; awareness and training; data security; platform security (i.e., securing the hardware, software, and services of physical and virtual platforms); and the resilience of technology infrastructure.
>
> RESPOND (RS) — Actions regarding a detected cybersecurity incident are taken. RESPOND supports the ability to contain the effects of cybersecurity incidents. Outcomes within this Function cover incident management, analysis, mitigation, reporting, and communication.

Scope: Verbatim Section 2, PDF pages 8–9 (printed pages 3–4), selected Function definitions with the IDENTIFY, DETECT and RECOVER definitions and explanatory sentences elided. Establishes the six Functions and the subject matter PROTECT and RESPOND cover.

<span id="s8"></span>
> The Functions should be addressed concurrently. Actions that support GOVERN, IDENTIFY, PROTECT, and DETECT should all happen continuously, and actions that support RESPOND and RECOVER should be ready at all times and happen when cybersecurity incidents occur.

Scope: Verbatim Section 2, PDF page 10 (printed page 5). Establishes that incident response and recovery readiness is a standing requirement in NIST's model, not a one-time project.

<span id="s9"></span>
> A CSF Organizational Profile describes an organization’s current and/or target cybersecurity posture in terms of the Core’s outcomes. [...] A Current Profile specifies the Core outcomes that an organization is currently achieving (or attempting to achieve) and characterizes how or to what extent each outcome is being achieved. [...] A Target Profile specifies the desired outcomes that an organization has selected and prioritized for achieving its cybersecurity risk management objectives.

Scope: Verbatim Section 3.1, PDF page 11 (printed page 6). Establishes the Current/Target Profile mechanism for self-assessment and prioritization.

<span id="s10"></span>
> There are additional uses for Organizational Profiles. For example, a Current Profile can be used to document and communicate the organization’s cybersecurity capabilities and known opportunities for improvement with external stakeholders, such as business partners or prospective customers.

Scope: Verbatim Section 3.1, PDF page 12 (printed page 7). Establishes that NIST contemplates a self-authored Current Profile as an outward communication to prospective customers — a non-attestation alternative to a third-party report.

<span id="s11"></span>
> Tiers characterize the rigor of an organization’s cybersecurity risk governance and management practices, and they provide context for how an organization views cybersecurity risks and the processes in place to manage those risks. The Tiers, as shown in Fig. 4 and notionally illustrated in Appendix B, reflect an organization’s practices for managing cybersecurity risk as Partial (Tier 1), Risk Informed (Tier 2), Repeatable (Tier 3), and Adaptive (Tier 4).
>
> Tiers should complement an organization’s cybersecurity risk management methodology rather than replace it. [...] Progression to higher Tiers is encouraged when risks or mandates are greater or when a cost-benefit analysis indicates a feasible and cost-effective reduction of negative cybersecurity risks.

Scope: Verbatim Section 3.2, PDF pages 12–13 (printed pages 7–8). Establishes the four Tiers and that NIST ties Tier progression to risk and cost-benefit rather than to a universal target.

<span id="s12"></span>
> Application of the organizational cybersecurity risk strategy is managed in an ad hoc manner. There is limited awareness of cybersecurity risks at the organizational level. Prioritization is ad hoc and not formally based on objectives or threat environment. The organization implements cybersecurity risk management on an irregular, case-by-case basis. The organization may not have processes that enable cybersecurity information to be shared within the organization. The organization is generally unaware of the cybersecurity risks associated with its suppliers and the products and services it acquires and uses.

Scope: Verbatim from Table 2 "Notional Illustration of the CSF Tiers", Tier 1 (Partial) row, PDF page 29 (printed page 24); table cells are run together here in reading order. Establishes the baseline description of the lowest Tier.

<span id="s13"></span>
> The organization’s risk management practices are formally approved and expressed as policy. [...] Risk-informed policies, processes, and procedures are defined, implemented as intended, and reviewed. Consistent methods are in place to respond effectively to changes in risk. [...] The organization risk strategy is informed by the cybersecurity risks associated with its suppliers and the products and services it acquires and uses. Personnel formally act upon those risks through mechanisms such as written agreements to communicate baseline requirements, governance structures (e.g., risk councils), and policy implementation and monitoring. These actions are implemented consistently and as intended and are continuously monitored and reviewed.

Scope: Verbatim from Table 2, Tier 3 (Repeatable) row, PDF pages 29–30 (printed pages 24–25); the Tier 3 row's supplier cell continues onto page 30. Establishes what "Repeatable" means in NIST's notional illustration — approved policy, reviewed procedures, and formal supplier-risk handling — which is the Tier at which written vendor agreements appear.

<span id="s14"></span>
> GV.PO-02: Policy for managing cybersecurity risks is reviewed, updated, communicated, and enforced to reflect changes in requirements, threats, technology, and organizational mission
>
> GV.OV-03: Organizational cybersecurity risk management performance is evaluated and reviewed for adjustments needed
>
> GV.SC-04: Suppliers are known and prioritized by criticality
>
> GV.SC-06: Planning and due diligence are performed to reduce risks before entering into formal supplier or other third-party relationships
>
> GV.SC-07: The risks posed by a supplier, their products and services, and other third parties are understood, recorded, prioritized, assessed, responded to, and monitored over the course of the relationship
>
> GV.SC-08: Relevant suppliers and other third parties are included in incident planning, response, and recovery activities
>
> ID.AM-02: Inventories of software, services, and systems managed by the organization are maintained
>
> ID.AM-04: Inventories of services provided by suppliers are maintained
>
> ID.RA-07: Changes and exceptions are managed, assessed for risk impact, recorded, and tracked
>
> ID.IM-04: Incident response plans and other cybersecurity plans that affect operations are established, communicated, maintained, and improved

Scope: Verbatim Subcategory texts from Appendix A (CSF Core), PDF pages 22–24 (printed pages 17–19), selected and reordered by topic. Establishes the outcome-level language CSF 2.0 uses for policy review, performance review, supplier inventory and due diligence, software/service inventories, change and exception tracking, and incident response plan maintenance. These are outcomes, not procedures; NIST does not specify a review cadence here.

<span id="s15"></span>
> PR.AA-05: Access permissions, entitlements, and authorizations are defined in a policy, managed, enforced, and reviewed, and incorporate the principles of least privilege and separation of duties
>
> PR.DS-11: Backups of data are created, protected, maintained, and tested
>
> PR.PS-01: Configuration management practices are established and applied
>
> PR.PS-04: Log records are generated and made available for continuous monitoring
>
> PR.PS-06: Secure software development practices are integrated, and their performance is monitored throughout the software development life cycle
>
> DE.CM-06: External service provider activities and services are monitored to find potentially adverse events
>
> DE.CM-09: Computing hardware and software, runtime environments, and their data are monitored to find potentially adverse events
>
> DE.AE-08: Incidents are declared when adverse events meet the defined incident criteria
>
> RS.MA-01: The incident response plan is executed in coordination with relevant third parties once an incident is declared
>
> RS.AN-06: Actions performed during an investigation are recorded, and the records’ integrity and provenance are preserved
>
> RS.CO-02: Internal and external stakeholders are notified of incidents
>
> RC.RP-03: The integrity of backups and other restoration assets is verified before using them for restoration

Scope: Verbatim Subcategory texts from Appendix A (CSF Core), PDF pages 25–28 (printed pages 20–23), selected and reordered by topic. Establishes the CSF 2.0 outcomes for access reviews (PR.AA-05 "reviewed"), tested backups, configuration management, log generation for monitoring, secure development practices, monitoring of external providers, incident declaration and response execution, investigation records, stakeholder notification, and backup-integrity verification before restore. These are outcome statements; NIST does not specify tools, cadence or evidence here.

<span id="s16"></span>
> Informative References are mappings that indicate relationships between the Core and various standards, guidelines, regulations, and other content. [...] Implementation Examples provide notional examples of concise, action-oriented steps to help achieve the outcomes of the Subcategories. Verbs used to express Examples include share, document, develop, perform, monitor, analyze, assess, and exercise. The Examples are not a comprehensive list of all actions that could be taken by an organization to achieve an outcome, nor do they represent a baseline of required actions to address cybersecurity risks. [...] Quick-Start Guides (QSGs) are brief documents on specific CSF-related topics and are often tailored to specific audiences.

Scope: Verbatim Section 4, PDF page 14 (printed page 9), selected sentences. Establishes that cross-standard mappings (Informative References) and implementation examples are online resources, not part of the PDF, and that Implementation Examples are explicitly not a required baseline.

<span id="s17"></span>
> Small organizations by their nature may monitor risk at the enterprise level, while larger companies may maintain separate risk management efforts integrated into the ERM.
>
> Given the complex and interconnected relationships in this ecosystem, supply chain risk management (SCRM) is critical for organizations. Cybersecurity SCRM (C-SCRM) is a systematic process for managing exposure to cybersecurity risk throughout supply chains and developing appropriate response strategies, policies, processes, and procedures. The Subcategories within the CSF C-SCRM Category [GV.SC] provide a connection between outcomes that focus purely on cybersecurity and those that focus on C-SCRM.

Scope: Verbatim Section 5.2, PDF page 17 (printed page 12) for the first sentence and PDF pages 18–19 (printed pages 13–14) for the second passage, which crosses a page break. Establishes NIST's acknowledgement of small-organization risk practice and the role of the GV.SC Category.

<span id="s18"></span>
> The numbering of the Subcategories is intentionally not sequential; gaps in numbering indicate CSF 1.1 Subcategories that were relocated in CSF 2.0. [...] The CSF Core, Informative References, and Implementation Examples are available on the CSF 2.0 website and through the CSF 2.0 Reference Tool, which allows users to explore them and export them in human- and machine-readable formats.

Scope: Verbatim Appendix A, PDF page 20 (printed page 15), with the Table 1 list of Function/Category identifiers between the two passages. Establishes the Core's structure (22 Categories across six Functions per Table 1) and that per-Subcategory Informative References are maintained online. A full-text search of the extracted PDF on 2026-12-26 found no occurrence of "ISO/IEC 27001", "CIS", "OWASP", "AICPA", "SOC 2" or "Trust Services"; the PDF therefore provides no CSF-to-ISO, CSF-to-ASVS or CSF-to-AICPA mapping itself.

<span id="s19"></span>
> The CSF is designed to be used by organizations of all sizes and sectors, including industry, government, academia, and nonprofit organizations, regardless of the maturity level of their cybersecurity programs. The CSF is a foundational resource that may be adopted voluntarily and through governmental policies and mandates.

Scope: Verbatim Section 1, PDF page 7 (printed page 2). Establishes NIST's adoption framing: adoption may be voluntary or occur through governmental policies and mandates. It does not prescribe an adoption route, and this passage neither establishes nor disclaims a third-party certification mechanism.
