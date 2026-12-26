---
kind: source
fetched: 2026-12-26T13:49:03Z
version: "16 CFR Part 316 (FTC Can-SPAM Rule), eCFR current as of 2026-12-22 (Title 16 last amended 2026-11-18)"
source_url: https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-316
status: active
---

# FTC Can-SPAM Rule — 16 CFR Part 316 (Definitions, "Primary Purpose", Opt-Out Requirements)

Regulations issued by the Federal Trade Commission under 15 U.S.C. § 7711 to implement CAN-SPAM.
Fetched 2026-12-26 UTC from the Office of the Federal Register's eCFR (HTTP 200); the page reports
"Displaying title 16, up to date as of 12/22/2026". This is primary regulatory text carrying out the
statute and is the FTC's authoritative statement of how it determines "primary purpose" — the
question that decides whether S/NC's notification mail is regulated at all. The FTC's consumer-
facing "CAN-SPAM Compliance Guide" page returned 404 on the fetch date and is not relied on.
eCFR line-wraps are reflowed; wording is verbatim and elisions are marked `[...]`.

<span id="s1"></span>
> (a) In applying the term “commercial electronic mail message” defined in the CAN-SPAM Act, 15 U.S.C. 7702(2), the “primary purpose” of an electronic mail message shall be deemed to be commercial based on the criteria in paragraphs (a)(1) through (3) and (b) of this section: (1) If an electronic mail message consists exclusively of the commercial advertisement or promotion of a commercial product or service, then the “primary purpose” of the message shall be deemed to be commercial. (2) If an electronic mail message contains both the commercial advertisement or promotion of a commercial product or service as well as transactional or relationship content as set forth in paragraph (c) of this section, then the “primary purpose” of the message shall be deemed to be commercial if: (i) A recipient reasonably interpreting the subject line of the electronic mail message would likely conclude that the message contains the commercial advertisement or promotion of a commercial product or service; or (ii) The electronic mail message's transactional or relationship content as set forth in paragraph (c) of this section does not appear, in whole or in substantial part, at the beginning of the body of the message.

Scope: 16 CFR § 316.3(a)(1)–(2). Establishes the FTC's mixed-message test: a message with both transactional and promotional content stays "transactional" only if the subject line does not read as promotional *and* the transactional content appears at the top of the body. A "your subscription is confirmed — and check out our new merch" email with a promotional subject line is commercial.

<span id="s2"></span>
> (b) In applying the term “transactional or relationship message” defined in the CAN-SPAM Act, 15 U.S.C. 7702(17), the “primary purpose” of an electronic mail message shall be deemed to be transactional or relationship if the electronic mail message consists exclusively of transactional or relationship content as set forth in paragraph (c) of this section.

Scope: 16 CFR § 316.3(b). Establishes that a purely transactional message (no promotional content at all) is conclusively outside CAN-SPAM's commercial-email rules — the cleanest design for OTP, password-reset and opt-in-confirmation mail is to keep promotional content out of them entirely.

<span id="s3"></span>
> (m) The definition of the term “sender” is the same as the definition of that term in the CAN-SPAM Act, 15 U.S.C. 7702(16), provided that, when more than one person's products, services, or Internet website are advertised or promoted in a single electronic mail message, each such person who is within the Act's definition will be deemed to be a “sender,” except that, only one person will be deemed to be the “sender” of that message if such person: (A) is within the Act's definition of “sender”; (B) is identified in the “from” line as the sole sender of the message; and (C) is in compliance with 15 U.S.C. 7704(a)(1), 15 U.S.C. 7704(a)(2), 15 U.S.C. 7704(a)(3)(A)(i), 15 U.S.C. 7704(a)(5)(A), and 16 CFR 316.4.

Scope: 16 CFR § 316.2(m). Establishes the FTC's "sole sender" rule: when S/NC promotes a creator's product, both would be senders unless S/NC alone is in the "from" line and complies with the header, subject, opt-out, postal-address and labelling rules — in which case only S/NC is the sender. This is why S/NC, not the creator, must put its postal address in platform-promotional mail.

<span id="s4"></span>
> (p) “Valid physical postal address” means the sender's current street address, a Post Office box the sender has accurately registered with the United States Postal Service, or a private mailbox the sender has accurately registered with a commercial mail receiving agency that is established pursuant to United States Postal Service regulations.

Scope: 16 CFR § 316.2(p). Establishes what counts as the § 7704(a)(5)(A)(iii) postal address: a street address, a registered PO box, or a registered commercial mail-receiving agency mailbox (e.g., a CMRA). A home cooperative that does not want to publish a residential street address can lawfully use a PO box or CMRA.

<span id="s5"></span>
> Neither a sender nor any person acting on behalf of a sender may require that any recipient pay any fee, provide any information other than the recipient's electronic mail address and opt-out preferences, or take any other steps except sending a reply electronic mail message or visiting a single Internet Web page, in order to: (a) Use a return electronic mail address or other Internet-based mechanism, required by 15 U.S.C. 7704(a)(3), to submit a request not to receive future commercial electronic mail messages from a sender; or (b) Have such a request honored as required by 15 U.S.C. 7704(a)(3)(B) and (a)(4).

Scope: 16 CFR § 316.5. Establishes that opting out may not require a fee, any information beyond the address and preferences, or more than a reply or a visit to *a single* web page — so no sign-in, no multi-step form. S/NC's signed-out one-click unsubscribe page meets this; a "log in to manage preferences" flow would not.
