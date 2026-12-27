---
kind: source
fetched: 2026-12-27T21:27:28Z
version: "The Privacy and Electronic Communications (EC Directive) Regulations 2003 (S.I. 2003/2426) as in force on 2026-12-27 — point-in-time revised text on legislation.gov.uk including Data (Use and Access) Act 2025 amendments"
source_url: https://www.legislation.gov.uk/uksi/2003/2426/2026-12-27/data.xml
status: active
provenance: source-direct
---

# UK PECR 2003 as in force 2026-12-27 — Schedule A1 (terminal storage) paragraphs and regulation 22–23 (electronic mail marketing) not already quoted

The Privacy and Electronic Communications (EC Directive) Regulations 2003, the UK's implementing law
for Directive 2002/58/EC, as amended by the Data (Use and Access) Act 2025 (c. 18), ss. 111–115 and
Sch. 12 (in force 5.2.2026). Fetched 2026-12-27 UTC as the legislation.gov.uk **point-in-time**
revised text for 2026-12-27 (`/uksi/2003/2426/2026-12-27/data.xml`, CLML XML, HTTP 200, 685,638
bytes); human-readable equivalent `https://www.legislation.gov.uk/uksi/2003/2426/2026-12-27`. Raw
copy at `.research/reference/input/cat-priv/raw/pecr-2003-2426-2026-12-27-data.xml`. Rendering as in
the UK GDPR card: in-force substitutions/additions rendered as the text in force, paragraph numbers
with their published punctuation followed by a space. The existing card
`compliance-privacy-uk-pecr-2003-2426.md` already quotes regulation 6, Schedule A1 paragraphs 1–6
(in part) and regulations 22(1)–(3) and 23(a)–(b); this card adds the remaining exceptions and the
DUAA charity soft opt-in, plus the 72-hour breach-notification rule for public electronic communications service providers (reg. 5A).

<span id="s1"></span>
> 2 Where an electronic communications network is used by the same person to store or access information in the terminal equipment of a subscriber or user for the same purpose on more than one occasion, it is sufficient that the requirements of sub-paragraph (1) are met in respect of the initial use.

Scope: Schedule A1 paragraph 2(2), inserted by DUAA 2025 s.112 (in force 5.2.2026). Establishes that UK consent for a given storage purpose need be obtained once ("initial use"), not on every page load — the statutory footing for a persistent consent record rather than repeated prompts. Paragraphs 5(3) and 6(2) repeat the rule for the statistics and appearance exceptions.

<span id="s2"></span>
> Transmission of a communication over an electronic communications network 3. Regulation 6(1) does not apply to— a technical storage of information in the terminal equipment of a subscriber or user, or b technical access to information stored in such equipment, for the sole purpose of carrying out the transmission of a communication over an electronic communications network.

Scope: Schedule A1 paragraph 3. Establishes the transmission-only exception (load-balancer or session-affinity cookies essential to deliver a requested communication), mirroring the first limb of ePrivacy Art. 5(3). The EU's "strictly necessary" limb has no single UK counterpart: the UK splits it into paragraph 4's statutory list (existing card s3) and the consent-free lanes in paragraphs 5–6.

<span id="s3"></span>
> Emergency assistance 7. Regulation 6(1) does not prevent a person storing information, or gaining access to information stored, in the terminal equipment of a subscriber or user if— a the person receives a communication from the terminal equipment, b the communication is a request from the subscriber or user for emergency assistance or otherwise indicates that the subscriber or user is in need of emergency assistance, and c the sole purpose of the storage or access is to enable the geographical position of the subscriber or user to be ascertained with a view to the emergency assistance being provided.

Scope: Schedule A1 paragraph 7. A consent-free emergency-geolocation exception with no EU ePrivacy analogue; catalogued for completeness, not mapped to media-platform controls.

