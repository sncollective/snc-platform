# S/NC Compliance and Security Governance Roadmap

## Question and decision scope

This roadmap determines which privacy, payment, copyright, accessibility, and security-assurance
regimes apply to Signal to Noise Collective (S/NC), and turns the applicable requirements into
engineering and operating controls for three stages: **0.5.0 minimal launch**, a **public
creator/fan platform**, and **studio/patron monetization**.

**This is technical and operational compliance research, not legal advice.** It is intended to
guide implementation, policy drafting, and focused questions for qualified counsel. Entity status,
physical addresses, revenue, user counts, audience composition, production configuration, and
contract terms must be verified before S/NC relies on an applicability conclusion or makes a
public compliance claim.

The architecture used as the decision lens is a Colorado LCA/PBC operating self-hosted
Proxmox/LXC services behind Caddy; PostgreSQL and Garage S3; OAuth/OTP accounts; creator media
uploads and RTMP/HLS livestreams; a self-hosted transactional email path; studio inquiries; and
Stripe Checkout by full browser redirect, with no raw card storage and no third-party advertising
or analytics trackers. These are architectural inputs, not facts that the legal sources prove.
Evidence was retrieved on **2026-12-26**; the source limitations and forthcoming standard changes
are listed at the end.

In the controls below, a **required** control follows from quoted text when its stated trigger is
met. A **recommended** control is an implementation or proportionality judgment, not a claim that
a regulator or standards body prescribed that exact tool, cadence, or design.

## Executive decision

