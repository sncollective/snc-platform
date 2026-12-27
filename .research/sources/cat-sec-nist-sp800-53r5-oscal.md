---
kind: source
fetched: 2026-12-27T21:19:51Z
version: "NIST_SP-800-53_rev5_catalog.json — OSCAL-format catalog, metadata version 5.2.0 (title 'Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.2.0 Controls and SP 800-53A Rev 5.2.0 Assessment Procedures'), metadata last-modified 2026-10-22T11:30:00Z, oscal-version 1.2.3 (sha256 64ca6b4161de51ab6af098a7d101d326f14c95e1abf721396cd8a049e8115eeb)"
source_url: https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json
status: active
provenance: source-direct
---

# NIST SP 800-53 Rev. 5 — the official OSCAL catalog (version 5.2.0)

JSON fetched via HTTP on 2026-12-27 UTC from the `usnistgov/oscal-content` repository path named above on the `main` branch (HTTP 200, 10,448,237 bytes). The file is the machine-readable NIST catalog; its `metadata.version` is **5.2.0**, an electronic revision newer than the September 2020 print document (whose cover reads "INCLUDES UPDATES AS OF 12-10-2020"). Control identifiers below are the catalog's non-zero-padded `label` property (AC-1, SC-39) and its enhancement labels (AC-2(1)); the file's own `id` fields use the OSCAL dot form (ac-2.1). Withdrawal is encoded as a property `{"name": "status", "value": "withdrawn"}` on the control or enhancement, with `links` of relation `incorporated-into` or `moved-to` naming the successor. Each family span lists every base control in that family as `LABEL  Title` followed by `[withdrawn → successors]` where applicable; each label/title pair and each withdrawal marker is checked programmatically against the file.

<span id="s1"></span>
> "title": "Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.2.0 Controls and SP 800-53A Rev 5.2.0 Assessment Procedures",
> "last-modified": "2026-10-22T11:30:00.00000-00:00",
> "version": "5.2.0",
> "oscal-version": "1.2.3",

Scope: Verbatim JSON lines from the catalog's `metadata` object (the first occurrence of each key, whitespace-normalised; `last-modified` and `version` here are the catalog's top-level values, not the entries of the `revisions` array). Establishes that the fetched catalog declares itself version 5.2.0 with a 2026-10-22 modification date and OSCAL 1.2.3.

<span id="s2"></span>
> 5.1.1 | 2023-10-12T00:00:00.000000-04:00 | Electronic Version of NIST SP 800-53 Rev 5 Controls and SP 800-53A Rev 5 Assessment Procedures
> 5.1.1+u1 | 2023-11-14T00:00:00.000000-04:00 | Electronic Version of NIST SP 800-53 Rev 5.1.1 Controls and SP 800-53A Rev 5.1.1 Assessment Procedures
> 5.1.1+u2 | 2023-12-04T13:16:10.000000-04:00 | Electronic Version of NIST SP 800-53 Rev 5.1.1 Controls and SP 800-53A Rev 5.1.1 Assessment Procedures
> 5.1.1+u3 | 2023-12-13T20:16:00.000000-00:00 | Electronic Version of NIST SP 800-53 Rev 5.1.1 Controls and SP 800-53A Rev 5.1.1 Assessment Procedures
> 5.1.1+u4 | 2024-02-04T23:16:00.000000-00:00 | Electronic Version of NIST SP 800-53 Rev 5.1.1 Controls and SP 800-53A Rev 5.1.1 Assessment Procedures
> 5.1.1+u5 | 2024-10-31T21:16:00.000000-00:00 | Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.1.1 Controls and SP 800-53A Rev 5.1.1 Assessment Procedures
> 5.2.0 | 2025-08-26T14:33:16.00000-00:00 | Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.2.0 Controls and SP 800-53A Rev 5.2.0 Assessment Procedures
> 5.2.0 | 2026-05-11T16:01:09.00000-00:00 | Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.2.0 Controls and SP 800-53A Rev 5.2.0 Assessment Procedures

Scope: The catalog's `metadata.revisions` array rendered as `version | last-modified | title`, one line per revision entry, values verbatim. Establishes the file's own revision history: 5.1.1 (2023-10-12) through five updates to 5.2.0 (2025-08-26, re-stamped 2026-05-11).

