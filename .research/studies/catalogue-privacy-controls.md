# Privacy Engineering and Privacy Law Requirement Catalogue: NIST Privacy Framework 1.1, EU and UK GDPR, Colorado Privacy Act, California CCPA/CPRA, ePrivacy/PECR and CAN-SPAM

## Question and Bounds

**Question.** What is the complete, stack-agnostic universe of privacy-engineering outcomes and
substantive privacy and electronic-communications legal requirements that a data-processing
organisation *could* be asked to meet across the NIST Privacy Framework 1.1 and the six legal
regimes previously examined for applicability — EU GDPR, UK GDPR as amended by the Data (Use and
Access) Act 2025, the Colorado Privacy Act, the California CCPA/CPRA, the EU ePrivacy Directive
with the UK PECR, and the US CAN-SPAM Act — listed without filtering by the organisation's size,
threshold or launch stage?

**Bounds.** A reference catalogue, not legal advice and not a decision. Every requirement is stated
neutrally with its statutory trigger or threshold shown as a *factual reference column only*: no
control is omitted because an operator is currently below a threshold, and nothing here says which
controls apply to any particular operator. All statutory text is quoted from primary sources fetched
directly on 2026-12-27 UTC; the NIST Privacy Framework 1.1 Core is catalogued from NIST's official
XLSX with every Function, Category and Subcategory row reproduced. Where a provision was already
quoted verbatim in a verified card under `.research/sources/compliance-privacy-*.md`, that card is
cited rather than re-fetched. Not retrieved, and therefore not relied on: CPPA regulations (the
adjusted revenue threshold, the opt-out preference signal specification, risk-assessment and
automated-decision-making regulations), Colorado's proposed 2025 minors-rule amendments (still
draft on the Attorney General's page), ICO guidance, national ePrivacy implementing laws, the EU
adequacy list, the EU–US Data Privacy Framework, CJEU case law and the FTC's CAN-SPAM compliance
guide. Each gap is flagged where it bounds a claim.

**How to read the catalogues.** Appendix A reproduces the NIST Core in full. Appendices B–E list
every substantive requirement of each statute as one row: an identifier, a neutral statement of the
duty, the statutory trigger (quoted from the law, never used to omit the row), and the verbatim
source span. Section 2 is the cross-regime matrix: one line per engineering or governance duty with
every framework and statute that asks for it, so a reader can see which instruments converge on a
control and where they diverge. `## Contradictions` records the genuine cross-regime tensions and
how this catalogue resolves them for citation purposes.

---

## 1. Scope, Provenance and Framework/Statute Inventory

### 1.1 NIST Privacy Framework 1.1 — publication status (verified)

