---
kind: source
fetched: 2026-12-26T13:49:03Z
published: 2016-05-04
source_url: https://publications.europa.eu/resource/celex/32016R0679
status: active
---

# EU GDPR — Regulation (EU) 2016/679 (Official Journal L 119, 4 May 2016)

Regulation (EU) 2016/679 of the European Parliament and of the Council of 27 April 2016, as
published in the Official Journal of the European Union. The raw text is the Publications Office
CELLAR render of CELEX 32016R0679 (`application/xhtml+xml`, HTTP 200, fetched 2026-12-26 UTC),
which is the same OJ typeset text that `eur-lex.europa.eu/eli/reg/2016/679/oj` serves; EUR-Lex's
public HTML endpoint itself sat behind an AWS WAF JS challenge on the fetch date, so the CELLAR
resource was used. Raw copy kept at
`.research/reference/input/compliance-privacy/raw/gdpr-2016-679-cellar.xhtml`. Article sub-points
that the OJ sets on separate lines are joined with single spaces below; wording is verbatim and
elisions are marked `[...]`.

<span id="s1"></span>
> 1. This Regulation applies to the processing of personal data in the context of the activities of an establishment of a controller or a processor in the Union, regardless of whether the processing takes place in the Union or not.

Scope: Article 3(1), the "establishment" criterion. Establishes that GDPR applies through any EU establishment of the controller; it does not by itself say whether a US-only operator with no EU office, staff or agent is "established" (that is judged under Recital 22 and Member-State case law, not quoted here).

<span id="s2"></span>
> 2. This Regulation applies to the processing of personal data of data subjects who are in the Union by a controller or processor not established in the Union, where the processing activities are related to: (a) the offering of goods or services, irrespective of whether a payment of the data subject is required, to such data subjects in the Union; or (b) the monitoring of their behaviour as far as their behaviour takes place within the Union.

Scope: Article 3(2), the two territorial triggers for non-EU controllers ("offering" and "monitoring"). Establishes that nationality is irrelevant — only location "in the Union" matters — and that payment is not required for "offering". Does not define "offering" or "monitoring"; those are elaborated in Recitals 23–24 (s3, s4).

<span id="s3"></span>
> In order to determine whether such a controller or processor is offering goods or services to data subjects who are in the Union, it should be ascertained whether it is apparent that the controller or processor envisages offering services to data subjects in one or more Member States in the Union. Whereas the mere accessibility of the controller's, processor's or an intermediary's website in the Union, of an email address or of other contact details, or the use of a language generally used in the third country where the controller is established, is insufficient to ascertain such intention, factors such as the use of a language or a currency generally used in one or more Member States with the possibility of ordering goods and services in that other language, or the mentioning of customers or users who are in the Union, may make it apparent that the controller envisages offering goods or services to data subjects in the Union.

Scope: Recital 23. Establishes the "mere accessibility is insufficient" rule and the "envisages offering" test with its indicative factors (language/currency, EU shipping or ordering, mentioning EU customers). A recital is interpretive, not operative text; it guides how Art. 3(2)(a) is read.

<span id="s4"></span>
> The processing of personal data of data subjects who are in the Union by a controller or processor not established in the Union should also be subject to this Regulation when it is related to the monitoring of the behaviour of such data subjects in so far as their behaviour takes place within the Union. In order to determine whether a processing activity can be considered to monitor the behaviour of data subjects, it should be ascertained whether natural persons are tracked on the internet including potential subsequent use of personal data processing techniques which consist of profiling a natural person, particularly in order to take decisions concerning her or him or for analysing or predicting her or his personal preferences, behaviours and attitudes.

Scope: Recital 24. Establishes that "monitoring" means tracking on the internet, including subsequent profiling. Does not settle whether session-only, first-party, security-motivated logging counts as "monitoring"; that is a judgment call addressed in the EDPB guidelines card.

