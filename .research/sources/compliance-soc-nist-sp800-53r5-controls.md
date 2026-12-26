---
kind: source
fetched: 2026-12-26T14:15:00Z
published: 2020-09 (includes updates as of 2020-12-10)
source_url: https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf
status: active
provenance: source-direct
---

# NIST SP 800-53 Rev. 5 — control statements for the operational areas in question

PDF fetched via HTTP on 2026-12-26 UTC from `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf` (6,073,678 bytes; DOI `10.6028/NIST.SP.800-53r5`). Title: "Security and Privacy Controls for Information Systems and Organizations", Revision 5, September 2020, "INCLUDES UPDATES AS OF 12-10-2020". Text extracted with `pdftotext`; control statements are quoted verbatim (line-wrap artifacts from page headers removed), with NIST's bracketed assignment notation preserved. These controls are the "Informative References" NIST's CSF points to for achieving outcomes (see the CSF 2.0 card); each control is a template the adopting organization tailors.

<span id="s1"></span>
> AC-6 LEAST PRIVILEGE Control: Employ the principle of least privilege, allowing only authorized accesses for users (or processes acting on behalf of users) that are necessary to accomplish assigned organizational tasks.
>
> PS-4 PERSONNEL TERMINATION Control: Upon termination of individual employment: a. Disable system access within [Assignment: organization-defined time period]; b. Terminate or revoke any authenticators and credentials associated with the individual; [...]

Scope: Verbatim control statements (flow-text lines 4453 and 16215; PS-4 items c–e elided). Establishes NIST's baseline access-control statements: least privilege, and disabling access and revoking credentials on termination within an organization-defined period — the control templates behind an access-review and de-provisioning practice.

<span id="s2"></span>
> AU-12 AUDIT RECORD GENERATION Control: a. Provide audit record generation capability for the event types the system is capable of auditing as defined in AU-2a on [Assignment: organization-defined system components]; b. Allow [Assignment: organization-defined personnel or roles] to select the event types that are to be logged by specific components of the system; and c. Generate audit records for the event types defined in AU-2c that include the audit record content defined in AU-3.
>
> AU-6 AUDIT RECORD REVIEW, ANALYSIS, AND REPORTING Control: a. Review and analyze system audit records [Assignment: organization-defined frequency] for indications of [Assignment: organization-defined inappropriate or unusual activity] and the potential impact of the inappropriate or unusual activity; b. Report findings to [Assignment: organization-defined personnel or roles]; and c. Adjust the level of audit record review, analysis, and reporting within the system when there is a change in risk based on law enforcement information, intelligence information, or other credible sources of information.
>
> AU-9 PROTECTION OF AUDIT INFORMATION Control: a. Protect audit information and audit logging tools from unauthorized access, modification, and deletion; and b. Alert [Assignment: organization-defined personnel or roles] upon detection of unauthorized access, modification, or deletion of audit information.
>
> SI-4 SYSTEM MONITORING Control: a. Monitor the system to detect: 1. Attacks and indicators of potential attacks in accordance with the following monitoring objectives: [Assignment: organization-defined monitoring objectives]; and 2. Unauthorized local, network, and remote connections; [...]

Scope: Verbatim control statements (flow-text lines 7020, 6570, 6807 and 23025; SI-4 items beyond a.2 elided; a page header inside AU-12 removed). Establishes the operational logging chain in NIST's control language — generate records, review them at a defined frequency and report findings, protect the records and alert on tampering, and monitor for attacks — where cadence and recipients are the organization's assignment, not NIST's.

<span id="s3"></span>
> CM-3 CONFIGURATION CHANGE CONTROL Control: a. Determine and document the types of changes to the system that are configuration-controlled; b. Review proposed configuration-controlled changes to the system and approve or disapprove such changes with explicit consideration for security and privacy impact analyses; c. Document configuration change decisions associated with the system; d. Implement approved configuration-controlled changes to the system; [...]
>
> CM-4 IMPACT ANALYSES Control: Analyze changes to the system to determine potential security and privacy impacts prior to change implementation.
>
> RA-5 VULNERABILITY MONITORING AND SCANNING Control: a. Monitor and scan for vulnerabilities in the system and hosted applications [Assignment: organization-defined frequency and/or randomly in accordance with organization-defined process] and when new vulnerabilities potentially affecting the system are identified and reported; [...]
>
> SI-2 FLAW REMEDIATION Control: a. Identify, report, and correct system flaws; b. Test software and firmware updates related to flaw remediation for effectiveness and potential side effects before installation; c. Install security-relevant software and firmware updates within [Assignment: organization-defined time period] of the release of the updates; and d. Incorporate flaw remediation into the organizational configuration management process.

