---
kind: source
fetched: 2026-12-26T13:53:00Z
version: "16 CFR Part 312 — eCFR current-through 2026-12-22 (the title's most recent issue date), retrieved via the official eCFR API on 2026-12-26; source note: 78 FR 4008, Jan. 17, 2013, as amended at 90 FR 16977, Apr. 22, 2025, unless otherwise noted"
source_url: https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312
status: active
---

# 16 CFR Part 312 — Children's Online Privacy Protection Rule (COPPA Rule)

Retrieval note: The eCFR HTML page returned an automated-access interstitial to a direct fetch;
the regulation text was instead retrieved on 2026-12-26 UTC from the official eCFR versioner API
(`/api/versioner/v1/full/2026-12-22/title-16.xml?part=312`, HTTP 200). The retrieved text
already incorporates the 2025 amendments (source note "as amended at 90 FR 16977, Apr. 22,
2025"). Quoted verbatim.

<span id="s1"></span>
> Child means an individual under the age of 13.
> Collects or collection means the gathering of any personal information from a child by any means, including but not limited to:
> (1) Requesting, prompting, or encouraging a child to submit personal information online;
> (2) Enabling a child to make personal information publicly available in identifiable form. An operator shall not be considered to have collected personal information under this paragraph if it takes reasonable measures to delete all or virtually all personal information from a child's postings before they are made public and also to delete such information from its records; or
> (3) Passive tracking of a child online.

Scope: Fixes the age threshold (under 13) and that "collection" includes enabling a child to post
identifiable information publicly (e.g. a public chat message or profile) and passive tracking.
Does not itself say when an operator *has* a child user; that is in the scope section [s5](#s5).

<span id="s2"></span>
> Personal information means individually identifiable information about an individual collected online, including:
> (1) A first and last name;
> (2) A home or other physical address including street name and name of a city or town;
> (3) Online contact information as defined in this section;
> (4) A screen or user name where it functions in the same manner as online contact information, as defined in this section;
> (5) A telephone number;
> (6) A government-issued identifier, such as a Social Security, State identification card, birth certificate, or passport number;
> (7) A persistent identifier that can be used to recognize a user over time and across different websites or online services. Such persistent identifier includes, but is not limited to, a customer number held in a cookie, an Internet Protocol (IP) address, a processor or device serial number, or unique device identifier;
> (8) A photograph, video, or audio file where such file contains a child's image or voice;
> (9) Geolocation information sufficient to identify street name and name of a city or town;
> (10) A biometric identifier that can be used for the automated or semi-automated recognition of an individual, such as fingerprints; handprints; retina patterns; iris patterns; genetic data, including a DNA sequence; voiceprints; gait patterns; facial templates; or faceprints; or
> (11) Information concerning the child or the parents of that child that the operator collects online from the child and combines with an identifier described in this definition.

Scope: Establishes that a username, an IP address, a cookie-held identifier, and any uploaded
photo/video/audio containing a child's image or voice are all "personal information" under
COPPA. For a media platform this means an account holder's uploads and chat handles are in
scope if the account holder is a child. Does not address when an identifier is "collected" for
internal operations; see [s3](#s3).

<span id="s3"></span>
> Support for the internal operations of the website or online service means:
> (1) Those activities necessary to:
> (i) Maintain or analyze the functioning of the website or online service;
> (ii) Perform network communications;
> (iii) Authenticate users of, or personalize the content on, the website or online service;
> (iv) Serve contextual advertising on the website or online service or cap the frequency of advertising;
> (v) Protect the security or integrity of the user, website, or online service;
> (vi) Ensure legal or regulatory compliance; or
> (vii) Fulfill a request of a child as permitted by § 312.5(c)(3) and (4).
> (2) Provided, however, that, except as specifically permitted by paragraphs (1)(i) through (vii) of this definition, the information collected for the activities listed in paragraphs (1)(i) through (vii) of this definition cannot be used or disclosed to contact a specific individual, including through behavioral advertising, to amass a profile on a specific individual, or for any other purpose.

Scope: Establishes the "internal operations" carve-out: session cookies, IP addresses and
similar identifiers collected only to run, secure or authenticate the service are not treated as
collected personal information for COPPA purposes, provided they are not used to profile or
behaviourally target the user. The proviso in (2) is what makes a zero-behavioural-tracking
architecture relevant. It does not exempt account registration, which is collection under
[s1](#s1)(1).

<span id="s4"></span>
> Website or online service directed to children means a commercial website or online service, or portion thereof, that is targeted to children.
> (1) In determining whether a website or online service, or a portion thereof, is directed to children, the Commission will consider its subject matter, visual content, use of animated characters or child-oriented activities and incentives, music or other audio content, age of models, presence of child celebrities or celebrities who appeal to children, language or other characteristics of the website or online service, as well as whether advertising promoting or appearing on the website or online service is directed to children. The Commission will also consider competent and reliable empirical evidence regarding audience composition and evidence regarding the intended audience, including marketing or promotional materials or plans, representations to consumers or to third parties, reviews by users or third parties, and the age of users on similar websites or services.
> (2) A website or online service shall be deemed directed to children when it has actual knowledge that it is collecting personal information directly from users of another website or online service directed to children.
> (3) A mixed audience website or online service shall not be deemed directed to children with regard to any visitor not identified as under 13.
> (4) A website or online service shall not be deemed directed to children solely because it refers or links to a commercial website or online service directed to children by using information location tools, including a directory, index, reference, pointer, or hypertext link.

Scope: Gives the FTC's ten-factor "directed to children" test (in which music and other audio
content is an explicit factor), the "actual knowledge via another child-directed service" rule,
the "mixed audience" rule that visitors not identified as under 13 are not treated as children,
and the linking safe rule. Does not decide any particular service; that is a fact question.

<span id="s5"></span>
> It shall be unlawful for any operator of a website or online service directed to children, or any operator that has actual knowledge that it is collecting or maintaining personal information from a child, to collect personal information from a child in a manner that violates the regulations prescribed under this part. Generally, under this part, an operator must:
> (a) Provide notice on the website or online service of what information it collects from children, how it uses such information, and its disclosure practices for such information (§ 312.4(b));
> (b) Obtain verifiable parental consent prior to any collection, use, and/or disclosure of personal information from children (§ 312.5);
> (c) Provide a reasonable means for a parent to review the personal information collected from a child and to refuse to permit its further use or maintenance (§ 312.6);
> (d) Not condition a child's participation in a game, the offering of a prize, or another activity on the child disclosing more personal information than is reasonably necessary to participate in such activity (§ 312.7); and
> (e) Establish and maintain reasonable procedures to protect the confidentiality, security, and integrity of personal information collected from children (§ 312.8).

Scope: Establishes the two alternative triggers — a service "directed to children", *or* actual
knowledge of collecting from a child — and the five headline obligations. Does not define
"actual knowledge"; the FTC FAQ card does.

<span id="s6"></span>
> (a) General requirements. (1) An operator is required to obtain verifiable parental consent before any collection, use, or disclosure of personal information from children, including consent to any material change in the collection, use, or disclosure practices to which the parent has previously consented.
> (2) An operator must give the parent the option to consent to the collection and use of the child's personal information without consenting to disclosure of his or her personal information to third parties, unless such disclosure is integral to the website or online service. An operator required to give the parent this option must obtain separate verifiable parental consent to such disclosure.

Scope: Establishes the 2025 "separate consent" requirement — disclosure to third parties (which
includes targeted advertising under the Rule's definitions) needs its own parental consent unless
integral to the service. Does not define "integral".

<span id="s7"></span>
> (c) Exceptions to prior parental consent. Verifiable parental consent is required prior to any collection, use, or disclosure of personal information from a child except as set forth in this paragraph:
> (1) Where the sole purpose of collecting the name or online contact information of the parent or child is to provide notice and obtain parental consent under § 312.4(c)(1). If the operator has not obtained parental consent after a reasonable time from the date of the information collection, the operator must delete such information from its records;
> (2) Where the purpose of collecting a parent's online contact information is to provide voluntary notice to, and subsequently update the parent about, the child's participation in a website or online service that does not otherwise collect, use, or disclose children's personal information. In such cases, the parent's online contact information may not be used or disclosed for any other purpose. In such cases, the operator must make reasonable efforts, taking into consideration available technology, to ensure that the parent receives notice as described in § 312.4(c)(2);
> (3) Where the sole purpose of collecting online contact information from a child is to respond directly on a one-time basis to a specific request from the child, and where such information is not used to re-contact the child or for any other purpose, is not disclosed, and is deleted by the operator from its records promptly after responding to the child's request;

Scope: Establishes the narrow consent exceptions relevant to a site that only wants to answer a
child's one-off question or notify a parent; each carries deletion or use limits. These
exceptions do not cover operating a fan account, uploading media, or public chat for a child.

<span id="s8"></span>
> (b) At a minimum, the operator must establish, implement, and maintain a written information security program that contains safeguards that are appropriate to the sensitivity of the personal information collected from children and the operator's size, complexity, and nature and scope of activities. To satisfy this requirement, the operator must:
> (1) Designate one or more employees to coordinate the operator's information security program;
> (2) Identify and, at least annually, perform additional assessments to identify internal and external risks to the confidentiality, security, and integrity of personal information collected from children and the sufficiency of any safeguards in place to control such risks;
> (3) Design, implement, and maintain safeguards to control risks identified through the risk assessments required under paragraph (b)(2) of this section. Each safeguard must be based on the volume and sensitivity of the children's personal information that is at risk, and the likelihood that the risk could result in the unauthorized disclosure, misuse, alteration, destruction or other compromise of such information;
> (4) Regularly test and monitor the effectiveness of the safeguards in place to control risks identified through the risk assessments required under paragraph (b)(2) of this section; and
> (5) At least annually, evaluate and modify the information security program to address identified risks, results of required testing and monitoring, new or more efficient technological or operational methods to control for identified risks, or any other circumstances that an operator knows or has reason to know may have a material impact on its information security program or any safeguards in place to protect personal information collected from children.
> (c) Before allowing other operators, service providers, or third parties to collect or maintain personal information from children on the operator's behalf, or before releasing children's personal information to such entities, the operator must take reasonable steps to determine that such entities are capable of maintaining the confidentiality, security, and integrity of the information and must obtain written assurances that such entities will employ reasonable measures to maintain the confidentiality, security, and integrity of the information.

Scope: Establishes the 2025 written-information-security-program requirement (a scaled-down
GLBA-style program) and the vendor written-assurance requirement. Applies only once the operator
is *in* COPPA scope (via [s5](#s5)).

<span id="s9"></span>
> An operator of a website or online service shall retain personal information collected online from a child for only as long as is reasonably necessary to fulfill the specific purpose(s) for which the information was collected. When such information is no longer reasonably necessary for the purposes for which it was collected, the operator must delete the information using reasonable measures to protect against unauthorized access to, or use of, the information in connection with its deletion. Personal information collected online from a child may not be retained indefinitely. At a minimum, the operator must establish, implement, and maintain a written data retention policy that sets forth the purposes for which children's personal information is collected, the business need for retaining such information, and a timeframe for deletion of such information. The operator must provide its written data retention policy addressing personal information collected from children in the notice on the website or online service provided in accordance with § 312.4(d).

Scope: Establishes the 2025 data-retention requirement (§ 312.10): no indefinite retention, a
written retention policy with deletion timeframes, and publication of that policy in the online
notice. Applies only to operators in COPPA scope.
