---
kind: source
fetched: 2026-12-26T13:49:03Z
published: 2019-11-12
source_url: https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf
status: active
---

# EDPB Guidelines 3/2018 on the territorial scope of the GDPR (Article 3), Version 2.1

European Data Protection Board guidelines adopted on 12 November 2019 (version 2.0) after public
consultation; the PDF's version history shows version 2.1 dated 07 January 2020 as a formatting
change only. Fetched 2026-12-26 UTC as `application/pdf` (HTTP 200) and converted with
`pdftotext -layout`. These are the EU's official regulator interpretive guidance on Article 3; they
are soft law, not operative text, and they interpret rather than extend the Regulation. Line-wrapped
PDF text is reflowed below; wording is verbatim and elisions are marked `[...]`.

<span id="s1"></span>
> The wording of Article 3(2) refers to “personal data of data subjects who are in the Union”. The application of the targeting criterion is therefore not limited by the citizenship, residence or other type of legal status of the data subject whose personal data are being processed. [...] The requirement that the data subject be located in the Union must be assessed at the moment when the relevant trigger activity takes place, i.e. at the moment of offering of goods or services or the moment when the behaviour is being monitored, regardless of the duration of the offer made or monitoring undertaken.

Scope: Section 2(a). Establishes that a US citizen travelling in the EU, or an EU resident signing up from the EU, is "in the Union" for Article 3(2) purposes, judged at the moment of the triggering activity. Does not address how a controller determines location.

<span id="s2"></span>
> The EDPB considers however that, in relation to processing activities related to the offer of services, the provision is aimed at activities that intentionally, rather than inadvertently or incidentally, target individuals in the EU. Consequently, if the processing relates to a service that is only offered to individuals outside the EU but the service is not withdrawn when such individuals enter the EU, the related processing will not be subject to the GDPR. In this case the processing is not related to the intentional targeting of individuals in the EU but relates to the targeting of individuals outside the EU which will continue whether they remain outside the EU or whether they visit the Union.

Scope: Section 2(a). Establishes the "intentional targeting" reading of Article 3(2)(a): a service offered only to non-EU individuals that is not withdrawn when they enter the EU is out of scope. The sentence is conditional on the service being "only offered to individuals outside the EU", so it does not by itself cover an operator that makes no geographic restriction at all.

<span id="s3"></span>
> Example 8: An Australian company offers a mobile news and video content service, based on users’ preferences and interest. Users can receive daily or weekly updates. The service is offered exclusively to users located in Australia, who must provide an Australian phone number when subscribing. An Australian subscriber of the service travels to Germany on holiday and continues using the service. Although the Australian subscriber will be using the service while in the EU, the service is not ‘targeting’ individuals in the Union, but targets only individuals in Australia, and so the processing of personal data by the Australian company does not fall within the scope of the GDPR.

Scope: Example 8. Shows the kind of gating (an Australian phone-number requirement) that demonstrates the service is "offered exclusively" outside the EU. A platform with no such gating cannot rely on this example.

<span id="s4"></span>
> When taking into account the specific facts of the case, the following factors could therefore inter alia be taken into consideration, possibly in combination with one another: - The EU or at least one Member State is designated by name with reference to the good or service offered; - The data controller or processor pays a search engine operator for an internet referencing service in order to facilitate access to its site by consumers in the Union; or the controller or processor has launched marketing and advertisement campaigns directed at an EU country audience - The international nature of the activity at issue, such as certain tourist activities; [...] - The mention of dedicated addresses or phone numbers to be reached from an EU country; - The use of a top-level domain name other than that of the third country in which the controller or processor is established, for example “.de”, or the use of neutral top-level domain names such as “.eu”; - The description of travel instructions from one or more other EU Member States to the place where the service is provided; - The mention of an international clientele composed of customers domiciled in various EU Member States, in particular by presentation of accounts written by such customers; - The use of a language or a currency other than that generally used in the trader's country, especially a language or currency of one or more EU Member states; - The data controller offers the delivery of goods in EU Member States.

Scope: Section 2(b), the factor list borrowed from CJEU *Pammer/Hotel Alpenhof* (C-585/08, C-144/09). Establishes the concrete indicators regulators will weigh: EU-directed paid search or marketing, EU-tld, EU phone/address, EU-language or currency, EU delivery, EU-customer testimonials. The list is non-exhaustive and the factors may be considered in combination.

<span id="s5"></span>
> It is however important to recall that Recital 23 confirms that the mere accessibility of the controller's, processor's or an intermediary's website in the Union, the mention on the website of its e-mail or geographical address, or of its telephone number without an international code, does not, of itself, provide sufficient evidence to demonstrate the controller or processor's intention to offer goods or a services to a data subject located in the Union. In this context, the EDPB recalls that when goods or services are inadvertently or incidentally provided to a person on the territory of the Union, the related processing of personal data would not fall within the territorial scope of the GDPR.