<span id="s5"></span>
> ‘personal data’ means any information relating to an identified or identifiable natural person (‘data subject’); an identifiable natural person is one who can be identified, directly or indirectly, in particular by reference to an identifier such as a name, an identification number, location data, an online identifier or to one or more factors specific to the physical, physiological, genetic, mental, economic, cultural or social identity of that natural person;

Scope: Article 4(1). Establishes that email addresses, account identifiers, OAuth subject IDs, IP addresses in logs and Stripe customer IDs are personal data when they relate to an identifiable person. It does not address legal-person-only data (Recital 14 excludes that).

<span id="s6"></span>
> ‘consent’ of the data subject means any freely given, specific, informed and unambiguous indication of the data subject's wishes by which he or she, by a statement or by a clear affirmative action, signifies agreement to the processing of personal data relating to him or her;

Scope: Article 4(11). Establishes the four-part consent standard. Recital 32 (s23) expressly excludes silence, pre-ticked boxes and inactivity.

<span id="s7"></span>
> (c) adequate, relevant and limited to what is necessary in relation to the purposes for which they are processed (‘data minimisation’); [...] (e) kept in a form which permits identification of data subjects for no longer than is necessary for the purposes for which the personal data are processed; personal data may be stored for longer periods insofar as the personal data will be processed solely for archiving purposes in the public interest, scientific or historical research purposes or statistical purposes in accordance with Article 89(1) subject to implementation of the appropriate technical and organisational measures required by this Regulation in order to safeguard the rights and freedoms of the data subject (‘storage limitation’);

Scope: Article 5(1)(c) and (e). Establishes the data-minimisation and storage-limitation principles that drive a retention schedule. Gives no fixed periods; "no longer than is necessary" is purpose-relative.

<span id="s8"></span>
> 1. Processing shall be lawful only if and to the extent that at least one of the following applies: (a) the data subject has given consent to the processing of his or her personal data for one or more specific purposes; (b) processing is necessary for the performance of a contract to which the data subject is party or in order to take steps at the request of the data subject prior to entering into a contract; [...] (f) processing is necessary for the purposes of the legitimate interests pursued by the controller or by a third party, except where such interests are overridden by the interests or fundamental rights and freedoms of the data subject which require protection of personal data, in particular where the data subject is a child.

Scope: Article 6(1)(a), (b) and (f). Establishes the three lawful bases most relevant to S/NC (consent, contract, legitimate interests); points (c)–(e) are elided. It does not say which basis fits which S/NC activity; that mapping is a synthesis judgment.

<span id="s9"></span>
> 1. Where processing is based on consent, the controller shall be able to demonstrate that the data subject has consented to processing of his or her personal data. [...] 3. The data subject shall have the right to withdraw his or her consent at any time. The withdrawal of consent shall not affect the lawfulness of processing based on consent before its withdrawal. Prior to giving consent, the data subject shall be informed thereof. It shall be as easy to withdraw as to give consent.

Scope: Article 7(1) and 7(3). Establishes the demonstrability requirement (why a timestamped consent log is needed) and the equal-ease withdrawal rule (relevant to one-click unsubscribe vs. a multi-step sign-up). Paragraphs 2 and 4 are elided.

<span id="s10"></span>
> 3. The controller shall provide information on action taken on a request under Articles 15 to 22 to the data subject without undue delay and in any event within one month of receipt of the request. That period may be extended by two further months where necessary, taking into account the complexity and number of the requests. The controller shall inform the data subject of any such extension within one month of receipt of the request, together with the reasons for the delay. Where the data subject makes the request by electronic form means, the information shall be provided by electronic means where possible, unless otherwise requested by the data subject.

Scope: Article 12(3). Establishes the one-month DSAR response clock, the two-month extension, and the duty to tell the data subject about an extension within the first month. "One month" is not defined here as 30 days; it is calendar-month arithmetic.

