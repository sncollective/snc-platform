# DPIAs and Data Protection Risk Assessments

Standing decision and authoring procedure for GDPR Article 35 Data Protection Impact Assessments
(DPIAs), Colorado Privacy Act Data Protection Assessments, and S/NC's internal Minors Data
Protection Assessment (Minors DPA). The purpose is to stop a high-risk feature before design or
procurement makes its harms difficult to remove.

This is an operational control, not a legal conclusion about every jurisdiction. The privacy owner
checks current law with counsel for a new processing purpose, children's access, biometrics, or a
novel automated decision. An assessment is a confidential governance record, not public marketing
copy; Colorado assessments must be available to the Attorney General on request.

## Current S/NC posture

- Accounts are **18+**. Registration asks for an age-and-Terms confirmation and records its policy
  and text versions in `consent_log`; it does not collect a birthdate. The Terms provide a contact
  route for a parent or guardian who believes an underage account exists. See
  [auth.md](../auth.md) and the [personal-data inventory](data-and-log-inventory.md#personal-data-inventory).
- S/NC does not currently sell personal data, run targeted advertising, use advertising trackers, or
  make legal/similarly significant automated decisions. Strictly necessary authentication cookies,
  security logs, creator-selected social connections, and ordinary payment processing are not to be
  relabelled as advertising or sale without a factual analysis.
- S/NC has no purpose-built biometric identification, precise-geolocation, or children's account
  feature. User-supplied text, images, audio, video, inquiries, and payment metadata can nevertheless
  contain sensitive information; the inventory and assessment must consider actual content and
  reasonably foreseeable use rather than declaring the whole platform non-sensitive by policy.
- Existing moderation, rate limits, and security logs do not automatically constitute large-scale
  systematic monitoring of a publicly accessible area. Their scale, population, matching,
  inferencing, and reuse are reviewed whenever those properties change.

A new vendor row in [access-and-vendor-register.md](access-and-vendor-register.md) and a processing
row in [data-and-log-inventory.md](data-and-log-inventory.md) do not replace an assessment. They are
inputs to it.

## Trigger table

Apply each regime separately. A single document can cover the same or similar processing only when
it actually satisfies each applicable instrument's content and review duties. Where applicability is
uncertain, S/NC's internal rule is to complete the assessment before launch rather than use that
uncertainty as a waiver.

| Processing or change | GDPR Art. 35 trigger | Colorado CPA / Rule 8 trigger | Current S/NC decision |
|---|---|---|---|
| **Targeted advertising**, including cross-context behavioral advertising or a new advertising partner | Assess before processing where likely high risk, considering scope, tracking, matching, and vulnerable people | Heightened-risk processing expressly includes targeted advertising; assessment required when the general CPA applies | **None currently.** Any proposal requires an assessment, opt-out/UOOM design, notice and vendor review before implementation |
| **Sale of personal data** for money or other valuable consideration | Assess before processing where likely high risk | Sale is expressly heightened-risk processing when the general CPA applies | **None currently.** Disclosure to a processor or requested service is not automatically a sale, but document the factual role analysis |
| **Profiling or automated evaluation with legal/similarly significant effects**, such as access to housing, employment, education, insurance, lending, healthcare, or essential services | Mandatory for systematic and extensive automated evaluation on which such decisions are based; other likely-high-risk profiling also requires a DPIA | Covers consequential-profiling risk and profiling with reasonably foreseeable unfair/deceptive treatment, unlawful disparate impact, financial/physical injury, offensive intrusion, or other substantial injury | **None currently.** Do not introduce eligibility, trust, pricing, access, or moderation decisions with these effects without both legal review and an assessment |
| **Sensitive / special-category data**, including biometrics, health, precise geolocation, and known-child data | Mandatory at large scale for Art. 9 or criminal-conviction data; assess other likely-high-risk sensitive processing before it starts | Sensitive-data processing is expressly heightened-risk; biometric applicability and consent duties can apply independently of ordinary consumer-volume thresholds | No purpose-built processing currently. New collection, inference, photo/voice identification, or geolocation requires the assessment and the relevant consent, public retention policy, and deletion controls |
| **Large-scale systematic monitoring of a publicly accessible area**, online or offline | Mandatory for systematic monitoring of a publicly accessible area on a large scale | Assess where monitoring creates a listed heightened risk, sensitive processing, or other substantial injury | Routine bounded security telemetry is the current posture. New persistent audience tracking, cross-service matching, or public-space surveillance is a pre-launch gate |
| **New technology or combined processing likely to cause high risk**, including novel identification, large-scale matching, or unexpected secondary use | General Art. 35(1) trigger applies even outside the three enumerated cases | Assess all heightened-risk processing; do not treat the examples as an exhaustive safe harbor | Privacy owner scores the nature, scope, context, purpose, necessity, and foreseeable harm at design intake |
| **Offering an online service, product, or feature to a known or willfully disregarded minor** | General DPIA triggers and applicable children's lawful-basis/design rules apply | C.R.S. § 6-1-1309.5 requires a Minors DPA when the offer presents heightened risk of harm; S/NC additionally requires one before any under-18 account launch | **18+ currently.** The Minors DPA gate below is mandatory before changing to 13+, even if counsel concludes a particular statutory trigger is not met |

Colorado's general CPA duties have statutory applicability thresholds. The SB 24-041 minors duties in
C.R.S. §§ 6-1-1305.5, 6-1-1308.5, and 6-1-1309.5 apply to a controller conducting business in
Colorado or intentionally targeting Colorado residents without those consumer-volume thresholds.
GDPR territorial scope, Member-State rules, and the age of valid child consent must also be checked;
a US-oriented 13+ decision does not settle EU/UK children's duties.

The privacy owner also evaluates annually whether GDPR Art. 37 requires a Data Protection Officer
(DPO), particularly if core activities become large-scale regular/systematic monitoring or
large-scale special-category processing. Where a DPO is designated, seek and record the DPO's advice
on every DPIA and protect the DPO's independence.

## Required workflow

1. **Open at design intake, not after implementation.** Name the privacy owner, technical owner,
   processing purpose, affected populations, proposed launch date, and every trigger considered,
   including triggers rejected with reasons.
2. **Freeze the data-flow facts.** Use the architecture and data inventories to identify sources,
   fields, subjects, storage, logs, recipients/processors, international transfers, retention,
   deletion, and access. Obtain processor assessment assistance and security/contract evidence under
   the vendor register before sending data.
3. **Assess necessity and alternatives.** For each purpose and data category, explain why the data is
   adequate, relevant, and limited to what is needed; compare a less intrusive alternative, including
   not doing the processing. Address consumer expectations, power imbalance, accessibility, and
   whether de-identified or local-only processing works.
4. **Identify harms and safeguards.** Score inherent and residual likelihood/impact. Include
   constitutional/speech/association, intellectual-privacy/chilling effects, security/misuse,
   discrimination/disparate impact, financial/physical injury, intrusion, autonomy/dark patterns,
   exclusion, and harms specific to children or other vulnerable groups. Every mitigation has an
   owner, due date, and objective verification.
5. **Consult appropriately.** Seek the DPO's advice where designated and data-subject/representative
   views where appropriate. For minors, include child-safety, accessibility, and parent/guardian
   review. Security-sensitive consultation material stays in the restricted record.
6. **Decide before launch.** The privacy owner and accountable operator sign only when residual risk
   is acceptable and every required mitigation is implemented and verified. Counsel signs the legal
   analysis for minors, biometrics, consequential profiling, or unresolved high risk. If GDPR
   residual high risk remains, do not process until the Article 36 prior-consultation question has
   been resolved with the supervisory authority as applicable.
7. **Keep and review.** Store the signed assessment, appendices, consultation, evidence, and decision
   in the encrypted compliance evidence store. Review at least annually while active for S/NC
   governance, at every material processing/risk change, after an incident or credible complaint, and
   when law or vendor behavior changes. Colorado minors assessments have an express material-change
   review duty.

A rejected feature remains in the restricted assessment register with its reasons; it is not deleted
merely because no processing launched.

## Minors DPA launch gate: 18+ to supervised 13+

**No part of this section authorizes a policy change.** All items are internal launch requirements
before S/NC can relax its current 18+ account policy to 13+ with parent/guardian supervision. Under
Colorado law a *minor* is under 18 and a *child* is under 13. COPPA's amended 2025 Rule and Colorado
Rule 7.06 add verifiable-parental-consent, security, retention, notice, and vendor duties for known
children under 13; a 13+ floor does not justify collecting under-13 data during age screening.

### A. Audience, age, and data inventory

- [ ] Complete the COPPA child-directed/mixed-audience analysis using subject matter, visuals,
  language, advertising, audience evidence, and actual knowledge. Document why 13+ is appropriate and
  why under-13 collection remains blocked. Do not treat a self-declaration as a universal legal safe
  harbor.
- [ ] Replace the current attestation only with an **age-neutral birth-year gate**: blank by default,
  no preselected/current year, no hint to falsify, no design that steers toward an eligible answer,
  and no personal information, persistent tracking, or account credential collected before the age
  result. Apply it server-side to every account-creation route—email/password, email OTP, Google,
  Apple, Twitch, and Mastodon when enabled—not only the visible registration form.
- [ ] Derive only the needed age band and eligibility result. Do not persist a full birthdate; discard
  the entered birth year after the eligibility/parent-link decision unless counsel documents a
  specific need and retention period. Preserve the policy/text version and consent receipt without
  turning the age record into an identity document.
- [ ] Inventory every minor-accessible feature and data flow: public profiles and creator pages,
  follows, search, media, chat, direct messages, bookings, Founder/subscription payments, mailing
  lists, Studio inquiries, notifications, OAuth, simulcast, moderation, logs, backups, and vendors.
  Include passive identifiers, photos/audio/video, public posting, and any location or inference.
- [ ] Define actual-knowledge escalation for reports, profile signals, moderation evidence, and a
  failed age gate. Freeze collection and remove or re-gate an account found below the permitted age;
  never silently continue processing while waiting for review.

### B. Heightened-protection defaults and design

- [ ] Start every 13–17 account with the most private supported settings: non-public contact details,
  no marketing emails, no public discoverability beyond the feature the minor knowingly uses, no
  adult-to-unconnected-minor unsolicited direct messaging, and no precise geolocation. Publishing is
  a separate, informed action with a clear audience preview, not a hidden default.
- [ ] Do not process a minor's data for targeted advertising, sale, or consequential profiling. Do not
  add secondary uses or retain beyond the disclosed, necessary period. Any consent route is specific,
  informed, freely given, revocable as easily as given, and uses the parent/guardian where required.
- [ ] Remove or disable engagement-maximizing design for minors: streaks, manipulative countdowns,
  autoplay loops intended to extend use, reward pressure, and repeated re-consent prompts. Test the
  actual UI for dark patterns; accept and reject choices have equal prominence and ease.
- [ ] Set a default quiet period for nonessential push, email, and in-app engagement notifications,
  including **22:00–07:00 local time** using an explicitly chosen or device-local setting rather than
  inferred location. Security, safety, and legally necessary messages may bypass it; promotional and
  “come back” notifications may not.
- [ ] Provide readily accessible safeguards against adult unsolicited contact, reporting, blocking,
  and moderator escalation. Assess chat and live-stream contexts for grooming, sexual/content
  exposure, harassment, doxxing, payment pressure, and public-identifiability risks.
- [ ] Keep payment and paid-subscription flows under the approved parent/guardian-supervision model.
  Do not assume entering a card proves adulthood or consent, and never use card details as an S/NC
  age-verification record.

### C. Parent/guardian consent, rights, and removal

- [ ] Implement a named, auditable parent/guardian workflow before activation: direct plain-language
  notice, verified relationship/consent method appropriate to the risk, separate choices for
  collection/use and third-party disclosure, timestamped receipt, easy revocation, and re-consent on
  material change. Consent buried in the general Terms is not sufficient.
- [ ] Give the parent/guardian and minor accessible ways to review the privacy notice and collected
  categories, correct data, refuse further collection/use, revoke consent, export where applicable,
  and delete the account. Verification must be proportionate and non-burdensome; never condition
  participation on excess personal information.
- [ ] Purpose-limit identity/relationship evidence to verification and delete it promptly afterward.
  Retain only the minimum consent receipt and audit trail. Record who verified, method, time, scope,
  and evidence-deletion time without keeping unnecessary identity documents.
- [ ] Provide an immediate parent/guardian removal route for an underage or improperly consented
  account. Suspend access and nonessential processing, preserve only required safety/legal evidence,
  propagate deletion to PostgreSQL, Garage, email/payment/social vendors as applicable, and apply the
  deletion-ledger replay to backups under [backup-and-recovery.md](backup-and-recovery.md#post-restore-deletion-re-application).
- [ ] Before a third party collects or receives a known child's information, document its
  confidentiality/security/integrity capability and obtain the written assurances required by COPPA
  §312.8(c). Keep processor assistance and responsibility allocation in the vendor register.

### D. Security, retention, testing, and sign-off

- [ ] Name the child-data security coordinator and document administrative, technical, and physical
  safeguards, least-privilege access, incident escalation, regular monitoring/testing, and at least
  annual program and risk evaluation. Where COPPA applies, this is a written security program, not an
  informal checklist.
- [ ] Publish and internally enforce a minor/child data retention policy naming each collection
  purpose, business need, and deletion timeframe. Indefinite retention is prohibited. Test scheduled
  deletion and vendor deletion, not just account-row deletion.
- [ ] Produce test evidence for the neutral gate on every auth route, under-13 refusal, default
  settings, quiet hours, adult-message restrictions, consent/revocation, parent removal, deletion,
  and backup replay. Test dark-pattern and accessibility review on desktop and mobile.
- [ ] Complete the reusable assessment below, including every reasonably foreseeable heightened risk
  to minors and a mitigation/elimination plan for each. Privacy, child-safety, technical, operator,
  and legal sign-offs are all required before launch.
- [ ] Keep the Minors DPA under C.R.S. § 6-1-1309.5 for the statutory longer-of period: three years
  after the processing operations cease or until S/NC ceases offering the assessed service, product,
  or feature. Record the actual computed destruction eligibility date rather than assuming a generic
  annual-review deletion.

## Reusable assessment template

Copy this structure into the restricted compliance record. Do not replace reasoned answers with
“N/A”; explain why a field does not apply.

### 1. Record and decision

| Field | Entry |
|---|---|
| Assessment title / identifier / version | |
| Processing owner / technical owner / privacy owner | |
| Dates opened, reviewed, approved, next review | |
| GDPR, Colorado, minors, or other triggers considered and reasons | |
| Data subjects and jurisdictions, including vulnerable groups | |
| Related architecture, inventory, vendor, and contract records | |
| Decision: approved / approved with conditions / rejected / prior consultation required | |
| Privacy, technical, operator, DPO (if designated), counsel, and child-safety sign-offs | |

### 2. Systematic description and operational elements

Describe the processing operations and purposes end to end, including any legitimate interest
pursued. For every data category, record:

- data subjects, source, fields, sensitive/known-child status, volume, frequency, and collection
  context;
- collection, use, matching/inference, storage, security logs, retention, sharing, archival, and
  deletion mechanics;
- technologies and models, automation and human review, processors and other recipients, access by
  each recipient, international transfers, and onward subprocessors;
- direct and indirect benefits to S/NC, the person, other stakeholders, and the public;
- the controller/person relationship, reasonable expectations, power imbalance, de-identification
  used, notice, choices, rights, and consultation performed.

### 3. Necessity and proportionality

For each purpose, show why the processing and every data category are necessary, adequate, relevant,
and time-limited. Document less intrusive alternatives considered, why they fail or were selected,
the retention schedule, and how secondary use is prevented or separately authorized.

### 4. Risk and mitigation register

| Risk / affected right or population | Scenario and harm (inherent) | Likelihood / impact | Safeguard and verification | Residual likelihood / impact | Owner / due date |
|---|---|---|---|---|---|
| Constitutional, speech, association | | | | | |
| Intellectual privacy / chilling effect | | | | | |
| Security, unauthorized access, adversarial use | | | | | |
| Discrimination / disparate impact | | | | | |
| Financial, physical, intrusion, autonomy, or other injury | | | | | |
| Minor-specific heightened risks (where applicable) | | | | | |

### 5. Approval, review, and retention

List unmitigated risk, conditions, implementation evidence, incident/complaint triggers, and the next
review. Record whether GDPR Art. 36 prior consultation is required and the outcome. Make Colorado
assessments available to the Attorney General on request through the privacy owner; do not publish
restricted appendices.

For active assessments, S/NC's internal retention baseline is the life of the processing plus three
years after it ceases, unless counsel sets a longer limitation/legal-hold period. Apply the special
Colorado minors rule above where it is longer. Record the destruction eligibility date and eventual
secure destruction; the assessment schedule never overrides a legal hold.

## Control evidence

| Control | Evidence produced by this runbook |
|---|---|
| CTL-CHG-02/07 | Trigger analysis, pre-design assessment, safeguards, sign-off, material-change and annual reviews |
| CTL-GOV-04 | Annual DPO-applicability record and DPO advice where designated |
| CTL-MIN-01 to CTL-MIN-11 | Audience/age analysis, neutral gate, child-data inventory, notices/consent, parental rights, security/retention tests, and minor-risk mitigation plan |
| CTL-DATA-11/12 | De-identification analysis, sensitive-data/consent and retention decisions |
| CTL-VND-02/03/07 | Processor assistance, contract/security evidence, and child-data written assurances before disclosure |