Scope: Section 2(b). Establishes the "mere accessibility" and "inadvertent/incidental" safe harbours on the EDPB's reading. This is the strongest counterevidence against "GDPR applies to any US website reachable from the EU". It is regulator guidance, not settled law, and the final sentence is a general recollection rather than a test.

<span id="s6"></span>
> Example 16: A Swiss University in Zurich is launching its Master degree selection process, by making available an online platform where candidates can upload their CV and cover letter, together with their contact details. The selection process is open to any student with a sufficient level of German and English and holding a Bachelor degree. The University does not specifically advertise to students in EU Universities, and only takes payment in Swiss currency. As there is no distinction or specification for students from the Union in the application and selection process for this Master degree, it cannot be established that the Swiss University has the intention to target students from a particular EU member states. [...] Without other factors to indicate the specific targeting of students in EU member states, it therefore cannot be established that the processing in question relates to the offer of an education service to data subject in the Union, and such processing will therefore not be subject to the GDPR provisions. [...] The Swiss University also offers summer courses in international relations and specifically advertises this offer in German and Austrian universities in order to maximise the courses’ attendance. In this case, there is a clear intention from the Swiss University to offer such service to data subjects who are in the Union, and the GDPR will apply to the related processing activities.

Scope: Example 16. The closest analogue to a US platform open to anyone: an online intake form open to all nationalities, with no EU-specific advertising and home-currency-only payment, was judged not to target the Union. Note the facts the EDPB relied on — no EU advertising, home currency only — and that the same university's EU-advertised summer courses *were* in scope.

<span id="s7"></span>
> However, the use of the word “monitoring” implies that the controller has a specific purpose in mind for the collection and subsequent reuse of the relevant data about an individual's behaviour within the EU. The EDPB does not consider that any online collection or analysis of personal data of individuals in the EU would automatically count as “monitoring”. It will be necessary to consider the controller's purpose for processing the data and, in particular, any subsequent behavioural analysis or profiling techniques involving that data. [...] The application of Article 3(2)(b) where a data controller or processor monitors the behaviour of data subjects who are in the Union could therefore encompass a broad range of monitoring activities, including in particular: - Behavioural advertisement - Geo-localisation activities, in particular for marketing purposes - Online tracking through the use of cookies or other tracking techniques such as fingerprinting - Personalised diet and health analytics services online - CCTV - Market surveys and other behavioural studies based on individual profiles - Monitoring or regular reporting on an individual's health status

Scope: Section 2(c). Establishes that "monitoring" requires a behavioural-analysis purpose and that not every collection of EU users' data qualifies; gives the regulator's non-exhaustive list of what does. Security and abuse-prevention logging with no profiling is not on the list, but the list is non-exhaustive and "online tracking through the use of cookies" is listed — so session cookies used for authentication sit in a gray zone that turns on purpose.

<span id="s8"></span>
> It is worth noting that a controller or processor not established in the Union who has designated in writing a representative in the Union, in accordance with article 27 of the GDPR, does not fall within the scope of article 3(1), meaning that the presence of the representative within the Union does not constitute an “establishment” of a controller or processor by virtue of article 3(1).

Scope: Section 4. Establishes that appointing an Article 27 representative does not itself create an EU "establishment" (so it does not pull the controller into the one-stop-shop or home supervisory authority regime).

<span id="s9"></span>
> While the GDPR does not impose any obligation on the data controller or the representative itself to notify the designation of the latter to a supervisory authority, the EDPB recalls that, in accordance with Articles 13(1)a and 14(1)a, as part of their information obligations, controllers shall provide data subjects information as to the identity of their representative in the Union. This information shall for example be included in the [privacy notice and] upfront information provided to data subjects at the moment of data collection. A controller not established in the Union but falling under Article 3(2) and failing to inform data subjects who are in the Union of the identity of its representative would be in breach of its transparency obligations as per the GDPR.

Scope: Section 4. Establishes the concrete disclosure obligation: if Article 3(2) applies and a representative is designated, the privacy notice must name the representative.

<span id="s10"></span>
> While the notion of “main establishment” is defined in Article 4(16), the GDPR does not provide a definition of “establishment” for the purpose of Article 34. However, Recital 225 clarifies that an “[e]stablishment implies the effective and real exercise of activities through stable arrangements. The legal form of such arrangements, whether through a branch or a subsidiary with a legal personality, is not the determining factor in that respect.”

Scope: Section 1(a). Establishes the "effective and real exercise of activities through stable arrangements" test for establishment (quoting Recital 22, mis-cited as 225 in the PDF). A Colorado LCA/PBC self-hosting on its own hardware with no EU office, staff or agent does not meet it; the EDPB notes elsewhere in the same section that even a single employee or agent exercising stable activities in the Union can suffice.
