---
kind: source
fetched: 2026-12-26T13:51:45Z
version: "OWASP ASVS 5.0.0 (git tag v5.0.0_release, release published 2025-05-30T09:35:31Z per GitHub API)"
source_url: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md
status: active
provenance: source-direct
---

# OWASP ASVS 5.0.0 — requirement text relevant to operational controls, with a level census of the release CSV

Chapter Markdown fetched via HTTP on 2026-12-26 UTC from tag `v5.0.0_release`:

- `5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md` (this card's `source_url`)
- `5.0/en/0x22-V13-Configuration.md` at `https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x22-V13-Configuration.md`
- `5.0/en/0x24-V15-Secure-Coding-and-Architecture.md` and `5.0/en/0x23-V14-Data-Protection.md` under the same tag root
- Release asset `OWASP_Application_Security_Verification_Standard_5.0.0_en.csv` from `https://github.com/OWASP/ASVS/releases/download/v5.0.0_release/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv` (105,446 bytes; header `chapter_id,chapter_name,section_id,section_name,req_id,req_description,L`)

Requirement rows are quoted with their requirement number and Level column exactly as printed.

<span id="s1"></span>
> Security logs are distinct from error or performance logs and are used to record security-relevant events such as authentication decisions, access control decisions, and attempts to bypass security controls, such as input validation or business logic validation. Their purpose is to support detection, response, and investigation by providing high-signal, structured data for analysis tools like SIEMs.

Scope: Verbatim from `0x25-V16-Security-Logging-and-Error-Handling.md` (line 5, Control Objective). Establishes what ASVS means by security logging and its purpose (detection, response, investigation); it does not prescribe a retention period or a SIEM product.

<span id="s2"></span>
> Note that while ASVS includes logging of security events in scope, alerting and correlation (e.g., SIEM rules or monitoring infrastructure) are considered out of scope and are handled by operational and monitoring systems.

Scope: Verbatim from `0x25-V16-Security-Logging-and-Error-Handling.md` (line 43, V16.3). Establishes OWASP's explicit scope boundary between application logging (in) and monitoring/alerting infrastructure (out).

<span id="s3"></span>
> | **16.1.1** | Verify that an inventory exists documenting the logging performed at each layer of the application's technology stack, what events are being logged, log formats, where that logging is stored, how it is used, how access to it is controlled, and for how long logs are kept. | 2 |
>
> | **16.2.1** | Verify that each log entry includes necessary metadata (such as when, where, who, what) that would allow for a detailed investigation of the timeline when an event happens. | 2 |
>
> | **16.2.2** | Verify that time sources for all logging components are synchronized, and that timestamps in security event metadata use UTC or include an explicit time zone offset. UTC is recommended to ensure consistency across distributed systems and to prevent confusion during daylight saving time transitions. | 2 |
>
> | **16.2.5** | Verify that when logging sensitive data, the application enforces logging based on the data's protection level. For example, it may not be allowed to log certain data, such as credentials or payment details. Other data, such as session tokens, may only be logged by being hashed or masked, either in full or partially. | 2 |
>
> | **16.3.1** | Verify that all authentication operations are logged, including successful and unsuccessful attempts. Additional metadata, such as the type of authentication or factors used, should also be collected. | 2 |
>
> | **16.3.2** | Verify that failed authorization attempts are logged. For L3, this must include logging all authorization decisions, including logging when sensitive data is accessed (without logging the sensitive data itself). | 2 |
>
> | **16.4.2** | Verify that logs are protected from unauthorized access and cannot be modified. | 2 |
>
> | **16.4.3** | Verify that logs are securely transmitted to a logically separate system for analysis, detection, alerting, and escalation. The aim is to ensure that if the application is breached, the logs are not compromised. | 2 |

Scope: Verbatim requirement rows from `0x25-V16-Security-Logging-and-Error-Handling.md` (lines 17, 31, 32, 35, 47, 48, 61, 62). Establishes the application-side logging requirements a Level 2 application must meet — a log inventory that includes retention, investigative metadata, synchronized UTC timestamps, protection-level-aware redaction, authentication and failed-authorization events, tamper protection and export to a logically separate system. Each is Level 2; none is Level 1.

<span id="s4"></span>
> The application's default configuration must be secure for use on the Internet.
>
> [...]
>
> | **13.2.1** | Verify that communications between backend application components that don't support the application's standard user session mechanism, including APIs, middleware, and data layers, are authenticated. Authentication must use individual service accounts, short-term tokens, or certificate-based authentication and not unchanging credentials such as passwords, API keys, or shared accounts with privileged access. | 2 |
>
> | **13.2.2** | Verify that communications between backend application components, including local or operating system services, APIs, middleware, and data layers, are performed with accounts assigned the least necessary privileges. | 2 |
>
> | **13.2.3** | Verify that if a credential has to be used for service authentication, the credential being used by the consumer is not a default credential (e.g., root/root or admin/admin). | 2 |

Scope: Verbatim from `0x22-V13-Configuration.md` (line 5, Control Objective, and rows 30–32). Establishes service-to-service authentication and least-privilege service-account requirements at Level 2, which is the application-side counterpart of infrastructure access control.

<span id="s5"></span>
> | **13.3.1** | Verify that a secrets management solution, such as a key vault, is used to securely create, store, control access to, and destroy backend secrets. These could include passwords, key material, integrations with databases and third-party systems, keys and seeds for time-based tokens, other internal secrets, and API keys. Secrets must not be included in application source code or included in build artifacts. For an L3 application, this must involve a hardware-backed solution such as an HSM. | 2 |
>
> | **13.3.2** | Verify that access to secret assets adheres to the principle of least privilege. | 2 |
>
> | **13.4.2** | Verify that debug modes are disabled for all components in production environments to prevent exposure of debugging features and information leakage. | 2 |
>
> | **13.4.5** | Verify that documentation (such as for internal APIs) and monitoring endpoints are not exposed unless explicitly intended. | 2 |

Scope: Verbatim from `0x22-V13-Configuration.md` (rows 43, 44, 57, 60). Establishes Level 2 requirements for a secrets manager, least-privilege access to secrets, production debug off, and unexposed monitoring endpoints; the hardware-backed requirement is Level 3 only.

<span id="s6"></span>
> | **15.1.1** | Verify that application documentation defines risk based remediation time frames for 3rd party component versions with vulnerabilities and for updating libraries in general, to minimize the risk from these components. | 1 |
>
> | **15.1.2** | Verify that an inventory catalog, such as software bill of materials (SBOM), is maintained of all third-party libraries in use, including verifying that components come from pre-defined, trusted, and continually maintained repositories. | 2 |
>
> | **15.2.1** | Verify that the application only contains components which have not breached the documented update and remediation time frames. | 1 |
>
> | **15.2.3** | Verify that the production environment only includes functionality that is required for the application to function, and does not expose extraneous functionality such as test code, sample snippets, and development functionality. | 2 |

Scope: Verbatim from `0x24-V15-Secure-Coding-and-Architecture.md` (rows 23, 24, 37, 39). Establishes that ASVS treats dependency remediation timeframes (L1) and a maintained component inventory/SBOM (L2) as application requirements; this is a software-component inventory, not a vendor/service inventory.

<span id="s7"></span>
> | **14.1.1** | Verify that all sensitive data created and processed by the application has been identified and classified into protection levels. This includes data that is only encoded and therefore easily decoded, such as Base64 strings or the plaintext payload inside a JWT. Protection levels need to take into account any data protection and privacy regulations and standards which the application is required to comply with. | 2 |
>
> | **14.1.2** | Verify that all sensitive data protection levels have a documented set of protection requirements. This must include (but not be limited to) requirements related to general encryption, integrity verification, retention, how the data is to be logged, access controls around sensitive data in logs, database-level encryption, privacy and privacy-enhancing technologies to be used, and other confidentiality requirements. | 2 |

Scope: Verbatim from `0x23-V14-Data-Protection.md` (rows 19–20). Establishes the Level 2 requirement to classify sensitive data and document per-level protection requirements including retention and database encryption.

<span id="s8"></span>
> | **12.3.1** | Verify that an encrypted protocol such as TLS is used for all inbound and outbound connections to and from the application, including monitoring systems, management tools, remote access and SSH, middleware, databases, mainframes, partner systems, or external APIs. The server must not fall back to insecure or unencrypted protocols. | 2 |
>
> | **6.3.3** | Verify that either a multi-factor authentication mechanism or a combination of single-factor authentication mechanisms, must be used in order to access the application. For L3, one of the factors must be a hardware-based authentication mechanism which provides compromise and impersonation resistance against phishing attacks while verifying the intent to authenticate by requiring a user-initiated action (such as a button press on a FIDO hardware key or a mobile phone). Relaxing any of the considerations in this requirement requires a fully documented rationale and a comprehensive set of mitigating controls. | 2 |
>
> | **8.2.2** | Verify that the application ensures that data-specific access is restricted to consumers with explicit permissions to specific data items to mitigate insecure direct object reference (IDOR) and broken object level authorization (BOLA). | 1 |

Scope: Verbatim from `5.0/en/0x21-V12-Secure-Communication.md` (row 44), `5.0/en/0x15-V6-Authentication.md` (row 62) and `5.0/en/0x17-V8-Authorization.md` (row 28) under the same tag. Establishes Level 2 requirements for encrypted transport on every connection path including SSH and databases and for MFA on application access, and a Level 1 requirement for object-level authorization.

<span id="s9"></span>
> chapter_id,chapter_name,section_id,section_name,req_id,req_description,L

Scope: Header row of the release CSV asset `OWASP_Application_Security_Verification_Standard_5.0.0_en.csv` (HTTP 200, fetched 2026-12-26). The rows that follow are the complete 5.0.0 requirement set with one Level value per requirement; the census below was computed from this file.

<span id="s10"></span>
> Census of the release CSV (computed 2026-12-26 from `OWASP_Application_Security_Verification_Standard_5.0.0_en.csv`, 345 data rows): requirements per Level — L1 = 70, L2 = 183, L3 = 92 (L1 = 20.3% of 345; L1+L2 = 253 = 73.3%). Requirements per chapter (L1/L2/L3): V1 8/19/3, V2 4/7/2, V3 8/11/12, V4 2/8/6, V5 4/5/4, V6 13/22/12, V7 6/12/1, V8 4/3/6, V9 4/3/0, V10 5/24/7, V11 3/11/10, V12 3/6/3, V13 1/12/8, V14 2/7/4, V15 3/10/8, V16 0/16/1, V17 0/7/5. Case-insensitive regex search of every `req_description` for "back-up|backup" = 0 rows; "incident" = 0; "disaster" = 0; "change management|change control" = 0; "access review|periodic review|regularly review" = 0; "audit (log|trail)" = 0; "CI/CD|build pipeline|pipeline" = 0; "penetration" = 0; "restor|recover" = 3 rows, none about data backup (V7.4.3 and V7.5.1 concern credential recovery; V13.1.2 concerns "fallback or recovery mechanisms" for connection limits).

Scope: This span is the author's measurement of the fetched CSV, not OWASP prose, and is quoted as such. Establishes that ASVS 5.0.0 contains no requirement whose text addresses backup/restore of application data, incident response, disaster recovery, change management, periodic access reviews, audit trails, or the build pipeline, and that the whole security-logging chapter (V16) sits at Level 2 and 3 with no Level 1 requirement. The L1 share (20.3%) matches OWASP's own "70 L1 requirements out of a total of 345 requirements, representing 20%" in the companion card. The measurement covers requirement text only; chapter prose (for example the backup exclusion in `0x03-What-is-the-ASVS.md`) is cited separately.