<span id="s3"></span>
> [Family AC — 25 base controls, 122 enhancements]
> AC-1  Policy and Procedures
> AC-2  Account Management
> AC-3  Access Enforcement
> AC-4  Information Flow Enforcement
> AC-5  Separation of Duties
> AC-6  Least Privilege
> AC-7  Unsuccessful Logon Attempts
> AC-8  System Use Notification
> AC-9  Previous Logon Notification
> AC-10  Concurrent Session Control
> AC-11  Device Lock
> AC-12  Session Termination
> AC-13  Supervision and Review — Access Control  [withdrawn → incorporated-into: AC-2; incorporated-into: AU-6]
> AC-14  Permitted Actions Without Identification or Authentication
> AC-15  Automated Marking  [withdrawn → incorporated-into: MP-3]
> AC-16  Security and Privacy Attributes
> AC-17  Remote Access
> AC-18  Wireless Access
> AC-19  Access Control for Mobile Devices
> AC-20  Use of External Systems
> AC-21  Information Sharing
> AC-22  Publicly Accessible Content
> AC-23  Data Mining Protection
> AC-24  Access Control Decisions
> AC-25  Reference Monitor

Scope: Family AC: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (2 of 25 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s4"></span>
> [Family AT — 6 base controls, 11 enhancements]
> AT-1  Policy and Procedures
> AT-2  Literacy Training and Awareness
> AT-3  Role-based Training
> AT-4  Training Records
> AT-5  Contacts with Security Groups and Associations  [withdrawn → incorporated-into: PM-15]
> AT-6  Training Feedback

Scope: Family AT: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 6 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s5"></span>
> [Family AU — 16 base controls, 53 enhancements]
> AU-1  Policy and Procedures
> AU-2  Event Logging
> AU-3  Content of Audit Records
> AU-4  Audit Log Storage Capacity
> AU-5  Response to Audit Logging Process Failures
> AU-6  Audit Record Review, Analysis, and Reporting
> AU-7  Audit Record Reduction and Report Generation
> AU-8  Time Stamps
> AU-9  Protection of Audit Information
> AU-10  Non-repudiation
> AU-11  Audit Record Retention
> AU-12  Audit Record Generation
> AU-13  Monitoring for Information Disclosure
> AU-14  Session Audit
> AU-15  Alternate Audit Logging Capability  [withdrawn → moved-to: AU-5.5]
> AU-16  Cross-organizational Audit Logging

Scope: Family AU: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 16 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s6"></span>
> [Family CA — 9 base controls, 23 enhancements]
> CA-1  Policy and Procedures
> CA-2  Control Assessments
> CA-3  Information Exchange
> CA-4  Security Certification  [withdrawn → incorporated-into: CA-2]
> CA-5  Plan of Action and Milestones
> CA-6  Authorization
> CA-7  Continuous Monitoring
> CA-8  Penetration Testing
> CA-9  Internal System Connections

Scope: Family CA: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 9 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s7"></span>
> [Family CM — 14 base controls, 52 enhancements]
> CM-1  Policy and Procedures
> CM-2  Baseline Configuration
> CM-3  Configuration Change Control
> CM-4  Impact Analyses
> CM-5  Access Restrictions for Change
> CM-6  Configuration Settings
> CM-7  Least Functionality
> CM-8  System Component Inventory
> CM-9  Configuration Management Plan
> CM-10  Software Usage Restrictions
> CM-11  User-installed Software
> CM-12  Information Location
> CM-13  Data Action Mapping
> CM-14  Signed Components

Scope: Family CM: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 14 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s8"></span>
> [Family CP — 13 base controls, 43 enhancements]
> CP-1  Policy and Procedures
> CP-2  Contingency Plan
> CP-3  Contingency Training
> CP-4  Contingency Plan Testing
> CP-5  Contingency Plan Update  [withdrawn → incorporated-into: CP-2]
> CP-6  Alternate Storage Site
> CP-7  Alternate Processing Site
> CP-8  Telecommunications Services
> CP-9  System Backup
> CP-10  System Recovery and Reconstitution
> CP-11  Alternate Communications Protocols
> CP-12  Safe Mode
> CP-13  Alternative Security Mechanisms

Scope: Family CP: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 13 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s9"></span>
> [Family IA — 13 base controls, 61 enhancements]
> IA-1  Policy and Procedures
> IA-2  Identification and Authentication (Organizational Users)
> IA-3  Device Identification and Authentication
> IA-4  Identifier Management
> IA-5  Authenticator Management
> IA-6  Authentication Feedback
> IA-7  Cryptographic Module Authentication
> IA-8  Identification and Authentication (Non-organizational Users)
> IA-9  Service Identification and Authentication
> IA-10  Adaptive Authentication
> IA-11  Re-authentication
> IA-12  Identity Proofing
> IA-13  Identity Providers and Authorization Servers

Scope: Family IA: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 13 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s10"></span>
> [Family IR — 10 base controls, 32 enhancements]
> IR-1  Policy and Procedures
> IR-2  Incident Response Training
> IR-3  Incident Response Testing
> IR-4  Incident Handling
> IR-5  Incident Monitoring
> IR-6  Incident Reporting
> IR-7  Incident Response Assistance
> IR-8  Incident Response Plan
> IR-9  Information Spillage Response
> IR-10  Integrated Information Security Analysis Team  [withdrawn → moved-to: IR-4.11]

Scope: Family IR: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 10 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s11"></span>
> [Family MA — 7 base controls, 23 enhancements]
> MA-1  Policy and Procedures
> MA-2  Controlled Maintenance
> MA-3  Maintenance Tools
> MA-4  Nonlocal Maintenance
> MA-5  Maintenance Personnel
> MA-6  Timely Maintenance
> MA-7  Field Maintenance

Scope: Family MA: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 7 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s12"></span>
> [Family MP — 8 base controls, 22 enhancements]
> MP-1  Policy and Procedures
> MP-2  Media Access
> MP-3  Media Marking
> MP-4  Media Storage
> MP-5  Media Transport
> MP-6  Media Sanitization
> MP-7  Media Use
> MP-8  Media Downgrading

Scope: Family MP: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 8 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s13"></span>
> [Family PE — 23 base controls, 36 enhancements]
> PE-1  Policy and Procedures
> PE-2  Physical Access Authorizations
> PE-3  Physical Access Control
> PE-4  Access Control for Transmission
> PE-5  Access Control for Output Devices
> PE-6  Monitoring Physical Access
> PE-7  Visitor Control  [withdrawn → incorporated-into: PE-2; incorporated-into: PE-3]
> PE-8  Visitor Access Records
> PE-9  Power Equipment and Cabling
> PE-10  Emergency Shutoff
> PE-11  Emergency Power
> PE-12  Emergency Lighting
> PE-13  Fire Protection
> PE-14  Environmental Controls
> PE-15  Water Damage Protection
> PE-16  Delivery and Removal
> PE-17  Alternate Work Site
> PE-18  Location of System Components
> PE-19  Information Leakage
> PE-20  Asset Monitoring and Tracking
> PE-21  Electromagnetic Pulse Protection
> PE-22  Component Marking
> PE-23  Facility Location

Scope: Family PE: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 23 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s14"></span>
> [Family PL — 11 base controls, 6 enhancements]
> PL-1  Policy and Procedures
> PL-2  System Security and Privacy Plans
> PL-3  System Security Plan Update  [withdrawn → incorporated-into: PL-2]
> PL-4  Rules of Behavior
> PL-5  Privacy Impact Assessment  [withdrawn → incorporated-into: RA-8]
> PL-6  Security-related Activity Planning  [withdrawn → incorporated-into: PL-2]
> PL-7  Concept of Operations
> PL-8  Security and Privacy Architectures
> PL-9  Central Management
> PL-10  Baseline Selection
> PL-11  Baseline Tailoring

Scope: Family PL: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (3 of 11 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s15"></span>
> [Family PM — 32 base controls, 5 enhancements]
> PM-1  Information Security Program Plan
> PM-2  Information Security Program Leadership Role
> PM-3  Information Security and Privacy Resources
> PM-4  Plan of Action and Milestones Process
> PM-5  System Inventory
> PM-6  Measures of Performance
> PM-7  Enterprise Architecture
> PM-8  Critical Infrastructure Plan
> PM-9  Risk Management Strategy
> PM-10  Authorization Process
> PM-11  Mission and Business Process Definition
> PM-12  Insider Threat Program
> PM-13  Security and Privacy Workforce
> PM-14  Testing, Training, and Monitoring
> PM-15  Security and Privacy Groups and Associations
> PM-16  Threat Awareness Program
> PM-17  Protecting Controlled Unclassified Information on External Systems
> PM-18  Privacy Program Plan
> PM-19  Privacy Program Leadership Role
> PM-20  Dissemination of Privacy Program Information
> PM-21  Accounting of Disclosures
> PM-22  Personally Identifiable Information Quality Management
> PM-23  Data Governance Body
> PM-24  Data Integrity Board
> PM-25  Minimization of Personally Identifiable Information Used in Testing, Training, and Research
> PM-26  Complaint Management
> PM-27  Privacy Reporting
> PM-28  Risk Framing
> PM-29  Risk Management Program Leadership Roles
> PM-30  Supply Chain Risk Management Strategy
> PM-31  Continuous Monitoring Strategy
> PM-32  Purposing

Scope: Family PM: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 32 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s16"></span>
> [Family PS — 9 base controls, 9 enhancements]
> PS-1  Policy and Procedures
> PS-2  Position Risk Designation
> PS-3  Personnel Screening
> PS-4  Personnel Termination
> PS-5  Personnel Transfer
> PS-6  Access Agreements
> PS-7  External Personnel Security
> PS-8  Personnel Sanctions
> PS-9  Position Descriptions

Scope: Family PS: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 9 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s17"></span>
> [Family PT — 8 base controls, 13 enhancements]
> PT-1  Policy and Procedures
> PT-2  Authority to Process Personally Identifiable Information
> PT-3  Personally Identifiable Information Processing Purposes
> PT-4  Consent
> PT-5  Privacy Notice
> PT-6  System of Records Notice
> PT-7  Specific Categories of Personally Identifiable Information
> PT-8  Computer Matching Requirements

Scope: Family PT: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 8 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s18"></span>
> [Family RA — 10 base controls, 16 enhancements]
> RA-1  Policy and Procedures
> RA-2  Security Categorization
> RA-3  Risk Assessment
> RA-4  Risk Assessment Update  [withdrawn → incorporated-into: RA-3]
> RA-5  Vulnerability Monitoring and Scanning
> RA-6  Technical Surveillance Countermeasures Survey
> RA-7  Risk Response
> RA-8  Privacy Impact Assessments
> RA-9  Criticality Analysis
> RA-10  Threat Hunting

Scope: Family RA: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 10 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s19"></span>
> [Family SA — 24 base controls, 123 enhancements]
> SA-1  Policy and Procedures
> SA-2  Allocation of Resources
> SA-3  System Development Life Cycle
> SA-4  Acquisition Process
> SA-5  System Documentation
> SA-6  Software Usage Restrictions  [withdrawn → incorporated-into: CM-10; incorporated-into: SI-7]
> SA-7  User-installed Software  [withdrawn → incorporated-into: CM-11; incorporated-into: SI-7]
> SA-8  Security and Privacy Engineering Principles
> SA-9  External System Services
> SA-10  Developer Configuration Management
> SA-11  Developer Testing and Evaluation
> SA-12  Supply Chain Protection  [withdrawn → incorporated-into: SR]
> SA-13  Trustworthiness  [withdrawn → incorporated-into: SA-8]
> SA-14  Criticality Analysis  [withdrawn → incorporated-into: RA-9]
> SA-15  Development Process, Standards, and Tools
> SA-16  Developer-provided Training
> SA-17  Developer Security and Privacy Architecture and Design
> SA-18  Tamper Resistance and Detection  [withdrawn → moved-to: SR-9]
> SA-19  Component Authenticity  [withdrawn → moved-to: SR-11]
> SA-20  Customized Development of Critical Components
> SA-21  Developer Screening
> SA-22  Unsupported System Components
> SA-23  Specialization
> SA-24  Design For Cyber Resiliency

Scope: Family SA: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (7 of 24 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s20"></span>
> [Family SC — 51 base controls, 111 enhancements]
> SC-1  Policy and Procedures
> SC-2  Separation of System and User Functionality
> SC-3  Security Function Isolation
> SC-4  Information in Shared System Resources
> SC-5  Denial-of-service Protection
> SC-6  Resource Availability
> SC-7  Boundary Protection
> SC-8  Transmission Confidentiality and Integrity
> SC-9  Transmission Confidentiality  [withdrawn → incorporated-into: SC-8]
> SC-10  Network Disconnect
> SC-11  Trusted Path
> SC-12  Cryptographic Key Establishment and Management
> SC-13  Cryptographic Protection
> SC-14  Public Access Protections  [withdrawn → incorporated-into: AC-2; incorporated-into: AC-3; incorporated-into: AC-5; incorporated-into: AC-6; incorporated-into: SI-3; incorporated-into: SI-4; incorporated-into: SI-5; incorporated-into: SI-7; incorporated-into: SI-10]
> SC-15  Collaborative Computing Devices and Applications
> SC-16  Transmission of Security and Privacy Attributes
> SC-17  Public Key Infrastructure Certificates
> SC-18  Mobile Code
> SC-19  Voice Over Internet Protocol  [withdrawn]
> SC-20  Secure Name/Address Resolution Service (Authoritative Source)
> SC-21  Secure Name/Address Resolution Service (Recursive or Caching Resolver)
> SC-22  Architecture and Provisioning for Name/Address Resolution Service
> SC-23  Session Authenticity
> SC-24  Fail in Known State
> SC-25  Thin Nodes
> SC-26  Decoys
> SC-27  Platform-independent Applications
> SC-28  Protection of Information at Rest
> SC-29  Heterogeneity
> SC-30  Concealment and Misdirection
> SC-31  Covert Channel Analysis
> SC-32  System Partitioning
> SC-33  Transmission Preparation Integrity  [withdrawn → incorporated-into: SC-8]
> SC-34  Non-modifiable Executable Programs
> SC-35  External Malicious Code Identification
> SC-36  Distributed Processing and Storage
> SC-37  Out-of-band Channels
> SC-38  Operations Security
> SC-39  Process Isolation
> SC-40  Wireless Link Protection
> SC-41  Port and I/O Device Access
> SC-42  Sensor Capability and Data
> SC-43  Usage Restrictions
> SC-44  Detonation Chambers
> SC-45  System Time Synchronization
> SC-46  Cross Domain Policy Enforcement
> SC-47  Alternate Communications Paths
> SC-48  Sensor Relocation
> SC-49  Hardware-enforced Separation and Policy Enforcement
> SC-50  Software-enforced Separation and Policy Enforcement
> SC-51  Hardware-based Protection

Scope: Family SC: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (4 of 51 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s21"></span>
> [Family SI — 23 base controls, 96 enhancements]
> SI-1  Policy and Procedures
> SI-2  Flaw Remediation
> SI-3  Malicious Code Protection
> SI-4  System Monitoring
> SI-5  Security Alerts, Advisories, and Directives
> SI-6  Security and Privacy Function Verification
> SI-7  Software, Firmware, and Information Integrity
> SI-8  Spam Protection
> SI-9  Information Input Restrictions  [withdrawn → incorporated-into: AC-2; incorporated-into: AC-3; incorporated-into: AC-5; incorporated-into: AC-6]
> SI-10  Information Input Validation
> SI-11  Error Handling
> SI-12  Information Management and Retention
> SI-13  Predictable Failure Prevention
> SI-14  Non-persistence
> SI-15  Information Output Filtering
> SI-16  Memory Protection
> SI-17  Fail-safe Procedures
> SI-18  Personally Identifiable Information Quality Operations
> SI-19  De-identification
> SI-20  Tainting
> SI-21  Information Refresh
> SI-22  Information Diversity
> SI-23  Information Fragmentation

Scope: Family SI: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (1 of 23 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s22"></span>
> [Family SR — 12 base controls, 15 enhancements]
> SR-1  Policy and Procedures
> SR-2  Supply Chain Risk Management Plan
> SR-3  Supply Chain Controls and Processes
> SR-4  Provenance
> SR-5  Acquisition Strategies, Tools, and Methods
> SR-6  Supplier Assessments and Reviews
> SR-7  Supply Chain Operations Security
> SR-8  Notification Agreements
> SR-9  Tamper Resistance and Detection
> SR-10  Inspection of Systems or Components
> SR-11  Component Authenticity
> SR-12  Component Disposal

Scope: Family SR: every base control's `label` property and `title` field in catalog order, with the withdrawal marker and successor links where the control carries status=withdrawn (0 of 12 here). The bracketed heading line is the author's. Grounds every base-control ID and title the study's Appendix C reproduces for this family; enhancement titles are in the file but are not listed in the study's base-control index.

<span id="s23"></span>
> Census of the fetched catalog (computed 2026-12-27): 324 base controls in 20 families (contiguous numbering in every family) and 872 control enhancements, 1196 items in all; 24 base controls and 158 enhancements carry status=withdrawn, 182 in all, leaving 1014 active items. The 24 withdrawn base controls, with successors as encoded: AC-13 (Supervision and Review — Access Control) → incorporated-into: AC-2; incorporated-into: AU-6; AC-15 (Automated Marking) → incorporated-into: MP-3; AT-5 (Contacts with Security Groups and Associations) → incorporated-into: PM-15; AU-15 (Alternate Audit Logging Capability) → moved-to: AU-5.5; CA-4 (Security Certification) → incorporated-into: CA-2; CP-5 (Contingency Plan Update) → incorporated-into: CP-2; IR-10 (Integrated Information Security Analysis Team) → moved-to: IR-4.11; PE-7 (Visitor Control) → incorporated-into: PE-2; incorporated-into: PE-3; PL-3 (System Security Plan Update) → incorporated-into: PL-2; PL-5 (Privacy Impact Assessment) → incorporated-into: RA-8; PL-6 (Security-related Activity Planning) → incorporated-into: PL-2; RA-4 (Risk Assessment Update) → incorporated-into: RA-3; SA-6 (Software Usage Restrictions) → incorporated-into: CM-10; incorporated-into: SI-7; SA-7 (User-installed Software) → incorporated-into: CM-11; incorporated-into: SI-7; SA-12 (Supply Chain Protection) → incorporated-into: SR; SA-13 (Trustworthiness) → incorporated-into: SA-8; SA-14 (Criticality Analysis) → incorporated-into: RA-9; SA-18 (Tamper Resistance and Detection) → moved-to: SR-9; SA-19 (Component Authenticity) → moved-to: SR-11; SC-9 (Transmission Confidentiality) → incorporated-into: SC-8; SC-14 (Public Access Protections) → incorporated-into: AC-2; incorporated-into: AC-3; incorporated-into: AC-5; incorporated-into: AC-6; incorporated-into: SI-3; incorporated-into: SI-4; incorporated-into: SI-5; incorporated-into: SI-7; incorporated-into: SI-10; SC-19 (Voice Over Internet Protocol) → ; SC-33 (Transmission Preparation Integrity) → incorporated-into: SC-8; SI-9 (Information Input Restrictions) → incorporated-into: AC-2; incorporated-into: AC-3; incorporated-into: AC-5; incorporated-into: AC-6. 23 of the 24 withdrawn base controls have no `statement` part (SC-19 alone retains one); every non-withdrawn base control has a statement. Implementation-level property on the 300 active base controls: organization-only = 212, system-only = 56, both organization and system = 32; the 24 withdrawn controls carry none. The September 2020 print PDF of Rev. 5 (NIST SP 800-53r5, flow text) contains exactly 182 '[Withdrawn' markers and confirms all 24 withdrawn base controls with matching successors (for example 'AU-15 … Moved to AU-5(5).' and 'SA-12 … Incorporated into SR Family.').

Scope: This span is the author's measurement of the fetched JSON and of the 2020 print PDF, quoted as such. Establishes the base/enhancement/withdrawn counts, the full list of withdrawn base controls and where each went, and that the 2026 electronic catalog and the 2020 print document agree on every withdrawn base control.

<span id="s24"></span>
> "id": "ac-13",
> "class": "SP800-53",
> "name": "label",
> "value": "AC-13",
> "class": "zero-padded"
> "name": "label",
> "value": "AC-13"
> "name": "label",
> "value": "AC-13",
> "class": "sp800-53a"
> "name": "sort-id",
> "value": "ac-13"
> "name": "status",
> "value": "withdrawn"
> "href": "#ac-2",
> "rel": "incorporated-into"
> "href": "#au-6",
> "rel": "incorporated-into"

Scope: Verbatim JSON `id`, `class`, `href`, `rel`, `name` and `value` lines of control `ac-13` (AC-13), whitespace-normalised and with the control's `parts`/`params` content omitted; this control has no `parts`. Establishes concretely how the catalog encodes a withdrawn base control and its two `incorporated-into` successors (ac-2, au-6).

<span id="s25"></span>
> Employ the principle of least privilege, allowing only authorized accesses for users (or processes acting on behalf of users) that are necessary to accomplish assigned organizational tasks.

Scope: Verbatim `prose` of the `statement` part of control ac-6 (AC-6, Least Privilege). Establishes that active base controls carry a control statement in the catalog's `parts`; the same text appears in the print document and in the existing SP 800-53r5 controls card.
