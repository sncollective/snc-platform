---
kind: source
fetched: 2026-12-26T13:53:13Z
published: 2002-07-31
source_url: https://publications.europa.eu/resource/celex/02002L0058-20091219
status: active
---

# ePrivacy Directive 2002/58/EC — terminal storage (Art. 5(3)) and unsolicited marketing email (Art. 13)

Directive 2002/58/EC of the European Parliament and of the Council of 12 July 2002 (OJ L 201,
31.7.2002, p. 37), as amended by Directive 2009/136/EC. Two CELLAR resources were fetched on
2026-12-26 UTC: the consolidated in-force text (CELEX `02002L0058-20091219`, 19.12.2009, HTTP 200)
for the operative articles, and the original OJ act (CELEX `32002L0058`, HTTP 200) for the recitals,
which consolidated texts omit. The consolidated render carries the Publications Office's disclaimer
that it "is meant purely as a documentation tool and has no legal effect"; the authentic wording is
the OJ act plus the amending directive, which the consolidated text reproduces. Article 5(3) below is
the post-2009 wording (the 2002 original required only information plus a right to refuse; the
amendment made consent the rule). The Directive binds Member States, not controllers directly;
obligations reach S/NC only through national implementing laws. Wording is verbatim.

<span id="s1"></span>
> 3. Member States shall ensure that the storing of information, or the gaining of access to information already stored, in the terminal equipment of a subscriber or user is only allowed on condition that the subscriber or user concerned has given his or her consent, having been provided with clear and comprehensive information, in accordance with Directive 95/46/EC, inter alia, about the purposes of the processing. This shall not prevent any technical storage or access for the sole purpose of carrying out the transmission of a communication over an electronic communications network, or as strictly necessary in order for the provider of an information society service explicitly requested by the subscriber or user to provide the service.

Scope: Article 5(3), consolidated (post-Directive 2009/136/EC) wording. Establishes the consent rule for any storing of or access to information in a user's terminal equipment — which includes cookies, `localStorage` and `sessionStorage` — and the two exemptions: transmission-only and "strictly necessary" for a service the user explicitly requested. Does not define "strictly necessary" (see Recital 25, s5) and does not address server-side storage.

<span id="s2"></span>
> 1. The use of automated calling and communication systems without human intervention (automatic calling machines), facsimile machines (fax) or electronic mail for the purposes of direct marketing may be allowed only in respect of subscribers or users who have given their prior consent.

Scope: Article 13(1), consolidated wording (the consolidation markers attribute the current "subscribers or users" phrasing to Directive 2009/136/EC). Establishes prior-consent ("opt-in") as the EU baseline for direct-markaking email. Applies to "direct marketing" purposes only; transactional service mail is outside it, though the Directive does not itself define that boundary.

<span id="s3"></span>
> 2. Notwithstanding paragraph 1, where a natural or legal person obtains from its customers their electronic contact details for electronic mail, in the context of the sale of a product or a service, in accordance with Directive 95/46/EC, the same natural or legal person may use these electronic contact details for direct marketing of its own similar products or services provided that customers clearly and distinctly are given the opportunity to object, free of charge and in an easy manner, to such use of electronic contact details at the time of their collection and on the occasion of each message in case the customer has not initially refused such use.

Scope: Article 13(2), the "soft opt-in". Establishes that an existing customer's email may be used for similar-product marketing only if the address was collected in the context of a sale and an opt-out was offered at collection and in every message. Recital 41 limits it to "the same company" that collected the details.

<span id="s4"></span>
> 4. In any event, the practice of sending electronic mail for the purposes of direct marketing which disguise or conceal the identity of the sender on whose behalf the communication is made, which contravene Article 6 of Directive 2000/31/EC, which do not have a valid address to which the recipient may send a request that such communications cease or which encourage recipients to visit websites that contravene that Article shall be prohibited.

Scope: Article 13(4), consolidated wording. Establishes the unconditional prohibition on disguised senders and on marketing mail lacking a valid opt-out address, regardless of consent basis. Notably does *not* require a physical postal address (contrast CAN-SPAM).

<span id="s5"></span>
> (25) However, such devices, for instance so-called "cookies", can be a legitimate and useful tool, for example, in analysing the effectiveness of website design and advertising, and in verifying the identity of users engaged in on-line transactions. Where such devices, for instance cookies, are intended for a legitimate purpose, such as to facilitate the provision of information society services, their use should be allowed on condition that users are provided with clear and precise information in accordance with Directive 95/46/EC about the purposes of cookies or similar devices so as to ensure that users are made aware of information being placed on the terminal equipment they are using. Users should have the opportunity to refuse to have a cookie or similar device stored on their terminal equipment.

Scope: Recital 25, from the original 2002 OJ act (CELEX 32002L0058). Written before the 2009 consent amendment, it still identifies "verifying the identity of users engaged in on-line transactions" as a legitimate cookie purpose — the interpretive root for treating authentication/session cookies as strictly necessary. The information-and-refuse model it describes was superseded by the consent rule in Art. 5(3).

<span id="s6"></span>
> (24) Terminal equipment of users of electronic communications networks and any information stored on such equipment are part of the private sphere of the users requiring protection under the European Convention for the Protection of Human Rights and Fundamental Freedoms. So-called spyware, web bugs, hidden identifiers and other similar devices can enter the user's terminal without their knowledge in order to gain access to information, to store hidden information or to trace the activities of the user and may seriously intrude upon the privacy of these users. The use of such devices should be allowed only for legitimate purposes, with the knowledge of the users concerned.

Scope: Recital 24, from the original 2002 OJ act. Establishes the privacy rationale for Art. 5(3): terminal storage is within the user's private sphere. Identifies hidden identifiers and tracing devices as the target; does not distinguish first-party functional storage from tracking storage.

<span id="s7"></span>
> (17) For the purposes of this Directive, consent of a user or subscriber, regardless of whether the latter is a natural or a legal person, should have the same meaning as the data subject's consent as defined and further specified in Directive 95/46/EC. Consent may be given by any appropriate method enabling a freely given specific and informed indication of the user's wishes, including by ticking a box when visiting an Internet website.

Scope: Recital 17, from the original 2002 OJ act. Establishes that ePrivacy consent equals data-protection consent (now GDPR Art. 4(11) and Art. 7 conditions), so a pre-ticked box or continued browsing is not consent.

<span id="s8"></span>
> (40) Safeguards should be provided for subscribers against intrusion of their privacy by unsolicited communications for direct marketing purposes in particular by means of automated calling machines, telefaxes, and e-mails, including SMS messages. [...] For such forms of unsolicited communications for direct marketing, it is justified to require that prior explicit consent of the recipients is obtained before such communications are addressed to them.

Scope: Recital 40, from the original 2002 OJ act. Establishes that "prior explicit consent" is the intended standard for email marketing in the EU — stricter than a bare opt-out and consistent with a confirmed (double) opt-in.

<span id="s9"></span>
> (41) Within the context of an existing customer relationship, it is reasonable to allow the use of electronic contact details for the offering of similar products or services, but only by the same company that has obtained the electronic contact details in accordance with Directive 95/46/EC. When electronic contact details are obtained, the customer should be informed about their further use for direct marketing in a clear and distinct manner, and be given the opportunity to refuse such usage. This opportunity should continue to be offered with each subsequent direct marketing message, free of charge, except for any costs for the transmission of this refusal.

Scope: Recital 41, from the original 2002 OJ act. Narrows the soft opt-in to the same company and similar offerings, and requires a refusal opportunity in every message.