<span id="s11"></span>
> 1. Where personal data relating to a data subject are collected from the data subject, the controller shall, at the time when personal data are obtained, provide the data subject with all of the following information: (a) the identity and the contact details of the controller and, where applicable, of the controller's representative; [...] (c) the purposes of the processing for which the personal data are intended as well as the legal basis for the processing; [...] (e) the recipients or categories of recipients of the personal data, if any; (f) where applicable, the fact that the controller intends to transfer personal data to a third country or international organisation and the existence or absence of an adequacy decision by the Commission, or in the case of transfers referred to in Article 46 or 47, or the second subparagraph of Article 49(1), reference to the appropriate or suitable safeguards and the means by which to obtain a copy of them or where they have been made available. 2. In addition to the information referred to in paragraph 1, the controller shall, at the time when personal data are obtained, provide the data subject with the following further information necessary to ensure fair and transparent processing: (a) the period for which the personal data will be stored, or if that is not possible, the criteria used to determine that period;

Scope: Article 13(1)(a), (c), (e), (f) and 13(2)(a). Establishes the minimum privacy-notice content: controller identity, representative (if any), purposes plus legal basis, recipients, third-country transfer facts, and retention period or criteria. Points (b), (d) and 13(2)(b)–(f) are elided.

<span id="s12"></span>
> 1. The data subject shall have the right to obtain from the controller confirmation as to whether or not personal data concerning him or her are being processed, and, where that is the case, access to the personal data and the following information: [...] 3. The controller shall provide a copy of the personal data undergoing processing. For any further copies requested by the data subject, the controller may charge a reasonable fee based on administrative costs. Where the data subject makes the request by electronic means, and unless otherwise requested by the data subject, the information shall be provided in a commonly used electronic form.

Scope: Article 15(1) and 15(3). Establishes the right of access and the duty to provide a copy in a commonly used electronic form when requested electronically. Points (a)–(h) of 15(1) are elided.

<span id="s13"></span>
> 1. The data subject shall have the right to obtain from the controller the erasure of personal data concerning him or her without undue delay and the controller shall have the obligation to erase personal data without undue delay where one of the following grounds applies: (a) the personal data are no longer necessary in relation to the purposes for which they were collected or otherwise processed; (b) the data subject withdraws consent on which the processing is based according to point (a) of Article 6(1), or point (a) of Article 9(2), and where there is no other legal ground for the processing; [...] 3. Paragraphs 1 and 2 shall not apply to the extent that processing is necessary: [...] (b) for compliance with a legal obligation which requires processing by Union or Member State law to which the controller is subject or for the performance of a task carried out in the public interest or in the exercise of official authority vested in the controller;

Scope: Article 17(1)(a)–(b) and 17(3)(b). Establishes the erasure right on purpose-exhaustion and consent-withdrawal grounds, and the paragraph 3 exception for processing required by Union or Member State law or a public-interest/official-authority task. Paragraph 2 concerns notification to other controllers of public data, not retention exceptions. This quotation does not establish that every financial-record retention duty, or a non-EU legal duty, qualifies for the exception.

<span id="s14"></span>
> 1. The data subject shall have the right to receive the personal data concerning him or her, which he or she has provided to a controller, in a structured, commonly used and machine-readable format and have the right to transmit those data to another controller without hindrance from the controller to which the personal data have been provided, where: (a) the processing is based on consent pursuant to point (a) of Article 6(1) or point (a) of Article 9(2) or on a contract pursuant to point (b) of Article 6(1); and (b) the processing is carried out by automated means.

Scope: Article 20(1). Establishes the portability right and its two preconditions (consent/contract basis and automated processing). Covers only data the subject "provided", not inferred data.

<span id="s15"></span>
> 1. Where Article 3(2) applies, the controller or the processor shall designate in writing a representative in the Union. 2. The obligation laid down in paragraph 1 of this Article shall not apply to: (a) processing which is occasional, does not include, on a large scale, processing of special categories of data as referred to in Article 9(1) or processing of personal data relating to criminal convictions and offences referred to in Article 10, and is unlikely to result in a risk to the rights and freedoms of natural persons, taking into account the nature, context, scope and purposes of the processing; or (b) a public authority or body. 3. The representative shall be established in one of the Member States where the data subjects, whose personal data are processed in relation to the offering of goods or services to them, or whose behaviour is monitored, are.