Scope: Verbatim control statements (flow-text lines 8306, 8475, 17369 and 22784; CM-3 items e–f and RA-5 items beyond a elided; page headers removed). Establishes NIST's change-management template (define controlled change types, review and approve with security impact analysis, document decisions, implement) and the companion vulnerability and patch-management controls with organization-defined cadence.

<span id="s4"></span>
> IR-8 INCIDENT RESPONSE PLAN Control: a. Develop an incident response plan that: 1. Provides the organization with a roadmap for implementing its incident response capability; 2. Describes the structure and organization of the incident response capability; 3. Provides a high-level approach for how the incident response capability fits into the overall organization; 4. Meets the unique requirements of the organization, which relate to mission, size, structure, and functions; [...]
>
> IR-4 INCIDENT HANDLING Control: a. Implement an incident handling capability for incidents that is consistent with the incident response plan and includes preparation, detection and analysis, containment, eradication, and recovery; b. Coordinate incident handling activities with contingency planning activities; c. Incorporate lessons learned from ongoing incident handling activities into incident response procedures, training, and testing, and implement the resulting changes accordingly; and d. Ensure the rigor, intensity, scope, and results of incident handling activities are comparable and predictable across the organization.

Scope: Verbatim control statements (flow-text lines 11972 and 11580; IR-8 items beyond 4 elided; page headers removed). Establishes NIST's incident-response templates: a plan sized to the organization, and a handling capability with a defined life cycle and lessons-learned feedback.

<span id="s5"></span>
> CP-2 CONTINGENCY PLAN Control: a. Develop a contingency plan for the system that: 1. Identifies essential mission and business functions and associated contingency requirements; 2. Provides recovery objectives, restoration priorities, and metrics; 3. Addresses contingency roles, responsibilities, assigned individuals with contact information; 4. Addresses maintaining essential mission and business functions despite a system disruption, compromise, or failure; [...]
>
> CP-9 SYSTEM BACKUP Control: a. Conduct backups of user-level information contained in [Assignment: organization-defined system components] [Assignment: organization-defined frequency consistent with recovery time and recovery point objectives]; b. Conduct backups of system-level information contained in the system [Assignment: organization-defined frequency consistent with recovery time and recovery point objectives]; c. Conduct backups of system documentation, including security- and privacy-related documentation [Assignment: organization-defined frequency consistent with recovery time and recovery point objectives]; and d. Protect the confidentiality, integrity, and availability of backup information.
>
> CP-10 SYSTEM RECOVERY AND RECONSTITUTION Control: Provide for the recovery and reconstitution of the system to a known state within [Assignment: organization-defined time period consistent with recovery time and recovery point objectives] after a disruption, compromise, or failure.

Scope: Verbatim control statements (flow-text lines 9381, 10023 and 10163; CP-2 items beyond 4 elided; page headers removed). Establishes NIST's backup and recovery templates: a contingency plan with recovery objectives and metrics, backups of user-level, system-level and documentation information at a frequency set by recovery time and recovery point objectives, protection of backup information, and restoration to a known state within a defined period — the recovery objectives are the organization's to set.

<span id="s6"></span>
> SA-9 EXTERNAL SYSTEM SERVICES Control: a. Require that providers of external system services comply with organizational security and privacy requirements and employ the following controls: [Assignment: organization-defined controls]; b. Define and document organizational oversight and user roles and responsibilities with regard to external system services; and c. Employ the following processes, methods, and techniques to monitor control compliance by external service providers on an ongoing basis: [Assignment: organization-defined processes, methods, and techniques].
>
> SR-3 SUPPLY CHAIN CONTROLS AND PROCESSES Control: a. Establish a process or processes to identify and address weaknesses or deficiencies in the supply chain elements and processes of [Assignment: organization-defined system or system component] in coordination with [Assignment: organization-defined supply chain personnel]; [...]

Scope: Verbatim control statements (flow-text lines 19170 and 24788; SR-3 items b–c elided; a page header removed). Establishes NIST's third-party and supply-chain templates: require providers to meet the organization's requirements, document oversight roles, and monitor provider compliance on an ongoing basis.