<span id="s4"></span>
> 3A A charity may send or instigate the sending of electronic mail for the purposes of direct marketing where— a the sole purpose of the direct marketing is to further one or more of the charity’s charitable purposes; b the charity obtained the contact details of the recipient of the electronic mail in the course of the recipient— i expressing an interest in one or more of the purposes that were the charity’s charitable purposes at that time; or ii offering or providing support to further one or more of those purposes; and c the recipient has been given a simple means of refusing (free of charge except for the costs of the transmission of the refusal) the use of their contact details for the purposes of direct marketing by the charity, at the time that the details were initially collected, and, where the recipient did not initially refuse the use of the details, at the time of each subsequent communication.

Scope: Regulation 22(3A), inserted by DUAA 2025 s.114 (in force 5.2.2026). Establishes a UK-only third soft opt-in for charities (beyond the sale-based soft opt-in in 22(3), existing card s6), keyed to expressed interest or support rather than a sale. "Charity" is defined in 22(5) by the Charities Acts; a US nonprofit or cooperative is not within it. EU ePrivacy Art. 13(2) has no charity exception.

<span id="s5"></span>
> Use of electronic mail for direct marketing purposes where the identity or address of the sender is concealed 23 A person shall neither transmit, nor instigate the transmission of, a communication for the purposes of direct marketing by means of electronic mail— a where the identity of the person on whose behalf the communication has been sent has been disguised or concealed; [...] c where that electronic mail would contravene regulation 7 of the Electronic Commerce (EC Directive) Regulations 2002; or d where that electronic mail encourages recipients to visit websites which contravene that regulation.

Scope: Regulation 23(c)–(d), completing the existing card's s7 (23(a)–(b)). Establishes the two further unconditional UK bans on marketing mail: unsolicited email that itself contravenes the E-commerce Regulations' prohibition on unsolicited commercial communications by email (reg. 7), and email that drives recipients to a site that does so. PECR reg. 23 therefore reaches some non-email "unsolicited" promotion that ePrivacy Art. 13(4) phrases only through Directive 2000/31/EC Art. 6.

<span id="s6"></span>
> 22 1 This regulation applies to the transmission of unsolicited communications by means of electronic mail to individual subscribers. 2 Except in the circumstances referred to in paragraph (3) or (3A), a person shall neither transmit, nor instigate the transmission of, unsolicited communications for the purposes of direct marketing by means of electronic mail unless the recipient of the electronic mail has previously notified the sender that he consents for the time being to such communications being sent by, or at the instigation of, the sender.

Scope: Regulation 22(1)–(2) as in force 2026-12-27. Re-quoted from the point-in-time text to show that the consent requirement now expressly carves out both the sale-based soft opt-in (paragraph (3)) and the new charity route (paragraph (3A)). It applies to "individual subscribers" (natural persons); corporate subscribers are governed by reg. 23 only. EU ePrivacy Art. 13(1) applies to "subscribers or users" generally.

<span id="s7"></span>
> 2 If a personal data breach occurs, the service provider shall, without undue delay and, where feasible, not later than 72 hours after having become aware of it, notify that breach to the Information Commission. 3 Subject to paragraph (6), if a personal data breach is likely to adversely affect the personal data or privacy of a subscriber or user, the service provider shall also, without undue delay, notify that breach to the subscriber or user concerned. 3A Where notification under paragraph (2) is not made within 72 hours, it must be accompanied by reasons for the delay. [...] 8 Service providers shall maintain an inventory of personal data breaches comprising — a the facts surrounding the breach, b the effects of that breach, and c remedial action taken which shall be sufficient to enable the Information Commission to verify compliance with the provisions of this regulation. The inventory shall only include information necessary for this purpose.

Scope: Regulation 5A(2), (3), (3A), (8), as amended by DUAA 2025 s.111 (the 72-hour wording and paragraph (3A)). Establishes a breach-notification duty that mirrors UK GDPR Art. 33 but applies to "service providers" (public electronic communications services, reg. 5(1)) — a telecom-side duty catalogued for completeness. It is not a general controller duty; controllers fall under UK GDPR Art. 33.