Scope: Article 27(1)–(3). Establishes that the EU-representative duty is triggered only when Art. 3(2) applies, and that "occasional" low-risk processing is exempt. "Occasional" is undefined here; the EDPB guidelines card elaborates.

<span id="s16"></span>
> 1. Each controller and, where applicable, the controller's representative, shall maintain a record of processing activities under its responsibility. That record shall contain all of the following information: (a) the name and contact details of the controller and, where applicable, the joint controller, the controller's representative and the data protection officer; (b) the purposes of the processing; (c) a description of the categories of data subjects and of the categories of personal data; (d) the categories of recipients to whom the personal data have been or will be disclosed including recipients in third countries or international organisations; [...] (f) where possible, the envisaged time limits for erasure of the different categories of data; [...] 5. The obligations referred to in paragraphs 1 and 2 shall not apply to an enterprise or an organisation employing fewer than 250 persons unless the processing it carries out is likely to result in a risk to the rights and freedoms of data subjects, the processing is not occasional, or the processing includes special categories of data as referred to in Article 9(1) or personal data relating to criminal convictions and offences referred to in Article 10.

Scope: Article 30(1) and 30(5). Establishes the processing-record (RoPA) content and the under-250-person exemption, which is lost as soon as processing "is not occasional". An operating platform with accounts is not occasional processing, so the exemption does not rescue a small controller in practice.

<span id="s17"></span>
> Any transfer of personal data which are undergoing processing or are intended for processing after transfer to a third country or to an international organisation shall take place only if, subject to the other provisions of this Regulation, the conditions laid down in this Chapter are complied with by the controller and processor, including for onward transfers of personal data from the third country or an international organisation to another third country or to another international organisation. [...] 1. A transfer of personal data to a third country or an international organisation may take place where the Commission has decided that the third country, a territory or one or more specified sectors within that third country, or the international organisation in question ensures an adequate level of protection. Such a transfer shall not require any specific authorisation.

Scope: Article 44 and Article 45(1). Establishes that a transfer of personal data to a third country must satisfy Chapter V and quotes the adequacy route. It does not resolve whether direct collection by a US controller from a person in the EU is itself a "transfer", and it does not establish the current adequacy status of the United States.

<span id="s18"></span>
> 1. In the absence of an adequacy decision pursuant to Article 45(3), or of appropriate safeguards pursuant to Article 46, including binding corporate rules, a transfer or a set of transfers of personal data to a third country or an international organisation shall take place only on one of the following conditions: (a) the data subject has explicitly consented to the proposed transfer, after having been informed of the possible risks of such transfers for the data subject due to the absence of an adequacy decision and appropriate safeguards; (b) the transfer is necessary for the performance of a contract between the data subject and the controller or the implementation of pre-contractual measures taken at the data subject's request;

Scope: Article 49(1)(a)–(b). Establishes the explicit-informed-consent and contract-necessity derogations in the absence of adequacy or Article 46 safeguards. The quoted chapeau does not contain an "occasional" limitation; that wording comes from Recital 111 (s25), which separately describes transfers that are occasional and necessary in relation to a contract or legal claim.

<span id="s19"></span>
> 4. Infringements of the following provisions shall, in accordance with paragraph 2, be subject to administrative fines up to 10 000 000 EUR, or in the case of an undertaking, up to 2 % of the total worldwide annual turnover of the preceding financial year, whichever is higher: (a) the obligations of the controller and the processor pursuant to Articles 8, 11, 25 to 39 and 42 and 43; [...] 5. Infringements of the following provisions shall, in accordance with paragraph 2, be subject to administrative fines up to 20 000 000 EUR, or in the case of an undertaking, up to 4 % of the total worldwide annual turnover of the preceding financial year, whichever is higher: (a) the basic principles for processing, including conditions for consent, pursuant to Articles 5, 6, 7 and 9; (b) the data subjects' rights pursuant to Articles 12 to 22;

