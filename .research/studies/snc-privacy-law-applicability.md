# Privacy and Data-Protection Law Applicability for Signal to Noise Collective: Minimal Launch vs. Full Platform Scale

## Question and Bounds

**Question.** Which privacy and electronic-communications laws — EU GDPR, UK GDPR, the ePrivacy
Directive, the Colorado Privacy Act (CPA), the California CCPA/CPRA and the U.S. CAN-SPAM Act —
legally apply to Signal to Noise Collective (S/NC) *today* (minimal launch) versus *at full
platform scale*, and what concrete obligations (consent, cookies and `localStorage`, DSAR
export and deletion timelines, retention, transactional versus marketing email, privacy-policy
disclosures) follow from primary legal texts?

**Bounds.** Technical and operational compliance analysis for engineering and counsel
preparation; **not formal legal advice**. Claims are grounded in statutory text and official
regulator guidance retrieved directly on 2026-12-26 UTC. The architecture the law is applied
to is S/NC's actual one: a Colorado Limited Cooperative Association (LCA) and Public Benefit
Corporation (PBC), self-hosted in the United States behind Caddy with PostgreSQL and Garage S3,
Stripe Checkout (no raw card storage), a self-hosted SMTP/transactional relay, zero
third-party advertising or analytics trackers, strictly-necessary session cookies plus
functional `localStorage`/`sessionStorage`, a double-opt-in mailing list, a public Studio
Client Interest Form, OAuth/OTP accounts and creator media uploads/livestreams.

**Evidence provenance.**
- Primary texts fetched directly: EU GDPR (Publications Office CELLAR render of CELEX
  32016R0679 — the same OJ text EUR-Lex serves, used because EUR-Lex's public endpoint sat
  behind an AWS WAF challenge), ePrivacy Directive 2002/58/EC (original OJ act plus the
  19.12.2009 consolidated text), UK GDPR and PECR 2003 as revised on legislation.gov.uk
  (including the Data (Use and Access) Act 2025 changes in force 5 February 2026), the
  Colorado Privacy Act from the 2026 Colorado Revised Statutes, the Colorado AG's CPA Rules
  (4 CCR 904-3), California Civil Code § 1798.100 et seq. from leginfo.legislature.ca.gov,
  CAN-SPAM (15 U.S.C. ch. 103, 2023 U.S. Code edition) and the FTC's Can-SPAM Rule (16 CFR
  Part 316) from eCFR, and EDPB Guidelines 3/2018 on territorial scope. Raw copies are kept
  under `.research/reference/input/compliance-privacy/` (gitignored) for checking.
- **Not retrieved** (and therefore not relied on): the FTC's CAN-SPAM compliance-guide web
  page (404 on the fetch date), CPPA regulations (the revenue-threshold adjustment and the
  opt-out-signal specification), EDPB Guidelines 05/2021 on the Article 3 / Chapter V
  interplay, ICO guidance, national ePrivacy implementing laws, CJEU case law (Pammer,
  Weltimmo, Verein für Konsumenteninformation), and the EU–US Data Privacy Framework
  adequacy decision. Each is flagged where it would change an answer.
- **Architecture facts verified in the repository** on the same date: the unsubscribe token
  lives 90 days (`EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS`), the public unsubscribe page is a single
  page keyed by a signed token with no account required, marketing emails carry RFC 8058
  `List-Unsubscribe`/`List-Unsubscribe-Post` headers while transactional email does not, the
  mailing-list confirmation link expires after 48 hours, consent captures record a policy
  version and text version, server logs record IP for security events with header redaction,
  and **no email template carries a postal address**. Server location (United States) is the
  brief's premise, not something the repository proves.

---

## 1. The Entity the Law Sees

S/NC is a Colorado LCA/PBC. Two structural facts drive most of the applicability answers:

- **It "conducts business in Colorado."** Every Colorado consumer statute that keys on doing
  business in the state therefore reaches S/NC from day one; the only question is whether a
  *threshold* or *no-threshold carve-out* applies (§5 below).
