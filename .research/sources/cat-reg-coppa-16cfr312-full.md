---
kind: source
fetched: 2026-12-27T21:20:19Z
version: "16 CFR Part 312 — eCFR current-through 2026-12-22 (the title's most recent issue date), retrieved via the official eCFR versioner API on 2026-12-27; source note: 78 FR 4008, Jan. 17, 2013, as amended at 90 FR 16977, Apr. 22, 2025, unless otherwise noted"
source_url: https://www.ecfr.gov/api/versioner/v1/full/2026-12-22/title-16.xml?part=312
status: active
provenance: source-direct
---

# 16 CFR Part 312 — Children's Online Privacy Protection Rule (COPPA Rule): complete requirement text

Retrieval note: The human-facing page (`https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312`)
serves an automated-access interstitial to a non-browser client; the regulation text was retrieved
on 2026-12-27 UTC from the official eCFR versioner API at the `source_url` above (HTTP 200), which
is the same current text the HTML page renders. The retrieved text incorporates the 2025 amendments (source note "as
amended at 90 FR 16977, Apr. 22, 2025"). Quoted verbatim. This card completes the earlier
`compliance-regimes-cfr-16-312-coppa-rule.md` card, which already carries verbatim spans for the
"collects", "personal information", "support for the internal operations" and "website or online
service directed to children" definitions and for §§ 312.3, 312.5(a), 312.5(c)(1)–(3), 312.8(b)–(c)
and 312.10; those spans are cited from that card rather than duplicated here.

## § 312.1 — Scope

<span id="s1"></span>
> § 312.1 Scope of regulations in this part.
> This part implements the Children's Online Privacy Protection Act of 1998 (15 U.S.C. 6501, et seq. ), which prohibits unfair or deceptive acts or practices in connection with the collection, use, and/or disclosure of personal information from and about children on the internet.

Scope: Establishes that the Rule is an unfair-or-deceptive-practices regulation implementing COPPA.
It does not itself state any operative obligation; those are in §§ 312.3–312.12.

## § 312.2 — Definitions not carried on the earlier card

<span id="s2"></span>
> Delete means to remove personal information such that it is not maintained in retrievable form and cannot be retrieved in the normal course of business.

Scope: Defines "delete" functionally — not retrievable in the normal course of business. It does
not prescribe crypto-shredding, backup expiry or any particular technique.

<span id="s3"></span>
> Disclose or disclosure means, with respect to personal information:
> (1) The release of personal information collected by an operator from a child in identifiable form for any purpose, except where an operator provides such information to a person who provides support for the internal operations of the website or online service; and
> (2) Making personal information collected by an operator from a child publicly available in identifiable form by any means, including but not limited to a public posting through the internet, or through a personal home page or screen posted on a website or online service; a pen pal service; an electronic mail service; a message board; or a chat room.

Scope: Establishes that "disclosure" includes both release to third parties *and* making a
child's information publicly available — a public profile, chat room or message board is a
disclosure. It is the definition that controls the "separate consent for disclosure" rule and the
"does not disclose" condition on the email-plus and text-plus consent methods.

<span id="s4"></span>
> Mixed audience website or online service means a website or online service that is directed to children under the criteria set forth in paragraph (1) of the definition of website or online service directed to children, but that does not target children as its primary audience, and does not collect personal information from any visitor, other than for the limited purposes set forth in § 312.5(c), prior to collecting age information or using another means that is reasonably calculated, in light of available technology, to determine whether the visitor is a child. Any collection of age information, or other means of determining whether a visitor is a child, must be done in a neutral manner that does not default to a set age or encourage visitors to falsify age information.

Scope: The 2025-added definition of "mixed audience": a child-directed-but-not-primary service
that collects nothing from any visitor before an age screen, and screens neutrally (no default
age, no encouragement to falsify). It defines the category; the consequences are in the
"directed to children" definition paragraph (3) on the earlier card and in § 312.5.

<span id="s5"></span>
> Obtaining verifiable consent means making any reasonable effort (taking into consideration available technology) to ensure that before personal information is collected from a child, a parent of the child:
> (1) Receives notice of the operator's personal information collection, use, and disclosure practices; and
> (2) Authorizes any collection, use, and/or disclosure of the personal information.

Scope: Defines verifiable consent as a two-part effort — the parent receives notice *and*
authorises — before collection. It does not name methods; § 312.5(b) does.

<span id="s6"></span>
> Online contact information means an email address or any other substantially similar identifier that permits direct contact with a person online, including but not limited to, an instant messaging user identifier, a voice over Internet Protocol (VOIP) identifier, a video chat user identifier, or a mobile telephone number provided the operator uses it only to send text messages to a parent in connection with obtaining parental consent.

Scope: The 2025-amended definition adding a mobile telephone number — but only where the operator
uses it solely to text a parent in connection with consent. A phone number collected for any
other purpose is personal information under the earlier card's definition, not "online contact
information" for the consent exceptions.

<span id="s7"></span>
> Operator means any person who operates a website located on the internet or an online service and who collects or maintains personal information from or about the users of or visitors to such website or online service, or on whose behalf such information is collected or maintained, or offers products or services for sale through that website or online service, where such website or online service is operated for commercial purposes involving commerce among the several States or with one or more foreign nations; in any territory of the United States or in the District of Columbia, or between any such territory and another such territory or any State or foreign nation; or between the District of Columbia and any State, territory, or foreign nation. This definition does not include any nonprofit entity that would otherwise be exempt from coverage under Section 5 of the Federal Trade Commission Act (15 U.S.C. 45). Personal information is collected or maintained on behalf of an operator when:
> (1) It is collected or maintained by an agent or service provider of the operator; or
> (2) The operator benefits by allowing another person to collect personal information directly from users of such website or online service.

Scope: Defines "operator" by commercial purpose and excludes a nonprofit entity that would be
exempt from FTC Act § 5 — the textual boundary for a nonprofit operator, whose application
depends on whether it is "operated for commercial purposes" and whether it is otherwise § 5-exempt
(a legal question the catalogue does not resolve). It also establishes that collection by an
ad network or service provider on the operator's behalf counts.

<span id="s8"></span>
> Release of personal information means the sharing, selling, renting, or transfer of personal information to any third party.

Scope: Defines "release" broadly for the third-party-disclosure rules. Does not distinguish
sale from free transfer.

<span id="s9"></span>
> Third party means any person who is not:
> (1) An operator with respect to the collection or maintenance of personal information on the website or online service; or
> (2) A person who provides support for the internal operations of the website or online service and who does not use or disclose information protected under this part for any other purpose.

Scope: Defines "third party" by exclusion: the operator itself and an internal-operations
service provider that does not reuse the data are not third parties. A vendor that uses
children's data for its own purposes is a third party, which triggers the separate-consent rule.

## § 312.4 — Notice

<span id="s10"></span>
> (a) General principles of notice. It shall be the obligation of the operator to provide notice and obtain verifiable parental consent prior to collecting, using, or disclosing personal information from children. Such notice must be clearly and understandably written, complete, and must contain no unrelated, confusing, or contradictory materials.

Scope: Establishes the timing (before collection) and the drafting standard for all COPPA
notices. It does not prescribe a format or reading level.

<span id="s11"></span>
> (b) Direct notice to the parent. An operator must make reasonable efforts, taking into account available technology, to ensure that a parent of a child receives direct notice of the operator's practices with regard to the collection, use, or disclosure of personal information from children, including notice of any material change in the collection, use, or disclosure practices to which the parent has previously consented.

Scope: Establishes the direct-notice duty (to the parent, not just on the site) and that any
material change in practices requires fresh direct notice. It does not fix the channel; the
§ 312.5(c)(1) exception permits collecting a parent's email address for this purpose.

<span id="s12"></span>
> (c) Content of the direct notice to the parent —(1) Content of the direct notice to the parent for purposes of obtaining consent. The direct notice to obtain the parent's affirmative consent to the collection, use, or disclosure of a child's personal information (including under § 312.5(c)(1)) shall set forth:
> (i) If applicable, that the operator has collected the parent's or child's online contact information from the child, and, if such is the case, the name of the child or the parent, in order to obtain the parent's consent;
> (ii) That the parent's consent is required for the collection, use, or disclosure of personal information, and that the operator will not collect, use, or disclose any personal information from the child if the parent does not provide such consent;
> (iii) The items of personal information the operator intends to collect from the child, how the operator intends to use such information, and the potential opportunities for the disclosure of personal information, should the parent provide consent;
> (iv) Where the operator discloses personal information to one or more third parties, the identities or specific categories of such third parties (including the public if making it publicly available) and the purposes for such disclosure, should the parent provide consent, and that the parent can consent to the collection and use of the child's personal information without consenting to the disclosure of such personal information to third parties except to the extent such disclosure is integral to the website or online service;
> (v) A hyperlink to the operator's online notice of its information practices required under paragraph (d) of this section;
> (vi) The means by which the parent can provide verifiable consent to the collection, use, and disclosure of the information; and
> (vii) If the operator has collected the name or online contact information of the parent or child to provide notice and obtain parental consent, that if the parent does not provide consent within a reasonable time from the date the direct notice was sent, the operator will delete the parent's or child's online contact information and the parent's or child's name from its records.

Scope: The seven mandatory contents of a consent-seeking direct notice, including (iv) the
statement that the parent may consent to collection/use *without* third-party disclosure. It
does not prescribe wording, length or delivery channel.

<span id="s13"></span>
> (2) Content of the direct notice to the parent of a child's online activities not involving the collection, use or disclosure of personal information. Where an operator chooses to notify a parent of a child's participation in a website or online service, and where such site or service does not collect any personal information other than the parent's online contact information, the voluntary direct notice to the parent of a child's online activities not involving the collection, use or disclosure of personal information (required under § 312.5(c)(2)) shall set forth:
> (i) That the operator has collected the parent's online contact information from the child in order to provide notice to, and subsequently update the parent about, a child's participation in a website or online service that does not otherwise collect, use, or disclose children's personal information;
> (ii) That the parent's online contact information will not be used or disclosed for any other purpose;
> (iii) That the parent may refuse to permit the child's participation in the website or online service and may require the deletion of the parent's online contact information, and how the parent can do so; and
> (iv) A hyperlink to the operator's online notice of its information practices required under paragraph (d) of this section.

Scope: The four contents of a "voluntary notice" under the § 312.5(c)(2) exception. Relevant
only to a service that collects nothing from the child except a parent's contact address.

<span id="s14"></span>
> (3) Content of the direct notice to the parent of operator's intent to communicate with the child multiple times. The direct notice to the parent of the operator's intent to communicate with the child multiple times (required under § 312.5(c)(4)) shall set forth:
> (i) That the operator has collected the child's online contact information from the child in order to provide multiple online communications to the child;
> (ii) That the operator has collected the parent's online contact information from the child in order to notify the parent that the child has registered to receive multiple online communications from the operator;
> (iii) That the online contact information collected from the child will not be used for any other purpose, disclosed, or combined with any other information collected from the child;
> (iv) That the parent may refuse to permit further contact with the child and require the deletion of the parent's and child's online contact information, and how the parent can do so;
> (v) That if the parent fails to respond to this direct notice, the operator may use the online contact information collected from the child for the purpose stated in the direct notice; and
> (vi) A hyperlink to the operator's online notice of its information practices required under paragraph (d) of this section.

Scope: The six contents of the notice for repeated operator-to-child communications under
§ 312.5(c)(4) — a notice-and-opt-out (not opt-in) regime with a parental non-response default.

<span id="s15"></span>
> (4) Content of the direct notice to the parent in order to protect a child's safety. The direct notice to the parent in order to protect a child's safety (required under § 312.5(c)(5)) shall set forth:
> (i) That the operator has collected the name and the online contact information of the child and the parent in order to protect the safety of a child;
> (ii) That the information will not be used or disclosed for any purpose unrelated to the child's safety;
> (iii) That the parent may refuse to permit the use, and require the deletion, of the information collected, and how the parent can do so;
> (iv) That if the parent fails to respond to this direct notice, the operator may use the information for the purpose stated in the direct notice; and
> (v) A hyperlink to the operator's online notice of its information practices required under paragraph (d) of this section.

Scope: The five contents of the safety notice under § 312.5(c)(5). Relevant to a trust-and-safety
flow that collects a child's name and contact details to protect them.

<span id="s16"></span>
> (d) Notice on the website or online service. In addition to the direct notice to the parent, an operator must post a prominent and clearly labeled link to an online notice of its information practices with regard to children on the home or landing page or screen of its website or online service, and, at each area of the website or online service where personal information is collected from children. The link must be in close proximity to the requests for information in each such area. An operator of a general audience website or online service that has a separate children's area must post a link to a notice of its information practices with regard to children on the home or landing page or screen of the children's area. To be complete, the online notice of the website or online service's information practices must state the following:
> (1) The name, address, telephone number, and email address of all operators collecting or maintaining personal information from children through the website or online service. Provided that: The operators of a website or online service may list the name, address, phone number, and email address of one operator who will respond to all inquiries from parents concerning the operators' privacy policies and use of children's information, as long as the names of all the operators collecting or maintaining personal information from children through the website or online service are also listed in the notice;

Scope: Establishes the online-notice placement rule (home/landing page *and* at every point
where children's information is collected, link in close proximity) and the first mandatory
content: operator identity and contact details. It does not prescribe link wording.

<span id="s17"></span>
> (2) A description of what information the operator collects from children, including whether the website or online service enables a child to make personal information publicly available; how the operator uses such information; the operator's disclosure practices for such information, including the identities and specific categories of any third parties to which the operator discloses personal information and the purposes for such disclosures; and the operator's data retention policy as required under § 312.10;
> (3) If applicable, the specific internal operations for which the operator has collected a persistent identifier pursuant to § 312.5(c)(7); and the means the operator uses to ensure that such identifier is not used or disclosed to contact a specific individual, including through behavioral advertising, to amass a profile on a specific individual, or for any other purpose (except as specifically permitted to provide support for the internal operations of the website or online service);
> (4) Where the operator collects audio files containing a child's voice pursuant to § 312.5(c)(9), a description of how the operator uses such audio files and that the operator deletes such audio files immediately after responding to the request for which they were collected; and
> (5) If applicable, that the parent can review or have deleted the child's personal information, and refuse to permit further collection or use of the child's information, and state the procedures for doing so.

Scope: The remaining four mandatory contents of the online notice, including the 2025-added
requirement to publish the § 312.10 data-retention policy, the internal-operations disclosure for
persistent identifiers, the voice-file disclosure, and the parental-rights procedures.

## § 312.5 — Parental consent: methods and remaining exceptions

<span id="s18"></span>
> (b) Methods for verifiable parental consent. (1) An operator must make reasonable efforts to obtain verifiable parental consent, taking into consideration available technology. Any method to obtain verifiable parental consent must be reasonably calculated, in light of available technology, to ensure that the person providing consent is the child's parent.

Scope: The general standard any consent method must meet. It does not mandate a technology;
paragraph (2) lists the enumerated methods and (b)(3)/§ 312.12 allow new ones.

<span id="s19"></span>
> (2) Existing methods to obtain verifiable parental consent that satisfy the requirements of this paragraph include:
> (i) Providing a consent form to be signed by the parent and returned to the operator by postal mail, facsimile, or electronic scan;
> (ii) Requiring a parent, in connection with a transaction, to use a credit card, debit card, or other online payment system that provides notification of each discrete transaction to the primary account holder;
> (iii) Having a parent call a toll-free telephone number staffed by trained personnel;
> (iv) Having a parent connect to trained personnel via video-conference;
> (v) Verifying a parent's identity by checking a form of government-issued identification against databases of such information, where the parent's identification is deleted by the operator from its records promptly after such verification is complete;
> (vi) Verifying a parent's identity using knowledge-based authentication provided:
> (A) the verification process uses dynamic, multiple-choice questions, where there are a reasonable number of questions with an adequate number of possible answers such that the probability of correctly guessing the answers is low; and
> (B) the questions are of sufficient difficulty that a child age 12 or younger in the parent's household could not reasonably ascertain the answers;
> (vii) Having a parent submit a government-issued photographic identification that is verified to be authentic and is compared against an image of the parent's face taken with a phone camera or webcam using facial recognition technology and confirmed by personnel trained to confirm that the photos match; provided that the parent's identification and images are promptly deleted by the operator from its records after the match is confirmed; or

Scope: Seven of the enumerated verifiable-consent methods — signed form, payment-card
transaction with account-holder notification, staffed toll-free call, video conference,
government-ID database check (with deletion), knowledge-based authentication (with difficulty
and guess-resistance conditions), and facial-recognition ID matching (with deletion). Method (ii)
is the one an operator with a paid transaction flow already satisfies. Each carries its own
deletion condition where identity documents are handled.

<span id="s20"></span>
> (viii) Provided that, an operator that does not “disclose” (as defined by § 312.2) children's personal information, may use an email coupled with additional steps to provide assurances that the person providing the consent is the parent. Such additional steps include: Sending a confirmatory email to the parent following receipt of consent, or obtaining a postal address or telephone number from the parent and confirming the parent's consent by letter or telephone call. An operator that uses this method must provide notice that the parent can revoke any consent given in response to the earlier email.
> (ix) Provided that, an operator that does not “disclose” (as defined by § 312.2) children's personal information, may use a text message coupled with additional steps to provide assurances that the person providing the consent is the parent. Such additional steps include: Sending a confirmatory text message to the parent following receipt of consent, or obtaining a postal address or telephone number from the parent and confirming the parent's consent by letter or telephone call. An operator that uses this method must provide notice that the parent can revoke any consent given in response to the earlier text message.

Scope: The "email plus" and (2025-added) "text plus" methods — the lowest-friction options — are
available only to an operator that does not *disclose* children's personal information (public
profiles, chat and third-party disclosure all count as disclosure under [s3](#s3)), and require a
revocation notice. They do not require a second factor beyond the confirmatory message or the
follow-up letter/call.

<span id="s21"></span>
> (3) Safe harbor approval of parental consent methods. A safe harbor program approved by the Commission under § 312.11 may approve its member operators' use of a parental consent method not currently enumerated in paragraph (b)(2) of this section where the safe harbor program determines that such parental consent method meets the requirements of paragraph (b)(1) of this section.

Scope: Establishes that an FTC-approved safe harbor program may approve a non-enumerated consent
method for its members. It does not let a non-member self-approve a method; § 312.12(a) is the
route for that.

<span id="s22"></span>
> (4) Where the purpose of collecting a child's and a parent's online contact information is to respond directly more than once to the child's specific request, and where such information is not used for any other purpose, disclosed, or combined with any other information collected from the child. In such cases, the operator must make reasonable efforts, taking into consideration available technology, to ensure that the parent receives notice as described in § 312.4(c)(3). An operator will not be deemed to have made reasonable efforts to ensure that a parent receives notice where the notice to the parent was unable to be delivered;
> (5) Where the purpose of collecting a child's and a parent's name and online contact information, is to protect the safety of a child, and where such information is not used or disclosed for any purpose unrelated to the child's safety. In such cases, the operator must make reasonable efforts, taking into consideration available technology, to provide a parent with notice as described in § 312.4(c)(4);

Scope: The repeated-response exception (with a hard rule that an undeliverable parental notice
is not reasonable effort) and the child-safety exception. Neither covers public posting,
account registration or media uploads.

<span id="s23"></span>
> (6) Where the purpose of collecting a child's name and online contact information is to:
> (i) Protect the security or integrity of the website or online service;
> (ii) Take precautions against liability;
> (iii) Respond to judicial process; or
> (iv) To the extent permitted under other provisions of law, to provide information to law enforcement agencies or for an investigation on a matter related to public safety; and where such information is not used for any other purpose;

Scope: The security/legal-process exception — permits collecting a child's name and contact
information without prior consent for security, liability, judicial or public-safety purposes,
with a no-other-use limit.

<span id="s24"></span>
> (7) Where an operator collects a persistent identifier and no other personal information and such identifier is used for the sole purpose of providing support for the internal operations of the website or online service. In such case, the operator shall provide notice under § 312.4(d)(3);
> (8) Where an operator covered under paragraph (2) of the definition of website or online service directed to children in § 312.2 collects a persistent identifier and no other personal information from a user who affirmatively interacts with the operator and whose previous registration with that operator indicates that such user is not a child. In such case, there also shall be no obligation to provide notice under § 312.4; or
> (9) Where an operator collects an audio file containing a child's voice, and no other personal information, for use in responding to a child's specific request and where the operator does not use such information for any other purpose, does not disclose it, and deletes it immediately after responding to the child's request. In such case, there also shall be no obligation to provide a direct notice, but notice shall be required under § 312.4(d).

Scope: Three narrow no-prior-consent exceptions: a persistent identifier used solely for
internal operations (with the online-notice disclosure), a returning registered user known not to
be a child, and a voice file used to answer a child's request and deleted immediately. None
authorises storing an uploaded audio file.

## § 312.6 — Parental review, refusal and deletion

<span id="s25"></span>
> (a) Upon request of a parent whose child has provided personal information to a website or online service, the operator of that website or online service is required to provide to that parent the following:
> (1) A description of the specific types or categories of personal information collected from children by the operator, such as name, address, telephone number, email address, hobbies, and extracurricular activities;
> (2) The opportunity at any time to refuse to permit the operator's further use or future online collection of personal information from that child, and to direct the operator to delete the child's personal information; and
> (3) Notwithstanding any other provision of law, a means of reviewing any personal information collected from the child. The means employed by the operator to carry out this provision must:
> (i) Ensure that the requestor is a parent of that child, taking into account available technology; and
> (ii) Not be unduly burdensome to the parent.

Scope: Establishes the three parental rights — a description of categories held, the right at any
time to refuse further use/collection and to direct deletion, and a means to review the
information — with the conditions that the review mechanism verify the requester is the parent
and not be unduly burdensome. It does not prescribe a verification method or response time.

<span id="s26"></span>
> (b) Neither an operator nor the operator's agent shall be held liable under any Federal or State law for any disclosure made in good faith and following reasonable procedures in responding to a request for disclosure of personal information under this section.
> (c) Subject to the limitations set forth in § 312.7, an operator may terminate any service provided to a child whose parent has refused, under paragraph (a)(2) of this section, to permit the operator's further use or collection of personal information from his or her child or has directed the operator to delete the child's personal information.

Scope: Gives operators a good-faith shield for disclosures to a verified parent and permits
terminating the child's service when the parent refuses further use — subject to § 312.7's
no-conditioning rule. It does not permit withholding parental access pending account closure.

## § 312.7 — No conditioning on excess data

<span id="s27"></span>
> § 312.7 Prohibition against conditioning a child's participation on collection of personal information.
> An operator is prohibited from conditioning a child's participation in a game, the offering of a prize, or another activity on the child's disclosing more personal information than is reasonably necessary to participate in such activity.

Scope: Establishes the data-minimisation rule for child participation: no more personal
information than reasonably necessary. It does not define "reasonably necessary" for any
particular activity such as uploading or commenting.

## § 312.8 — Security (the general duty)

<span id="s28"></span>
> (a) The operator must establish and maintain reasonable procedures to protect the confidentiality, security, and integrity of personal information collected from children.

Scope: The general security duty; the 2025 amendments added the written-program minimum in
(b) and the third-party assurance in (c), both quoted on the earlier card. It is a reasonableness
standard with no prescribed control set.

## § 312.9 — Enforcement

<span id="s29"></span>
> § 312.9 Enforcement.
> Subject to sections 6503 and 6505 of the Children's Online Privacy Protection Act of 1998, a violation of a regulation prescribed under section 6502(a) of this Act shall be treated as a violation of a rule defining an unfair or deceptive act or practice prescribed under section 18(a)(1)(B) of the Federal Trade Commission Act (15 U.S.C. 57a(a)(1)(B)).

Scope: Establishes that a Rule violation is an FTC Act unfair-or-deceptive-practice violation
(the enforcement hook). It does not itself set penalties.

## § 312.11 — Safe harbor programs (criteria and effect)

<span id="s30"></span>
> (b) Criteria for approval of self-regulatory program guidelines. Proposed safe harbor programs must demonstrate that they meet the following performance standards:
> (1) Program requirements that ensure operators subject to the self-regulatory program guidelines (“subject operators”) provide substantially the same or greater protections for children as those contained in §§ 312.2 through 312.8, and 312.10.
> (2) An effective, mandatory mechanism for the independent assessment of subject operators' compliance with the self-regulatory program guidelines. At a minimum, this mechanism must include a comprehensive review by the safe harbor program, to be conducted not less than annually, of each subject operator's information privacy and security policies, practices, and representations. The assessment mechanism required under this paragraph can be provided by an independent enforcement program, such as a seal program.
> (3) Disciplinary actions for subject operators' non-compliance with self-regulatory program guidelines. This performance standard may be satisfied by:
> (i) Mandatory, public reporting of any action taken against subject operators by the industry group issuing the self-regulatory guidelines;
> (ii) Consumer redress;
> (iii) Voluntary payments to the United States Treasury in connection with an industry-directed program for violators of the self-regulatory guidelines;
> (iv) Referral to the Commission of operators who engage in a pattern or practice of violating the self-regulatory guidelines; or
> (v) Any other equally effective action.

Scope: The three approval criteria for a safe harbor program — equivalent-or-greater protections
(now expressly including § 312.10 retention), at-least-annual independent assessment, and
disciplinary consequences. These bind programs, not individual operators.

<span id="s31"></span>
> (h) Operators' participation in a safe harbor program. An operator will be deemed to be in compliance with the requirements of §§ 312.2 through 312.8, and 312.10 if that operator complies with Commission-approved safe harbor program guidelines. In considering whether to initiate an investigation or bring an enforcement action against a subject operator for violations of this part, the Commission will take into account the history of the subject operator's participation in the safe harbor program, whether the subject operator has taken action to remedy such non-compliance, and whether the operator's non-compliance resulted in any one of the disciplinary actions set forth in paragraph (b)(3) of this section.

Scope: Establishes the effect of safe-harbor membership for an operator: deemed compliance with
the Rule's substantive sections, and enforcement-history treatment. It is an optional route; it
does not change the obligations of non-members.

## § 312.12 — Voluntary Commission approval processes

<span id="s32"></span>
> (a) Parental consent methods. An interested party may file a written request for Commission approval of parental consent methods not currently enumerated in § 312.5(b). To be considered for approval, a party must provide a detailed description of the proposed parental consent methods, together with an analysis of how the methods meet § 312.5(b)(1). The request shall be filed with the Commission's Office of the Secretary. The Commission will publish in the Federal Register a document seeking public comment on the request. The Commission shall issue a written determination within 120 days of the filing of the request.

Scope: Establishes the route for an interested party to seek Commission approval of a new
consent method. It does not identify how any currently enumerated method was adopted or list
which methods are currently pending.

## Additional non-operator procedures (quoted for scope completeness)

<span id="s33"></span>
> (c) Request for Commission approval of self-regulatory program guidelines. A proposed safe harbor program's request for approval shall be accompanied by the following:
> (1) A detailed explanation of the applicant's business model, and the technological capabilities and mechanisms that will be used for initial and continuing assessment of subject operators' fitness for membership in the safe harbor program;
> (2) A copy of the full text of the guidelines for which approval is sought and any accompanying commentary;
> (3) A comparison of each provision of §§ 312.2 through 312.8, and 312.10 with the corresponding provisions of the guidelines; and
> (4) A statement explaining:
> (i) How the self-regulatory program guidelines, including the applicable assessment mechanisms, meet the requirements of this part; and
> (ii) How the assessment mechanisms and compliance consequences required under paragraphs (b)(2) and (b)(3) of this section provide effective enforcement of the requirements of this part.
> (d) Reporting and recordkeeping requirements. Approved safe harbor programs shall:
> (1) By October 22, 2025, and annually thereafter, submit a report to the Commission that identifies each subject operator and all approved websites or online services, as well as any subject operators that have left the safe harbor program. The report must also contain, at a minimum:
> (i) a narrative description of the safe harbor program's business model, including whether it provides additional services such as training to subject operators;
> (ii) copies of each consumer complaint related to each subject operator's violation of a safe harbor program's guidelines;
> (iii) an aggregated summary of the results of the independent assessments conducted under paragraph (b)(2) of this section;
> (iv) a description of each disciplinary action taken against any subject operator under paragraph (b)(3) of this section, as well as a description of the process for determining whether a subject operator is subject to discipline; and
> (v) a description of any approvals of member operators' use of a parental consent mechanism, pursuant to § 312.5(b)(3);
> (2) Promptly respond to Commission requests for additional information;
> (3) Maintain for a period not less than three years, and upon request make available to the Commission for inspection and copying:
> (i) Consumer complaints alleging violations of the guidelines by subject operators;
> (ii) Records of disciplinary actions taken against subject operators; and
> (iii) Results of the independent assessments of subject operators' compliance required under paragraph (b)(2) of this section; and
> (4) No later than July 21, 2025, publicly post on each of the approved safe harbor program's websites and online services a list of all current subject operators and, for each such operator, list each certified website or online service. Approved safe harbor programs shall update this list every six months thereafter to reflect any changes to the approved safe harbor programs' subject operators or their applicable websites and online services.
> (e) Post-approval modifications to self-regulatory program guidelines. Approved safe harbor programs must submit proposed changes to their guidelines for review and approval by the Commission in the manner required for initial approval of guidelines under paragraph (c)(2) of this section. The statement required under paragraph (c)(4) of this section must describe how the proposed changes affect existing provisions of the guidelines.
> (f) Review of self-regulatory program guidelines. No later than April 22, 2028, and every three years thereafter, approved safe harbor programs shall submit to the Commission a report detailing the safe harbor program's technological capabilities and mechanisms for assessing subject operators' fitness for membership in the safe harbor program.
> (g) Revocation of approval of self-regulatory program guidelines. The Commission reserves the right to revoke any approval granted under this section if at any time it determines that the approved self-regulatory program guidelines or their implementation do not meet the requirements of this part. Safe harbor programs shall, by October 22, 2025, submit proposed modifications to their guidelines.

Scope: § 312.11(c)–(g) binds safe-harbor applicants, approved programs and the Commission:
application contents, annual reporting, information requests, three-year records, public
membership lists, proposed modifications, triennial program review, and revocation. These are
program-administration procedures, not additional duties for an ordinary operator.

<span id="s34"></span>
> (b) Support for the internal operations of the website or online service. An interested party may file a written request for Commission approval of additional activities to be included within the definition of support for the internal operations of the website or online service. To be considered for approval, a party must provide a detailed justification why such activities should be deemed support for the internal operations of the website or online service, and an analysis of their potential effects on children's online privacy. The request shall be filed with the Commission's Office of the Secretary. The Commission will publish in the Federal Register a document seeking public comment on the request. The Commission shall issue a written determination within 120 days of the filing of the request.

Scope: § 312.12(b) is a voluntary approval route for additional internal-operations activities,
with justification, privacy analysis, public comment and a 120-day Commission determination. It
is not itself an operator control or an expansion of the existing definition.