Scope: Article 83(4)–(5). Establishes the two fine tiers: 2 % / €10 M for organisational duties (Arts. 25–39, so RoPA and security), 4 % / €20 M for principles, consent and data-subject rights (Arts. 5–7, 9, 12–22). Fines are "up to" maxima; paragraph 2 requires proportionality.

<span id="s20"></span>
> 1. Without prejudice to any other administrative or judicial remedy, every data subject shall have the right to lodge a complaint with a supervisory authority, in particular in the Member State of his or her habitual residence, place of work or place of the alleged infringement if the data subject considers that the processing of personal data relating to him or her infringes this Regulation.

Scope: Article 77(1). Establishes that an EU-based complainant can go to their home supervisory authority, which is the enforcement path that reaches a non-EU controller with no EU establishment.

<span id="s21"></span>
> Natural persons may be associated with online identifiers provided by their devices, applications, tools and protocols, such as internet protocol addresses, cookie identifiers or other identifiers such as radio frequency identification tags. This may leave traces which, in particular when combined with unique identifiers and other information received by the servers, may be used to create profiles of the natural persons and identify them.

Scope: Recital 30. Establishes that IP addresses and cookie identifiers count as online identifiers and hence as potential personal data; relevant to server logs and session cookies.

<span id="s22"></span>
> 1. Where point (a) of Article 6(1) applies, in relation to the offer of information society services directly to a child, the processing of the personal data of a child shall be lawful where the child is at least 16 years old. Where the child is below the age of 16 years, such processing shall be lawful only if and to the extent that consent is given or authorised by the holder of parental responsibility over the child. Member States may provide by law for a lower age for those purposes provided that such lower age is not below 13 years.

Scope: Article 8(1). Establishes the 16 (or Member-State-lowered, minimum 13) parental-consent age for consent-based information-society services offered directly to children. Only applies where processing relies on Art. 6(1)(a) consent; does not address non-consent bases.

<span id="s23"></span>
> Consent should be given by a clear affirmative act establishing a freely given, specific, informed and unambiguous indication of the data subject's agreement to the processing of personal data relating to him or her, such as by a written statement, including by electronic means, or an oral statement. This could include ticking a box when visiting an internet website, choosing technical settings for information society services or another statement or conduct which clearly indicates in this context the data subject's acceptance of the proposed processing of his or her personal data. Silence, pre-ticked boxes or inactivity should not therefore constitute consent. Consent should cover all processing activities carried out for the same purpose or purposes. When the processing has multiple purposes, consent should be given for all of them. If the data subject's consent is to be given following a request by electronic means, the request must be clear, concise and not unnecessarily disruptive to the use of the service for which it is provided.

Scope: Recital 32. Establishes that silence, pre-ticked boxes and inactivity are not consent and that consent must cover each purpose. A recital is interpretive rather than operative text.

<span id="s24"></span>
> 1. In the absence of a decision pursuant to Article 45(3), a controller or processor may transfer personal data to a third country or an international organisation only if the controller or processor has provided appropriate safeguards, and on condition that enforceable data subject rights and effective legal remedies for data subjects are available. 2. The appropriate safeguards referred to in paragraph 1 may be provided for, without requiring any specific authorisation from a supervisory authority, by: [...] (c) standard data protection clauses adopted by the Commission in accordance with the examination procedure referred to in Article 93(2);

Scope: Article 46(1) and 46(2)(c). Establishes the appropriate-safeguards route and expressly identifies Commission-adopted standard data protection clauses. Does not establish that any particular existing S/NC contract contains those clauses.

<span id="s25"></span>
> Provisions should be made for the possibility for transfers in certain circumstances where the data subject has given his or her explicit consent, where the transfer is occasional and necessary in relation to a contract or a legal claim, regardless of whether in a judicial procedure or whether in an administrative or any out-of-court procedure, including procedures before regulatory bodies.

Scope: Recital 111. Supplies the "occasional" wording associated with contract/legal-claim transfer derogations; Article 49(1)'s quoted chapeau (s18) does not itself use that word. This recital does not define every Article 49 derogation as occasional or quantify how often a transfer may occur.