- **It has no EU or UK establishment.** It self-hosts on its own hardware, with no EU office,
  employee or agent exercising stable activities there, so the "establishment" trigger in
  GDPR Article 3(1) is not met — the EDPB requires "the effective and real exercise of
  activities through stable arrangements" for establishment
  ([EDPB §1(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s10)),
  and S/NC has none. Whether the EU or UK regimes apply at all therefore turns entirely on
  the *targeting* criterion (§2–§3), and appointing a representative later would not create an
  establishment ([EDPB §4](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s8)).

---

## 2. EU GDPR — Does It Apply Today?

### 2.1 The two triggers

For a controller not established in the Union, the GDPR applies only where processing of
people *in the Union* is "related to" (a) offering them goods or services (paid or not) or
(b) monitoring their behaviour there ([GDPR Art. 3(2)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s2)).
Nationality and residence are irrelevant; what matters is being "in the Union" at the moment
of the triggering activity ([EDPB §2(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s1)).

### 2.2 "Offering" — the controlling analysis

Recital 23 makes "mere accessibility" of the website, an email address or a language
"insufficient to ascertain such intention," and lists what *may* make offering apparent:
an EU language or currency with ordering, or "the mentioning of customers or users who are
in the Union" ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3)). The EDPB
reads Article 3(2)(a) as aimed at services that "intentionally, rather than inadvertently or
incidentally, target individuals in the EU," and holds that when goods or services are
"inadvertently or incidentally provided to a person on the territory of the Union, the
related processing of personal data would not fall within the territorial scope of the GDPR"
([EDPB §2(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s2),
[§2(b)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s5)). Its
factor list — EU named in the offer, paid search or ad campaigns aimed at an EU audience,
EU top-level domain, EU-reachable phone or address, EU language or currency, delivery to EU
Member States, EU-customer testimonials
([EDPB §2(b)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s4)) —
is the checklist regulators will run.

**Applied to S/NC at minimal launch.** S/NC operates an English-language `.org` site, prices
in USD, runs no paid search or ad campaigns, publishes no EU phone number or address, ships
nothing to the EU digitally or physically, and showcases no EU-customer testimonials. None of
the EDPB factors is present. The closest EDPB analogue is the Swiss university whose online
application platform was open to students of any nationality, advertised nowhere in the EU and
priced only in Swiss francs: "Without other factors to indicate the specific targeting of
students in EU member states, it therefore cannot be established that the processing ... relates
to the offer of an education service to data subject in the Union"
([EDPB Example 16](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s6)).
**Conclusion: on the EDPB's guidance, S/NC's processing of EU visitors' personal data at
minimal launch is *not* within Article 3(2)(a).** This is a regulator-guidance position on a
recital, not a settled statutory safe harbour (§Contradictions 1).

**Counterevidence S/NC must watch.** (i) The EDPB's "offered only outside the EU" sentence is
conditional on a service that "is only offered to individuals outside the EU"
([EDPB §2(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s2));
S/NC restricts nobody geographically, so it cannot lean on that sentence — only on the
lower "inadvertent or incidental" bar. (ii) The one Recital 23 factor S/NC *could* trip without
changing its marketing is "the mentioning of customers or users who are in the Union"
([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3)): a public creators
directory that visibly features EU-based creators is exactly that. Production data was not
inspected; this is a question to answer before scaling. (iii) The same university's
EU-advertised summer courses *were* in scope ([EDPB Example 16](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s6)) —
any EU-directed promotion (a release tour, a European creator drive, EUR pricing, an
EU-language version) flips the answer.

### 2.3 "Monitoring" — the gray zone

Recital 24 defines monitoring as tracking on the internet "including potential subsequent use
of personal data processing techniques which consist of profiling"
([Recital 24](../sources/compliance-privacy-gdpr-eu-2016-679.md#s4)). The EDPB stresses that
"the use of the word 'monitoring' implies that the controller has a specific purpose in mind"
and that it "does not consider that any online collection or analysis of personal data of
individuals in the EU would automatically count as 'monitoring'"; its non-exhaustive list of
what *does* count includes behavioural advertising, marketing geolocation and "online tracking
through the use of cookies or other tracking techniques such as fingerprinting"
([EDPB §2(c)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)).

S/NC sets strictly-necessary session cookies for sign-in, stores theme and layout preferences
in `localStorage`, and logs IP addresses for security and abuse events. None of that is
behavioural advertising, profiling or analytics; the *purpose* test the EDPB names points away
from "monitoring." But session cookies and IP logging are "online identifiers" that "may be
used to create profiles" ([Recital 30](../sources/compliance-privacy-gdpr-eu-2016-679.md#s21)),
and "online tracking through the use of cookies" is on the EDPB list without qualification.
**Conclusion: not monitoring on the better reading, but a thinner margin than the "offering"
analysis; adding any analytics or recommendation profiling would end the argument**
(§Contradictions 2).

### 2.4 If the GDPR applies — the obligations that follow

Triggered by any EU-targeted growth, the full regime lands regardless of size. The ones that
change S/NC's engineering and policy work:

| Obligation | Primary text | What it means for S/NC |
|---|---|---|
| Lawful basis per purpose | Consent, contract, or legitimate interests each work; processing is lawful "only if and to the extent that at least one" applies ([Art. 6(1)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s8)). | Accounts/Stripe checkout: contract. Mailing list, live notifications: consent. Security logs: legitimate interests. No basis = unlawful. |
| Demonstrable, withdrawable consent | Controller "shall be able to demonstrate that the data subject has consented"; withdrawal "as easy as to give" ([Art. 7(1),(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9)); consent is a "freely given, specific, informed and unambiguous indication" by "clear affirmative action" ([Art. 4(11)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s6)). | S/NC's versioned, timestamped consent log and one-click unsubscribe already satisfy this. |
| Notice content | Controller identity and representative, purposes *and legal basis*, recipients, third-country transfer facts, retention period or criteria ([Art. 13(1)(a),(c),(e),(f), 13(2)(a)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11)). | The current privacy policy names no legal bases, no representative, no transfer basis and gives retention only as "while active." |
| DSAR clock | "without undue delay and in any event within one month," extendable by two months with notice inside the first month ([Art. 12(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10)); access includes "a copy ... in a commonly used electronic form" ([Art. 15(1),(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s12)); portability of provided data on consent/contract bases ([Art. 20(1)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s14)). | One calendar month, no clock-stop; an export that includes the account, follows, consents and subscriber records. |
| Erasure | Without undue delay when data are "no longer necessary" or consent is withdrawn with no other ground, subject to the Union/Member State legal-obligation and public-interest exception ([Art. 17(1)(a),(b), 17(3)(b)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s13)). | A deletion path for accounts, inquiries and subscribers. Article 17(3)(b) is not a blanket financial-records exemption; any retained record needs an identified qualifying legal basis. |
| Records of processing | RoPA content listed; the under-250-person exemption is lost once processing "is not occasional" ([Art. 30(1),(5)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16)). | A running platform with accounts is not occasional — a RoPA is required. |
| EU representative | Required "where Article 3(2) applies" unless processing is "occasional" and low-risk ([Art. 27(1),(2)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s15)); the privacy notice must name the representative ([EDPB §4](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s9)). | Budget for an EU representative the day any EU targeting begins. |
| Third-country flows | Any transfer "shall take place only if" Chapter V is satisfied ([Art. 44–45](../sources/compliance-privacy-gdpr-eu-2016-679.md#s17)); absent adequacy, "appropriate safeguards" include Commission-adopted standard clauses ([Art. 46(1), 46(2)(c)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s24)); absent those safeguards, Article 49(1) provides explicit-informed-consent and contract-necessity derogations ([Art. 49(1)(a),(b)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s18)). The "occasional" wording belongs to Recital 111's description of contract/legal-claim transfers, not Article 49(1)'s chapeau ([Recital 111](../sources/compliance-privacy-gdpr-eu-2016-679.md#s25)). | Once the GDPR applies, S/NC's flows to US processors (Stripe, any relay) are transfers needing a Chapter V basis; whether *direct* collection from EU sign-ups is itself a "transfer" is addressed in EDPB Guidelines 05/2021, which was **not retrieved** — a counsel question, not a settled point here. |
| Exposure | Principles, consent and rights breaches: up to €20 M or 4 % of worldwide turnover; organisational duties (Arts. 25–39): up to €10 M or 2 % ([Art. 83(4),(5)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s19)); complaints go to the data subject's *home* authority ([Art. 77(1)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s20)). | Enforcement reaches a non-EU controller through the complainant's regulator. |
| Children | Consent-based information-society services offered directly to children need parental consent below 16 (Member States may lower to 13) ([Art. 8(1)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s22)). | An age policy is load-bearing under the GDPR too. |

---

## 3. UK GDPR — Same Scope Test, Different Procedure

The retained UK GDPR reproduces both triggers: it applies to "the relevant processing of
personal data of data subjects who are in the United Kingdom" where processing relates to
"the offering of goods or services ... to such data subjects in the United Kingdom" or "the
monitoring of their behaviour as far as their behaviour takes place within the United Kingdom"
([UK GDPR Art. 3](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s1)). The
analysis in §2 is an analytical analogy, not retrieved ICO guidance. On that basis, the UK GDPR
does not apply at minimal launch; UK-directed offering or monitoring would change the answer.

Two UK-specific consequences once it applies:

- **A second representative.** The UK imposes its own duty to "designate in writing a
  representative in the United Kingdom," with the same "occasional" exemption and no
  location rule ([UK GDPR Art. 27(1)–(2)](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2)) —
  an EU representative does not double as the UK one.
- **A different DSAR clock.** Since 5 February 2026, Article 12(3) requires action "before the
  end of the applicable time period (see Article 12A)"
  ([UK GDPR Art. 12(3)](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s4)). The
  new Article 12A runs one month from the *latest* of receipt, receipt of identity-confirmation
  information, or fee payment ([Art. 12A(1)–(2)](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)),
  allows a two-month extension with notice before the first month ends
  ([Art. 12A(3)–(4)](../sources/compliance-privacy-uk-duaa-2025-s76.md#s2)), and, specifically for Article 15 access requests, stops the
  clock while a reasonable scope-clarification request is outstanding
  ([Art. 12A(5)–(6)](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3)). The EU text has no
  clock-stop. The quoted UK Article 17(1) chapeau retains the right to obtain erasure without
  undue delay; this comparison did not quote or compare every ground and exception
  ([UK GDPR Art. 17(1)](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s3)).

---

## 4. Cookies and Terminal Storage — ePrivacy (EU) and PECR (UK)

### 4.1 EU rule

Article 5(3) of the ePrivacy Directive, as amended in 2009, allows storing or accessing
information in terminal equipment "only on condition that the subscriber or user concerned has
given his or her consent," except for transmission-only storage and what is "strictly necessary
in order for the provider of an information society service explicitly requested by the
subscriber or user to provide the service"
([ePrivacy Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)). The
recitals name "verifying the identity of users engaged in on-line transactions" as a legitimate
cookie purpose ([Recital 25](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s5)),
treat terminal equipment as part of the user's private sphere
([Recital 24](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s6)), and equate
ePrivacy consent with data-protection consent — a ticked box, not silence
([Recital 17](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s7)).

**Applied to S/NC.** Sign-in session cookies are strictly necessary. Theme preference, live-page
layout preference, creator-list view mode, a "set a password" banner dismissal (`localStorage`)
and a 30-minute founder-checkout draft (`sessionStorage`) are *functional* storage that a user
does not explicitly request as a service. The Directive offers no preference-storage exception,
so on a strict reading these need consent in the EU; the practical risk is small because nothing
is tracked across sites or used for profiling, but the strict position is the consent rule
(§Contradictions 3–4). The Directive binds Member States, not S/NC, and the territorial reach
of each national cookie law was not retrieved; the common regulatory position that cookie rules
follow the user's location is not established by the text quoted here.

### 4.2 UK rule (replaced 5 February 2026)

PECR regulation 6 now says "Subject to Schedule A1, a person must not store information, or
gain access to information stored, in the terminal equipment of a subscriber or user," and —
new in 2026 — extends "access" to "collecting or monitoring information automatically emitted
by the terminal equipment" (device fingerprinting)
([PECR reg. 6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s1)). Schedule A1 then
provides the exceptions:

- **Consent**, which may be signified by browser privacy controls
  ([Sch. A1 ¶1–2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2)) — a statutory basis
  for browser-level consent the EU text lacks.
- **Strictly necessary**, now with a legislated example list: security of submitted
  information, terminal security, fraud and fault detection, "automatically authenticating the
  identity of the subscriber or user," and "maintaining a record of selections made on a
  website, or information put into a website"
  ([Sch. A1 ¶4](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3)). S/NC's session cookie
  and its form-draft `sessionStorage` fit ¶4 outright.
- **Website appearance etc.** — storage whose "sole purpose" is to let a site "adapt to the
  preferences of the subscriber or user" or enhance its functionality, conditional on clear
  information and "a simple means of objecting, free of charge"
  ([Sch. A1 ¶6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4)). S/NC's theme and
  layout preferences fit this — *provided* the notice says so and a free opt-out exists.
- **First-party statistics** for service improvement, not shared, with information and a simple
  opt-out, and never via device-emitted data
  ([Sch. A1 ¶5](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5)) — a consent-free UK
  lane for analytics that does not exist in the EU.

**Conclusion.** The UK now accommodates S/NC's storage design by statute; the EU does so only
through the narrower "strictly necessary" test. Both regimes point at one control: a short
"cookies and device storage" notice that lists each storage item and its purpose, plus a
simple way to clear preferences.

---

## 5. Colorado Privacy Act — S/NC's Home Regime

### 5.1 Thresholds: not met for the general duties on the described architecture

For a controller that "conducts business in Colorado," the CPA's ordinary consumer-count gate
is either "controls or processes the personal data of one hundred thousand consumers or more
during a calendar year," or derives revenue or a discount from selling personal data and
processes 25,000+ consumers. Section 6-1-1304(1)(a)(II) separately adds a trigger for
"controls or processes any amount of biometric identifiers or biometric data"
([C.R.S. § 6-1-1304(1)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)).
"Consumer" counts only Colorado residents acting in an individual or household capacity
([§ 6-1-1303(6)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s3)). S/NC does not
sell data — "sale" needs an exchange for consideration and excludes disclosures to processors
and for consumer-requested services
([§ 6-1-1303(23)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s5)) — so the 25,000
prong cannot engage; the 100,000 prong is a scale event.

The biometric prong needs two distinct definitions kept separate. A "biometric identifier" is
technologically generated, measured or analysed characteristic data that "can be processed" to
identify someone uniquely — a capability test, not an actual-identification-use requirement
([§ 6-1-1303(2.5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7)). "Biometric
data" instead means biometric identifiers used or intended for identification, and the enacted
2026 statute excludes photographs, audio/voice recordings and data generated from photographs
or audio/video recordings unless used for identification
([§ 6-1-1303(2.4)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)). On the
architecture described here, storing and streaming creator media does not itself establish the
technological generation of a biometric identifier, and ordinary media falls within (2.4)'s
exclusion unless used for identification. That is not a categorical exemption for future facial,
voice or behavioural-identification features (§Contradictions 8).

If S/NC adds processing that meets either biometric definition, any amount can trigger the CPA.
A controller qualifying **only** through that biometric prong must comply only for the biometric
identifiers/data it collects and processes, rather than for all unrelated processing
([§ 6-1-1304(1)(a)(II) and proviso](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)).
The substantive HB 24-1130 duties live in § 6-1-1314: a written retention/incident policy,
collection/purpose/retention/processor-disclosure notices, and consent before collecting
biometric data ([§ 6-1-1314](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15)).

**Conclusion: on the described architecture, the CPA's general duties (notice, rights, consent,
minimisation) do not apply at minimal launch. The 100,000-Colorado-consumer threshold is the
general scale event; biometric processing is an independent, limited-scope trigger.**

### 5.2 The no-threshold minors provisions that apply *now*

Sections 6-1-1305.5, 1308.5 and 1309.5 apply to a controller doing business in Colorado without
the consumer-count thresholds in § 6-1-1304(1)(a)
([§ 6-1-1304(1)(b)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2)). All three are
SB 24-041 **minors** provisions, not biometric provisions:

- **§ 6-1-1305.5 — controller–processor responsibilities.** Processors must follow controller
  instructions, assist with the §§ 1308.5 and 1309.5 duties through appropriate measures and
  assessment information, and operate under the required controller–processor contract
  ([§ 6-1-1305.5(1)–(2)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s13)).
- **§ 6-1-1308.5 — duty of care.** A controller offering an online service to a consumer "whom
  the controller actually knows or willfully disregards is a minor" must "use reasonable care to
  avoid any heightened risk of harm to minors," and absent consent must not process a minor's
  data for targeted advertising, sale or covered profiling, for purposes other than disclosed,
  "for longer than is reasonably necessary," or "use any system design feature to significantly
  increase, sustain, or extend a minor's use"
  ([§ 6-1-1308.5(1)(a),(2)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11)). A
  "minor" is under 18 ([§ 6-1-1303(16.5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s6)).
- **§ 6-1-1309.5 — assessments.** Where such a service presents a heightened risk of harm to
  minors, the controller must conduct a data-protection assessment; if that assessment identifies
  the risk, it must establish and implement a mitigation or elimination plan
  ([§ 6-1-1309.5(1),(5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14)).

**Applied to S/NC.** These provisions are live today. The substantive trigger is actual
knowledge or willful disregard of age, so an 18+ terms threshold plus no child-directed features
is a load-bearing control, and any "keep watching" / streak / infinite-scroll design aimed at
known minors is a statutory risk. S/NC must also obtain the required processor assistance and
contract coverage, and assess and mitigate a service when the known-minor and heightened-risk
triggers are met. Enforcement rests solely with the Attorney General and district attorneys,
with no private right of action. The original general cure provision is repealed, but as of
2026-12-26 a separate mandatory notice-and-60-day-cure process still applies before enforcement
of §§ 1305.5, 1308.5 and 1309.5 when cure is deemed possible; that narrow process repeals on
December 31, 2026 ([§ 6-1-1311(1)(d)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12)).

### 5.3 When the thresholds are crossed — what changes

- **Notice** must list categories collected, purposes, how and where to exercise rights
  including "how a consumer may appeal," categories shared, and categories of third parties
  ([§ 6-1-1308(1)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9)); no new
  account may be required to exercise a right (ibid.).
- **Rights and clock.** Access, correction, deletion and portability (twice per year), answered
  "within forty-five days after receipt," extendable by 45 with notice
  ([§ 6-1-1306(1)(b)–(e),(2)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8)).
- **Duties.** Minimisation, consent before secondary use, reasonable security, and consent
  before processing sensitive data — which includes a known child's data
  ([§ 6-1-1308(3),(4),(5),(7)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10)).
- **Consent** must be a clear affirmative act; "a blanketed acceptance of general terms and
  conditions, silence, inactivity or in action, pre-ticked boxes" are not consent
  ([CPA Rules 7.03(B)](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3)), and
  consent for non-necessary processing cannot be a condition of contract
  ([Rule 7.03(C)](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s4)). S/NC's
  consent pattern already complies.
- **Deletion mechanics.** Erase or de-identify live systems, instruct processors, and backups
  may wait until restored ([CPA Rules 4.06](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5));
  refusals must state their grounds, which may include inability to authenticate the consumer
  ([Rule 4.09(C)](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s6)).
- **Universal opt-out** signals must be honoured within six months of AG listing by controllers
  processing personal data for targeted advertising or sale. The statutory UOOM mandate does not
  extend to the separate opt-out right for specified consequential profiling
  ([C.R.S. § 6-1-1306(1)(a)(IV)(B)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s16),
  [Rule 5.07](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s7)).

---

## 6. California CCPA/CPRA — a For-Profit Gate and a Revenue Threshold

A "business" must be an entity "organized or operated for the profit or financial benefit of
its shareholders or other owners," doing business in California, *and* cross one of three
thresholds: gross revenue over $25,000,000 (as adjusted), buying/selling/sharing the data of
100,000+ consumers or households, or 50 %+ of revenue from selling or sharing
([Cal. Civ. Code § 1798.140(d)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1)).
"Sale" needs monetary *or other valuable* consideration, and "sharing" means cross-context
behavioral advertising "whether or not for monetary or other valuable consideration"
([§ 1798.140(ad),(ah)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s3)).

**Applied to S/NC.** With no advertising and no data sales, S/NC neither sells nor shares, so
neither the 100,000 nor the 50 % prong can engage; only the revenue prong can, at scale. The
prior question is the for-profit gate: the legislature deliberately excluded nonprofits, and
whether a Colorado LCA/PBC — which may allocate patronage surplus to members but exists for a
public benefit — is "organized or operated for the profit or financial benefit of its
shareholders or other owners" is untested
([§ 1798.140(d)(1)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1))
(§Contradictions 6). The statutory $25 M figure is subject to CPPA adjustment that was not
retrieved.

**If it applies:** notice at collection must give categories, purposes, sale/share status and
retention per category, with a minimisation duty, mandatory service-provider contract terms and
a reasonable-security duty ([§ 1798.100(a),(c),(d),(e)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5));
an exclusively online business with a direct relationship must provide an email address and, if it
maintains a website, make that website available for requests; it must act "within 45 days,"
extendable once by 45 — verification must happen *inside* the window
([§ 1798.130(1),(2)(A)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6));
deletion reaches service providers, contractors and downstream third parties
([§ 1798.105(c)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7)); the under-16
opt-in applies only to selling/sharing
([§ 1798.120(c)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8)); the
"Do Not Sell or Share" link is required only of businesses that sell, share or misuse sensitive
personal information ([§ 1798.135(a),(b)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s9));
and account credentials count as sensitive personal information
([§ 1798.140(ae)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s10)). Consent
mirrors Colorado's and excludes broad-terms acceptance, hovering and dark patterns
([§ 1798.140(h)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4)).

---

## 7. Email — CAN-SPAM (Federal Floor), ePrivacy Art. 13 (EU), PECR reg. 22 (UK)

### 7.1 Which S/NC messages CAN-SPAM regulates

CAN-SPAM attaches to a *message*, not a sender or list: a "commercial electronic mail
message" is one whose "primary purpose is the commercial advertisement or promotion of a
commercial product or service," and "does not include a transactional or relationship message"
([15 U.S.C. § 7702(2)](../sources/compliance-privacy-can-spam-15usc-7701.md#s1)). The FTC's
test: purely promotional is commercial; a mixed message stays transactional only if the subject
line does not read as promotional *and* the transactional content leads the body
([16 CFR § 316.3(a)](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1)); a message
that "consists exclusively of transactional or relationship content" is conclusively outside
([§ 316.3(b)](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s2)). Transactional
content includes confirming a transaction the recipient agreed to and account/status notices
for an ongoing relationship
([§ 7702(17)](../sources/compliance-privacy-can-spam-15usc-7701.md#s2)).

**Applied to S/NC.** OTP codes, password resets, invites, the 48-hour double-opt-in
confirmation and user-requested "channel is live" notices are transactional or requested-service
messages — outside CAN-SPAM provided promotional content stays out of them. The mailing list's
"occasional email updates" *are* commercial messages. For each one CAN-SPAM requires a
functioning opt-out good for 30+ days ([§ 7704(a)(3)(A)](../sources/compliance-privacy-can-spam-15usc-7701.md#s4)),
honouring within 10 business days and no onward transfer of the address
([§ 7704(a)(4)](../sources/compliance-privacy-can-spam-15usc-7701.md#s5)), and —
unconditionally — ad identification, opt-out notice and "a valid physical postal address of the
sender" ([§ 7704(a)(5)(A)](../sources/compliance-privacy-can-spam-15usc-7701.md#s6)). Affirmative
consent waives only the "this is an advertisement" label
([§ 7704(a)(5)(B)](../sources/compliance-privacy-can-spam-15usc-7701.md#s7)); a double opt-in
therefore still needs the address. A PO box or registered CMRA mailbox qualifies
([16 CFR § 316.2(p)](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s4)). Opt-out may
require nothing more than a reply or "visiting a single Internet Web page"
([16 CFR § 316.5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5)). When S/NC
promotes a creator's product, the "sole sender" rule keeps the duties on S/NC alone only if it
is alone in the "from" line and fully compliant
([16 CFR § 316.2(m)](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s3)).

**Score against current code.** 90-day unsubscribe token: ✓ (≥ 30 days). Single public
unsubscribe page, no account, one click: ✓. Marketing-only `List-Unsubscribe` headers: ✓.
**Postal address in marketing email: ✗ — the one federal requirement currently applicable to
S/NC that the templates do not meet.**

### 7.2 EU and UK: opt-in regimes that S/NC already satisfies

The ePrivacy Directive permits direct-marketing email only for subscribers or users "who have
given their prior consent"
([ePrivacy Art. 13(1)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2)), with a
soft opt-in for details collected during a sale and a refusal opportunity in every message
([Art. 13(2)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s3),
[Recital 41](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s9)); the recital
calls for "prior explicit consent"
([Recital 40](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s8)). Disguised
senders and messages "which do not have a valid address to which the recipient may send a
request that such communications cease" are prohibited outright — with **no** postal-address
requirement ([Art. 13(4)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4)).
The UK mirrors this: prior consent for individual subscribers, a sale-negotiation soft opt-in
with a simple refusal route at collection and in each message
([PECR reg. 22](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6)), and a ban on disguised
senders or missing opt-out addresses ([reg. 23](../sources/compliance-privacy-uk-pecr-2003-2426.md#s7)).

S/NC's double opt-in is stronger than both regimes require. The reach of these rules to a US
sender depends on national implementing laws (not retrieved); the Directive itself is addressed
to Member States.

---

## 8. Applicability Matrix — Today vs. Full Platform Scale

| Regime | Applies at minimal launch? | Trigger that changes the answer | Key obligations once applicable |
|---|---|---|---|
| **EU GDPR** | **No, on EDPB guidance** — EU visitors are "inadvertently or incidentally" served; no Recital 23 factor present (§2.2) | Any EU-directed promotion, EUR pricing, EU language, EU-creator showcase, or behavioural analytics (§2.2–2.3) | Art. 6 basis; Art. 13 notice incl. representative, bases, transfers, retention; 1-month DSAR (no clock-stop); Art. 30 RoPA; Art. 27 representative; Chapter V basis for processor flows; Art. 8 age policy |
| **UK GDPR** | No, same analysis (§3) | UK-directed offering or monitoring | As EU, plus a separate UK representative and the Article 12A clock with an Article 15 clarification clock-stop |
| **ePrivacy Art. 5(3)** (cookies/storage) | Through national law only; strictly-necessary session cookies exempt; functional preference storage is a strict-reading consent matter (§4.1) | Any non-necessary storage (analytics, preferences) used by EU users | Consent (ticked box) for non-necessary storage; information about purposes |
| **PECR reg. 6 / Sch. A1** (UK, from 5 Feb 2026) | Territorial reach to a US operator is not established by the quoted text; if PECR applies, S/NC's storage fits ¶4 and ¶6 *if* information + simple opt-out exist (§4.2) | Adding analytics (¶5 lane), fingerprinting, or third-party storage | Clear information and a simple free opt-out for preference storage; consent for anything else |
| **Colorado CPA — general duties** | **No on the described architecture** (under 100,000 CO consumers; no sale; no biometric identifier/data processing shown) (§5.1) | 100,000 CO consumers in a calendar year; 25,000 plus sale-derived revenue/discount; or any biometric identifier/data | Notice incl. appeal route; 45+45-day rights; minimisation; consent for secondary use and sensitive data; UOOM for targeted advertising/sale |
| **Colorado CPA — §§ 1305.5 / 1308.5 / 1309.5 minors** | **Yes, now** (§5.2) | — | Processor assistance and contracts; reasonable care to known minors; no engagement-extending design for known minors; heightened-risk assessment and mitigation; age policy |
| **Colorado CPA — § 1314 biometrics** | **No biometric processing shown on the described architecture** (§5.1) | Any biometric identifier/data; capability test for identifiers and actual/intended-identification test for biometric data | Written retention/incident policy; collection/purpose/retention/processor notices; consent before biometric-data collection; if only the biometric trigger is met, compliance is limited to biometric purposes |
| **California CCPA/CPRA** | **No** — no sale/share; revenue under threshold; for-profit status of an LCA/PBC untested (§6) | $25 M+ revenue (adjusted), or sale/sharing at 100k, or 50 % sale/share revenue | Notice at collection incl. retention per category; 45+45-day rights; service-provider contracts; SPI limits |
| **CAN-SPAM** | **Yes, now** — for every commercial (promotional) email (§7.1) | — | Opt-out good 30+ days; honour in 10 business days; **postal address**; honest headers/subjects; single-page opt-out |
| **ePrivacy Art. 13 / PECR reg. 22** (EU/UK marketing email) | Through national law; S/NC's double opt-in satisfies the consent standard (§7.2) | — | Prior consent; sender identity; valid opt-out address in every message |

---

## 9. Concrete Gaps and Controls

Ordered by "applies today" first.

1. **Postal address in every commercial email (CAN-SPAM, applies now).** Add a street address,
   registered PO box or CMRA mailbox to the marketing-email footer. Transactional templates
   need none, but must stay free of promotional content to remain transactional
   ([16 CFR § 316.3(a)](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1)).
2. **Minors' duties (CPA §§ 6-1-1305.5, 1308.5 and 1309.5, apply now).** Publish an 18+
   eligibility term; avoid child-directed presentation; do not deploy engagement-extending design
   features aimed at known minors; be ready to show "reasonable care"
   ([§ 6-1-1308.5](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11)). Ensure processor
   assistance and contract coverage ([§ 6-1-1305.5](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s13)),
   and conduct a data-protection assessment plus a mitigation plan when a known-minor service
   presents heightened risk ([§ 6-1-1309.5](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14)).
3. **Retention schedule and disclosure.** The policy's "while active, or until you ask us"
   is a criterion, not a schedule. Define per-category periods (logs, inquiries, subscribers,
   expired accounts, Stripe records kept under tax law). The same schedule answers GDPR Art.
   13(2)(a) ([Art. 13](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11)), CCPA
   § 1798.100(a)(3) ([§ 1798.100](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5))
   and storage limitation ([Art. 5(1)(e)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s7))
   when those regimes bite.
4. **A DSAR/deletion runbook with three clocks.** Default to the strictest — one calendar
   month from receipt, no clock-stop
   ([Art. 12(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10)) — and record the UK
   clock ([Art. 12A](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)) and the 45+45-day
   Colorado/California clocks ([§ 6-1-1306(2)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8),
   [§ 1798.130(2)(A)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6)). Export as a
   machine-readable copy ([Art. 15(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s12));
   push deletion to processors and allow backups to lag until restored
   ([CPA Rules 4.06](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5)); keep a
   minimal suppression record ([§ 1798.105(c)(2)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7)).
5. **Cookies-and-storage notice plus a "reset preferences" control.** Required to use the UK's
   ¶6 appearance exception ([Sch. A1 ¶6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4));
   in the EU it is the honest disclosure that precedes the consent analysis
   ([Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)).
6. **Applicability tripwires.** Treat as a re-assessment event: any EU/UK-targeted promotion or
   EU-language/EUR pricing ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3),
   [EDPB factors](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s4));
   any analytics or recommendation engine (EDPB "monitoring"
   [list](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)); an
   EU-creator showcase ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3));
   100,000 Colorado consumers
   ([§ 6-1-1304](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)); the CCPA revenue
   line ([§ 1798.140(d)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1)); any facial
   or voice identification on creator media, or other processing meeting the distinct biometric
   identifier/data definitions ([§ 6-1-1303(2.5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7),
   [§ 6-1-1303(2.4)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)); any such event
   also requires the § 6-1-1314 controls
   ([§ 6-1-1314](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15)).
7. **If the GDPR/UK GDPR are triggered:** appoint EU and UK representatives
   ([Art. 27](../sources/compliance-privacy-gdpr-eu-2016-679.md#s15),
   [UK Art. 27](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2)), name them in the
   notice ([EDPB §4](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s9)),
   add legal bases and transfer facts ([Art. 13](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11)),
   start a RoPA ([Art. 30](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16)), and put a
   Chapter V instrument in place with US processors ([Art. 44–45](../sources/compliance-privacy-gdpr-eu-2016-679.md#s17), [Art. 46](../sources/compliance-privacy-gdpr-eu-2016-679.md#s24)).
8. **Already compliant — keep it that way.** Versioned consent log
   ([Art. 7(1)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9),
   [Rule 7.03](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3)); single-page,
   no-account opt-out with a 90-day token
   ([16 CFR § 316.5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5),
   [§ 7704(a)(3)](../sources/compliance-privacy-can-spam-15usc-7701.md#s4)); double opt-in
   ([Recital 40](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s8)); zero ad/analytics
   trackers ([EDPB monitoring](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7));
   processor-only disclosures that are not "sales"
   ([§ 6-1-1303(23)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s5),
   [§ 1798.140(ad)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s3)).

---

## Contradictions

1. **"Mere accessibility is insufficient" vs. the conditional wording of the EDPB's
   intentional-targeting rule.** Recital 23 says accessibility alone is insufficient
   ([Recital 23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3)) and the EDPB says
   inadvertent or incidental provision to people in the Union is out of scope
   ([EDPB §2(b)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s5)).
   But the EDPB's strongest sentence — a service "only offered to individuals outside the EU"
   that is not withdrawn on entry to the EU is out of scope — is conditional on geographic
   exclusivity ([EDPB §2(a)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s2)),
   and its clearest example (Example 8) involved an Australian-phone-number gate
   ([Example 8](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s3)).
   S/NC gates nobody. *Resolution:* rely on the broader "inadvertent or incidental" bar and the
   closer Example 16 (open-to-all, unadvertised, home-currency) rather than on Example 8, and
   record the position as regulator guidance on a recital, not a statutory safe harbour.

2. **"Monitoring" — purpose test vs. the unqualified "cookies" entry.** The EDPB says not every
   online collection counts and turns on the controller's purpose
   ([EDPB §2(c)](../sources/compliance-privacy-edpb-territorial-scope-guidelines-3-2018.md#s7)),
   yet lists "online tracking through the use of cookies or other tracking techniques" without
   limiting it to tracking cookies, and the GDPR itself treats IP addresses and cookie
   identifiers as profile-building identifiers
   ([Recital 30](../sources/compliance-privacy-gdpr-eu-2016-679.md#s21)). S/NC sets session
   cookies and logs IPs for security. *Resolution:* on the quoted text, S/NC's purpose is
   authentication and abuse prevention, not behavioural analysis, so this is not monitoring; the
   margin is thinner than for "offering," and any analytics would remove it.

3. **EU "strictly necessary" vs. UK legislated exceptions for the same storage.** EU ePrivacy
   Art. 5(3) exempts only what is "strictly necessary" for an explicitly requested service
   ([Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)), and its
   recital names identity verification, not preference storage
   ([Recital 25](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s5)). The UK's new
   Schedule A1 expressly exempts automatic authentication and records of user selections
   ([¶4](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3)) *and* preference storage with
   information plus opt-out ([¶6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4)). The
   same `localStorage` key is consent-free in the UK and, strictly, consent-required in the EU.
   *Resolution:* disclose all storage and offer a reset control (satisfies the UK), and in the EU
   accept the low practical risk or add a consent banner — do not claim a statutory EU exception
   that the text does not give.

4. **The EU moved to consent (2009) while the UK moved back toward information-plus-opt-out
   (2026).** The original 2002 Art. 5(3) required information and a right to refuse; the 2009
   amendment made consent the rule ([Art. 5(3)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)).
   The UK's 2026 Schedule A1 creates consent-free lanes for appearance, strictly-necessary and
   first-party statistics with "a simple means of objecting"
   ([¶5](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5),
   [¶6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4)) and recognises browser settings
   as consent ([¶2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2)). *Resolution:* design
   for the EU's stricter consent rule as the common denominator; the UK lanes then fall out for
   free. Pre-2026 commentary describing PECR reg. 6 via Schedule 2 is stale.

5. **U.S. opt-out vs. EU/UK opt-in for marketing email — and a U.S. postal address that EU/UK
   rules never ask for.** CAN-SPAM is an opt-out statute: affirmative consent matters only to
   waive the ad label ([§ 7704(a)(5)(B)](../sources/compliance-privacy-can-spam-15usc-7701.md#s7)),
   and it preempts state spam laws
   ([§ 7707(b)](../sources/compliance-privacy-can-spam-15usc-7701.md#s8)) — but not state laws
   "not specific to electronic mail" (ibid.), which is why the CPA and CCPA still govern the
   underlying data. EU and UK rules demand prior consent
   ([Art. 13(1)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2),
   [reg. 22(2)](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6)) yet require only a valid
   opt-out address, not a postal one ([Art. 13(4)](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4)).
   *Resolution:* the double opt-in satisfies the opt-in regimes and exceeds CAN-SPAM's floor; the
   single missing element is the postal address, which should simply be added worldwide.

6. **Colorado has no for-profit gate; California does.** The CPA applies to any "controller"
   doing business in Colorado at threshold
   ([§ 6-1-1304(1)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)); its
   exemptions are data-type-specific, with none for cooperatives or nonprofits. The CCPA
   confines "business" to entities "organized or operated for the profit or financial benefit
   of its shareholders or other owners" ([§ 1798.140(d)(1)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1)).
   *Resolution:* treat S/NC as squarely within Colorado's reach (hence the no-threshold minors'
   duty) and treat California applicability as a counsel question that turns on the LCA/PBC's
   governing documents and surplus allocation — unanswered by the text alone.

7. **Three DSAR clocks that do not agree.** EU: one month, two-month extension, no clock-stop
   ([Art. 12(3)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10)). UK since Feb 2026:
   one month from the latest of receipt/ID/fee, with a clock-stop for clarification specifically of
   Article 15 access requests ([Art. 12A](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1),
   [12A(5)](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3)). Colorado and California:
   45 days plus 45, with verification *inside* the window in California
   ([§ 6-1-1306(2)(a)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8),
   [§ 1798.130(2)(A)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6)). *Resolution:*
   one operational SLA — one calendar month from first receipt, no pauses — satisfies all
   three; never rely on a clock-stop or extension as the plan.

8. **Colorado's any-amount biometric trigger vs. two different statutory definitions and a
   limited-scope proviso.** HB 24-1130 made any amount of biometric identifiers or biometric data
   a CPA trigger ([§ 6-1-1304(1)(a)(II)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)),
   which could appear to catch a photo-hosting platform. But the enacted 2026 text distinguishes
   a biometric identifier's "can be processed" capability test
   ([§ 6-1-1303(2.5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7)) from biometric
   data's actual/intended-identification test and its photograph/audio/video exclusion
   ([§ 6-1-1303(2.4)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)). The AG's 2023
   Rule 2.02 predates these amendments and is not the basis for this resolution. *Resolution:*
   the described storage/streaming architecture does not itself establish technologically
   generated biometric identifiers, and ordinary media is excluded from biometric data unless
   used for identification; facial/voice identification or similar features require fresh analysis
   with no consumer-count threshold. Even when only the biometric prong is met, the statute limits
   compliance to biometric purposes, and § 6-1-1314 supplies the substantive duties
   ([§ 6-1-1304 proviso](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1),
   [§ 6-1-1314](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15)).

9. **No contradiction found on consent standards — but their *role* differs.** The EU, Colorado
   and California require freely given, specific, informed and unambiguous affirmative consent and
   reject acceptance of broad terms as consent; EU Recital 32 and Colorado Rule 7.03 also expressly
   reject pre-ticked boxes ([Art. 4(11)](../sources/compliance-privacy-gdpr-eu-2016-679.md#s6),
   [Recital 32](../sources/compliance-privacy-gdpr-eu-2016-679.md#s23),
   [Art. 7](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9),
   [§ 6-1-1303(5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s4),
   [Rule 7.03](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3),
   [§ 1798.140(h)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4)). Consent is one
   GDPR lawful basis; Colorado separately uses it for secondary use and sensitive data
   ([§ 6-1-1308(4),(7)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10)), while
   California's general sale/sharing control is opt-out with an under-16 opt-in
   ([§ 1798.120(a)(1),(c)](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8)). *Resolution:*
   one consent implementation (purpose-specific, logged, withdrawable) serves all three.

10. **Freshness — several load-bearing texts changed recently and most commentary predates
    them.** PECR reg. 6 and Schedule A1 were substituted/inserted on 5 February 2026
    ([reg. 6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s1)); UK GDPR Art. 12(3)/12A
    on the same date ([Art. 12A](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)); the CPA's
    minors' duty took effect 1 October 2025 and its biometric prong 1 July 2025
    ([§ 6-1-1308.5](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11),
    [§ 6-1-1303(2.5)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7)); the CPA's
    original general cure provision is repealed, while the separate 60-day notice-and-cure process
    for §§ 1305.5, 1308.5 and 1309.5 remains active on 2026-12-26 and repeals on December 31,
    2026 ([§ 6-1-1311(1)(d)](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12)).
    EUR-Lex's public endpoint was WAF-gated on the fetch date, so the OJ text was taken from the
    Publications Office's CELLAR render of the same CELEX record. *Resolution:* the cards carry
    actual fetch and version metadata; re-verify the CPPA revenue adjustment and the status or
    outcome of the Colorado AG's 2025 minors rulemaking before relying on any dollar figure or
    UOOM specification.

---

## Limits and Questions for Counsel

- **Not legal advice.** This is an engineering- and operations-facing map of what the quoted
  texts say, applied to a described architecture.
- **The "not targeting the EU/UK" conclusion** rests on EDPB guidance about a recital; the CJEU
  case law the EDPB itself invokes (Pammer/Hotel Alpenhof) was not retrieved, and the
  Commission's position on "mere accessibility" was not fetched. Counsel should confirm before
  the position is relied on commercially.
- **Chapter V and direct collection.** Whether a US controller's direct collection from EU
  data subjects (as opposed to its processor flows) is a Chapter V "transfer" is addressed in
  EDPB Guidelines 05/2021, which was not retrievable; the adequacy status of the United States
  (the EU–US Data Privacy Framework) was not verified here.
- **Territorial reach of ePrivacy/PECR marketing and cookie rules** to a US sender depends on
  national implementing laws and the definition of "subscriber," which were not quoted.
- **CCPA for-profit status of an LCA/PBC** and the current CPPA-adjusted revenue threshold are
  open questions on the text.
- **Facts not verified from production data:** the residency of featured creators (a Recital 23
  factor), gross revenue, Colorado and California consumer counts, and the physical hosting
  location.
- **Not retrieved:** FTC CAN-SPAM guide, CPPA regulations, ICO guidance, the Colorado AG's 2025
  minors rulemaking, and any state law beyond Colorado and California (e.g., other
  comprehensive state privacy statutes), which the question did not name but which would
  multiply at scale.