NIST's programme page presents "NIST Privacy Framework 1.1 — Version 1.1 (December 2026)" as the
current release, offering the Core in PDF, XLSX and DOCX and the full Framework by DOI
([NIST landing page](../sources/cat-priv-nist-pf-11-landing.md#s1)), alongside the superseded
"Version 1.0 (January 2020)" ([s2](../sources/cat-priv-nist-pf-11-landing.md#s2)). The full
Framework is a numbered NIST Technical Series publication — NIST Cybersecurity White Paper CSWP 40,
"NIST Privacy Framework 1.1", dated December 8, 2026
([CSWP 40 cover](../sources/cat-priv-nist-cswp-40-pf11.md#s1)) — approved by the NIST Editorial
Review Board on 2026-09-22 ([s2](../sources/cat-priv-nist-cswp-40-pf11.md#s2)). It is therefore a
**final** publication, not a draft: the draft stage was the Initial Public Draft released
2025-04-14, whose comment period closed 2025-06-13
([development timeline](../sources/cat-priv-nist-pf-11-development.md#s1)). The Framework is
voluntary and "does not have the force and effect of law"
([NIST disclaimer](../sources/cat-priv-nist-pf-11-landing.md#s3)); NIST describes it as a "living
document" ([s4](../sources/cat-priv-nist-pf-11-landing.md#s4)), so the catalogue carries a freshness
boundary at December 2026.

The 1.1 update "realign[s] with NIST Cybersecurity Framework (CSF) 2.0"
([development rationale](../sources/cat-priv-nist-pf-11-development.md#s2)), which is why the Core
contains withdrawn and relocated rows: NIST states that "some Privacy Framework 1.0 Categories and
Subcategories have been withdrawn or relocated. These changes are noted in Table 2 where applicable"
([CSWP 40, Appendix A](../sources/cat-priv-nist-cswp-40-pf11.md#s9)) and that "the numbering of the
Subcategories is intentionally not sequential; gaps in numbering indicate Privacy Framework 1.0
Subcategories that were relocated or removed" ([s8](../sources/cat-priv-nist-cswp-40-pf11.md#s8)).

### 1.2 Core counts (verified from the XLSX sheet)

Parsed from the official XLSX with `zipfile` + `xml.etree` (no spreadsheet library), one sheet whose
header is `Function | Category | Subcategory` ([Core card](../sources/cat-priv-nist-pf-11-core.md#s1)):

| Unit | Rows in the sheet | Active | Withdrawn / moved pointers |
|---|---|---|---|
| Functions | 5 | 5 | 0 |
| Categories | 24 | 20 | 4 (ID.DE-P, PR.AC-P, PR.MA-P, PR.PT-P) |
| Subcategories | 138 | **103** | 35 (34 "Moved to" rows + ID.RA-P2, "WITHDRAWN") |

Per Function: IDENTIFY-P 4 Categories / 25 rows (19 active); GOVERN-P 7 / 37 (32 active);
CONTROL-P 3 / 20 (20 active); COMMUNICATE-P 2 / 10 (10 active); PROTECT-P 8 / 46 (22 active). The
Core PDF fetched the same minute carries the identical 24 Category IDs and 138 Subcategory IDs; the
XLSX is quoted because its text is unline-broken. The legend letter "A" (CSF 2.0 text aligned with
and adapted for the Privacy Framework — [CSWP 40 legend](../sources/cat-priv-nist-cswp-40-pf11.md#s7))
marks the Functions IDENTIFY-P and PROTECT-P, 13 Categories and each marked Category's first
Subcategory; no row carries the "identical to CSF" letter "I". NIST's own framing matters for how the
Core is used: "The Core is not a checklist of actions to perform"
([s5](../sources/cat-priv-nist-cswp-40-pf11.md#s5)) and "The Core is not exhaustive"
([s6](../sources/cat-priv-nist-cswp-40-pf11.md#s6)) — hence its outcomes are *mapped* to statutes in
Section 2 rather than treated as mandates.

### 1.3 Statute and regulator inventory (all fetched 2026-12-27 UTC)

| Instrument | Primary source fetched | Freshness / status on fetch date | Card |
|---|---|---|---|
| NIST Privacy Framework 1.1 Core (XLSX) + Framework (CSWP 40) + programme pages | nist.gov; doi.org/10.6028/NIST.CSWP.40 | Final, 2026-12-08 | `cat-priv-nist-pf-11-core`, `-landing`, `-development`, `cat-priv-nist-cswp-40-pf11` |
| EU GDPR, Regulation (EU) 2016/679 | Publications Office CELLAR, CELEX 32016R0679 (OJ text) | In force since 2018-05-25; unamended | `compliance-privacy-gdpr-eu-2016-679` (Arts. 3–4, 5(1)(c)/(e), 6(1)(a)/(b)/(f), 7(1)/(3), 8(1), 12(3), 13(1) part, 15(1)/(3), 17(1)(a)/(b), 20(1), 27, 30(1)/(5), 44–46, 49(1)(a)/(b), 77, 83, Recitals 23/24/30/32/111); `cat-priv-gdpr-eu-2016-679-principles` (Arts. 5–9, 12–14); `cat-priv-gdpr-eu-2016-679-rights-duties` (Arts. 15–22, 25, 28, 30, 32–35, 37–39, 45–49) |
| UK GDPR as revised to 2026-12-27 (DUAA 2025 in force) | legislation.gov.uk point-in-time CLML | Includes DUAA 2025 amendments (in force 5.2.2026 by S.I. 2026/82; s.78 deemed in force 2024-01-01) | `cat-priv-uk-gdpr-2026-duaa-deltas`; `compliance-privacy-uk-gdpr-retained-2016-679` (Art. 3, 27, 17(1), 12(3)); `compliance-privacy-uk-duaa-2025-s76` (Art. 12A); `cat-priv-uk-duaa-2025-complaints` (ss. 70, 78(5), 103) |
| UK PECR 2003 as revised to 2026-12-27 | legislation.gov.uk point-in-time CLML | Reg. 6 and Sch. A1 as substituted/inserted by DUAA 2025 (in force 5.2.2026) | `cat-priv-uk-pecr-2026-schedule-a1`; `compliance-privacy-uk-pecr-2003-2426` (reg. 6, Sch. A1 paras 1–6 part, regs 22–23) |
| Colorado Privacy Act, C.R.S. §§ 6-1-1301 to 6-1-1314 (2026 CRS) | olls.info 2026 CRS Title 6 | Includes SB 24-041 (eff. 2025-10-01), HB 24-1130 (eff. 2025-07-01), SB 25-276 (eff. 2025-05-23) | `cat-priv-colorado-cpa-crs-2026-duties`; `compliance-privacy-colorado-cpa-crs-2026` |
| Colorado AG CPA Rules, 4 CCR 904-3 (final, filed 2023-03-15) | coag.gov PDF | Operative regulations; 2025 minors amendments still draft | `cat-priv-colorado-cpa-rules-4ccr904-3-duties`; `compliance-privacy-colorado-cpa-rules-4ccr904-3`; `cat-priv-coag-cpa-rulemaking-2025` |
| Colorado AG Universal Opt-Out Mechanism list | coag.gov/uoom | GPC is the only recognized mechanism | `cat-priv-coag-uoom-list` |
| California Civil Code § 1798.100 et seq. (CCPA as amended by CPRA) | leginfo.legislature.ca.gov (22 sections) | Latest amendment on pages: Stats. 2024, Ch. 940 | `cat-priv-ccpa-cpra-rights`; `cat-priv-ccpa-cpra-governance`; `compliance-privacy-ccpa-cpra-cal-civ-code` |
| ePrivacy Directive 2002/58/EC (consolidated 2009-12-19 + original OJ act) | Publications Office CELLAR | In force; binds Member States | `cat-priv-eprivacy-2002-58-marketing`; `compliance-privacy-eprivacy-directive-2002-58` |
| CAN-SPAM Act, 15 U.S.C. ch. 103 (2023 U.S. Code ed.) | govinfo.gov | Unamended since 2004 | `cat-priv-can-spam-15usc-7704`; `compliance-privacy-can-spam-15usc-7701` |
| FTC Can-SPAM Rule, 16 CFR Part 316 | ecfr.gov | eCFR up to date as of 2026-12-22 | `cat-priv-can-spam-ftc-16cfr316-supplement`; `compliance-privacy-can-spam-ftc-16cfr316` |

Every span cited below was verified programmatically against the downloaded raw source
(whitespace, soft-hyphen and PDF-footer artefacts normalised; wording unchanged). Raw copies and the
verification scripts live under `.research/reference/input/cat-priv/` (gitignored).

---

## 2. Cross-Regime Privacy Requirement Matrix

Each row is one duty. Columns name every instrument that imposes or frames it; "—" means the
instrument has no corresponding duty (not that the duty is inapplicable). Statutory triggers are
quoted in the appendices and are never used here to drop a row. NIST Privacy Framework (PF 1.1)
entries are *outcome* identifiers mapped by this study — NIST itself says the Core is a selection
menu, not a checklist ([CSWP 40](../sources/cat-priv-nist-cswp-40-pf11.md#s5)).

### 2.1 Governance, accountability and records

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA / Rules | California CCPA/CPRA | ePrivacy / PECR / CAN-SPAM |
|---|---|---|---|---|---|---|
| Demonstrate compliance (accountability) | GV.PO-P, GV.MT-P, GV.OV-P | Art. 5(2) [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1) | same | Rule 6.11(C) documentation for minimisation/secondary use/children [CR7](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s7) | — | — |
| Record of processing activities | ID.IM-P1–P8 (inventory, mapping) | Art. 30(1) [G16](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16), 30(1)(e)/(g), (2)–(4) [GR12](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s12); <250-person exemption lost when not occasional [G16](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16) | same | no RoPA; Rule 6.03(A) notice must comprehensively describe practices [CR6](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s6) | no RoPA | — |
| Log of data-subject requests | GV.MT-P (monitoring) | none specified | none specified | 24-month request log, six fields [CR7](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s7) | none specified | — |
| Privacy policies established, communicated, enforced | GV.PO-P1–P7 | Arts. 5(2), 24 [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1), [GR24](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s24) | same | Rule 6.02–6.03 [CR6](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s6) | § 1798.100(a), 1798.130(a)(5) [CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1), [CA18](../sources/cat-priv-ccpa-cpra-rights.md#s18) | — |
| Roles, responsibilities, leadership accountability | GV.RR-P1–P4 | Art. 37–39 DPO where mandatory [GR17](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s17) | same, plus DPA 2018 s.164A complaint handling [DC3](../sources/cat-priv-uk-duaa-2025-complaints.md#s3) | — | — | — |
| Training and awareness | GV.AT-P1–P2 | Art. 39(1)(b) DPO task [GR19](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s19) | same | — | — | — |
| Third-party ecosystem risk management and contracts | GV.DE-P1–P5 | Art. 28 [GR10](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s10) | same | § 6-1-1305(2)–(5) [CS1](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s1)–[CS3](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s3); § 6-1-1305.5 minors [CO13](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s13) | § 1798.100(d) contract terms [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5), [CA16](../sources/cat-priv-ccpa-cpra-rights.md#s16); § 1798.140(ag)(1) service-provider prohibitions [CA11](../sources/cat-priv-ccpa-cpra-rights.md#s11); § 1798.140(j) contractor terms [CA19](../sources/cat-priv-ccpa-cpra-rights.md#s19) | — |
| Assessments before/around risky processing | ID.RA-P1–P6 | Art. 35 DPIA [GR16](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s16) | same | § 6-1-1309 DPA [CS14](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s14)–[CS15](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s15), Rule 8.04 content [CR10](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s10); minors' assessment § 6-1-1309.5 [CS16](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s16), [CO14](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14) | § 1798.185(a)(14)(B) risk assessments; (a)(15) ADMT [CG1](../sources/cat-priv-ccpa-cpra-governance.md#s1), [CG2](../sources/cat-priv-ccpa-cpra-governance.md#s2) | — |
| EU / UK representative | — | Art. 27 [G15](../sources/compliance-privacy-gdpr-eu-2016-679.md#s15) | Art. 27 UK representative [UK2](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2) | — | — | — |
| Complaints to the controller (distinct from requests) | — | — | DPA 2018 s.164A: facilitate, acknowledge in 30 days, respond [DC3](../sources/cat-priv-uk-duaa-2025-complaints.md#s3); Art. 12(4) points to it [UK5](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s5) | § 6-1-1306(3) internal appeal [CS9](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s9) | — | — |

### 2.2 Lawful basis, consent and purpose limitation

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA / Rules | California CCPA/CPRA | ePrivacy / PECR / CAN-SPAM |
|---|---|---|---|---|---|---|
| Lawful basis required per purpose | GV.PO-P1, CT.PO-P1 | Art. 6(1)(a)–(f) closed list [GP2](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s2) | + (ea) recognised legitimate interests (Annex 1 conditions) [UK2](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s2), [DC1](../sources/cat-priv-uk-duaa-2025-complaints.md#s1); statutory legitimate-interest examples incl. direct marketing [UK3](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s3) | consent for secondary use [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); consent for sensitive data [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10) | consent for incompatible additional purposes (notice) [CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1); opt-in for financial incentives [CA8](../sources/cat-priv-ccpa-cpra-rights.md#s8) | ePrivacy Art. 5(3) consent for terminal storage [EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1) |
| Consent standard (freely given, specific, informed, unambiguous; affirmative act) | — | Art. 4(11) [G6](../sources/compliance-privacy-gdpr-eu-2016-679.md#s6), Recital 32 no pre-ticked boxes [G23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s23) | same | § 6-1-1303(5) [CO4](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s4); Rule 7.03(A)–(C) [COR3](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3), [COR4](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s4); Rule 7.09 symmetrical choice, no emotional manipulation [CR9](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s9) | § 1798.140(h) [CC4](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4) | Recital 17 (ePrivacy consent = data-protection consent) [EP7](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s7) |
| Consent distinguishable from other terms; no tying | — | Art. 7(2), (4) [GP4](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s4) | same | Rule 7.03(B)(2) blanket T&C not consent [COR3](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3); Rule 7.03(C) [COR4](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s4) | § 1798.192 anti-waiver [CG5](../sources/cat-priv-ccpa-cpra-governance.md#s5) | — |
| Demonstrable consent; withdrawal as easy as giving | — | Art. 7(1), (3) [G9](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9) | same | § 6-1-1306(1)(a)(IV)(C) equal-ease revocation [CS7](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s7); Rule 5.09 [CR14](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s14) | § 1798.135(b)(2)(A) [CA10](../sources/cat-priv-ccpa-cpra-rights.md#s10); financial-incentive consent revocable [CA8](../sources/cat-priv-ccpa-cpra-rights.md#s8) | PECR Sch. A1 para 2 (initial use suffices; browser controls may signify consent) [PE1](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s1), [PE2old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2) |
| Purpose specification and limitation | CT.PO-P1, CT.DM-P | Art. 5(1)(b) [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1); Art. 6(4) compatibility test [GP3](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s3); Art. 13(3) notice before new purpose [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) | Art. 5(1)(b) extended to indirectly collected data; 5(3) compatibility ≠ lawful basis [UK1](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s1); Art. 6(4) repealed and replaced by Art. 8A compatibility/deemed-compatibility rules [UK20](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s20), Annex 2 [UK21](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s21); Art. 13(5)–(7) research exception [UK7](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s7) | § 6-1-1308(2) express purposes [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11); (4) secondary-use consent [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); Rule 6.06 [CR15](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s15) | § 1798.100(a)(1) [CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1), (c) reasonably necessary and proportionate [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) | — |
| Data minimisation | CT.DM-P, CT.DP-P (disassociability) | Art. 5(1)(c) [G7](../sources/compliance-privacy-gdpr-eu-2016-679.md#s7); Art. 25(2) by default [GR9](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s9) | same, + children's higher protection matters in design [UK14](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s14) | § 6-1-1308(3) [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); Rule 6.07 [CR16](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s16) | § 1798.100(c) [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) | — |
| Retention / storage limitation | CT.PO-P4 (data life cycle), PR.DS-P3 | Art. 5(1)(e) [G7](../sources/compliance-privacy-gdpr-eu-2016-679.md#s7); Art. 13(2)(a) notice [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) | same | § 6-1-1308.5(2)(a)(III) minors: no longer than necessary [CO11](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11); § 6-1-1314(2)(a)(III) biometric deletion schedule [CS19](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s19) | § 1798.100(a)(3) retention per category [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) | — |
| Accuracy | CT.DM-P (data quality) | Art. 5(1)(d) [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1) | same | — | — | — |
| Special-category / sensitive data conditions | — | Art. 9(1)–(4) prohibition and ten exceptions [GP6](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s6)–[GP7](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s7) | same (+ Art. 11A regulation power [UK22](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s22)) | § 6-1-1303(24) sensitive data incl. known child, biometric, precise geolocation [CO6](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s6); § 6-1-1308(7) consent [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); Rule 6.10 [CR17](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s17) | § 1798.140(ae) SPI incl. account credentials [CC10](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s10); § 1798.121 right to limit [CA7](../sources/cat-priv-ccpa-cpra-rights.md#s7) | — |
| Biometric identifiers (dedicated regime) | PR.AA-P (identity), CT.DP-P2 (de-identification) | Art. 9(1) biometric data for unique identification [GP6](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s6); Art. 9(4) Member-State conditions [GP7](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s7) | same | §§ 6-1-1314(1)–(6): written policy, public, deletion schedule, notices, consent, no sale, standard of care, access right [CS18](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s18)–[CS23](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s23), [CO15](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15); no-threshold trigger § 6-1-1304(1)(a)(II) [CO1](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1) | — | — |

### 2.3 Transparency and notices

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA / Rules | California CCPA/CPRA | ePrivacy / PECR / CAN-SPAM |
|---|---|---|---|---|---|---|
| Notice at collection (content) | CM.AW-P1–P3 | Art. 13(1)–(2) [G11](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11), [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) | same (+13(5) exception) | § 6-1-1308(1)(a) [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9); Rule 6.03(A) [CR6](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s6) | § 1798.100(a)(1)–(3) [CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1), [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) | Art. 5(3) "clear and comprehensive information" [EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1); PECR Sch. A1 para 2(1)(a) [PE2old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2) |
| Notice for indirectly obtained data | CM.AW-P1 | Art. 14 [GP11](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s11)–[GP12](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s12) | Art. 14(5) rewritten [UK8](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s8) | — | — | — |
| Plain language, accessible, device-readable | CM.PO-P1, CM.AW-P4 | Art. 12(1) [GP8](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s8) | same | Rule 3.02(A): plain language, WCAG 2.1, languages, small screens [CR1](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s1) | — | CAN-SPAM ad-identification "clear and conspicuous" [C4old6](../sources/compliance-privacy-can-spam-15usc-7701.md#s6) |
| Notice of rights and how to exercise | CM.AW-P2, CM.PO-P2 | Art. 13(2)(b)–(d) [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) | same (+ complaint route) [UK5](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s5) | § 6-1-1308(1)(a)(III) incl. appeal [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9) | § 1798.130(a)(5) [CA18](../sources/cat-priv-ccpa-cpra-rights.md#s18) | — |
| Notice of sale / sharing / targeted advertising / profiling | CM.PO-P1 | Art. 13(1)(c),(e), 13(2)(f) [G11](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11) | same | § 6-1-1308(1)(b) conspicuous sale/TA disclosure [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11); Rule 6.03(A)(1)(c) [CR6](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s6); Rule 9.03 profiling transparency [CR11](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s11) | § 1798.100(a)(1) sale/share status [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5); § 1798.120(b) [CA6](../sources/cat-priv-ccpa-cpra-rights.md#s6); § 1798.121(a) SPI notice [CA7](../sources/cat-priv-ccpa-cpra-rights.md#s7) | — |
| Notice of automated decision-making logic | CM.AW-P1 | Art. 13(2)(f), 15(1)(h) [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10), [GR1](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s1) | same | Rule 9.03(A)(3)–(4) plain-language logic and human role [CR11](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s11) | § 1798.185(a)(15) [CG2](../sources/cat-priv-ccpa-cpra-governance.md#s2) | — |
| Marketing-sender identification and opt-out notice | — | — | — | — | — | ePrivacy Art. 13(4) [EP4](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4), Recital 43 [EM4](../sources/cat-priv-eprivacy-2002-58-marketing.md#s4); PECR reg. 23 [PE5](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s5); CAN-SPAM § 7704(a)(5)(A) [C4old6](../sources/compliance-privacy-can-spam-15usc-7701.md#s6), (a)(1) header [C4s1](../sources/cat-priv-can-spam-15usc-7704.md#s1), (a)(2) subject [C4s2](../sources/cat-priv-can-spam-15usc-7704.md#s2) |

### 2.4 Individual rights and request handling

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA / Rules | California CCPA/CPRA | ePrivacy / PECR / CAN-SPAM |
|---|---|---|---|---|---|---|
| Facilitate rights; request methods; no forced new account | CT.PO-P3 (enabling individuals' prerogatives), PR.AA-P | Art. 12(2) [GP8](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s8) | same | § 6-1-1306(1) methods; no new account [CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5); § 6-1-1308(1)(c) [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9) | § 1798.130(a)(1)(A)–(B) [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6); § 1798.130(a)(2)(A) no forced account [CA9](../sources/cat-priv-ccpa-cpra-rights.md#s9) | CAN-SPAM § 316.5 opt-out: no fee, no login, single page [F5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5) |
| Access / know | CT.DM-P2 (data elements accessible for transmission) | Art. 15(1) [G12](../sources/compliance-privacy-gdpr-eu-2016-679.md#s12), [GR1](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s1) | + "reasonable and proportionate search" [UK9](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s9) | § 6-1-1306(1)(b) [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8); Rule 4.04 [CR12](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s12) | § 1798.110(a) [CA4](../sources/cat-priv-ccpa-cpra-rights.md#s4); § 1798.115 [CA5](../sources/cat-priv-ccpa-cpra-rights.md#s5) | — |
| Rectification / correction | CT.DM-P | Art. 16 [GR2](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s2) | same | § 6-1-1306(1)(c) [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8); Rule 4.05 [CR13](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s13) | § 1798.106 [CA3](../sources/cat-priv-ccpa-cpra-rights.md#s3) | — |
| Erasure / deletion | CT.DM-P | Art. 17 [G13](../sources/compliance-privacy-gdpr-eu-2016-679.md#s13), [GR3](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s3) | Art. 17(1) retained [UK3old](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s3) | § 6-1-1306(1)(d) [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8); Rule 4.06 mechanics incl. backups [COR5](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5) | § 1798.105 [CA2](../sources/cat-priv-ccpa-cpra-rights.md#s2), [CC7](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7) | — |
| Restriction of processing | — | Art. 18 [GR4](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s4) | same | — | — | — |
| Notification of actions to recipients | — | Art. 19 [GR5](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s5) | same | Rule 4.06(A)(2) instruct processors [COR5](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5) | § 1798.105(c)(1) service providers and third parties [CC7](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7); (c)(3) [CA2](../sources/cat-priv-ccpa-cpra-rights.md#s2) | — |
| Portability | CT.DM-P2–P3 | Art. 20 [G14](../sources/compliance-privacy-gdpr-eu-2016-679.md#s14), [GR6](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s6) | same | § 6-1-1306(1)(e) twice per year [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8) | § 1798.130(a)(2)(A), (a)(3)(B)(iii) machine-readable specific pieces [CA9](../sources/cat-priv-ccpa-cpra-rights.md#s9) | — |
| Objection / opt-out of sale, sharing, targeted advertising, profiling | — | Art. 21(1)–(5), incl. automated means using technical specifications [GR7](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s7) | + basis (ea) [UK10](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s10) | § 6-1-1306(1)(a)(I)(A)–(C) [CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5); UOOM (GPC) § 6-1-1306(1)(a)(IV)(B) [CO16](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s16), Rule 5.08 [CR5](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s5), [CU1](../sources/cat-priv-coag-uoom-list.md#s1) | § 1798.120(a) [CC8](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8); § 1798.135 links and opt-out preference signal [CC9](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s9), [CA10](../sources/cat-priv-ccpa-cpra-rights.md#s10); § 1798.185(a)(19) [CG3](../sources/cat-priv-ccpa-cpra-governance.md#s3) | — |
| Right to limit sensitive PI | — | — | — | consent before sensitive processing [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10) | § 1798.121 [CA7](../sources/cat-priv-ccpa-cpra-rights.md#s7) | — |
| Automated decision-making (prohibition / safeguards) | — | Art. 22 prohibition + safeguards [GR8](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s8) | Repealed; Arts. 22A–22C permit with safeguards, ban only for special-category/recognised-LI processing [UK11](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s11)–[UK13](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s13) | opt-out of consequential profiling § 6-1-1306(1)(a)(I)(C) [CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5); Rule 9.03–9.06 [CR11](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s11) | § 1798.185(a)(15) [CG2](../sources/cat-priv-ccpa-cpra-governance.md#s2) | — |
| Authentication of requesters | PR.AA-P | Art. 12(6) [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) | + delay until confirmed [UK6](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s6); clock restart [DUAA1](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1) | § 6-1-1306(2)(d) [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8); Rule 4.08 [CR2](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s2) | § 1798.130(a)(2)(A) reasonable authentication [CA9](../sources/cat-priv-ccpa-cpra-rights.md#s9) | — |
| Response clock | — | 1 month, +2 with notice [G10](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10); refusal within 1 month [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) | applicable time period, stop-the-clock, identity restart [DUAA1](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1)–[DUAA3](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3) | 45 days, +45 [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8); appeal 45 +60 [CS9](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s9) | 45 days, +45 [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6) | CAN-SPAM honour within 10 business days [C4old5](../sources/compliance-privacy-can-spam-15usc-7701.md#s5) |
| Refusal reasons and appeal | — | Art. 12(4) [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) | + controller complaint [UK5](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s5) | § 6-1-1306(2)(b), (3) [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8), [CS9](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s9); Rule 4.09(C) grounds [COR6](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s6) | — | — |
| Fees | — | free; manifestly unfounded/excessive exception [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) | fee restarts clock [DUAA1](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1) | free first; later requests chargeable [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8); no authentication fee [CR2](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s2) | free of charge [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6) | opt-out free, single page [F5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5) |
| Non-discrimination for exercising rights | — | Art. 7(4) conditionality [GP4](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s4) | same | § 6-1-1308(1)(c), (6) [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9), [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11); § 6-1-1314(4)(c) [CS21](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s21) | § 1798.125 [CA8](../sources/cat-priv-ccpa-cpra-rights.md#s8) | — |

### 2.5 Minors

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA | California CCPA/CPRA |
|---|---|---|---|---|---|
| Parental consent age for information-society services | — | 16 default, MS may lower to 13; verification duty [G22](../sources/compliance-privacy-gdpr-eu-2016-679.md#s22), [GP5](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s5) | 13 [UK4](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s4) | under 13 (child): verifiable parental consent Rule 7.06 [CR8](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s8); § 6-1-1308(7) [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); § 6-1-1308.5(3)(a)(II) COPPA deemed sufficient [CS13](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s13) | under 13 opt-in for sale/sharing; 13–16 self-consent [CC8](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8) |
| Minors' duty of care / heightened protection (no threshold) | — | Recital 38 only (non-operative interpretive text) [GP13](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s13) | Art. 25(1A)–(1B) children's higher protection matters [UK14](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s14) | § 6-1-1308.5(1)(a) reasonable care [CO11](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11); default bans (2)(a)–(c) incl. geolocation signal [CS12](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s12); dark-pattern ban and DM safeguards (3) [CS13](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s13); applies without thresholds § 6-1-1304(1)(b) [CO2](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2) | — |
| Minors' data protection assessment | — | Art. 35 (general) | Art. 35 (general) | § 6-1-1309.5 [CS16](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s16), [CO14](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14) | — |

### 2.6 Security, breach and resilience

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR | Colorado CPA | California CCPA/CPRA | ePrivacy / PECR |
|---|---|---|---|---|---|---|
| Risk-appropriate technical and organisational security | PR.PO-P, PR.AA-P1–P6, PR.DS-P1–P10, PR.PS-P, PR.IR-P1–P4, PR.PO-P7 incident plans | Art. 32(1)–(2), (4) [GR13](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s13); Art. 5(1)(f) [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1) | same | § 6-1-1308(5) duty of care [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); § 6-1-1305(4) [CS2](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s2); § 6-1-1314(4)(d) industry standard for biometrics [CS21](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s21) | § 1798.100(e) reasonable security [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5); § 1798.185(a)(14)(A) cybersecurity audits [CG1](../sources/cat-priv-ccpa-cpra-governance.md#s1) | — |
| Breach notification to authority / individuals | PR.PO-P7 (incident response and recovery) | Arts. 33–34: 72 hours; high-risk to subjects; encryption excuse; register [GR14](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s14)–[GR15](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s15) | same | § 6-1-1314(3) biometric breach protocol [CS20](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s20); § 6-1-1305(2)(b) processor assistance [CS1](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s1) | § 1798.150 private action for unencrypted breach [CA13](../sources/cat-priv-ccpa-cpra-rights.md#s13) | PECR reg. 5A 72 hours for service providers [PE7](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s7) |
| Private right of action for breaches | — | Art. 82 compensation (not quoted; see Art. 77 complaint [G20](../sources/compliance-privacy-gdpr-eu-2016-679.md#s20)) | same | none: exclusive AG/DA enforcement, no private action [CO12](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12) | § 1798.150: $100–$750 per consumer per incident; 30-day cure not satisfied by post-breach security [CA13](../sources/cat-priv-ccpa-cpra-rights.md#s13) | ePrivacy Art. 13(6) legal proceedings [EM3](../sources/cat-priv-eprivacy-2002-58-marketing.md#s3) |
| Administrative fines / penalties | — | €10 M / 2 % and €20 M / 4 % tiers [G19](../sources/compliance-privacy-gdpr-eu-2016-679.md#s19) | £8.7 M / £17.5 M tiers; Arts. 22B–22C and 44A–49 in top tier [UK18](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s18) | deceptive trade practice; 60-day cure for minors provisions until 2026-12-31 [CO12](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12) | $2,500 / $7,500 administrative [CA14](../sources/cat-priv-ccpa-cpra-rights.md#s14) and civil [CA15](../sources/cat-priv-ccpa-cpra-rights.md#s15); CPI adjustment [CG9](../sources/cat-priv-ccpa-cpra-governance.md#s9) | — |

### 2.7 Transfers and location

| Duty | NIST PF 1.1 | EU GDPR | UK GDPR (+DUAA) | Colorado CPA | California CCPA/CPRA |
|---|---|---|---|---|---|
| Conditions for third-country transfer | ID.IM-P7 (processing environment geography) | Arts. 44–49: adequacy, Art. 46 safeguards, BCRs, Art. 49 derogations [G17](../sources/compliance-privacy-gdpr-eu-2016-679.md#s17)–[G18](../sources/compliance-privacy-gdpr-eu-2016-679.md#s18), [G24](../sources/compliance-privacy-gdpr-eu-2016-679.md#s24), [GR20](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s20)–[GR23](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s23); foreign orders Art. 48 [GR22](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s22) | Arts. 44A–45C: approved by regulations under "data protection test"; 46(1A) own assessment [UK15](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s15)–[UK17](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s17) | — | — |
| Territorial triggers (reference) | — | Art. 3(1)–(2) [G1](../sources/compliance-privacy-gdpr-eu-2016-679.md#s1)–[G2](../sources/compliance-privacy-gdpr-eu-2016-679.md#s2) | Art. 3 [UK1old](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s1) | § 6-1-1304(1)(a)–(b) [CO1](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)–[CO2](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2) | § 1798.140(d) [CC1](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1) |

### 2.8 Terminal storage and electronic marketing

| Duty | NIST PF 1.1 | EU ePrivacy | UK PECR 2003 (rev. 2026) | US CAN-SPAM |
|---|---|---|---|---|
| Consent before storing/accessing terminal information | CM.AW-P (transparency); CT.PO-P | Art. 5(3) with transmission-only and strictly-necessary exceptions [EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1); Recital 24 private sphere [EP6](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s6) | Reg. 6 default prohibition incl. device-emitted information [PE1old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s1); Sch. A1 para 2 consent, browser controls [PE1old2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2), [PE1](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s1) | — |
| Exceptions without consent | — | strictly necessary for explicitly requested service (Recital 25: verifying identity) [EP5](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s5) | Sch. A1 para 3 transmission [PE2](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s2); para 4 statutory list (security, fraud, faults, authentication, form state) [PE3old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3); para 5 first-party statistics on opt-out [PE5old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5); para 6 appearance preferences on opt-out [PE4old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4); para 7 emergency [PE3](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s3) | — |
| Prior consent for direct-marketing email; soft opt-in | — | Art. 13(1) opt-in [EP2](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2); Recital 40 prior explicit consent [EP8](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s8); Art. 13(2) soft opt-in [EP3](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s3), Recital 41 same company [EP9](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s9); Art. 13(3) calls opt-in or opt-out by MS [EM1](../sources/cat-priv-eprivacy-2002-58-marketing.md#s1); natural persons only [EM2](../sources/cat-priv-eprivacy-2002-58-marketing.md#s2) | Reg. 22(1)–(3) individual subscribers, prior consent, sale-based soft opt-in [PE6old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6), [PE6](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s6); reg. 22(3A) charity soft opt-in [PE4](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s4) | Opt-out statute: affirmative consent only waives the ad label [C4old3](../sources/compliance-privacy-can-spam-15usc-7701.md#s3), [C4old7](../sources/compliance-privacy-can-spam-15usc-7701.md#s7) |
| Scope: which messages are regulated | — | "direct marketing purposes" | "direct marketing" | "commercial electronic mail message" = primary purpose commercial; transactional excluded [C4old1](../sources/compliance-privacy-can-spam-15usc-7701.md#s1), [C4old2](../sources/compliance-privacy-can-spam-15usc-7701.md#s2); FTC primary-purpose tests [F1](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1), [F2](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s2), mixed content [FS1](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s1), transactional content [FS2](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s2) |
| Sender identity, subject, return address | — | Art. 13(4) disguised sender / no valid opt-out address prohibited [EP4](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4) | Reg. 23(a)–(d) [PE7old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s7), [PE5](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s5) | Header accuracy (also for transactional) § 7704(a)(1), (6) [C4s1](../sources/cat-priv-can-spam-15usc-7704.md#s1); deceptive subject (a)(2) [C4s2](../sources/cat-priv-can-spam-15usc-7704.md#s2); "sole sender" rule [F3](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s3) |
| Opt-out mechanism, honour window, postal address | — | valid address to request cessation [EP4](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4) | valid address to request cessation [PE7old](../sources/compliance-privacy-uk-pecr-2003-2426.md#s7) | Functioning mechanism ≥30 days [C4old4](../sources/compliance-privacy-can-spam-15usc-7701.md#s4), menu must include "none" and temporary failure excused [C4s3](../sources/cat-priv-can-spam-15usc-7704.md#s3); honour within 10 business days incl. agents and list-builders [C4old5](../sources/compliance-privacy-can-spam-15usc-7701.md#s5), [C4s4](../sources/cat-priv-can-spam-15usc-7704.md#s4); no transfer of opted-out address [C4old5](../sources/compliance-privacy-can-spam-15usc-7701.md#s5); FTC may shorten window [C4s6](../sources/cat-priv-can-spam-15usc-7704.md#s6); ad label, opt-out notice, valid physical postal address [C4old6](../sources/compliance-privacy-can-spam-15usc-7701.md#s6), [F4](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s4); no fee/login/single page [F5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5) |
| Aggravated conduct and special content | — | — | — | Harvesting/dictionary attacks, automated accounts, unauthorised relay [C4s5](../sources/cat-priv-can-spam-15usc-7704.md#s5); sexually oriented material labels [C4s7](../sources/cat-priv-can-spam-15usc-7704.md#s7), [FS3](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s3) |
| Preemption | — | — | — | CAN-SPAM supersedes state email-specific statutes but not laws "not specific to electronic mail" [C4old8](../sources/compliance-privacy-can-spam-15usc-7701.md#s8); CCPA yields to federal preemption [CG6](../sources/cat-priv-ccpa-cpra-governance.md#s6) |

---

## 3. Appendix A — NIST Privacy Framework 1.1 Core: All Functions, Categories and Subcategories

Source: the official XLSX ([Core card](../sources/cat-priv-nist-pf-11-core.md#s1)), NIST Privacy Framework
Version 1.1 Core, December 8, 2026 (final; see §1.1). Every sheet row is reproduced: Function text,
Category text and Subcategory outcome text are verbatim (soft hyphens and non-breaking spaces
normalised). Row status distinguishes **active** outcomes from the 35 "Moved to"/"WITHDRAWN" pointer
rows and 4 withdrawn Categories that NIST retains in the table to explain the 1.0→1.1 changes
([CSWP 40](../sources/cat-priv-nist-cswp-40-pf11.md#s8)). The "A" column reproduces NIST's legend
letter (text aligned with and adapted from CSF 2.0 — [legend](../sources/cat-priv-nist-cswp-40-pf11.md#s7));
it marks the Functions IDENTIFY-P and PROTECT-P, the 13 Categories marked "A" in the Category list,
and each such Category's first Subcategory row. No "I" (identical to CSF) marker appears anywhere in
the sheet. Mapping of these outcomes to statutes is in Section 2; this appendix is the complete
inventory only.

**Totals: 5 Functions · 24 Category rows (20 active, 4 withdrawn) · 138 Subcategory rows (103 active,
34 "Moved to", 1 "WITHDRAWN").**

### A.1 IDENTIFY-P (ID-P) — CSF-adapted (A)

> IDENTIFY-P (ID-P): Develop the organizational understanding to manage privacy risk for individuals arising from data processing. ([Core, span 1](../sources/cat-priv-nist-pf-11-core.md#s1))

Categories: 4 rows (3 active). Subcategories: 25 rows (19 active).

| Category | Name and outcome text (verbatim) | Status | A |
|---|---|---|---|
| ID.IM-P | **Inventory and Mapping**: Data processing by systems, products, or services is understood and informs the management of privacy risk. | active |  |
| ID.BE-P | **Business Environment**: The organization’s mission, objectives, stakeholders, and activities are understood and prioritized; this information is used to inform privacy roles, responsibilities, and risk management decisions. | active | A |
| ID.RA-P | **Risk Assessment**: The organization understands the privacy risks to individuals and how such privacy risks may create follow-on impacts on organizational operations, including mission, functions, other risk management priorities (e.g., compliance, financial), reputation, workforce, and culture. | active | A |
| ID.DE-P | **Data Processing Ecosystem Risk Management**: Category is moved to Govern-P and renamed GV.DE-P. | withdrawn (Govern-P and renamed GV.DE-P) |  |

| Subcategory | Outcome (verbatim) | Category | Row status | A |
|---|---|---|---|---|
| ID.IM-P1 | Systems/products/services that process data are inventoried. | ID.IM-P | active |  |
| ID.IM-P2 | Owners or operators (e.g., the organization or third parties such as service providers, partners, customers, and developers) and their roles with respect to the systems/products/services and components (e.g., internal or external) that process data are inventoried. | ID.IM-P | active |  |
| ID.IM-P3 | Categories of individuals (e.g., customers, employees or prospective employees, consumers) whose data are being processed are inventoried. | ID.IM-P | active |  |
| ID.IM-P4 | Data actions of the systems/products/services are inventoried. | ID.IM-P | active |  |
| ID.IM-P5 | The purposes for the data actions are inventoried. | ID.IM-P | active |  |
| ID.IM-P6 | Data elements within the data actions are inventoried. | ID.IM-P | active |  |
| ID.IM-P7 | The data processing environment is identified (e.g., geographic location, internal, cloud, third parties). | ID.IM-P | active |  |
| ID.IM-P8 | Data processing is mapped, illustrating the data actions and associated data elements for systems/products/services, including components; roles of the component owners/operators; and interactions of individuals or third parties with the systems/products/services. | ID.IM-P | active |  |
| ID.BE-P1 | The organization’s role(s) in the data processing ecosystem are identified, communicated, and understood. | ID.BE-P | active | A |
| ID.BE-P2 | The organizational mission is identified, communicated, and understood and informs privacy risk management. | ID.BE-P | active |  |
| ID.BE-P3 | Systems/products/services that support organizational priorities are identified and key requirements communicated and understood. | ID.BE-P | active |  |
| ID.BE-P4 | Data processing ecosystem parties (e.g., service providers, customers, partners, product manufacturers, application developers) are identified and prioritized. | ID.BE-P | active |  |
| ID.BE-P5 | Objectives, capabilities, and services that stakeholders depend on or expect from the organization are identified, communicated, and understood. | ID.BE-P | active |  |
| ID.BE-P6 | Outcomes, capabilities, and services that the organization depends on are identified, communicated, and understood. | ID.BE-P | active |  |
| ID.RA-P1 | Contextual factors related to the systems/products/services and the data actions are identified (e.g., demographic information and privacy interests or perceptions, data sensitivity and/or types, visibility of data processing to individuals and third parties). | ID.RA-P | active | A |
| ID.RA-P2 | This Subcategory has been WITHDRAWN to keep Privacy Framework 1.1 Core outcomes technology-neutral. | ID.RA-P | WITHDRAWN |  |
| ID.RA-P3 | Potential problematic data actions and associated problems are identified and monitored. | ID.RA-P | active |  |
| ID.RA-P4 | Problematic data actions, likelihoods, and impacts are used to determine and prioritize risk. | ID.RA-P | active |  |
| ID.RA-P5 | Risk responses are identified, prioritized, and implemented. | ID.RA-P | active |  |
| ID.RA-P6 | Data processing ecosystem parties (e.g., service providers, customers, partners, product manufacturers, application developers) are assessed using a privacy risk assessment process. | ID.RA-P | active |  |
| ID.DE-P1 | Moved to GV.DE-P1 | ID.DE-P | moved → GV.DE-P1 |  |
| ID.DE-P2 | Moved to ID.BE-P4 and ID.RA-P6 | ID.DE-P | moved → ID.BE-P4 and ID.RA-P6 |  |
| ID.DE-P3 | Moved to GV.DE-P2 | ID.DE-P | moved → GV.DE-P2 |  |
| ID.DE-P4 | Moved to GV.DE-P3 | ID.DE-P | moved → GV.DE-P3 |  |
| ID.DE-P5 | Moved to GV.DE-P4 | ID.DE-P | moved → GV.DE-P4 |  |

### A.2 GOVERN-P (GV-P)

> GOVERN-P (GV-P): Develop and implement the organizational governance structure to enable an ongoing understanding of the organization’s risk management priorities that are informed by privacy risk. ([Core, span 2](../sources/cat-priv-nist-pf-11-core.md#s2))

Categories: 7 rows (7 active). Subcategories: 37 rows (32 active).

| Category | Name and outcome text (verbatim) | Status | A |
|---|---|---|---|
| GV.PO-P | **Governance Policies, Processes, and Procedures**: The policies, processes, and procedures to manage and monitor the organization’s regulatory, legal, risk, environmental, and operational requirements are understood and inform the management of privacy risk. | active | A |
| GV.RM-P | **Risk Management Strategy**: The organization’s priorities, constraints, risk tolerance and appetite, and assumptions are established and used to support operational risk decisions. | active | A |
| GV.OV-P | **Oversight**: Results of organization-wide privacy risk management activities and performance are used to inform, improve, and adjust the risk management strategy. | active | A |
| GV.RR-P | **Roles, Responsibilities, and Authorities**: Privacy roles, responsibilities, and authorities to foster accountability, performance assessment, and continuous improvement are established and communicated. | active | A |
| GV.DE-P | **Data Processing Ecosystem Risk Management**: The organization’s priorities, constraints, risk tolerance, and assumptions are established and used to support processes and risk decisions associated with data processing ecosystem risk management. | active | A |
| GV.AT-P | **Awareness and Training**: The organization’s personnel are provided with privacy awareness and training so that they can perform their privacy-related tasks | active | A |
| GV.MT-P | **Monitoring and Review**: The policies, processes, and procedures for ongoing review of the organization’s privacy posture are understood and inform the management of privacy risk. | active |  |

| Subcategory | Outcome (verbatim) | Category | Row status | A |
|---|---|---|---|---|
| GV.PO-P1 | Organizational privacy priorities and policies (e.g., conditions on data processing such as data uses or retention periods, individuals’ prerogatives with respect to data processing) are established, communicated, and enforced. | GV.PO-P | active | A |
| GV.PO-P2 | Processes to instill organizational privacy priorities within system/product/service development and operations are established and in place. | GV.PO-P | active |  |
| GV.PO-P3 | Moved to GV.RR-P2 | GV.PO-P | moved → GV.RR-P2 |  |
| GV.PO-P4 | Moved to GV.RR-P3 | GV.PO-P | moved → GV.RR-P3 |  |
| GV.PO-P5 | Legal, regulatory, and contractual requirements regarding privacy are understood and managed. | GV.PO-P | active |  |
| GV.PO-P6 | Governance and enterprise risk management policies, processes, and procedures address privacy risks. | GV.PO-P | active |  |
| GV.PO-P7 | Privacy procedures are included in human resources practices (e.g., deprovisioning, personnel screening). | GV.PO-P | active |  |
| GV.RM-P1 | Risk management objectives and processes are established, managed, and agreed to by organizational stakeholders. | GV.RM-P | active | A |
| GV.RM-P2 | The organization’s risk appetite and risk tolerance are determined and communicated and are informed by the organization's role(s) in the data processing ecosystem. | GV.RM-P | active |  |
| GV.RM-P3 | Moved to GV.RM-P2 | GV.RM-P | moved → GV.RM-P2 |  |
| GV.RM-P4 | Strategic direction that describes appropriate risk response options is established and communicated. | GV.RM-P | active |  |
| GV.RM-P5 | Lines of communication across the organization are established for privacy risks, including risks from data processing ecosystem parties. | GV.RM-P | active |  |
| GV.RM-P6 | A standardized method for calculating, documenting, categorizing, and prioritizing privacy risks is established and communicated. | GV.RM-P | active |  |
| GV.RM-P7 | Strategic opportunities (i.e., positive risks) are characterized and included in organizational privacy risk discussions. | GV.RM-P | active |  |
| GV.OV-P1 | Privacy risk management strategy outcomes are reviewed to inform and adjust strategy and direction. | GV.OV-P | active | A |
| GV.OV-P2 | The privacy risk management strategy is reviewed and adjusted to ensure coverage of organizational requirements and risks. | GV.OV-P | active |  |
| GV.OV-P3 | Organizational privacy risk management performance is measured and reviewed to confirm and adjust strategic direction. | GV.OV-P | active |  |
| GV.RR-P1 | Organizational leadership is responsible and accountable for privacy risk and fosters a culture that is risk-aware, ethical, and continually improving. | GV.RR-P | active | A |
| GV.RR-P2 | Roles and responsibilities for the workforce are established with respect to privacy. | GV.RR-P | active |  |
| GV.RR-P3 | Privacy roles and responsibilities are established, communicated, understood, and coordinated with external stakeholders (e.g., service providers, customers, partners). | GV.RR-P | active |  |
| GV.RR-P4 | Adequate resources are allocated commensurate with privacy risk strategy, roles and responsibilities, and policies. | GV.RR-P | active |  |
| GV.DE-P1 | Data processing ecosystem risk management strategy, objectives, policies, and processes are established and agreed to by organizational stakeholders. | GV.DE-P | active | A |
| GV.DE-P2 | Contracts with data processing ecosystem parties are used to implement appropriate measures designed to meet the objectives of an organization’s privacy program. | GV.DE-P | active |  |
| GV.DE-P3 | Interoperability frameworks or similar multi-party approaches are used to manage data processing ecosystem privacy risks. | GV.DE-P | active |  |
| GV.DE-P4 | Data processing ecosystem parties are routinely assessed using audits, test results, or other forms of evaluations to confirm they are meeting their contractual, interoperability framework, or other obligations. | GV.DE-P | active |  |
| GV.DE-P5 | Data processing ecosystem risk management is integrated into privacy and enterprise risk management, risk assessment, and improvement processes. | GV.DE-P | active |  |
| GV.AT-P1 | Personnel are provided with awareness and training so that they possess the knowledge and skills to perform privacy-related tasks. | GV.AT-P | active | A |
| GV.AT-P2 | Individuals in specialized roles are provided with awareness and training so that they possess the knowledge and skills to perform privacy-related tasks. | GV.AT-P | active |  |
| GV.AT-P3 | Moved to GV.AT-P2 | GV.AT-P | moved → GV.AT-P2 |  |
| GV.AT-P4 | Moved to GV.AT-P2 | GV.AT-P | moved → GV.AT-P2 |  |
| GV.MT-P1 | Privacy risk is re-evaluated on an ongoing basis and as key factors, including the organization’s business environment (e.g., introduction of new technologies), governance (e.g., legal obligations, risk tolerance), data processing, and systems/products/services change. | GV.MT-P | active |  |
| GV.MT-P2 | Privacy priorities, policies, and training are reviewed, and any updates are communicated. | GV.MT-P | active |  |
| GV.MT-P3 | Policies, processes, and procedures for assessing compliance with legal requirements and privacy policies are established and in place. | GV.MT-P | active |  |
| GV.MT-P4 | Policies, processes, and procedures for communicating progress on managing privacy risks are established and in place. | GV.MT-P | active |  |
| GV.MT-P5 | Policies, processes, and procedures are established and in place to receive, analyze, and respond to problematic data actions disclosed to the organization from internal and external sources (e.g., internal discovery, privacy researchers, professional events). | GV.MT-P | active |  |
| GV.MT-P6 | Policies, processes, and procedures incorporate lessons learned from problematic data actions. | GV.MT-P | active |  |
| GV.MT-P7 | Policies, processes, and procedures for receiving, tracking, and responding to complaints, concerns, and questions from individuals about organizational privacy practices are established and in place. | GV.MT-P | active |  |

### A.3 CONTROL-P (CT-P)

> CONTROL-P (CT-P): Develop and implement appropriate activities to enable organizations or individuals to manage data with sufficient granularity to manage privacy risks. ([Core, span 3](../sources/cat-priv-nist-pf-11-core.md#s3))

Categories: 3 rows (3 active). Subcategories: 20 rows (20 active).

| Category | Name and outcome text (verbatim) | Status | A |
|---|---|---|---|
| CT.PO-P | **Data Processing Policies, Processes, and Procedures**: Policies, processes, and procedures are maintained and used to manage data processing (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment) consistent with the organization’s risk strategy to protect individuals’ privacy. | active |  |
| CT.DM-P | **Data Processing Management**: Data are managed consistent with the organization’s risk strategy to protect individuals’ privacy, increase manageability, and enable the implementation of privacy principles (e.g., individual participation, data quality, data minimization). | active |  |
| CT.DP-P | **Disassociated Processing**: Data processing solutions increase disassociability consistent with the organization’s risk strategy to protect individuals’ privacy and enable implementation of privacy principles (e.g., data minimization). | active |  |

| Subcategory | Outcome (verbatim) | Category | Row status | A |
|---|---|---|---|---|
| CT.PO-P1 | Policies, processes, and procedures for authorizing data processing (e.g., organizational decisions, individual consent), revoking authorizations, and maintaining authorizations are established and in place. | CT.PO-P | active |  |
| CT.PO-P2 | Policies, processes, and procedures for enabling data review, transfer, sharing or disclosure, alteration, and deletion are established and in place (e.g., to maintain data quality, manage data retention). | CT.PO-P | active |  |
| CT.PO-P3 | Policies, processes, and procedures for enabling individuals’ data processing preferences and requests are established and in place. | CT.PO-P | active |  |
| CT.PO-P4 | A data life cycle is aligned with the system development lifecycle to support data management. | CT.PO-P | active |  |
| CT.DM-P1 | Data elements can be accessed for review. | CT.DM-P | active |  |
| CT.DM-P2 | Data elements can be accessed for transmission or disclosure. | CT.DM-P | active |  |
| CT.DM-P3 | Data elements can be accessed for alteration. | CT.DM-P | active |  |
| CT.DM-P4 | Data elements can be accessed for deletion. | CT.DM-P | active |  |
| CT.DM-P5 | Data are destroyed according to policy. | CT.DM-P | active |  |
| CT.DM-P6 | Data are transmitted using standardized formats. | CT.DM-P | active |  |
| CT.DM-P7 | Mechanisms for transmitting processing permissions are established and in place. | CT.DM-P | active |  |
| CT.DM-P8 | Mechanisms for transmitting data elements in accordance with processing permissions are established and in place. | CT.DM-P | active |  |
| CT.DM-P9 | Log records are determined, documented, implemented, and reviewed in accordance with policy and incorporating the principle of data minimization. | CT.DM-P | active |  |
| CT.DM-P10 | Technical measures implemented to manage data processing are tested and assessed. | CT.DM-P | active |  |
| CT.DM-P11 | Stakeholder privacy preferences are included in algorithmic design objectives and outputs are evaluated against these preferences. | CT.DM-P | active |  |
| CT.DP-P1 | Data are processed to limit observability, linkability, and singling out (e.g., data actions take place on local devices, privacy-preserving cryptography). | CT.DP-P | active |  |
| CT.DP-P2 | Data are processed to limit the identification of individuals (e.g., de-identification privacy techniques, tokenization). | CT.DP-P | active |  |
| CT.DP-P3 | Data are processed to limit the formulation of inferences about individuals’ behavior or activities (e.g., data processing is decentralized, distributed architectures). | CT.DP-P | active |  |
| CT.DP-P4 | System or device configurations permit selective collection or disclosure of data elements. | CT.DP-P | active |  |
| CT.DP-P5 | Attribute values are substituted with derived attribute values (e.g., providing an "age older than" statement rather than the actual age). | CT.DP-P | active |  |

### A.4 COMMUNICATE-P (CM-P)

> COMMUNICATE-P (CM-P): Develop and implement appropriate activities to enable organizations and individuals to have a reliable understanding and engage in a dialogue about how data are processed and associated privacy risks. ([Core, span 4](../sources/cat-priv-nist-pf-11-core.md#s4))

Categories: 2 rows (2 active). Subcategories: 10 rows (10 active).

| Category | Name and outcome text (verbatim) | Status | A |
|---|---|---|---|
| CM.PO-P | **Communication Policies, Processes, and Procedures**: Policies, processes, and procedures are maintained and used to increase transparency of the organization’s data processing practices (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment) and associated privacy risks. | active |  |
| CM.AW-P | **Data Processing Awareness**: Individuals and organizations have reliable knowledge about data processing practices and associated privacy risks, and effective mechanisms are used and maintained to increase predictability consistent with the organization’s risk strategy to protect individuals’ privacy. | active |  |

| Subcategory | Outcome (verbatim) | Category | Row status | A |
|---|---|---|---|---|
| CM.PO-P1 | Transparency policies, processes, and procedures for communicating data processing purposes, practices, and associated privacy risks are established and in place. | CM.PO-P | active |  |
| CM.PO-P2 | Roles and responsibilities (e.g., public relations) for communicating data processing purposes, practices, and associated privacy risks are established. | CM.PO-P | active |  |
| CM.AW-P1 | Mechanisms (e.g., notices, internal or public reports) for communicating data processing purposes, practices, associated privacy risks, and options for enabling individuals’ data processing preferences and requests are established and in place. | CM.AW-P | active |  |
| CM.AW-P2 | Mechanisms for obtaining feedback from individuals (e.g., surveys or focus groups) about data processing and associated privacy risks are established and in place. | CM.AW-P | active |  |
| CM.AW-P3 | System/product/service design enables data processing visibility. | CM.AW-P | active |  |
| CM.AW-P4 | Records of data disclosures and sharing are maintained and can be accessed for review or transmission/disclosure. | CM.AW-P | active |  |
| CM.AW-P5 | Data corrections or deletions can be communicated to individuals or organizations (e.g., data sources) in the data processing ecosystem. | CM.AW-P | active |  |
| CM.AW-P6 | Data provenance and lineage are maintained and can be accessed for review or transmission/disclosure. | CM.AW-P | active |  |
| CM.AW-P7 | Impacted individuals and organizations are notified about a privacy breach or event. | CM.AW-P | active |  |
| CM.AW-P8 | Individuals are provided with mitigation mechanisms (e.g., credit monitoring, consent withdrawal, data alteration or deletion) to address impacts of problematic data actions. | CM.AW-P | active |  |

### A.5 PROTECT-P (PR-P) — CSF-adapted (A)

> PROTECT-P (PR-P): Develop and implement appropriate data processing safeguards. ([Core, span 5](../sources/cat-priv-nist-pf-11-core.md#s5))

Categories: 8 rows (5 active). Subcategories: 46 rows (22 active).

| Category | Name and outcome text (verbatim) | Status | A |
|---|---|---|---|
| PR.PO-P | **Data Protection Policies, Processes, and Procedures**: Security and privacy policies (e.g., purpose, scope, roles and responsibilities in the data processing ecosystem, and management commitment), processes, and procedures are maintained and used to manage the protection of data. | active | A |
| PR.AA-P | **Identity Management, Authentication, and Access Control**: Access to data, devices, and systems is limited to authorized individuals, services, and hardware, and is managed commensurate with the assessed risk of unauthorized access. | active | A |
| PR.AC-P | **Identity Management, Authentication, and Access Control**: Category is withdrawn; Subcategories moved to PR.AA-P and PR.IR-P | withdrawn (PR.AA-P and PR.IR-P) |  |
| PR.DS-P | **Data Security**: Data are managed consistent with the organization’s risk strategy to protect individuals’ privacy and maintain data confidentiality, integrity, and availability. | active | A |
| PR.PS-P | **Platform Security**: The hardware, software (e.g., firmware, operating systems, applications), and services of physical and virtual platforms and associated data are managed consistent with the organization’s risk strategy to protect individuals' privacy and maintain data confidentiality, integrity, and availability. | active | A |
| PR.IR-P | **Technology Infrastructure Resilience**: Security architectures are managed with the organization’s risk strategy to protect individuals' privacy and maintain data confidentiality, integrity, and availability. | active | A |
| PR.MA-P | **Maintenance**: Category is withdrawn; Subcategories moved to PR.PS-P | withdrawn (PR.PS-P) |  |
| PR.PT-P | **Protective Technology**: Category is withdrawn; Subcategories moved to PR.AA-P, PR.PS-P, and PR.IR-P | withdrawn (PR.AA-P, PR.PS-P, and PR.IR-P) |  |

| Subcategory | Outcome (verbatim) | Category | Row status | A |
|---|---|---|---|---|
| PR.PO-P1 | Moved to PR.PS-P1 | PR.PO-P | moved → PR.PS-P1 | A |
| PR.PO-P2 | Moved to PR.PS-P1 | PR.PO-P | moved → PR.PS-P1 |  |
| PR.PO-P3 | Moved to PR.DS-P10 | PR.PO-P | moved → PR.DS-P10 |  |
| PR.PO-P4 | Moved to PR.IR-P2 | PR.PO-P | moved → PR.IR-P2 |  |
| PR.PO-P5 | Improvements to data protection policies, processes, and procedures are identified (e.g., from evaluations, security tests and exercises, execution of policies, processes, and procedures), communicated, and implemented. | PR.PO-P | active |  |
| PR.PO-P6 | Moved to PR.PO-P5 | PR.PO-P | moved → PR.PO-P5 |  |
| PR.PO-P7 | Incident response and recovery plans are established, communicated, tested, maintained, and improved. | PR.PO-P | active |  |
| PR.PO-P8 | Moved to PR.PO-P7 | PR.PO-P | moved → PR.PO-P7 |  |
| PR.PO-P9 | Moved to GV.PO-P7 | PR.PO-P | moved → GV.PO-P7 |  |
| PR.PO-P10 | Moved to PR.PS-P2 | PR.PO-P | moved → PR.PS-P2 |  |
| PR.AA-P1 | Identities and credentials for authorized individuals, services, and hardware are managed by the organization. | PR.AA-P | active | A |
| PR.AA-P2 | Identities are proofed and bound to credentials based on the context of interactions. | PR.AA-P | active |  |
| PR.AA-P3 | Individuals, services, and hardware are authenticated commensurate with risk. | PR.AA-P | active |  |
| PR.AA-P4 | Identity assertions are protected, conveyed, and verified. | PR.AA-P | active |  |
| PR.AA-P5 | Access permissions, entitlements, and authorizations are defined in a policy, managed, enforced, and reviewed, and incorporate the principles of least privilege and separation of duties. | PR.AA-P | active |  |
| PR.AA-P6 | Physical access to data and devices is managed, monitored, and enforced commensurate with risk. | PR.AA-P | active |  |
| PR.AC-P1 | Moved to PR.AA-P1 | PR.AC-P | moved → PR.AA-P1 |  |
| PR.AC-P2 | Moved to PR.AA-P6 | PR.AC-P | moved → PR.AA-P6 |  |
| PR.AC-P3 | Moved to PR.AA-P3, PR.AA-P5, and PR.IR-P1 | PR.AC-P | moved → PR.AA-P3, PR.AA-P5, and PR.IR-P1 |  |
| PR.AC-P4 | Moved to PR.AA-P5 | PR.AC-P | moved → PR.AA-P5 |  |
| PR.AC-P5 | Moved to PR.IR-P1 | PR.AC-P | moved → PR.IR-P1 |  |
| PR.AC-P6 | Moved to PR.AA-P2 | PR.AC-P | moved → PR.AA-P2 |  |
| PR.DS-P1 | The confidentiality, integrity, and availability of data-at-rest are protected (e.g., encryption). | PR.DS-P | active | A |
| PR.DS-P2 | The confidentiality, integrity, and availability of data-in-transit are protected (e.g., encryption). | PR.DS-P | active |  |
| PR.DS-P3 | Systems/products/services and associated data are managed throughout their life cycle. | PR.DS-P | active |  |
| PR.DS-P4 | Moved to PR.IR-P4 | PR.DS-P | moved → PR.IR-P4 |  |
| PR.DS-P5 | Moved to PR.DS-P1, P2, and P9 | PR.DS-P | moved → PR.DS-P1, P2, and P9 |  |
| PR.DS-P6 | Moved to PR.DS-P8 | PR.DS-P | moved → PR.DS-P8 |  |
| PR.DS-P7 | Moved to PR.IR-P1 | PR.DS-P | moved → PR.IR-P1 |  |
| PR.DS-P8 | The authenticity and integrity of hardware and software are assessed prior to acquisition and use. | PR.DS-P | active |  |
| PR.DS-P9 | The confidentiality, integrity, and availability of data-in-use are protected. | PR.DS-P | active |  |
| PR.DS-P10 | Backups of data are created, protected, maintained, and tested. | PR.DS-P | active |  |
| PR.PS-P1 | Configuration management practices are established and applied. | PR.PS-P | active | A |
| PR.PS-P2 | Software is maintained, replaced, and removed commensurate with risk. | PR.PS-P | active |  |
| PR.PS-P3 | Hardware is maintained, replaced, and removed commensurate with risk. | PR.PS-P | active |  |
| PR.PS-P4 | Installation and execution of unauthorized software are prevented. | PR.PS-P | active |  |
| PR.IR-P1 | Networks and environments are protected from unauthorized logical access and usage. | PR.IR-P | active | A |
| PR.IR-P2 | The organization’s technology assets, including associated data, are protected from environmental threats. | PR.IR-P | active |  |
| PR.IR-P3 | Mechanisms are implemented to achieve resilience requirements in normal and adverse situations. | PR.IR-P | active |  |
| PR.IR-P4 | Adequate resource capacity to ensure availability is maintained. | PR.IR-P | active |  |
| PR.MA-P1 | Moved to PR.PS-P2 and P3 | PR.MA-P | moved → PR.PS-P2 and P3 |  |
| PR.MA-P2 | Moved to PR.PS-P2 and P3 | PR.MA-P | moved → PR.PS-P2 and P3 |  |
| PR.PT-P1 | Moved to PR.PS-P1 | PR.PT-P | moved → PR.PS-P1 |  |
| PR.PT-P2 | Moved to PR.PS-P1 | PR.PT-P | moved → PR.PS-P1 |  |
| PR.PT-P3 | Moved to PR.AA-P6 and PR.IR-P1 | PR.PT-P | moved → PR.AA-P6 and PR.IR-P1 |  |
| PR.PT-P4 | Moved to PR.IR-P3 | PR.PT-P | moved → PR.IR-P3 |  |

---

## 4. Appendix B — EU GDPR and UK GDPR (as amended by the Data (Use and Access) Act 2025): Substantive Requirement Catalogue

Scope: every substantive controller/processor duty and data-subject right in the provisions listed
for this study, regardless of territorial trigger. Column "Trigger" quotes the law's own scope or
condition for reference only. "UK Δ" marks a provision where the UK text in force on 2026-12-27
differs materially from the EU text; UK-specific rows cite the point-in-time revised UK GDPR. Sources:
EU text from CELLAR CELEX 32016R0679 (cards `compliance-privacy-gdpr-eu-2016-679` [G],
`cat-priv-gdpr-eu-2016-679-principles` [GP], `cat-priv-gdpr-eu-2016-679-rights-duties` [GR]); UK text
from legislation.gov.uk point-in-time 2026-12-27 (`cat-priv-uk-gdpr-2026-duaa-deltas` [UK],
`compliance-privacy-uk-gdpr-retained-2016-679` [UKold], `compliance-privacy-uk-duaa-2025-s76`
[DUAA], `cat-priv-uk-duaa-2025-complaints` [DC]).

### B.1 Scope, definitions and principles

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-01 | Determine territorial scope: establishment in the EU/UK, or offering goods/services to, or monitoring behaviour of, people in the EU/UK | Art. 3(1)–(2); UK Art. 3 | [G1](../sources/compliance-privacy-gdpr-eu-2016-679.md#s1), [G2](../sources/compliance-privacy-gdpr-eu-2016-679.md#s2), [UKold1](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s1); interpretive Recitals 23–24 [G3](../sources/compliance-privacy-gdpr-eu-2016-679.md#s3), [G4](../sources/compliance-privacy-gdpr-eu-2016-679.md#s4) |
| B-02 | Treat as personal data any information relating to an identified or identifiable person, incl. online identifiers (IP addresses, cookie IDs) | Art. 4(1); Recital 30 | [G5](../sources/compliance-privacy-gdpr-eu-2016-679.md#s5), [G21](../sources/compliance-privacy-gdpr-eu-2016-679.md#s21) |
| B-03 | Process lawfully, fairly, transparently; for specified, explicit, legitimate purposes; minimally; accurately; with storage limitation; with integrity and confidentiality | Art. 5(1)(a)–(f) | (a),(b),(d),(f) [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1); (c),(e) [G7](../sources/compliance-privacy-gdpr-eu-2016-679.md#s7) |
| B-04 | **UK Δ** Purpose limitation covers data collected "whether from the data subject or otherwise" and processing "by or on behalf of a controller"; compatibility alone is not a legal basis | UK Art. 5(1)(b), 5(3) (DUAA s.71) | [UK1](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s1) |
| B-05 | Be able to demonstrate compliance (accountability) | Art. 5(2) | [GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1) |

### B.2 Lawful bases, consent, children, special categories

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-06 | Rely on at least one of six lawful bases: consent, contract, legal obligation, vital interests, public task, legitimate interests (not available to public authorities) | Art. 6(1)(a)–(f) | [GP2](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s2); (a),(b),(f) also [G8](../sources/compliance-privacy-gdpr-eu-2016-679.md#s8) |
| B-07 | Base legal-obligation and public-task processing on Union/Member State (UK: domestic) law | Art. 6(3) | [GP2](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s2) |
| B-08 | Before further processing for a new purpose without consent or law, weigh link, context, data nature, consequences and safeguards | Art. 6(4) | [GP3](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s3) |
| B-08A | **UK Δ** Art. 6(4) is repealed and replaced by Art. 8A: retain compatibility factors; deem specified consent, research/archiving/statistics, compliance-demonstration, Annex 2 and legally authorised public-objective cases compatible; restrict compatible reuse of consent-collected data; Annex 2 covers specified public-task/archiving disclosures, public security, emergencies, crime, vital interests, safeguarding, taxation and legal obligations | UK Art. 6(4), 8A, Annex 2 (DUAA s.71) | [UK20](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s20), [UK21](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s21) |
| B-09 | **UK Δ** A seventh basis "recognised legitimate interest" exists where an Annex 1 condition is met (public-interest disclosure; national/public security or defence; emergencies; crime; safeguarding) | UK Art. 6(1)(ea), 6(5)–(6), Annex 1 (DUAA s.70) | [UK2](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s2), [DC1](../sources/cat-priv-uk-duaa-2025-complaints.md#s1) |
| B-10 | **UK Δ** Statutory examples of legitimate interests: direct marketing, intra-group transmission, network and information systems security | UK Art. 6(11) | [UK3](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s3) |
| B-11 | Consent must be a freely given, specific, informed and unambiguous indication by statement or clear affirmative action; silence, pre-ticked boxes and inactivity are not consent | Art. 4(11); Recital 32 | [G6](../sources/compliance-privacy-gdpr-eu-2016-679.md#s6), [G23](../sources/compliance-privacy-gdpr-eu-2016-679.md#s23) |
| B-12 | Demonstrate consent; allow withdrawal at any time as easily as giving it | Art. 7(1), (3) | [G9](../sources/compliance-privacy-gdpr-eu-2016-679.md#s9) |
| B-13 | Present consent distinguishable from other terms in plain language; infringing terms not binding; do not condition a contract or service on consent to processing not necessary for it | Art. 7(2), (4) | [GP4](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s4) |
| B-14 | For consent-based information-society services offered directly to children: lawful at 16 (Member State may lower to 13), below that only with parental consent; make reasonable efforts to verify | Art. 8(1)–(3) | [G22](../sources/compliance-privacy-gdpr-eu-2016-679.md#s22), [GP5](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s5) |
| B-15 | **UK Δ** Digital-consent age is fixed at 13 | UK Art. 8(1) | [UK4](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s4) |
| B-16 | Do not process special categories (racial/ethnic origin, political opinions, religious/philosophical beliefs, trade-union membership, genetic, biometric for unique identification, health, sex life, sexual orientation) unless an Art. 9(2) exception applies | Art. 9(1), 9(2)(a)–(j) | prohibition and (a),(d),(e),(f) [GP6](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s6); (g),(j), 9(3)–(4) [GP7](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s7) |

### B.3 Transparency (Arts. 12–14)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-17 | Provide all Art. 13/14 information and all rights communications concisely, transparently, intelligibly and accessibly in clear and plain language, in writing or electronically | Art. 12(1) | [GP8](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s8) |
| B-18 | Facilitate exercise of Arts. 15–22 rights; do not refuse unless unable to identify the subject | Art. 12(2) | [GP8](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s8) |
| B-19 | Respond to a rights request within one month; extendable by two months with notice within the month | Art. 12(3) | [G10](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10) |
| B-20 | **UK Δ** Clock runs to the "applicable time period": one month from the latest of receipt, identity information or fee; may be extended two months with notice | UK Art. 12(3), 12A(1)–(4) (DUAA s.76) | [UK5](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s5), [DUAA1](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1), [DUAA2](../sources/compliance-privacy-uk-duaa-2025-s76.md#s2), [UKold4](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s4) |
| B-21 | **UK Δ** Stop the clock while awaiting a reasonable clarification of an access request | UK Art. 12A(5)–(6) | [DUAA3](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3) |
| B-22 | If not acting, inform within one month of reasons and of the right to complain and seek a judicial remedy | Art. 12(4) | [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) |
| B-23 | **UK Δ** Refusal must also point to the controller-complaint route (DPA 2018 s.164A) and the Commission | UK Art. 12(4) | [UK5](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s5) |
| B-24 | Provide information and take rights actions free of charge; fee or refusal only for manifestly unfounded or excessive requests, with the burden on the controller | Art. 12(5) | [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) |
| B-25 | Where there are reasonable doubts about identity, request additional information to confirm it | Art. 12(6) | [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9) |
| B-26 | **UK Δ** May delay dealing with the request until identity is confirmed (and the clock restarts on receipt) | UK Art. 12(6) | [UK6](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s6) |
| B-27 | At collection, inform: controller identity and contact, representative, DPO contact, purposes and legal basis, legitimate interests pursued, recipients, third-country transfer and safeguards, retention period or criteria, rights (access, rectification, erasure, restriction, object, portability), consent withdrawal, complaint right, whether provision is mandatory and consequences, automated decision-making logic | Art. 13(1)(a)–(f), 13(2)(a)–(f) | [G11](../sources/compliance-privacy-gdpr-eu-2016-679.md#s11), [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) |
| B-28 | Before further processing for a new purpose, inform of that purpose and the Art. 13(2) information | Art. 13(3)–(4) | [GP10](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s10) |
| B-29 | **UK Δ** No Art. 13(3) notice for research/archiving/statistical processing under Art. 84B where notice is impossible or disproportionate (statutory factors; public-information duty) | UK Art. 13(5)–(7) | [UK7](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s7) |
| B-30 | For data not obtained from the subject, provide the Art. 14 notice (adds categories and source) within one month, or by first communication, or by first disclosure | Art. 14(1)–(3) | [GP11](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s11) |
| B-31 | Art. 14 exceptions only: subject already has the information; impossible/disproportionate effort (research/archiving or where notice would defeat the purpose, with safeguards); laid down by law; professional secrecy | Art. 14(5)(a)–(d) | [GP12](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s12) |
| B-32 | **UK Δ** Broader Art. 14(5): general "impossible or disproportionate effort" exception and an "objectives of the processing" exception, with the same factors and public-information duty | UK Art. 14(5)(e)–(f), (6)–(7) | [UK8](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s8) |

### B.4 Data-subject rights (Arts. 15–22)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-33 | Access: confirm whether processing, give access and the Art. 15(1)(a)–(h) information (purposes, categories, recipients, retention, rights, complaint, source, ADM logic), transfer safeguards, and a copy in a commonly used electronic form; further copies may carry a fee; do not adversely affect others' rights | Art. 15(1)–(4) | [G12](../sources/compliance-privacy-gdpr-eu-2016-679.md#s12), [GR1](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s1) |
| B-34 | **UK Δ** Access is limited to what a "reasonable and proportionate search" can provide | UK Art. 15(1A) (DUAA s.78, deemed in force since 2024-01-01) | [UK9](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s9), [DC2](../sources/cat-priv-uk-duaa-2025-complaints.md#s2) |
| B-35 | Rectify inaccurate data without undue delay; complete incomplete data including by supplementary statement | Art. 16 | [GR2](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s2) |
| B-36 | Erase without undue delay on six grounds (no longer necessary; consent withdrawn with no other ground; objection upheld; unlawful; legal obligation; child's ISS data) | Art. 17(1)(a)–(f) | (a),(b) [G13](../sources/compliance-privacy-gdpr-eu-2016-679.md#s13); (c)–(f) [GR3](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s3); UK chapeau [UKold3](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s3) |
| B-37 | Where data were made public, take reasonable steps to inform other controllers of the erasure request | Art. 17(2) | [GR3](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s3) |
| B-38 | Erasure exceptions: freedom of expression; legal obligation/public task; public health; research/archiving/statistics where erasure would defeat the purpose; legal claims | Art. 17(3)(a)–(e) | (b) [G13](../sources/compliance-privacy-gdpr-eu-2016-679.md#s13); (a),(c),(d),(e) [GR3](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s3) |
| B-39 | Restrict processing on four grounds (accuracy contested; unlawful but subject opposes erasure; no longer needed but needed for legal claims; objection pending); storage-only while restricted; inform before lifting | Art. 18(1)–(3) | [GR4](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s4) |
| B-40 | Communicate rectification, erasure or restriction to every recipient unless impossible or disproportionate; tell the subject about recipients on request | Art. 19 | [GR5](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s5) |
| B-41 | Portability: provide provided-data in a structured, commonly used, machine-readable format and transmit without hindrance where based on consent or contract and automated; direct transmission where feasible; without prejudice to erasure; not for public task; not adversely affecting others | Art. 20(1)–(4) | [G14](../sources/compliance-privacy-gdpr-eu-2016-679.md#s14), [GR6](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s6) |
| B-42 | Objection: stop processing on grounds relating to the particular situation unless compelling legitimate grounds; absolute right to object to direct marketing (incl. related profiling); bring the right to the subject's attention explicitly and separately at first communication; allow automated means using technical specifications | Art. 21(1)–(5) | [GR7](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s7) |
| B-43 | **UK Δ** Objection also covers recognised-legitimate-interests processing | UK Art. 21(1) | [UK10](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s10) |
| B-44 | EU: no decision based solely on automated processing (incl. profiling) with legal or similarly significant effect unless necessary for a contract, authorised by law, or based on explicit consent; safeguards (human intervention, point of view, contest); no special-category data unless 9(2)(a)/(g) | Art. 22(1)–(4) | [GR8](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s8) |
| B-45 | **UK Δ** Art. 22 repealed. Definitions: "solely automated" = no meaningful human involvement; "significant decision" = legal or similarly significant effect | UK Art. 22A(1)–(2) | [UK11](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s11) |
| B-46 | **UK Δ** Solely automated significant decisions are permitted except where based on special-category data (unless explicit consent or contract/law + 9(2)(g)) or on recognised legitimate interests | UK Art. 22B(1)–(4) | [UK12](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s12) |
| B-47 | **UK Δ** Every solely automated significant decision requires safeguards: information, representations, human intervention, contest (regulations may add) | UK Art. 22C(1)–(2) | [UK13](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s13) |
| B-48 | Right to lodge a complaint with a supervisory authority | Art. 77(1) | [G20](../sources/compliance-privacy-gdpr-eu-2016-679.md#s20) |
| B-49 | **UK Δ** Controller must facilitate complaints (e.g., electronic form), acknowledge within 30 days and respond without undue delay | DPA 2018 s.164A (inserted by DUAA s.103) | [DC3](../sources/cat-priv-uk-duaa-2025-complaints.md#s3) |

### B.5 Controller and processor obligations (Arts. 25–39)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-50 | Data protection by design: implement appropriate technical and organisational measures (e.g., pseudonymisation) both when determining means and during processing | Art. 25(1) | [GR9](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s9) |
| B-51 | Data protection by default: process only data necessary for each purpose as to amount, extent, storage period and accessibility; no access by indefinite persons without the individual's intervention | Art. 25(2) | [GR9](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s9) |
| B-52 | **UK Δ** For information-society services likely to be accessed by children, take children's higher protection matters into account in design measures | UK Art. 25(1A)–(1B) | [UK14](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s14) |
| B-53 | Use only processors providing sufficient guarantees; sub-processors need prior specific or general written authorisation with an opportunity to object | Art. 28(1)–(2) | [GR10](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s10) |
| B-54 | Processor contract must set subject-matter, duration, nature, purpose, data types, data-subject categories and stipulate: documented instructions; confidentiality; Art. 32 measures; sub-processor conditions; assistance with rights; assistance with Arts. 32–36; deletion or return at end of service; information and audits; processor must flag infringing instructions | Art. 28(3)(a)–(h) | [GR10](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s10) |
| B-55 | Flow down the same obligations to sub-processors; initial processor remains fully liable; contract in writing incl. electronic; processor that determines purposes and means becomes a controller | Art. 28(4), (9), (10) | [GR11](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s11) |
| B-56 | Maintain a record of processing activities (controller and processor) with the Art. 30 content; in writing/electronic; available to the authority on request | Art. 30(1)–(4) | [G16](../sources/compliance-privacy-gdpr-eu-2016-679.md#s16), [GR12](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s12) |
| B-57 | Security: risk-appropriate technical and organisational measures — pseudonymisation/encryption; confidentiality, integrity, availability, resilience; restoration; regular testing; personnel process only on instructions | Art. 32(1)–(4) | [GR13](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s13) |
| B-58 | Notify a personal data breach to the authority without undue delay and, where feasible, within 72 hours unless unlikely to risk rights and freedoms; reasons if late; processor notifies controller without undue delay; minimum content; document every breach | Art. 33(1)–(5) | [GR14](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s14) |
| B-59 | Communicate high-risk breaches to data subjects without undue delay in clear and plain language; not required where encryption rendered data unintelligible, risk no longer likely, or disproportionate effort (then public communication) | Art. 34(1)–(3) | [GR15](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s15) |
| B-60 | DPIA before high-risk processing (in particular systematic evaluation with significant decisions, large-scale special-category data, large-scale public monitoring); seek the designated DPO's advice; content (description, necessity/proportionality, risks, measures); seek data-subject views where appropriate; review on change | Art. 35(1)–(3), (7), (9), (11) | [GR16](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s16) |
| B-61 | Designate a DPO where a public authority, or core activities involve large-scale regular and systematic monitoring or large-scale special-category data; professional qualities; may be outsourced; publish contact details and notify the authority | Art. 37(1), (5)–(7) | [GR17](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s17) |
| B-62 | Involve the DPO properly and in time; provide resources; no instructions, no dismissal for tasks, direct report to top management; no conflicting duties | Art. 38(1)–(3), (6) | [GR18](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s18) |
| B-63 | DPO tasks: inform and advise; monitor compliance incl. training and audits; advise on DPIAs; cooperate with authority; act as contact point | Art. 39(1)(a)–(e) | [GR19](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s19) |
| B-64 | Where Art. 3(2) applies, designate a written representative in the Union (UK: in the United Kingdom) unless processing is occasional and low-risk | Art. 27(1)–(3); UK Art. 27(1)–(2) | [G15](../sources/compliance-privacy-gdpr-eu-2016-679.md#s15), [UKold2](../sources/compliance-privacy-uk-gdpr-retained-2016-679.md#s2) |
| B-65 | **UK Δ** Research, archiving and statistics ("RAS") processing permitted only on collection, de-identification conversion, or where otherwise impossible, with appropriate safeguards | UK Art. 84B(1)–(2) (DUAA s.86) | [UK19](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s19) |

### B.6 International transfers (Arts. 44–49)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| B-66 | Transfer only in compliance with Chapter V, including onward transfers; adequacy decisions require no authorisation | Art. 44, 45(1) | [G17](../sources/compliance-privacy-gdpr-eu-2016-679.md#s17) |
| B-67 | In absence of adequacy, provide appropriate safeguards (SCCs, BCRs, codes/certification) with enforceable rights and remedies | Art. 46(1)–(2) | [G24](../sources/compliance-privacy-gdpr-eu-2016-679.md#s24) |
| B-68 | BCRs must be binding on every group member, confer enforceable rights and meet Art. 47(2) content | Art. 47(1) | [GR21](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s21) |
| B-69 | Foreign court or administrative orders to transfer or disclose are enforceable only if based on an international agreement | Art. 48 | [GR22](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s22) |
| B-70 | Derogations only absent adequacy and safeguards: explicit informed consent; contract; contract in the data subject's interest; public interest; legal claims; vital interests; public registers; narrow non-repetitive "compelling legitimate interests" with assessment, notice to authority and RoPA documentation | Art. 49(1)(a)–(g), second subpara., (3), (6) | (a),(b) [G18](../sources/compliance-privacy-gdpr-eu-2016-679.md#s18); (c)–(g) and rest [GR23](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s23); "occasional" wording Recital 111 [G25](../sources/compliance-privacy-gdpr-eu-2016-679.md#s25) |
| B-71 | Adequacy decisions are Commission implementing acts reviewed at least every four years and published as a list | Art. 45(3), (8) | [GR20](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s20) |
| B-72 | **UK Δ** Three-lane transfer gate (approved by regulations / appropriate safeguards / derogations) with a regulation power to restrict transfers | UK Art. 44A, 49A (DUAA s.85) | [UK15](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s15) |
| B-73 | **UK Δ** Adequacy replaced by Secretary of State regulations applying a "not materially lower" data protection test, with ongoing monitoring | UK Art. 45A(2), 45B(1), 45C | [UK16](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s16) |
| B-74 | **UK Δ** Even with Art. 46 safeguards the controller must reasonably and proportionately consider the data protection test met | UK Art. 46(1A)(a) | [UK17](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s17) |

### B.7 Penalties (reference)

| ID | Provision | Source |
|---|---|---|
| B-75 | EU: up to €10 M / 2 % for Arts. 8, 11, 25–39, 42–43; up to €20 M / 4 % for Arts. 5–7, 9, 12–22 | [G19](../sources/compliance-privacy-gdpr-eu-2016-679.md#s19) |
| B-76 | **UK Δ**: up to £8,700,000 / 2 % and £17,500,000 / 4 %; Arts. 22B–22C and 44A–49 in the top tier | [UK18](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s18) |
---

## 5. Appendix C — Colorado Privacy Act (2026 C.R.S. §§ 6-1-1301 to 6-1-1314, 4 CCR 904-3, SB 24-041 minors, HB 24-1130 biometrics): Substantive Requirement Catalogue

Scope: every substantive duty in Part 13 and the 2023 final Rules. Column "Trigger" quotes the
statute's own applicability or condition for reference only — no row is omitted on threshold
grounds. Sources: 2026 CRS Title 6 (`compliance-privacy-colorado-cpa-crs-2026` [CO],
`cat-priv-colorado-cpa-crs-2026-duties` [CS]); 4 CCR 904-3 final rules
(`compliance-privacy-colorado-cpa-rules-4ccr904-3` [COR], `cat-priv-colorado-cpa-rules-4ccr904-3-duties`
[CR]); AG pages (`cat-priv-coag-uoom-list` [CU], `cat-priv-coag-cpa-rulemaking-2025` [CF]).

### C.1 Applicability and definitions (reference)

| ID | Provision | Trigger (reference) | Source |
|---|---|---|---|
| C-01 | Part 13 (other than §§ 1305.5, 1308.5, 1309.5) applies to controllers doing business in Colorado or intentionally targeting residents that meet either threshold | 100,000 consumers' data per calendar year, or 25,000 consumers plus revenue/discount from sale; **or any amount of biometric identifiers/data** (compliance then limited to the biometric data) | [CO1](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1) |
| C-02 | §§ 1305.5, 1308.5, 1309.5 to 1313 apply to controllers doing business in Colorado or intentionally targeting residents — no threshold | § 6-1-1304(1)(b) | [CO2](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s2) |
| C-03 | "Consumer" = Colorado resident acting in an individual or household context (not commercial or employment) | § 6-1-1303(6) | [CO3](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s3) |
| C-04 | "Consent" = clear, affirmative act signifying freely given, specific, informed, unambiguous agreement; not broad terms acceptance, not hovering/muting/pausing/closing, not dark patterns | § 6-1-1303(5) | [CO4](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s4) |
| C-05 | "Sale" = exchange for monetary or other valuable consideration; excludes processor disclosures and consumer-requested service disclosures | § 6-1-1303(23) | [CO5](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s5) |
| C-06 | "Sensitive data" includes racial/ethnic origin, religious beliefs, health, sex life/orientation, citizenship, genetic and identifying biometric data, known child's data, biological data, precise geolocation; "minor" under 18; "child" under 13 | § 6-1-1303(24), (16.5), (4) | [CO6](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s6) |
| C-07 | "Biometric identifier" = data generated by technological processing of biological, physical or behavioural characteristics that *can be* processed to uniquely identify (fingerprint, voiceprint, retina/iris scan, facial map/geometry/template, other unique patterns) | § 6-1-1303(2.5) | [CO7](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7) |
| C-08 | "Biometric data" = identifiers used or intended for identification; excludes photographs, audio/voice recordings and data generated from them unless used for identification | § 6-1-1303(2.4) | [CO17](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17); older AG Rule 2.02 (pre-HB 24-1130) [COR2](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s2) |
| C-09 | "Commercial product or service" = anything delivered for monetary or other valuable consideration in the course of the controller's business | Rule 2.02 | [COR1](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s1) |

### C.2 Consumer rights and request handling (§ 6-1-1306; Rules 4–5, 9)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-10 | Offer request methods disclosed in the notice, taking into account how consumers interact, secure communication and authentication; never require a new account (may require an existing one) | § 6-1-1306(1) | [CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5) |
| C-11 | Opt-out of targeted advertising, sale, and profiling in furtherance of decisions producing legal or similarly significant effects | § 6-1-1306(1)(a)(I)(A)–(C) | [CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5) |
| C-12 | Honour opt-outs made through an authorised agent, including a browser setting or extension; authenticate with commercially reasonable effort | § 6-1-1306(1)(a)(II) | [CS6](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s6) |
| C-13 | Provide a clear and conspicuous opt-out method inside and outside the privacy notice | § 6-1-1306(1)(a)(III) | [CS6](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s6) |
| C-14 | From 2024-07-01, honour a user-selected universal opt-out mechanism for targeted advertising and sale | § 6-1-1306(1)(a)(IV)(B) | [CO16](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s16); GPC is the only recognized UOOM [CU1](../sources/cat-priv-coag-uoom-list.md#s1), [CU3](../sources/cat-priv-coag-uoom-list.md#s3) |
| C-15 | UOOM rules: not a default setting; consumer-friendly; consistent with other US mechanisms; allow controller to authenticate residency; no platform self-advantage; controllers must inform consumers about choices | § 6-1-1313(2)(a)–(f) | [CS17](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s17) |
| C-16 | An affirmative, informed consent on the site overrides a prior UOOM opt-out, with notice and equal-ease revocation | § 6-1-1306(1)(a)(IV)(C) | [CS7](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s7) |
| C-17 | Access, correction, deletion and portability (portability twice per calendar year; no trade-secret disclosure) | § 6-1-1306(1)(b)–(e) | [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8) |
| C-18 | Respond within 45 days; extend by 45 with notice within 45 days | § 6-1-1306(2)(a) | [CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8) |
| C-19 | If not acting, inform within 45 days of reasons and how to appeal | § 6-1-1306(2)(b) | [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8) |
| C-20 | Provide the information free of charge; a second or subsequent request within 12 months may be charged at the statutory rate | § 6-1-1306(2)(c) | [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8) |
| C-21 | May decline a request that cannot be authenticated with commercially reasonable efforts (may request more information) | § 6-1-1306(2)(d) | [CS8](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s8) |
| C-22 | Maintain an internal appeal process as easy to use as requests; respond within 45 days (extendable 60) with written reasons; tell the consumer about the attorney general | § 6-1-1306(3)(a)–(c) | [CS9](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s9) |
| C-23 | Authenticate every requester and authorised agent with a commercially reasonable method; avoid new data; use verification data only for verification and delete promptly; no fee | Rule 4.08(A)–(E) | [CR2](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s2) |
| C-24 | Deletion mechanics: erase or de-identify live systems, instruct processors, backups may lag until restored | Rule 4.06(A), (C) | [COR5](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s5) |
| C-25 | Refusals must state grounds (law conflict, exception, inability to authenticate, impossibility, fraud/abuse) | Rule 4.09(C) | [COR6](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s6) |
| C-26 | A UOOM is purpose-limited (sale and targeted advertising only); signal must be a commonly used format (e.g., HTTP header or JavaScript object) that leaves residency and legitimacy determinable; no platform self-dealing | Rule 5.03(B), 5.06(A), (D), (E) | [CR3](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s3), [CR4](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s4) |
| C-27 | Treat a UOOM opt-out as valid for the browser/device (and consumer if known); persist until consent; recognise any listed mechanism after six months' notice; never require login to recognise a signal | Rule 5.08(A)(1)–(3), (D) | [CR5](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s5) |
| C-28 | Keep a 24-month log of every request (date, type, response date, nature, denial basis, appeal) and of prior complied requests (transferable in M&A); keep compliance documents for minimisation, secondary use and children's consent; compliance records are exempt from requests | Rule 6.11(A)–(G) | [CR7](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s7) |
| C-29 | De-identified data: no duty to re-identify or to honour requests against it under conditions; reasonable oversight of contractual commitments; pseudonymous data exempt where identifying information is segregated | § 6-1-1307(1)–(3) | [CS10](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s10) |
| C-30 | Profiling transparency in the notice for consequential profiling in eight listed sectors: decisions, data, plain-language logic, human role, accuracy/fairness/bias evaluation, consequences, opt-out | Rule 9.03(A)(1)–(7) | [CR11](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s11) |

### C.3 Controller duties (§ 6-1-1308; Rules 3, 6, 7)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-31 | Privacy notice: categories collected, purposes, how and where to exercise rights incl. contact and appeal, categories shared, categories of third parties | § 6-1-1308(1)(a) | [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9) |
| C-32 | Conspicuous disclosure of sale or targeted advertising and how to opt out | § 6-1-1308(1)(b) | [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11) |
| C-33 | No forced new account; no cost increase or availability decrease for exercising a right; loyalty-program and "data the controller does not collect" carve-outs | § 6-1-1308(1)(c)–(d) | [CO9](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s9), [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11) |
| C-34 | Notice content elaborated: comprehensive, purpose-linked description; flag child/sensitive data; flag sale, targeted advertising, profiling; third-party categories at business-model granularity; explain UOOM handling | Rule 6.03(A)(1)(a)–(e) | [CR6](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s6), [CU2](../sources/cat-priv-coag-uoom-list.md#s2) |
| C-35 | Communications must be plain-language, accessible (WCAG 2.1), in the consumer's ordinary languages, on all devices incl. small screens, and not misleading | Rule 3.02(A)(1)–(7) | [CR1](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s1) |
| C-36 | Specify express purposes; minimise collection; no secondary use without consent; reasonable security (duty of care); no unlawful discrimination; no processing or sale of sensitive data without consent (parental for a known child) | § 6-1-1308(2)–(7) | (3)–(5), (7) [CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10); (2), (6) [CS11](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s11) |
| C-37 | Valid consent needs all five elements; blanket T&C acceptance, silence, pre-ticked boxes and negative opt-outs are not consent; consent not freely given if refusal causes detriment or withdrawal is hard, or if a contract depends on unnecessary processing | Rule 7.03(A)–(C) | [COR3](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s3), [COR4](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s4) |
| C-38 | Consent interfaces: symmetrical choices (equal prominence; "reject all" alongside "accept all"); no emotionally manipulative language or visuals | Rule 7.09(A)(1)–(2) | [CR9](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s9) |

### C.4 Processor and controller responsibility (§§ 6-1-1305, 6-1-1305.5)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-39 | Processors adhere to instructions and assist with rights requests, security/breach notification and assessments | § 6-1-1305(2) | [CS1](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s1) |
| C-40 | Personnel confidentiality; subcontractors only after an opportunity to object and under a written contract; risk-appropriate security with clear allocation of responsibilities | § 6-1-1305(3)–(4) | [CS2](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s2) |
| C-41 | Binding processing contract: instructions, data types, duration, delete or return at end of service, demonstrate compliance, audits and inspections (or annual independent audit at processor's expense with report) | § 6-1-1305(5) | [CS3](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s3) |
| C-42 | No contract relieves liability; role is a fact-based determination — a processor that deviates from instructions or determines purposes and means is a controller | § 6-1-1305(6)–(7) | [CS4](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s4) |
| C-43 | For minors' obligations, processors assist the controller and the contract must satisfy § 6-1-1305(5) | § 6-1-1305.5(1)–(2) (no threshold) | [CO13](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s13) |

### C.5 Data protection assessments (§§ 6-1-1309, 6-1-1309.5; Rule 8)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-44 | Conduct and document a data protection assessment for processing presenting heightened risk of harm: targeted advertising, risky profiling, sale, sensitive data | § 6-1-1309(1)–(2) (data acquired on/after 2023-07-01) | [CS14](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s14) |
| C-45 | Weigh benefits to controller, consumer, stakeholders and public against risks, factoring de-identified data, consumer expectations and context; make available to the AG on request (confidential); one assessment may cover similar operations; not retroactive | § 6-1-1309(3)–(6) | [CS15](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s15) |
| C-46 | Assessment minimum content: summary; data categories incl. sensitive/child; context and expectations; operational elements (sources, processors, recipients, retention); purposes and benefits; risks incl. constitutional, intellectual-privacy, security and discrimination harms | Rule 8.04(A)(1)–(6) | [CR10](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s10) |
| C-47 | Minors' assessment where a service offered to a known or wilfully disregarded minor presents heightened risk: consistent with § 1309, covering purpose, data categories, purposes and foreseeable heightened risk; review on material change; retain for the longer of three years after processing ceases or until the service ends; an equivalent assessment under another law (e.g., a DPIA) satisfies the section; mitigation plan if heightened risk found | § 6-1-1309.5(1)–(5) (no threshold) | [CS16](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s16), [CO14](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s14) |

### C.6 Minors (SB 24-041, § 6-1-1308.5; Rule 7.06)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-48 | Use reasonable care to avoid heightened risk of harm to minors | § 6-1-1308.5(1)(a) — controller actually knows or wilfully disregards minor status (no threshold) | [CO11](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11) |
| C-49 | Absent consent: no processing of a minor's data for targeted advertising, sale or consequential profiling, for undisclosed/incompatible purposes, or longer than necessary; no system design feature that significantly increases, sustains or extends a minor's use | § 6-1-1308.5(2)(a)–(b) | [CO11](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11) |
| C-50 | No precise geolocation collection from a minor unless necessary, time-limited and signalled throughout | § 6-1-1308.5(2)(c) | [CS12](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s12) |
| C-51 | Lift the default prohibitions only with the minor's consent (parental consent for a child under 13; COPPA verifiable parental consent deemed sufficient) | § 6-1-1308.5(3)(a) | [CS13](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s13) |
| C-52 | No consent mechanism that substantially subverts or impairs user autonomy; default safeguards limiting adults' unsolicited direct messages to unconnected minors (email and one-to-one messaging services excepted) | § 6-1-1308.5(3)(b) | [CS13](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s13) |
| C-53 | Verifiable parental consent before collecting a known child's data; reasonably calculated methods (signed form, payment verification, phone, video, ID check); verification data used only for verification | Rule 7.06(A)–(D) | [CR8](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s8) |

### C.7 Biometric identifiers and data (HB 24-1130, § 6-1-1314)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| C-54 | "Collect" includes passive receipt and observing behaviour | § 6-1-1314(1)(a) | [CS18](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s18) |
| C-55 | Adopt a written policy: retention schedule; incident-response protocol with consumer breach notification; deletion guidelines (earliest of purpose satisfied, 24 months after last interaction, or within 45 days of an annual review — extendable 45 days); make it public (employee-only/internal-use exceptions) | § 6-1-1314(2)(a)(I)–(III), (2)(b) | [CO15](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15), [CS19](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s19) |
| C-56 | Processors must have a breach protocol notifying the controller | § 6-1-1314(3) | [CS20](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s20) |
| C-57 | Before collecting or processing a biometric identifier: satisfy § 6-1-1308; inform that a biometric identifier is collected, the specific purpose and retention period, and any processor disclosure and its purpose | § 6-1-1314(4)(a)(I)–(IV) | [CO15](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15) |
| C-58 | Never sell, lease or trade a biometric identifier; disclose only with consent, for a consumer-requested financial transaction, to a processor for the consented purpose, or as required by law | § 6-1-1314(4)(b)(I)–(II)(A)–(D) | [CS20](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s20) |
| C-59 | Obtain consent before collecting biometric data | § 6-1-1314(4)(e) (via § 6-1-1308(7)) | [CO15](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s15) |
| C-60 | No refusal of service for withholding biometric consent unless necessary; no price/quality penalty for exercising rights; purchase of a biometric identifier only with payment, unrelated to a service, and with consent | § 6-1-1314(4)(c)(I)–(III) | [CS21](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s21) |
| C-61 | Store, transmit and protect biometric identifiers to the industry standard of care and per §§ 6-1-1305(4), 1308(5) | § 6-1-1314(4)(d) | [CS21](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s21) |
| C-62 | Biometric access right: on request, disclose categories, source, purpose, third parties and categories disclosed | § 6-1-1314(5)(a) (applies to controllers meeting the 100,000/25,000 thresholds, (5)(b)) | [CS22](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s22) |
| C-63 | Employers may require biometric consent as a condition of employment only for access control, timekeeping, workplace safety/security or public emergency; no consent to retention for location or application-time tracking | § 6-1-1314(6)(a) | [CS23](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s23) |

### C.8 Enforcement and rulemaking status (reference)

| ID | Provision | Source |
|---|---|---|
| C-64 | Exclusive AG/district-attorney enforcement; no private right of action; deceptive trade practice; 60-day notice-and-cure for the minors provisions until 2026-12-31 | [CO12](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12) |
| C-65 | AG maintains a public UOOM list with six months to recognise additions | [COR7](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s7) |
| C-66 | 2025 rulemaking to implement SB 24-041 and SB 25-276 is at proposed-draft stage (filed 2025-07-29; comments closed 2025-09-10); no final minors rules posted on the fetch date | [CF1](../sources/cat-priv-coag-cpa-rulemaking-2025.md#s1), [CF2](../sources/cat-priv-coag-cpa-rulemaking-2025.md#s2) |

---

## 6. Appendix D — California CCPA/CPRA (Cal. Civ. Code § 1798.100 et seq.): Substantive Requirement Catalogue

Scope: every substantive duty of businesses, service providers, contractors and third parties in the
fetched sections, regardless of the "business" threshold. Sources: leginfo.legislature.ca.gov
(`compliance-privacy-ccpa-cpra-cal-civ-code` [CC], `cat-priv-ccpa-cpra-rights` [CA],
`cat-priv-ccpa-cpra-governance` [CG]). CPPA regulations are not catalogued (not fetched).

### D.1 Applicability and definitions (reference)

| ID | Provision | Trigger (reference) | Source |
|---|---|---|---|
| D-01 | "Business" = for-profit entity doing business in California meeting any of: gross revenue over the statutory $25 M (CPI-adjusted), buys/sells/shares PI of 100,000+ consumers or households, or 50 %+ revenue from selling/sharing; plus voluntary opt-in certification | § 1798.140(d)(1), (4) | [CC1](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s1) |
| D-02 | Monetary thresholds adjusted every two years from 2025-01-01 for CPI and posted by the CPPA | § 1798.199.95(d) | [CG9](../sources/cat-priv-ccpa-cpra-governance.md#s9) |
| D-03 | "Consumer" = California resident; "personal information" includes identifiers such as IP address and email, linked to a consumer or household | § 1798.140(i), (v)(1) | [CC2](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s2) |
| D-04 | "Sell" = disclosure to a third party for monetary or other valuable consideration; "share" = disclosure for cross-context behavioral advertising whether or not for consideration | § 1798.140(ad)(1), (ah)(1) | [CC3](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s3) |
| D-05 | "Consent" = freely given, specific, informed, unambiguous indication for a narrowly defined purpose; not broad terms, not hovering/muting/pausing/closing, not dark patterns | § 1798.140(h) | [CC4](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4) |
| D-06 | "Sensitive personal information" includes SSN/driver's licence/passport numbers, account log-in plus password, precise geolocation, and more | § 1798.140(ae)(1) | [CC10](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s10) |
| D-07 | "Deidentified" = cannot reasonably be linked to a consumer, with reasonable measures, a public commitment not to re-identify and downstream contractual obligations | § 1798.140(m) | [CA11](../sources/cat-priv-ccpa-cpra-rights.md#s11) |
| D-08 | "Service provider" = processes on behalf of a business under a written contract prohibiting sale/sharing, use beyond the specified business purposes, use outside the direct relationship, and combining | § 1798.140(ag)(1)(A)–(D) | [CA11](../sources/cat-priv-ccpa-cpra-rights.md#s11) |
| D-09 | "Third party" = anyone other than the business the consumer intentionally interacts with, a service provider or a contractor | § 1798.140(ai) | [CA11](../sources/cat-priv-ccpa-cpra-rights.md#s11) |

### D.2 Notices, purpose limitation and contracts (§§ 1798.100, 1798.130, 1798.135)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| D-10 | At or before collection, inform of categories collected, purposes, and whether sold or shared; no additional categories or incompatible purposes without a new notice; sensitive PI gets its own line | § 1798.100(a)(1)–(2) | [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5), [CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1) |
| D-11 | Inform of retention period per category or the criteria; do not retain longer than reasonably necessary for the disclosed purpose | § 1798.100(a)(3) | [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) |
| D-12 | Collection, use, retention and sharing must be reasonably necessary and proportionate to the disclosed purposes | § 1798.100(c) | [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) |
| D-13 | Contract with every third party, service provider or contractor: limited and specified purposes; same level of privacy protection; rights to ensure and remediate; notification if unable to comply | § 1798.100(d)(1)–(5) | [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5), [CA16](../sources/cat-priv-ccpa-cpra-rights.md#s16) |
| D-14 | Implement reasonable security procedures appropriate to the nature of the information (§ 1798.81.5) | § 1798.100(e) | [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5) |
| D-15 | Provide two or more request methods incl. toll-free number (online-only businesses with a direct relationship: email only) and a website request channel | § 1798.130(a)(1)(A)–(B) | [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6) |
| D-16 | Respond to verifiable requests within 45 days; one 45-day extension with notice; deliver in a readily usable format via account or by mail/electronically; reasonable authentication; no forced new account; default 12-month look-back, extendable by regulation unless impossible or disproportionate | § 1798.130(a)(2)(A)–(B) | [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6), [CA9](../sources/cat-priv-ccpa-cpra-rights.md#s9), [CA17](../sources/cat-priv-ccpa-cpra-rights.md#s17) |
| D-17 | Provide "Do Not Sell or Share My Personal Information" and "Limit the Use of My Sensitive Personal Information" homepage links (or one combined link) where sale, sharing or non-authorised SPI use occurs; an opt-out preference signal covering both may replace the links; a consent page ignoring the signal must allow equal-ease revocation | § 1798.135(a)(1)–(3), (b)(1)–(2)(A) | [CC9](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s9), [CA10](../sources/cat-priv-ccpa-cpra-rights.md#s10) |
| D-18 | Signal-handling regulations must be technology-neutral and forbid degraded functionality, fees or coercion in response to a signal | § 1798.185(a)(19) | [CG3](../sources/cat-priv-ccpa-cpra-governance.md#s3) |
| D-38 | Disclose in the online privacy policy and any California-specific rights description (or website if no policy), updating at least annually: rights and request methods; collected categories, sources, purposes and third-party categories; separate sale/sharing and business-purpose-disclosure lists, including prominent negative disclosures | § 1798.130(a)(5)(A)–(C) | [CA18](../sources/cat-priv-ccpa-cpra-rights.md#s18) |
| D-39 | Contractor written contract: prohibit sale/sharing, use beyond specified business purposes, use outside the direct relationship and combining (subject to exceptions); include the contractor's certification and agreed monitoring measures; notify the business of downstream engagements and bind them in writing to the same requirements | § 1798.140(j)(1)–(2) | [CA19](../sources/cat-priv-ccpa-cpra-rights.md#s19) |

### D.3 Consumer rights (§§ 1798.105–1798.125)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| D-19 | Right to know categories collected, sources, purposes, third-party categories and the specific pieces; disclose on verifiable request (12-month look-back unless regulation extends) | § 1798.110(a)–(c); § 1798.130(a)(2)(B) | [CA4](../sources/cat-priv-ccpa-cpra-rights.md#s4), [CA20](../sources/cat-priv-ccpa-cpra-rights.md#s20), [CA17](../sources/cat-priv-ccpa-cpra-rights.md#s17) |
| D-20 | Right to know what was sold or shared and to whom, and what was disclosed for a business purpose; must state publicly if no sale/sharing | § 1798.115(a)–(c) | [CA5](../sources/cat-priv-ccpa-cpra-rights.md#s5) |
| D-21 | Delete data collected from the consumer on request; notify service providers, contractors and third parties to delete; service providers cooperate and cascade; keep only a confidential suppression record | § 1798.105(a)–(c) | [CC7](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s7), [CA2](../sources/cat-priv-ccpa-cpra-rights.md#s2) |
| D-22 | Deletion exceptions: complete a transaction/warranty/requested service or contract; security and integrity; debugging; free speech; CalECPA; research with consent; internal uses aligned with expectations; legal obligation | § 1798.105(d)(1)–(8) | [CA2](../sources/cat-priv-ccpa-cpra-rights.md#s2) |
| D-23 | Correct inaccurate personal information using commercially reasonable efforts | § 1798.106(a)–(c) | [CA3](../sources/cat-priv-ccpa-cpra-rights.md#s3) |
| D-24 | Opt out of sale or sharing at any time; successors must honour; notice of the right; no sale/sharing after direction unless subsequent consent; third parties may not re-sell or re-share without explicit notice and an opportunity to opt out | § 1798.120(a)(1)–(2), (b), (d); § 1798.115(d) | [CC8](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8), [CA6](../sources/cat-priv-ccpa-cpra-rights.md#s6), [CA5](../sources/cat-priv-ccpa-cpra-rights.md#s5) |
| D-25 | No sale or sharing of data of consumers known to be under 16 without affirmative authorisation (parental under 13); wilful disregard of age = actual knowledge | § 1798.120(c) | [CC8](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8) |
| D-26 | Limit use and disclosure of sensitive personal information to reasonably expected or authorised purposes; notice where used otherwise; binding once directed unless later consent; SPI processed without inferring characteristics is excluded | § 1798.121(a)–(d) | [CA7](../sources/cat-priv-ccpa-cpra-rights.md#s7) |
| D-27 | No retaliation for exercising rights (no denial, price difference, quality difference, or suggestions thereof); price differences allowed only if reasonably related to the value of the data; loyalty programmes permitted; financial incentives require notice, opt-in consent, 12-month re-solicitation wait and must not be unjust, unreasonable, coercive or usurious | § 1798.125(a)–(b) | [CA8](../sources/cat-priv-ccpa-cpra-rights.md#s8) |
| D-28 | Service providers and contractors must assist the business with verifiable requests (provide data, correct) and help comply with § 1798.100(d)–(f); specific pieces provided in a structured, commonly used, machine-readable format on request | § 1798.130(a)(3)(A), (a)(3)(B)(iii) | [CA9](../sources/cat-priv-ccpa-cpra-rights.md#s9) |
| D-29 | Exceptions: comply with law, court orders and subpoenas; law-enforcement deletion hold of 90 days (extendable for good cause) with use limitation; cooperate with law enforcement and government emergency requests | § 1798.145(a)(1)(A)–(D) | [CA12](../sources/cat-priv-ccpa-cpra-rights.md#s12) |
| D-30 | Rights may not be waived by contract (void as against public policy); the consumer may still authorise sale/sharing after opting out | § 1798.192 | [CG5](../sources/cat-priv-ccpa-cpra-governance.md#s5) |
| D-31 | Greatest-protection rule for conflicts with other privacy laws; federal preemption respected | §§ 1798.175, 1798.196 | [CG4](../sources/cat-priv-ccpa-cpra-governance.md#s4), [CG6](../sources/cat-priv-ccpa-cpra-governance.md#s6) |

### D.4 Risk assessments, audits, automated decision-making and enforcement

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| D-32 | Regulations to require annual cybersecurity audits and periodic risk assessments filed with the CPPA for processing presenting significant risk (benefit–risk weighing; restrict or prohibit if risks outweigh) | § 1798.185(a)(14)(A)–(B) | [CG1](../sources/cat-priv-ccpa-cpra-governance.md#s1) |
| D-33 | Regulations governing access and opt-out rights for automated decision-making technology, incl. meaningful information about the logic and likely outcome | § 1798.185(a)(15) | [CG2](../sources/cat-priv-ccpa-cpra-governance.md#s2) |
| D-34 | Private right of action for breaches of nonencrypted, nonredacted personal information (incl. email plus password) caused by violation of the reasonable-security duty: $100–$750 per consumer per incident or actual damages; 30-day notice and cure (post-breach security is not a cure) | § 1798.150(a)(1), (b) | [CA13](../sources/cat-priv-ccpa-cpra-rights.md#s13) |
| D-35 | CPPA administrative fines up to $2,500 per violation, $7,500 for intentional violations or violations involving known minors under 16 (CPI-adjusted) | § 1798.155(a) | [CA14](../sources/cat-priv-ccpa-cpra-rights.md#s14) |
| D-36 | Attorney General civil penalties at the same levels | § 1798.199.90(a) | [CA15](../sources/cat-priv-ccpa-cpra-rights.md#s15) |
| D-37 | CPPA: five-member board with full administrative power; investigates on sworn complaint or own initiative; may allow a cure period | §§ 1798.199.10(a), 1798.199.45(a) | [CG7](../sources/cat-priv-ccpa-cpra-governance.md#s7), [CG8](../sources/cat-priv-ccpa-cpra-governance.md#s8) |
---

## 7. Appendix E — Electronic Communications and Terminal Storage: ePrivacy Directive 2002/58/EC, UK PECR 2003 (rev. 2026) and CAN-SPAM (15 U.S.C. ch. 103; 16 CFR Part 316)

Scope: all terminal-storage (cookie) rules and exceptions in Art. 5(3) ePrivacy and PECR reg. 6 /
Sch. A1, and all electronic-marketing consent, soft-opt-in and sender-identity rules in Art. 13
ePrivacy, PECR regs. 22–23 and CAN-SPAM § 7704 / 16 CFR Part 316. The ePrivacy Directive binds
Member States; its duties reach controllers through national implementing law (not fetched). Sources:
`compliance-privacy-eprivacy-directive-2002-58` [EP], `cat-priv-eprivacy-2002-58-marketing` [EM],
`compliance-privacy-uk-pecr-2003-2426` [PEold], `cat-priv-uk-pecr-2026-schedule-a1` [PE],
`compliance-privacy-can-spam-15usc-7701` [CS1], `cat-priv-can-spam-15usc-7704` [C4],
`compliance-privacy-can-spam-ftc-16cfr316` [F], `cat-priv-can-spam-ftc-16cfr316-supplement` [FS].

### E.1 Terminal storage and access (cookies, localStorage, sessionStorage, device signals)

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| E-01 | EU: storing information in, or gaining access to information already stored in, a user's terminal equipment requires consent after clear and comprehensive information about purposes | ePrivacy Art. 5(3) | [EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1) |
| E-02 | EU exceptions: technical storage or access for the sole purpose of transmitting a communication, or strictly necessary for an information-society service explicitly requested by the user | ePrivacy Art. 5(3) | [EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1); "strictly necessary" interpreted via Recital 25 (verifying identity in online transactions is a legitimate purpose) [EP5](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s5) |
| E-03 | EU rationale: the terminal equipment and its contents are part of the user's private sphere; hidden identifiers and tracing devices are the target | Recital 24 | [EP6](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s6) |
| E-04 | ePrivacy consent has the same meaning as data-protection consent (pre-ticked boxes are not consent) | Recital 17 | [EP7](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s7) |
| E-05 | UK: prohibition on storing or accessing terminal information, including instigating it and collecting or monitoring information automatically emitted by the device (fingerprinting) | PECR reg. 6(1)–(2) (as substituted 5.2.2026) | [PEold1](../sources/compliance-privacy-uk-pecr-2003-2426.md#s1) |
| E-06 | UK "website" includes mobile apps and any other platform providing an information-society service | Sch. A1 para 1(1) | [PEold2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2) |
| E-07 | UK consent exception: clear and comprehensive information plus consent; browser controls or another application may signify consent | Sch. A1 para 2(1), (3) | [PEold2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2) |
| E-08 | UK: information and consent need be obtained only on the *initial use* for the same purpose (also for the statistics and appearance exceptions) | Sch. A1 para 2(2), 5(3), 6(2) | [PE1](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s1) |
| E-09 | UK transmission-only exception | Sch. A1 para 3 | [PE2](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s2) |
| E-10 | UK "strictly necessary" statutory list: protecting information provided; terminal security; fraud prevention/detection; technical faults; automatic authentication; maintaining a record of user selections or inputs | Sch. A1 para 4(1)–(2) | [PEold3](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3) |
| E-11 | UK first-party statistics exception without consent: sole purpose is usage statistics for improvement; no sharing except for improvement assistance; information plus a simple free means to object; may not use device-emitted information | Sch. A1 para 5(1)–(2) | [PEold5](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5) |
| E-12 | UK appearance/functionality preference exception without consent: adapting to the user's preferences or enhancing appearance/functionality; information plus simple free objection | Sch. A1 para 6(1)–(2) | [PEold4](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4) |
| E-13 | UK emergency-geolocation exception | Sch. A1 para 7 | [PE3](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s3) |
| E-14 | UK: public electronic communications service providers notify breaches to the Commission within 72 hours (where feasible), notify subscribers where adverse, reasons if late, keep a breach inventory | PECR reg. 5A(2), (3), (3A), (8) (DUAA s.111) | [PE7](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s7) |

### E.2 Electronic marketing — consent and soft opt-in

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| E-15 | EU: email (and automated calls, fax) for direct marketing only with prior consent | ePrivacy Art. 13(1) (natural and legal "subscribers or users") | [EP2](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2); "prior explicit consent" Recital 40 [EP8](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s8) |
| E-16 | EU soft opt-in: an existing customer's email obtained in the context of a sale may be used for *similar* products or services with a free, easy opt-out at collection and in every message | ePrivacy Art. 13(2); Recital 41 (same company) | [EP3](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s3), [EP9](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s9) |
| E-17 | EU: for other direct marketing (e.g., person-to-person calls) Member States choose opt-in or opt-out, both free of charge | ePrivacy Art. 13(3) | [EM1](../sources/cat-priv-eprivacy-2002-58-marketing.md#s1) |
| E-18 | EU: paragraphs 1 and 3 protect natural-person subscribers; corporate subscribers get "sufficient protection" of legitimate interests; B2B may use opt-out registers | ePrivacy Art. 13(5); Recital 45 | [EM2](../sources/cat-priv-eprivacy-2002-58-marketing.md#s2), [EM5](../sources/cat-priv-eprivacy-2002-58-marketing.md#s5) |
| E-19 | UK: unsolicited email for direct marketing to *individual subscribers* requires prior consent, except the soft opt-in (details from a sale or sale negotiations; similar products; simple free refusal at collection and in each message) or the charity route | PECR reg. 22(1)–(3) | [PEold6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6), [PE6](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s6) |
| E-20 | UK charity soft opt-in (DUAA 2025 s.114): sole purpose furthers charitable purposes; contact details obtained when the recipient expressed interest or offered support; simple free refusal at collection and in each message | PECR reg. 22(3A), (5) | [PE4](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s4) |
| E-21 | US: CAN-SPAM imposes no consent requirement for commercial email — it is an opt-out statute; "affirmative consent" only waives the advertisement label and can be re-given after an opt-out | 15 U.S.C. § 7702(1), § 7704(a)(4)(B), (a)(5)(B) | [CS13](../sources/compliance-privacy-can-spam-15usc-7701.md#s3), [CS15](../sources/compliance-privacy-can-spam-15usc-7701.md#s5), [CS17](../sources/compliance-privacy-can-spam-15usc-7701.md#s7) |

### E.3 Electronic marketing — which messages are regulated

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| E-22 | CAN-SPAM applies to "commercial electronic mail messages" (primary purpose commercial advertisement or promotion); transactional or relationship messages are excluded; a mere reference or link does not make a message commercial | 15 U.S.C. § 7702(2)(A)–(D) | [CS11](../sources/compliance-privacy-can-spam-15usc-7701.md#s1) |
| E-23 | Transactional/relationship categories: confirm an agreed transaction; warranty/recall/safety; terms, status or periodic account notices; employment; deliver goods/services including updates | 15 U.S.C. § 7702(17) | [CS12](../sources/compliance-privacy-can-spam-15usc-7701.md#s2) |
| E-24 | FTC "primary purpose" tests: exclusively commercial → commercial; mixed with transactional content → commercial if the subject is promotional or transactional content is not at the top; mixed with other content → commercial if the subject or body reads as promotional (placement, proportion, emphasis); purely transactional → transactional | 16 CFR § 316.3(a)(1)–(3), (b), (c) | [F1](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s1), [F2](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s2), [FS1](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s1), [FS2](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s2) |

### E.4 Electronic marketing — content, sender identity and opt-out mechanics

| ID | Requirement (neutral) | Trigger (reference) | Source |
|---|---|---|---|
| E-25 | EU: prohibit marketing email that disguises or conceals the sender, contravenes E-commerce Art. 6, lacks a valid address to request cessation, or drives recipients to sites contravening that Article — regardless of consent basis | ePrivacy Art. 13(4); Recital 43 | [EP4](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s4), [EM4](../sources/cat-priv-eprivacy-2002-58-marketing.md#s4) |
| E-26 | EU: any adversely affected person (incl. a service provider) may bring legal proceedings for Art. 13 infringements | ePrivacy Art. 13(6) | [EM3](../sources/cat-priv-eprivacy-2002-58-marketing.md#s3) |
| E-27 | UK: no marketing email with a disguised or concealed sender, without a valid cessation address, that contravenes E-commerce Reg. 7, or that drives to a contravening site | PECR reg. 23(a)–(d) | [PEold7](../sources/compliance-privacy-uk-pecr-2003-2426.md#s7), [PE5](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s5) |
| E-28 | US: no materially false or misleading header information in commercial *or* transactional email (fraudulently obtained sending infrastructure counts; accurate "from" line safe; disguised relay counts; concealment that impairs identification or reply counts) | 15 U.S.C. § 7704(a)(1)(A)–(C), (a)(6) | [C41](../sources/cat-priv-can-spam-15usc-7704.md#s1) |
| E-29 | US: no deceptive subject headings in commercial email (reasonable-recipient standard) | 15 U.S.C. § 7704(a)(2) | [C42](../sources/cat-priv-can-spam-15usc-7704.md#s2) |
| E-30 | US: every commercial email needs a functioning return address or Internet-based opt-out mechanism, clearly displayed, usable as specified, and capable of receiving requests for at least 30 days; a menu must include "no commercial email at all"; temporary technical failure excused if fixed promptly | 15 U.S.C. § 7704(a)(3)(A), (B), (C) | [CS14](../sources/compliance-privacy-can-spam-15usc-7701.md#s4), [C43](../sources/cat-priv-can-spam-15usc-7704.md#s3) |
| E-31 | US: honour an opt-out within 10 business days (sender, agents, and list-builders who select addresses with knowledge); never sell, lease, exchange or release an opted-out address except for compliance; later affirmative consent re-permits | 15 U.S.C. § 7704(a)(4)(A)(i)–(iv), (B) | [CS15](../sources/compliance-privacy-can-spam-15usc-7701.md#s5), [C44](../sources/cat-priv-can-spam-15usc-7704.md#s4) |
| E-32 | US: opt-out may not require a fee, any information beyond the address and preferences, or more than a reply or a visit to a single web page | 16 CFR § 316.5 | [F5](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s5) |
| E-33 | US: every commercial email must carry clear and conspicuous ad identification, notice of the opt-out opportunity, and a valid physical postal address (street, registered PO box or registered CMRA mailbox); affirmative consent waives only the ad label | 15 U.S.C. § 7704(a)(5)(A)–(B); 16 CFR § 316.2(p) | [CS16](../sources/compliance-privacy-can-spam-15usc-7701.md#s6), [CS17](../sources/compliance-privacy-can-spam-15usc-7701.md#s7), [F4](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s4) |
| E-34 | US: the "sender" is the person whose product is promoted; when several are promoted, only one is the sender if solely in the "from" line and compliant | 15 U.S.C. § 7702(16); 16 CFR § 316.2(m) | [CS19](../sources/compliance-privacy-can-spam-15usc-7701.md#s9), [F3](../sources/compliance-privacy-can-spam-ftc-16cfr316.md#s3) |
| E-35 | US aggravated violations: harvested or dictionary-generated addresses with knowledge; automated mass account creation; unauthorised relay | 15 U.S.C. § 7704(b)(1)–(3) | [C45](../sources/cat-priv-can-spam-15usc-7704.md#s5) |
| E-36 | US: FTC may shorten the 10-business-day window by rule (it has not) | 15 U.S.C. § 7704(c)(1) | [C46](../sources/cat-priv-can-spam-15usc-7704.md#s6) |
| E-37 | US: commercial email with sexually oriented material needs the prescribed subject mark and an initially viewable block limited to the warning, ad label, opt-out, postal address and access instructions, unless prior affirmative consent | 15 U.S.C. § 7704(d); 16 CFR § 316.4 | [C47](../sources/cat-priv-can-spam-15usc-7704.md#s7), [FS3](../sources/cat-priv-can-spam-ftc-16cfr316-supplement.md#s3) |
| E-38 | US: CAN-SPAM supersedes state statutes that expressly regulate commercial email except prohibitions on falsity or deception, but not state laws not specific to email (trespass, contract, tort, computer crime) | 15 U.S.C. § 7707(b) | [CS18](../sources/compliance-privacy-can-spam-15usc-7701.md#s8) |

---

## Contradictions

The catalogue surfaces genuine tensions between instruments. None is "resolved" by choosing a
winner here — the catalogue keeps every duty on the books — but each is resolved *for citation
purposes* by recording what each instrument actually says, so a later applicability decision cannot
conflate them. Searches that found no contradiction are recorded too.

1. **Opt-in versus opt-out architectures for marketing email.** EU ePrivacy Art. 13(1) requires
   prior consent ([EP2](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s2)), with
   "prior explicit consent" as the intended standard (Recital 40
   [EP8](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s8)); UK PECR reg. 22(2) mirrors
   it for individual subscribers ([PEold6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6));
   CAN-SPAM imposes no consent requirement at all and is an opt-out statute
   ([CS13](../sources/compliance-privacy-can-spam-15usc-7701.md#s3)). Colorado and California sit in
   between: neither regulates marketing email as such, but Colorado bans processing for "targeted
   advertising" and sale without an opt-out ([CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5))
   and both treat bundled terms acceptance and dark patterns as void consent
   ([CO4](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s4), [CC4](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4)).
   *Resolution for citation:* the EU/UK soft opt-ins ([EP3](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s3),
   [PEold6](../sources/compliance-privacy-uk-pecr-2003-2426.md#s6), [PE4](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s4))
   are catalogued as consent rules with conditions, never as "opt-out"; CAN-SPAM is catalogued as
   opt-out with content duties. A single mail stream serving both regions must satisfy the stricter
   consent rule for EU/UK recipients — a conclusion about recipients, not about which law "wins".

2. **Response clocks for rights requests.** EU GDPR: one month from receipt, extendable by two
   months with notice ([G10](../sources/compliance-privacy-gdpr-eu-2016-679.md#s10)); requesting
   identity information does not stop the clock (Art. 12(6) read with 12(3)
   [GP9](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s9)). UK GDPR (post-DUAA): the clock
   runs from the *latest* of receipt, identity information or fee, may be paused for access
   clarifications, and the controller may delay dealing with the request until identity is confirmed
   ([DUAA1](../sources/compliance-privacy-uk-duaa-2025-s76.md#s1), [DUAA3](../sources/compliance-privacy-uk-duaa-2025-s76.md#s3),
   [UK6](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s6)). Colorado and California: 45 days with a
   45-day extension ([CO8](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s8),
   [CC6](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s6)); Colorado adds an appeal clock of
   45 (+60) days ([CS9](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s9)). CAN-SPAM: 10 business
   days to honour an opt-out ([CS15](../sources/compliance-privacy-can-spam-15usc-7701.md#s5)).
   *Resolution:* the matrix lists each clock separately; the shortest applicable clock governs a shared
   queue, and the EU clock must run unpaused even when the UK clock is stopped.

3. **EU ePrivacy versus UK PECR cookie exceptions.** EU Art. 5(3) has only two exceptions —
   transmission-only and strictly necessary for an explicitly requested service
   ([EP1](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s1)) — and the "strictly
   necessary" concept is not defined in the Directive (Recital 25 is pre-2009 and describes a
   superseded information-and-refuse model [EP5](../sources/compliance-privacy-eprivacy-directive-2002-58.md#s5)).
   The UK, from 5 February 2026, legislated a non-exhaustive "strictly necessary" list
   ([PEold3](../sources/compliance-privacy-uk-pecr-2003-2426.md#s3)) **and** two consent-free lanes that
   have no EU statutory counterpart: first-party improvement statistics on information-plus-objection
   ([PEold5](../sources/compliance-privacy-uk-pecr-2003-2426.md#s5)) and appearance/functionality
   preferences on information-plus-objection ([PEold4](../sources/compliance-privacy-uk-pecr-2003-2426.md#s4));
   the UK also lets browser settings signify consent and requires consent only on initial use
   ([PEold2](../sources/compliance-privacy-uk-pecr-2003-2426.md#s2), [PE1](../sources/cat-priv-uk-pecr-2026-schedule-a1.md#s1)).
   *Resolution:* Appendix E lists the EU and UK exceptions as different rows (E-02 vs E-08–E-13); a
   storage purpose consent-free in the UK is still consent-required in the EU unless it fits Art. 5(3)
   itself.

4. **Minors' age boundaries.** GDPR sets 16 for consent-based information-society services offered
   directly to children, with a Member-State option down to 13 ([G22](../sources/compliance-privacy-gdpr-eu-2016-679.md#s22));
   the UK is at 13 ([UK4](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s4)). Colorado: "minor" is
   under 18 with a duty of care keyed to actual knowledge or wilful disregard
   ([CO6](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s6), [CO11](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s11)),
   "child" is under 13 for parental consent ([CR8](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s8)),
   and minors' assessments apply from services offered to known minors
   ([CS16](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s16)). California: under-16 opt-in for
   sale/sharing with parental authorisation under 13 ([CC8](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s8))
   and no general minors' duty. NIST PF 1.1 has no age thresholds but frames minors as contextual risk
   factors (ID.RA-P1 "demographic information ... privacy interests"). *Resolution:* four different
   ages (13, 16, 18 and "under 16 with a 13 split") are catalogued side by side; no single "age gate"
   satisfies all four, and the catalogue does not pick one.

5. **Biometrics: capability test versus use test, and the media exclusion.** Colorado defines a
   "biometric identifier" by a *capability* test — data that "can be processed for the purpose of
   uniquely identifying an individual" ([CO7](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s7))
   — but "biometric data" by a *use or intended use* test with an exclusion for photographs, audio and
   video unless used for identification ([CO17](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s17)).
   The no-threshold biometric trigger in § 6-1-1304(1)(a)(II) is keyed to "biometric identifiers or
   biometric data" ([CO1](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s1)), so a media
   platform's face map derived from an uploaded image may be a "biometric identifier" even where the
   image itself is excluded from "biometric data". GDPR uses only the use test ("biometric data for
   the purpose of uniquely identifying") [GP6](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s6).
   The AG's 2023 Rule 2.02 repeats the pre-amendment exclusion and must not be used to narrow the
   current statute ([COR2](../sources/compliance-privacy-colorado-cpa-rules-4ccr904-3.md#s2)).
   *Resolution:* both Colorado definitions are catalogued verbatim (C-07, C-08) and the study records
   that the statutory capability test governs "identifier" status; it does not assert that any
   particular image processing is or is not a biometric identifier.

6. **NIST PF privacy-engineering framing versus legal compliance framing.** NIST states that the Core
   "is not a checklist of actions to perform" and that an organisation "may not need to achieve every
   outcome or activity" ([CSWP 40](../sources/cat-priv-nist-cswp-40-pf11.md#s5)), and the Framework "does
   not have the force and effect of law" ([NIST disclaimer](../sources/cat-priv-nist-pf-11-landing.md#s3)).
   The statutes use mandatory language ("shall", "unlawful") with penalties
   ([G19](../sources/compliance-privacy-gdpr-eu-2016-679.md#s19), [UK18](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s18),
   [CA14](../sources/cat-priv-ccpa-cpra-rights.md#s14), [CO12](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s12)).
   The PF's "disassociated processing" outcomes (CT.DP-P) and "individual participation" language
   also have no direct statutory text — the statutes regulate *purposes*, *consent* and *rights*, not
   disassociability as such. *Resolution:* Section 2 maps PF outcomes to statutes as *convergent
   engineering outcomes*, never as legal mandates, and Appendix A reproduces all 103 active outcomes
   regardless of whether any statute asks for them.

7. **Automated decision-making: prohibition versus permission.** EU GDPR Art. 22 prohibits solely
   automated significant decisions unless an exception applies ([GR8](../sources/cat-priv-gdpr-eu-2016-679-rights-duties.md#s8)).
   The UK repealed Art. 22 and now *permits* such decisions unless they rely on special-category data
   or recognised legitimate interests, requiring safeguards in every case
   ([UK11](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s11)–[UK13](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s13)).
   Colorado gives an opt-out only for profiling "in furtherance of decisions that produce legal or
   similarly significant effects" ([CS5](../sources/cat-priv-colorado-cpa-crs-2026-duties.md#s5)) with a
   transparency rule for eight sectors ([CR11](../sources/cat-priv-colorado-cpa-rules-4ccr904-3-duties.md#s11));
   California delegates to regulations ([CG2](../sources/cat-priv-ccpa-cpra-governance.md#s2), not
   fetched). *Resolution:* catalogued as three different regimes (B-44 to B-47, C-11, C-30, D-33); a
   feature lawful by default in the UK remains prohibited by default in the EU.

8. **Purpose limitation: compatibility tests and deemed compatibility.** EU Art. 5(1)(b) prohibits
   incompatible further processing ([GP1](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s1));
   Art. 6(4) requires the five-factor compatibility assessment where the further processing is not based
   on consent or the specified kind of Union/Member State law ([GP3](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s3)).
   Art. 6(1) separately requires at least one lawful basis ([GP2](../sources/cat-priv-gdpr-eu-2016-679-principles.md#s2));
   Art. 6(4) does not say that compatibility alone supplies one. The UK repealed Art. 6(4) and replaced it
   with Art. 8A, which carries forward the factors, adds deemed-compatible cases (including Annex 2), and
   restricts compatible reuse where collection was consent-based ([UK20](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s20),
   [UK21](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s21)). UK Art. 5(3) expressly says that
   "processing is not lawful by virtue only of being processing in a manner that is compatible"
   ([UK1](../sources/cat-priv-uk-gdpr-2026-duaa-deltas.md#s1)). Colorado requires consent for secondary use
   not "reasonably necessary to or compatible with" the specified purpose
   ([CO10](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s10)); California requires a new notice and
   "reasonably necessary and proportionate" processing ([CA1](../sources/cat-priv-ccpa-cpra-rights.md#s1),
   [CC5](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s5)). *Resolution:* compatibility is a
   purpose-limitation determination, not a freestanding lawful-basis rule in either GDPR text; the UK's
   substantive divergence is the replacement Art. 8A/Annex 2 architecture and its express Art. 5(3) caveat,
   not a claim that the EU dispenses with Art. 6(1).

9. **Searches that found no contradiction.** (a) Colorado and California consent definitions are
   materially identical ([CO4](../sources/compliance-privacy-colorado-cpa-crs-2026.md#s4),
   [CC4](../sources/compliance-privacy-ccpa-cpra-cal-civ-code.md#s4)) — no tension. (b) CAN-SPAM's
   preemption ([CS18](../sources/compliance-privacy-can-spam-15usc-7701.md#s8)) and California's
   federal-preemption clause ([CG6](../sources/cat-priv-ccpa-cpra-governance.md#s6)) point the same
   way. (c) The EU GDPR and UK GDPR remain substantively equivalent (aside from UK institutional and
   domestic-law adaptations) for Arts. 16, 18–20, 25(1)–(2), 28,
   30, 32–35 and 37–39; no divergence was found there on the fetch date, which is why Appendix B marks
   only the rows above as "UK Δ".