1. **Do not buy a SOC 2 or ISO/IEC 27001 badge as a launch prerequisite.** SOC 2 is an examination
   by a licensed independent CPA, not a self-declared certification ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s2)).
   The Trust Services Criteria address security, availability, processing integrity,
   confidentiality, and privacy ([TSC scope](../sources/compliance-soc-aicpa-soc2-public-pages.md#s1)).
   Type 1 addresses design at a date; Type 2 addresses design and operating effectiveness over a
   period and includes control tests and results ([AT-C Type 1](../sources/compliance-soc-aicpa-atc-sections.md#s1),
   [Type 2](../sources/compliance-soc-aicpa-atc-sections.md#s2)). Build the scoped system
   description and period-long evidence now, but commission a report when a customer, partner,
   funder, insurer, or other counterparty actually requires it. That demand-based trigger is a
   governance recommendation, not a statutory threshold. A public-company filing illustrates this
   kind of downstream vendor due diligence, but is market evidence only ([SEC filing](../sources/compliance-soc-sec-edgar-soc2-filings.md#s3)).

2. **Use different instruments for different assurance jobs.** NIST CSF 2.0 supplies Current and
   Target Organizational Profiles, not a prescribed checklist ([NIST CSF](../sources/compliance-soc-nist-csf-20.md#s9));
   OWASP ASVS supplies pass/fail application requirements ([ASVS verification model](../sources/compliance-soc-owasp-asvs-5-framework.md#s5));
   CIS IG1 supplies a prioritized host-security starting point ([CIS IG1](../sources/compliance-soc-cis-controls-v8-1.md#s1)).
   ASVS expressly leaves CI/CD, hosting operations, and backup to complementary operational
   guidance ([ASVS scope](../sources/compliance-soc-owasp-asvs-5-framework.md#s3),
   [exclusions](../sources/compliance-soc-owasp-asvs-5-framework.md#s4)). One framework cannot
   substitute for the others.

3. **The described minimal launch does not trigger every named privacy law.** On the stated facts,
   incidental EU visits do not establish GDPR targeting under EDPB guidance, but this is not a
   statutory safe harbor ([GDPR Art. 3(2)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s2),
   [Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3),
   [EDPB incidental provision](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s5)).
   Colorado's general CPA duties are below the consumer-count thresholds if no biometric trigger
   exists, but Colorado's known-minor provisions have no consumer-count gate ([CPA thresholds](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1),
   [minors provisions](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2)). CAN-SPAM
   applies to each commercial email now, regardless of sender size ([message scope](../sources/compliance-privacy-can-spam-15usc-7701.md#s1)).

4. **The pre-launch priorities are concrete rather than speculative:** add a valid postal address
   and preserve simple opt-out for promotional email; decide and enforce the account age policy;
   maintain data/retention/deletion records; establish access, logging, change, incident, and
   restore practices; test accessibility; and complete the DMCA agent/repeat-infringer/notice
   workflow **before enabling public user-directed media storage** if S/NC intends to rely on
   § 512(c). DMCA designation is not a universal registration mandate; it is a precondition to that
   safe harbor ([§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2)).

5. **Monetization should not silently expand PCI scope.** Keep the Stripe-hosted redirect and the
   invariant that no S/NC route, form, log, job, or server handles cardholder data. Stripe maps
   hosted Checkout to SAQ A, while merchant-hosted card forms and direct raw-card API handling move
   to broader instruments ([Stripe SAQ mapping](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3),
   [SAQ A-EP](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4),
   [SAQ D](../sources/compliance-regimes-stripe-pci-dss-guide.md#s5)). The SAQ A Revision 1
   script-attack eligibility criterion is scoped to embedded processor pages/forms and expressly
   not to redirect flows ([PCI SSC FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
   [redirect exclusion](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)).

## Applicability and reassessment triggers

| Regime | Position on the described architecture | Event that requires reassessment |
|---|---|---|
| **EU GDPR** | **Not triggered by mere EU accessibility on the current no-targeting facts, according to EDPB guidance.** No EU establishment is described; Article 3(2) instead requires offering to or monitoring people in the EU ([Art. 3](../sources/compliance-privacy-gdpr-eu-2016-679.md#s2)). The EDPB distinguishes intentional targeting from incidental provision ([EDPB](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s2)). | EU-directed campaigns, EU language/currency or delivery, EU-customer/creator promotion, or other targeting factors ([EDPB factors](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s4)); behavioral advertising, marketing geolocation, tracking cookies, fingerprinting, or profiling ([monitoring examples](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)). |
| **UK GDPR** | Article 3 uses the same offering/monitoring structure for a controller without a UK establishment ([UK Art. 3](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s1)). No UK targeting is described; the minimal-launch conclusion is therefore analogous to the EU analysis, **not retrieved ICO guidance**. | Any UK-directed offer or monitoring. Once in scope, assess the separate UK representative requirement ([UK Art. 27](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2)) and the post-February-2026 request clock ([UK Art. 12A](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)). |
| **EU ePrivacy / UK PECR storage and email** | EU Article 5(3) requires consent for terminal storage/access unless transmission-only or strictly necessary for an explicitly requested service; obligations reach S/NC through national implementations ([ePrivacy Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)). UK PECR now has explicit authentication, user-selection, appearance, and first-party-statistics exceptions ([UK strictly necessary](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3), [appearance](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4), [statistics](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5)). | Any new preference, analytics, fingerprinting, or third-party storage. Confirm each relevant national law's territorial reach; it was not established by the Directive text. |
| **Colorado CPA — general duties** | **Below the general thresholds on the stated facts:** 100,000 Colorado consumers in a calendar year, or 25,000 plus revenue/discount from personal-data sale; any amount of qualifying biometric identifiers/data is a separate trigger ([§ 6-1-1304](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)). Ordinary processor disclosures and consumer-requested services are excluded from “sale” ([sale definition](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s5)). | Threshold crossing; any personal-data sale; targeted advertising; or facial/voice/behavioral identification. Photographs and audio/video are not categorically outside the separate biometric-identifier definition ([identifier](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7), [biometric data and media exclusion](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)). |
| **Colorado CPA — minors** | **The statutory provisions reach a Colorado controller without the general count thresholds.** Substantive care and assessment duties turn on actual knowledge or willful disregard that a user is under 18 and, for assessments, heightened risk ([no-threshold scope](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2), [duty of care](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11), [assessment](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14)). | Allowing teen accounts, learning a user's age, child/teen-directed programming, engagement-extending design, or a new heightened-risk feature. Processor assistance and contract requirements also need review ([processor duties](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s13)). |
| **California CCPA/CPRA** | **Not triggered on the stated facts.** The entity must satisfy the for-profit gate and a revenue, data-volume, or sale/share-revenue threshold ([§ 1798.140(d)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1)). No adtech or data sale is described; “sharing” specifically includes cross-context behavioral advertising even without money ([sale/share](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s3)). | California business plus adjusted gross-revenue threshold, buying/selling/sharing 100,000 consumers/households, or 50% revenue from sale/sharing. Whether this LCA/PBC meets the for-profit gate and the current adjusted dollar figure remain counsel questions. |
| **CAN-SPAM** | **Applies now to promotional messages.** Pure transactional/relationship messages are excluded; mixed messages require the FTC primary-purpose analysis ([statute](../sources/compliance-privacy-can-spam-15usc-7701.md#s1), [FTC mixed-message test](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1)). | Any promotional content in receipts, OTP, confirmation, live-notification, or other service email; any new newsletter or creator-promotion campaign. |
| **PCI DSS v4.0.1 / SAQ A r1** | **Relevant when S/NC accepts payments.** The hosted-Checkout redirect supports SAQ A and avoids the embedded-page script criterion ([Stripe mapping](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3), [PCI redirect scope](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)). The acquirer/payment brands determine submission and appropriate SAQ ([PCI SSC](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6)). | Embedding Checkout, introducing Stripe.js/Elements or third-party scripts near payment flows, hosting a card form, passing raw card data to Stripe, changing acquirer, or crossing a brand validation threshold. |
| **DMCA § 512** | **Optional safe harbor, not automatic immunity.** User-directed durable uploads fit § 512(c)'s subject matter; actual/apparent knowledge, direct financial benefit plus control, and notice response all matter ([§ 512(c)(1)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)). Public agent designation and Copyright Office registration are preconditions to rely on (c) ([§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2)). | Enabling uploads, recordings/DVR, editorial featuring of potentially unlicensed media, paid creator content, or receiving a notice. HLS repackaging makes § 512(a)'s “without modification” condition a counsel question ([§ 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)). |
| **COPPA** | **Not triggered merely because children visit a general-audience service.** It applies to child-directed services or general-audience operators with actual knowledge of collecting personal information from under-13s ([Rule § 312.3](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s5), [FTC audience guidance](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s3)). | Child-directed creator programming, an intended under-13 audience, a credible parent report, or actual knowledge of an under-13 account. The platform can itself be implicated by known child-directed uploads that collect personal information ([FTC platform guidance](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s2)). |
| **ADA / WCAG** | DOJ says Title III's nondiscrimination and effective-communication duties apply to businesses open to the public online, but no detailed Title III web regulation selects a WCAG version ([DOJ Title III guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s2), [technical flexibility](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)). The statutory “place of public accommodation” question remains fact-specific ([Title III](../sources/compliance-regimes-ada-statute-title-iii.md#s1)). | Studio, event, merch, subscription, or other public-facing service changes; a government contract can separately bring Title II's WCAG 2.1 AA rule into scope ([Title II scope](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s2), [WCAG 2.1 AA](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3)). |
| **SOC 2 / ISO/IEC 27001 / ASVS** | **No fetched source makes formal attestation a launch obligation.** ISO/IEC 27001 specifies an organization-wide ISMS and risk treatment; Clauses 4–10 cannot be excluded from a conformity claim ([ISO abstract](../sources/compliance-soc-iso-27001-2022.md#s1)). ASVS has no official OWASP certification ([ASVS certification disclaimer](../sources/compliance-soc-owasp-asvs-5-framework.md#s16)). | A counterparty contract, procurement questionnaire, funding/insurance condition, or legal mandate. Re-check the proposed 2027 TSC before criterion-level mapping ([AICPA timeline](../sources/compliance-soc-aicpa-soc2-public-pages.md#s4)). |

## Stage 1 — 0.5.0 minimal launch

### 1. Establish one accountable control system

**Recommended:** name one operator accountable for the compliance register and one for security
operations, with named deputies. Create four linked inventories:

- **Data:** account/OAuth identifiers, email and consent records, follows, studio inquiries,
  creator media, chat, security logs, PostgreSQL/Garage locations, SMTP recipients, and Stripe
  metadata. For each category record purpose, owner, location, recipients, retention period or
  criteria, deletion path, and whether it leaves S/NC's infrastructure.
- **Assets:** Proxmox host and LXCs, Caddy, PostgreSQL, Garage, SRS/Liquidsoap, PM2, Forgejo,
  SMTP, DNS, Stripe, backup locations, and administrative interfaces. CSF explicitly calls for
  software/service/system and supplier-service inventories ([CSF ID.AM](../sources/compliance-soc-nist-csf-20.md#s14)).
- **Vendors:** criticality, data received, contractual privacy/security terms, incident contact,
  assurance evidence, and offboarding path. CSF calls for criticality, due diligence, ongoing risk
  handling, and supplier inclusion in incident planning ([CSF supply chain](../sources/compliance-soc-nist-csf-20.md#s14)).
- **Controls/evidence:** each control's owner, implementation, last review, exceptions, and link to
  deploy records, review notes, test output, incident records, or restore evidence.

Write a CSF 2.0 **Current Profile** and a risk-prioritized **Target Profile** scoped to this actual
system; NIST designed Profiles for exactly that current/target comparison ([CSF Profiles](../sources/compliance-soc-nist-csf-20.md#s9)).
Do not represent the resulting self-assessment as independent certification.

### 2. Set the application and host security baseline

- **Recommended:** tailor **ASVS 5.0 Level 1** to the application, omitting genuinely irrelevant
  chapters as OWASP permits, and track each requirement as pass/fail with evidence. L1 contains 70
  of 345 requirements; L2 is cumulative at 253 ([ASVS census](../sources/compliance-soc-owasp-asvs-5-controls.md#s10)).
  OWASP identifies L1 as the initial adoption layer and tells organizations to select higher levels
  by risk and user expectations ([ASVS level selection](../sources/compliance-soc-owasp-asvs-5-framework.md#s12),
  [tailoring](../sources/compliance-soc-owasp-asvs-5-framework.md#s13)).
- Convert technically testable requirements into unit/integration/e2e checks, but retain manual
  architecture and documentation review. Tool-only scanning cannot establish business-logic or
  access-control conformance ([ASVS test design](../sources/compliance-soc-owasp-asvs-5-framework.md#s14),
  [automation limits](../sources/compliance-soc-owasp-asvs-5-framework.md#s18)).
- **Recommended:** obtain the actual CIS v8.1 IG1 Safeguard list and apply it to Proxmox/LXC and
  supporting services. CIS calls IG1 “essential cyber hygiene,” but the Safeguard texts were not
  retrieved in this research, so do not claim IG1 completion from the public overview alone
  ([CIS overview](../sources/compliance-soc-cis-controls-v8-1.md#s1)).
- Enforce unique administrative identities, least privilege, MFA where supported, immediate
  deprovisioning on role change, and separate least-privilege service accounts. NIST supplies the
  least-privilege and termination templates ([NIST AC-6/PS-4](../sources/compliance-soc-nist-sp800-53r5-controls.md#s1));
  ASVS L2 adds service authentication, no default credentials, MFA, and encrypted connections
  including management and databases ([ASVS service accounts](../sources/compliance-soc-owasp-asvs-5-controls.md#s4),
  [transport/MFA](../sources/compliance-soc-owasp-asvs-5-controls.md#s8)).
- Keep secrets out of source and build artifacts, production debug off, and unintended monitoring
  endpoints closed ([ASVS configuration](../sources/compliance-soc-owasp-asvs-5-controls.md#s5)).
  Document risk-based dependency remediation windows now and add an SBOM by the public-platform
  stage ([ASVS dependencies](../sources/compliance-soc-owasp-asvs-5-controls.md#s6)).

### 3. Produce useful security evidence from day one

| Control | Minimal implementation | Evidence to retain |
|---|---|---|
| **Logging** | Inventory events, format, location, access, use, and retention for Caddy, API/auth, PostgreSQL, Garage, streaming, PM2, and Proxmox. Synchronize timestamps; redact by sensitivity; record authentication and failed authorization; protect logs and send security logs to a logically separate store. These are selected ASVS L2 controls recommended early, not an assertion that L1 includes logging ([ASVS logging](../sources/compliance-soc-owasp-asvs-5-controls.md#s3)). | Log inventory, redaction tests, access policy, sample investigation timeline, review findings. NIST requires the adopting organization to set review frequency and recipients ([AU-6/AU-9](../sources/compliance-soc-nist-sp800-53r5-controls.md#s2)). |
| **Access review** | Review Proxmox, database, Garage, Forgejo/CI secrets, PM2, Stripe, DNS, SMTP, and application admin rights; disable and revoke on departure or role change. CSF explicitly includes reviewed entitlements and separation of duties ([PR.AA-05](../sources/compliance-soc-nist-csf-20.md#s15)). | Dated reviewer, account list, changes, revoked credentials, exceptions and due dates. |
| **Change control** | Put code and infrastructure changes through recorded review with security/privacy impact where relevant; include Caddy and Proxmox changes, not only application deploys. NIST CM-3/CM-4 calls for controlled change types, approval, documented decisions, and pre-implementation impact analysis ([NIST change control](../sources/compliance-soc-nist-sp800-53r5-controls.md#s3)). | Linked change, approval, tests, deploy, rollback, and exception record. |
| **Incident response** | Name who declares an incident, who contains it, who preserves evidence, who contacts suppliers/counsel, and who communicates. Cover account takeover, malicious upload, exposed Garage data, Stripe/webhook compromise, SMTP abuse, and host loss. CSF includes declaration, third-party coordination, investigation provenance, and notification ([CSF response](../sources/compliance-soc-nist-csf-20.md#s15)). | Short plan, contact tree, tabletop notes, timeline, containment/eradication/recovery record, lessons learned. NIST's template explicitly includes those lifecycle stages ([IR-4/IR-8](../sources/compliance-soc-nist-sp800-53r5-controls.md#s4)). |
| **Backup/recovery** | Choose RPO/RTO and restoration priorities first; back up PostgreSQL, Garage, system configuration, and recovery documentation with protected credentials; test restoration to a known state and verify backup integrity before use ([NIST CP-2/9/10](../sources/compliance-soc-nist-sp800-53r5-controls.md#s5), [CSF RC.RP-03](../sources/compliance-soc-nist-csf-20.md#s15)). | Approved RPO/RTO, backup job status, isolated restore test, measured recovery time/data loss, corrective actions. |

Use SP 800-61 Rev. 3 as the incident-response Target Profile, but define “incident,” “data breach,”
and notification terms against S/NC's environment and applicable law as NIST directs
([SP 800-61r3](../sources/compliance-soc-nist-sp800-61r3-incident-response.md#s2),
[local definitions](../sources/compliance-soc-nist-sp800-61r3-incident-response.md#s3)).

### 4. Close immediate privacy and email controls

1. **Publish a truthful data and retention notice.** Even where a particular statute is not yet
   triggered, record real purposes, recipients, storage, and deletion behavior. If GDPR becomes
   applicable, Article 13 requires purposes and legal bases, recipients, transfer facts, and
   retention period/criteria ([GDPR notice](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11)).
   Data minimization and storage limitation require purpose-relative retention, not indefinite
   “while active” storage ([GDPR principles](../sources/compliance-privacy-gdpr-eu-2016-679.md#s7)).
2. **Build one authenticated rights/deletion runbook.** Export account, consent, follow, inquiry,
   subscriber, and uploaded-content records in a common electronic form; delete or de-identify live
   systems; instruct processors; document legal exceptions; and prevent restored backups from
   resurrecting deleted live records. Colorado Rule 4.06 permits backup deletion to lag until
   restoration/access, not indefinite restoration into active use ([CPA deletion](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5)).
   A one-calendar-month internal response target from first receipt is a conservative operational
   choice covering the EU clock; EU extensions require notice within the first month
   ([EU request clock](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10)). Do not represent
   voluntary rights handling as an admission that every regime applies.
3. **Keep consent purpose-specific and demonstrable.** Preserve the unticked, versioned,
   timestamped double-opt-in pattern and one-click withdrawal. GDPR requires demonstrable consent
   and withdrawal as easy as giving it ([GDPR consent](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9));
   Colorado rejects blanket terms acceptance, silence, inactivity, and pre-ticked boxes
   ([CPA Rule 7.03](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3)).
4. **Separate transactional and promotional templates.** Keep OTP, password reset, confirmation,
   receipt, and requested live notices free of promotional subject lines and content. Every
   commercial message needs a functioning opt-out for at least 30 days, opt-out processing within
   10 business days, clear opt-out notice, and a valid physical postal address; affirmative consent
   waives only the advertisement label ([CAN-SPAM opt-out](../sources/compliance-privacy-can-spam-15usc-7701.md#s4),
   [10 days](../sources/compliance-privacy-can-spam-15usc-7701.md#s5),
   [content requirements](../sources/compliance-privacy-can-spam-15usc-7701.md#s6),
   [consent exception](../sources/compliance-privacy-can-spam-15usc-7701.md#s7)). A street address,
   registered PO box, or registered CMRA mailbox qualifies ([FTC address definition](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s4)).
   Opt-out cannot require login or more than one web page ([FTC opt-out mechanics](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5)).
5. **Publish a storage notice and reset-preferences control.** List session cookies, theme/layout
   storage, form drafts, purpose, and lifetime. Authentication storage fits the UK's explicit
   exception; UK preference storage needs clear information and a simple free objection route
   ([UK PECR](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3),
   [appearance exception](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4)). Do not claim the
   same blanket preference exception under EU ePrivacy ([EU rule](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)).
6. **Preserve double opt-in for marketing.** EU ePrivacy Article 13 establishes prior consent,
   with a sale-context soft opt-in only for the same party's similar products/services and a free
   refusal opportunity at collection and in every message ([EU prior consent](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2),
   [soft opt-in](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s3)). UK PECR has the
   same basic consent/soft-opt-in structure ([UK PECR reg. 22](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6)).
   Both prohibit disguised senders and missing valid opt-out addresses ([EU sender rule](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4),
   [UK sender rule](../sources/compliance-privacy-uk-pecr-2003-2426.md#s7)). Their application to a
   US sender still depends on the relevant national law, which was not established here.

### 5. Choose an age policy rather than leaving it implicit

**Recommended launch simplification:** if the product does not need teen accounts, adopt an 18+
account-eligibility policy as a product decision, enforce it neutrally, and avoid retaining a full
birthdate when only an allow/block result is needed. This is **not** a claim that COPPA or Colorado
universally mandates 18+.

If teens are admitted, use a neutral age screen before other registration data and block under-13
participation unless S/NC deliberately implements COPPA-compliant notice and verifiable parental
consent. The FTC expressly permits a general-audience service to block under-13s and recommends a
neutral age question at registration ([FTC H.3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s6)).
For known or willfully disregarded under-18 users, apply Colorado's reasonable-care rule, avoid
engagement-extending design and prohibited secondary retention/profiling, and perform a data
protection assessment plus mitigation where heightened risk exists ([Colorado care](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11),
[assessment/mitigation](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14)).
Publish a parent contact and a runbook that treats a credible report as actual knowledge
([FTC actual knowledge](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s5)).

### 6. Make accessibility a release property

**Recommended engineering target:** WCAG **2.2 AA**, with **2.1 AA** as the recognized federal
benchmark. This is a proportionate technical choice, not a claim that Title III directly mandates
either version. DOJ gives private businesses flexibility while naming WCAG as helpful guidance
([DOJ](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)); the Title II rule
names 2.1 AA for governments ([Title II benchmark](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3)).

Test full pages, responsive variations, and complete sign-up/sign-in/inquiry processes; WCAG
conformance is not a component-level average ([full pages](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s2),
[complete processes](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s3)). Add automated
checks plus keyboard and screen-reader review for public routes in both color modes and at mobile
and desktop widths. Preserve visible focus, announced form errors, reduced motion, paste/autofill
for OTP, alt-text paths, and accurate synchronized captions for S/NC-produced video; DOJ expressly
identifies missing captions, alt text, inaccessible forms, and mouse-only navigation as barriers
([DOJ barriers](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s4),
[caption/form details](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s5)).
Publish an accessibility contact and known-gap statement. Any auxiliary-aid deferral requires a
fact-specific fundamental-alteration or undue-burden analysis by the entity, not a generic “small
cooperative” assertion ([ADA § 12182(b)(2)(A)(iii)](../sources/compliance-regimes-ada-statute-title-iii.md#s4)).

**Conditional launch gate:** if 0.5.0 enables public user-directed stored uploads, complete the
Stage 2 DMCA controls before enabling them rather than waiting for a later growth label.

## Stage 2 — Public creator/fan platform

### 1. Raise assurance to the public-platform baseline

- Move the tailored application baseline to **ASVS Level 2** (253 cumulative requirements), which
  OWASP says most applications should strive to achieve ([ASVS L2](../sources/compliance-soc-owasp-asvs-5-framework.md#s10),
  [census](../sources/compliance-soc-owasp-asvs-5-controls.md#s10)). Include sensitive-data
  classification and documented protection rules for retention, logging, access, and encryption
  ([ASVS data protection](../sources/compliance-soc-owasp-asvs-5-controls.md#s7)).
- Move governance toward repeatable, approved, reviewed policy and supplier agreements; these are
  NIST's notional Tier 3 characteristics, not a universal maturity quota ([CSF Tier 3](../sources/compliance-soc-nist-csf-20.md#s13)).
  NIST ties progression to risk, mandates, and cost-benefit ([CSF Tier progression](../sources/compliance-soc-nist-csf-20.md#s11)).
- Perform source/documentation-led security testing for authorization, creator tenancy, upload
  hooks, stream keys, chat, and payment state. OWASP favors hybrid testing over black-box-only
  testing for ASVS assurance ([ASVS penetration testing](../sources/compliance-soc-owasp-asvs-5-framework.md#s19)).

### 2. Earn and maintain the DMCA § 512(c) limitation before public uploads

1. **Designate one agent publicly and with the Copyright Office.** Publish the agent's name or
   role, mailing address, phone, and email on an accessible copyright page, and register the same
   information electronically. The provider's full legal name and physical street address are
   required; a PO box for the provider needs a narrow safety waiver, while the agent's own mailing
   address may be a PO box ([37 CFR information](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s2),
   [agent/alternate names](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s3)). List
   “Signal to Noise Collective,” “S/NC,” relevant trade names, and the top-level domain
   ([Copyright Office alternate names](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s5)).
2. **Calendar renewal and preserve organizational ownership.** The designation expires three years
   after registration unless amended or resubmitted; either starts a new three-year period
   ([37 CFR renewal](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5)). The current
   fee is $6 per designation/amendment/resubmission, a 2026 operational figure to re-check
   ([Copyright Office fee](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s2)).
   Use an organizational registration account: terminating the account terminates its designations
   ([account hazard](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s7)).
3. **Publish and implement a repeat-infringer policy.** Terms must communicate termination in
   appropriate circumstances, and the policy must be reasonably implemented; the statute does not
   prescribe a strike count ([§ 512(i)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s5)).
   Let counsel choose the policy language and count; implement auditable account-level actions
   rather than treating chat timeouts as copyright enforcement.
4. **Implement notice and counter-notice handling.** Intake must capture signature, work,
   locatable material, complainant contact, good-faith statement, and accuracy/authority statement
   under penalty of perjury ([six elements](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s3)).
   Promptly help a sender cure a partially compliant notice where § 512(c)(3)(B) requires it
   ([deficient notices](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s4)). Provide an
   admin action that disables media playback/discovery without destroying evidence, promptly notify
   the subscriber, forward a valid counter-notice, and restore in 10–14 business days unless timely
   notice of court action arrives ([§ 512(g)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)).
5. **Handle livestreams separately.** Keep immediate stream-key revocation and an incident log.
   Do not assert that a rolling HLS window automatically satisfies § 512(a): automatic processing,
   no provider selection, transient retention, and no content modification are separate statutory
   conditions, and HLS repackaging's “modification” status was not resolved here
   ([§ 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)). Recordings and DVR
   require the stored-content analysis regardless of how the live stream was treated.

### 3. Operate privacy and child-safety tripwires

- Re-run the applicability matrix before EU/UK campaigns, localized pricing, EU/UK creator
  promotion, analytics, recommendation profiling, or adtech. Mere accessibility is insufficient,
  but EDPB factors and monitoring purposes can change the result ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3),
  [EDPB monitoring](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)).
- If EU GDPR applies, document a lawful basis for every purpose—consent, contract, and legitimate
  interests are the potentially relevant quoted bases, but the mapping remains S/NC's documented
  judgment ([Art. 6](../sources/compliance-privacy-gdpr-eu-2016-679.md#s8)). Maintain a RoPA;
  continuous account processing is not rescued merely by having fewer than 250 staff when
  processing is not occasional ([Art. 30](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16)).
  Assess the Article 27 representative, legal-basis/transfer notice, and Chapter V safeguards for
  US processor flows ([Art. 27](../sources/compliance-privacy-gdpr-eu-2016-679.md#s15),
  [Arts. 44–45](../sources/compliance-privacy-gdpr-eu-2016-679.md#s17),
  [Art. 46 clauses](../sources/compliance-privacy-gdpr-eu-2016-679.md#s24)). UK scope separately
  requires assessing a UK representative ([UK Art. 27](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2)).
- If Colorado's general thresholds are met, expand the notice to categories, purposes, rights and
  appeal mechanics, and third-party sharing; do not require a new account for rights requests
  ([CPA notice](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9)). Implement access,
  correction, deletion, portability, and the 45+45-day clock, plus minimization, secondary-use and
  sensitive-data consent, and reasonable security ([CPA rights](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8),
  [duties](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10)). Universal opt-out applies
  to covered targeted-advertising/sale processing, not every kind of processing ([UOOM](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s16)).
  If California applies, add collection-time category/purpose/sale-share/retention notice,
  service-provider contracts, reasonable security, downstream deletion, and its 45+45-day clock
  ([CCPA collection and contracts](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5),
  [requests](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6),
  [deletion](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7)). A “Do Not Sell or Share”
  link is tied to selling/sharing and specified sensitive-information uses, not automatically to
  every online business ([CCPA opt-out link](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s9)).
- Route child-directed creator programs through prior review or decline them until a compliant
  consent flow exists. COPPA personal information includes usernames used as contact information,
  IP/persistent identifiers, and a child's image or voice in uploaded media ([COPPA definitions](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s2)).
  The 2025 amendments are fully in force and add separate third-party-disclosure consent, a written
  security program/vendor assurances, and a published written retention policy for in-scope
  operators ([compliance date](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1),
  [separate consent](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6),
  [security program](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s8),
  [retention](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s9)).
- Keep the no-behavioral-tracking invariant. COPPA's internal-operations carve-out protects
  identifiers used only to run, authenticate, and secure the service, not profiling or behavioral
  contact ([internal operations](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s3)).

### 4. Handle user-contributed accessibility honestly

Platform-controlled players, upload flows, chat UI, navigation, and forms must be tested directly.
For genuinely uncontrolled contributed media/chat, WCAG permits a conformance claim only with
monitoring and repair within two business days, or a statement of partial conformance; this is a
conformance mechanism, not an ADA safe harbor ([WCAG § 5.4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5)).
Add WebVTT sidecar upload and player text-track support, alt text/decorative-image controls, and an
access-issue response path. For a 2.2 AA target, include focus obscuring, 24×24 CSS-pixel targets
subject to exceptions, dragging, consistent help, redundant entry, and accessible authentication
([WCAG 2.2 additions](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s2),
[target size](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s4),
[authentication](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s5)).

## Stage 3 — Studio and patron monetization

### 1. Preserve and evidence the narrow payment boundary

- Complete Stripe's PCI Dashboard wizard and the generated SAQ A annually, then confirm with the
  acquirer whether and where submission is required. Stripe describes PCI as an annual process and
  provides the wizard for Level 3/4 merchants ([annual process](../sources/compliance-regimes-stripe-pci-dss-guide.md#s8),
  [dashboard](../sources/compliance-regimes-stripe-pci-dss-guide.md#s6)); PCI SSC assigns the
  submission/selection decision to the compliance-accepting entity ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6)).
  Do not confuse a low transaction validation tier with exemption from PCI DSS itself
  ([Stripe Level 4 note](../sources/compliance-regimes-stripe-pci-dss-guide.md#s2)).
- Add a mechanical architecture check forbidding Stripe.js/Elements or raw-card fields unless a
  compliance review approves the change; test log redaction and ensure backups/exports contain no
  cardholder data. Continue signature-verified, fail-closed webhooks over TLS and implement Stripe's
  IP allowlist guidance ([Stripe webhooks](../sources/compliance-regimes-stripe-security-integration-guide.md#s5)).
  Use TLS 1.2+ on S/NC payment-entry pages ([Stripe TLS](../sources/compliance-regimes-stripe-security-integration-guide.md#s3)).
- Treat integration changes as control changes: **embedded Checkout** remains Stripe-hosted but
  activates the SAQ A r1 script criterion; **merchant-hosted card forms** move to SAQ A-EP;
  **direct raw-card API handling** moves to SAQ D ([PCI embedded criterion](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
  [meeting the criterion](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4),
  [Stripe boundaries](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4)).
- Resolve Stripe's generic quarterly-ASV-scan statement with the generated questionnaire and
  acquirer rather than asserting either that it always applies or that SAQ A always eliminates it
  ([Stripe programme statement](../sources/compliance-regimes-stripe-pci-dss-guide.md#s7)). An
  external origin scan remains useful defense-in-depth, independent of that unresolved submission
  question.

### 2. Extend existing controls to money-bearing journeys

- Include plan selection, patron checkout entry, studio inquiry, account recovery, refund/cancel,
  and notification templates in accessibility, authorization, logging, incident, and change tests.
  WCAG complete-process conformance covers every page in a process ([WCAG processes](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s3)).
- Define retention for payment references, invoices, patron consent, inquiries, and suppression
  records with counsel. Do not use “financial records” as a blanket GDPR erasure exception; the
  quoted exception is for a qualifying Union/Member-State legal obligation or public-interest /
  official-authority task ([GDPR Art. 17](../sources/compliance-privacy-gdpr-eu-2016-679.md#s13)).
- Reassess DMCA direct-financial-benefit/control and repeat-infringer handling for paid creator
  content; § 512(c)(1)(B) expressly combines those facts ([§ 512(c)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)).
- Keep promotional upsells out of transactional receipts unless the mixed-message rules and all
  commercial-email footer requirements are deliberately satisfied ([FTC primary purpose](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1)).

### 3. Commission formal assurance only against a defined demand

When a counterparty requires SOC 2:

1. Write the system description before engaging the auditor: covered services, commitments,
   Proxmox/LXC/Caddy/PostgreSQL/Garage/streaming/SMTP components, people/data, applicable TSC,
   customer controls, subservice organizations such as Stripe where applicable, excluded criteria,
   significant changes, and incidents. AICPA's proposed retained Description Criteria identify
   these nine areas ([AICPA description areas](../sources/compliance-soc-aicpa-soc2-public-pages.md#s6));
   AT-C confirms that management authors the description and assertion ([AT-C system description](../sources/compliance-soc-aicpa-atc-sections.md#s3),
   [assertion](../sources/compliance-soc-aicpa-atc-sections.md#s4)).
2. Choose **Type 1** only if the requester accepts point-in-time design assurance. Otherwise run
   controls for the agreed period and commission **Type 2**, retaining evidence for the auditor's
   operating-effectiveness tests ([AT-C types](../sources/compliance-soc-aicpa-atc-sections.md#s2)).
3. Read the resulting report's criteria, period, exclusions, complementary controls, incidents,
   limitations, and test results—not just a logo. AICPA permits a logo after at least one SOC
   report without the logo conveying type, period, or criteria ([logo scope](../sources/compliance-soc-aicpa-soc2-public-pages.md#s7));
   examination reports provide reasonable, not absolute, assurance ([AT-C report contents](../sources/compliance-soc-aicpa-atc-sections.md#s6)).

Choose ISO/IEC 27001 when a counterparty needs an ISMS conformity route or S/NC deliberately wants
that management system. It is designed for organizations of any size, but Clauses 4–10 are
mandatory in full; the official SME handbook exists but was not read ([ISO scope](../sources/compliance-soc-iso-27001-2022.md#s1),
[SME handbook record](../sources/compliance-soc-iso-27001-2022.md#s3)). No cost, certification
cycle, or security-outcome claim is supported by the retrieved evidence.

## Operating cadence and evidence register

The following cadence is a **recommended starting schedule for S/NC**, not a universal NIST,
OWASP, AICPA, or legal minimum. Legal and registry deadlines are separately identified.

| Control | Proposed cadence | Durable evidence |
|---|---|---|
| Privileged access and service accounts | Quarterly and immediately on role change | Reviewed account list, approvals, revocations, exceptions |
| Security-log review | Automated alerts continuously; weekly human triage; deeper review after incidents | Findings, disposition, escalation, investigation timeline |
| Code/infrastructure change review | Every controlled change | Impact assessment, approval, tests, deployment and rollback record |
| Dependency/SBOM and vendor review | Continuous dependency alerts; quarterly critical-vendor review and on material change | SBOM, remediation aging, contracts, assurance documents, incident contacts |
| Restore test | Quarterly, rotating PostgreSQL, Garage, configuration, and full-service recovery | Measured RPO/RTO result, integrity check, corrective actions |
| Incident tabletop | Twice yearly and after a material incident or architecture change | Scenario, decisions, communications, lessons learned, plan update |
| Privacy/data inventory and applicability | Quarterly tripwire review; before targeted marketing, analytics, biometric, minor, or new-country features | Data map, threshold counts, decision, counsel questions, policy updates |
| Rights requests | Internal target: one calendar month from receipt | Authentication, export/deletion record, processor instructions, response |
| Accessibility | Every relevant change plus scheduled manual audit | Automated results, keyboard/screen-reader notes, known gaps, fixes |
| PCI | Annual and on payment-integration change | SAQ A, acquirer instruction, architecture check, webhook/TLS evidence |
| DMCA | Update on contact change; renew every three years | Registry receipt, public page, renewal reminder, notice/counter-notice log |

NIST intentionally leaves log-review frequencies, recovery objectives, termination timing, and
other assignments to the organization ([NIST logging assignments](../sources/compliance-soc-nist-sp800-53r5-controls.md#s2),
[recovery assignments](../sources/compliance-soc-nist-sp800-53r5-controls.md#s5)). Recording the
chosen values and their results is what turns a policy into operating evidence.

## Contradictions and unresolved gray areas

1. **GDPR accessibility versus targeting.** Recital 23 says mere accessibility is insufficient,
   and the EDPB excludes inadvertent/incidental provision ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3),
   [EDPB § 2(b)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s5)).
   But its strongest “only offered outside the EU” example assumes geographic exclusivity, which
   S/NC does not have ([EDPB § 2(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s2)).
   **Resolution:** rely provisionally on the broader incidental-provision guidance and absence of
   targeting factors, not on a claimed statutory safe harbor; obtain counsel review before
   commercially relying on it. Security-only session/logging purposes point away from monitoring,
   but the EDPB's non-exhaustive list includes online tracking through cookies, so analytics would
   materially change the analysis ([EDPB monitoring](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)).

2. **EU and UK storage rules diverge.** EU ePrivacy has the narrow strictly-necessary exception;
   UK PECR now expressly accommodates authentication, user selections, appearance preferences with
   information/opt-out, and limited first-party statistics ([EU Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1),
   [UK Schedule A1](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4)).
   **Resolution:** disclose and provide reset/object controls everywhere; do not claim an EU
   preference-storage exemption. National territorial reach remains unresolved.

3. **Rights clocks diverge.** EU GDPR runs one month from receipt with a notified extension;
   Colorado and California use 45 days plus 45; the UK now starts from the latest of receipt, ID
   information, or fee and can pause an Article 15 request for scope clarification
   ([EU](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10),
   [Colorado](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8),
   [California](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6),
   [UK start](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1),
   [UK pause](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3)).
   **Resolution:** use a one-calendar-month, no-pause internal target; preserve jurisdiction-specific
   deadline calculations in the request record rather than relying on extensions.

4. **Colorado's thresholds do not describe its whole reach.** General duties have consumer-count
   and biometric gates, while the known-minor provisions sit outside those count thresholds
   ([thresholds](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1),
   [minors](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2)). The two biometric
   definitions also differ: identifier capability versus data used/intended for identification,
   with a media exclusion only for the latter ([definitions](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7),
   [media exclusion](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)).
   **Resolution:** reassess both age and identification features independently; do not infer that
   “under 100,000 users” or “we host ordinary video” resolves either question.

5. **California's entity gate remains unresolved.** Colorado has no general nonprofit/cooperative
   exemption in the quoted threshold provision; California requires organization/operation for
   owners' profit or financial benefit as well as a threshold ([Colorado](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1),
   [California](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1)).
   **Resolution:** have counsel examine the LCA/PBC governing documents and surplus allocation;
   separately retrieve the current CPPA-adjusted revenue figure.

6. **PCI guidance answers different questions.** Stripe groups Checkout and Elements under SAQ A
   by card-data location, while PCI SSC distinguishes embedded forms from redirects for the new
   script criterion ([Stripe](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3),
   [PCI SSC](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2)). Stripe's generic
   Level 4 ASV-scan statement also sits uneasily with a fully outsourced SAQ A environment
   ([Stripe scans](../sources/compliance-regimes-stripe-pci-dss-guide.md#s7)).
   **Resolution:** preserve the redirect, follow the integration-specific generated questionnaire,
   and obtain the acquirer's answer. The gated SAQ A r1 line-item table was not independently read.

7. **Live HLS does not map cleanly to one DMCA category.** Stored uploads fit § 512(c); transient
   transmission resembles § 512(a), but that limitation requires automatic handling and no content
   modification and supplies no (c)-style notice workflow ([§ 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7),
   [§ 512(c)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)).
   **Resolution:** maintain key revocation and the full (c) workflow for uploads; ask counsel about
   HLS packaging and any recording/DVR feature rather than claiming immunity from a rolling window.

8. **Title II's fixed WCAG rule is not Title III's rule.** Governments usually must meet WCAG 2.1
   AA; private businesses must comply with ADA nondiscrimination/effective communication but DOJ
   has not issued equivalent detailed Title III web standards ([Title II](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3),
   [Title III guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)).
   **Resolution:** use 2.1 AA as the defensible benchmark and 2.2 AA as the engineering target
   without calling either a universal private-business statutory safe harbor. WCAG's two-business-
   day repair/partial-conformance mechanism is likewise not an ADA defense ([WCAG § 5.4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5)).

9. **Assurance terminology and scope are not interchangeable.** AICPA calls SOC 2 an examination;
   market filings sometimes say “certified” ([AICPA](../sources/compliance-soc-aicpa-soc2-public-pages.md#s2),
   [market wording](../sources/compliance-soc-sec-edgar-soc2-filings.md#s3)). ASVS is testable by
   requirement but has no official certification and excludes important operational areas
   ([ASVS disclaimer](../sources/compliance-soc-owasp-asvs-5-framework.md#s16),
   [scope](../sources/compliance-soc-owasp-asvs-5-framework.md#s4)).
   **Resolution:** disclose the exact framework version, scope, method, exclusions, period, and
   reviewer/auditor for every claim; never collapse ASVS verification, CSF self-assessment, SOC 2,
   and ISO conformity into one “compliant” label.

## Evidence limits and counsel checklist

- **Gated texts:** the 2017 TSC/2022 points of focus and proposed 2027 TSC PDFs were not retrieved;
  no criterion-level SOC 2 mapping is asserted ([AICPA access record](../sources/compliance-soc-aicpa-soc2-public-pages.md#s8)).
  ISO/IEC 27001/27002 full texts and the SME handbook were paywalled; only official catalogue
  abstracts were used ([ISO record](../sources/compliance-soc-iso-27001-2022.md#s1)). CIS individual
  Safeguards were not retrieved ([CIS record](../sources/compliance-soc-cis-controls-v8-1.md#s1)).
  PCI DSS and SAQ A r1 PDFs were login-gated; FAQ 1588 is the basis for the quoted script criterion
  ([FAQ scope](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s1)).
- **Not established:** SOC 2/ISO cost or breach reduction; a current crosswalk among TSC, CSF 2.0,
  ASVS 5.0, and ISO 27001:2022; judicial meaning of DMCA “expeditiously,” “apparent,” “right and
  ability to control,” or HLS “modification”; current CPPA-adjusted revenue; CCPA treatment of this
  entity; EU/UK direct-collection transfer analysis and current adequacy arrangements; national
  ePrivacy territorial reach; other states' privacy laws; Colorado disability law; or any
  production user/revenue/residency counts.
- **Ask counsel to settle:** legal entity and public addresses; EU/UK targeting and transfer
  position; LCA/PBC treatment under CCPA; teen versus 18+ account policy; child-directed creator
  programming; processor contracts and retention exceptions; DMCA agent, repeat-infringer language,
  livestream treatment, and counter-notice practice; ADA obligations and any auxiliary-aid
  deferral; and acquirer/card-brand validation instructions.
- **Freshness:** the COPPA amendments' compliance date was April 22, 2026 ([Federal Register](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1));
  UK PECR and request-clock changes took effect February 5, 2026 ([UK PECR](../sources/compliance-privacy-uk-pecr-2003-2426.md#s1),
  [UK Art. 12A](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)). The AICPA's proposed 2027
  TSC had a January 15, 2027 comment deadline and, if approved, a December 31, 2027 engagement
  effective date with early adoption permitted ([AICPA proposal](../sources/compliance-soc-aicpa-soc2-public-pages.md#s4)).
  Revalidate this roadmap at least annually and immediately on any applicability tripwire or
  material architecture change.
