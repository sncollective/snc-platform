---
kind: source
fetched: 2026-12-26T13:49:03Z
version: "United States Code, 2023 Edition, Title 15, Chapter 103 (CAN-SPAM Act, 15 U.S.C. §§ 7701–7713), U.S. Government Publishing Office"
source_url: https://www.govinfo.gov/content/pkg/USCODE-2023-title15/html/USCODE-2023-title15-chap103.htm
status: active
---

# CAN-SPAM Act — 15 U.S.C. §§ 7701–7713 (Controlling the Assault of Non-Solicited Pornography and Marketing Act of 2003)

Pub. L. 108–187, 117 Stat. 2699 (Dec. 16, 2003), as codified in the 2023 Edition of the United
States Code published by the Government Publishing Office on govinfo.gov. Fetched 2026-12-26 UTC
(HTTP 200). The 2023 edition is the latest annual U.S. Code edition GPO has published; the
chapter has not been amended since enactment, so the text is current. GPO line-wraps are
reflowed; wording is verbatim and elisions are marked `[...]`.

<span id="s1"></span>
> (2) Commercial electronic mail message (A) In general The term "commercial electronic mail message" means any electronic mail message the primary purpose of which is the commercial advertisement or promotion of a commercial product or service (including content on an Internet website operated for a commercial purpose). (B) Transactional or relationship messages The term "commercial electronic mail message" does not include a transactional or relationship message. [...] (D) Reference to company or website The inclusion of a reference to a commercial entity or a link to the website of a commercial entity in an electronic mail message does not, by itself, cause such message to be treated as a commercial electronic mail message for purposes of this chapter if the contents or circumstances of the message indicate a primary purpose other than commercial advertisement or promotion of a commercial product or service.

Scope: § 7702(2). Establishes that CAN-SPAM regulates only messages whose *primary purpose* is commercial advertisement or promotion, and that transactional/relationship messages are excluded; the FTC's rule (companion card) supplies the "primary purpose" test. The Act's obligations attach to a class of *messages*, not to a class of *senders* or *subscribers* — there is no business-size or consent threshold.

<span id="s2"></span>
> (17) Transactional or relationship message (A) In general The term "transactional or relationship message" means an electronic mail message the primary purpose of which is— (i) to facilitate, complete, or confirm a commercial transaction that the recipient has previously agreed to enter into with the sender; (ii) to provide warranty information, product recall information, or safety or security information with respect to a commercial product or service used or purchased by the recipient; (iii) to provide— (I) notification concerning a change in the terms or features of; (II) notification of a change in the recipient's standing or status with respect to; or (III) at regular periodic intervals, account balance information or other type of account statement with respect to, a subscription, membership, account, loan, or comparable ongoing commercial relationship involving the ongoing purchase or use by the recipient of products or services offered by the sender; (iv) to provide information directly related to an employment relationship or related benefit plan in which the recipient is currently involved, participating, or enrolled; or (v) to deliver goods or services, including product updates or upgrades, that the recipient is entitled to receive under the terms of a transaction that the recipient has previously agreed to enter into with the sender.

Scope: § 7702(17). Establishes the statutory categories of transactional/relationship mail — confirmation of an agreed transaction, security information, account/status change notices for an ongoing relationship. OTP codes, password resets, double-opt-in confirmation and subscription receipts fall here if that is their primary purpose; a "newsletter" never does.

<span id="s3"></span>
> (1) Affirmative consent The term "affirmative consent", when used with respect to a commercial electronic mail message, means that— (A) the recipient expressly consented to receive the message, either in response to a clear and conspicuous request for such consent or at the recipient's own initiative; and (B) if the message is from a party other than the party to which the recipient communicated such consent, the recipient was given clear and conspicuous notice at the time the consent was communicated that the recipient's electronic mail address could be transferred to such other party for the purpose of initiating commercial electronic mail messages.

Scope: § 7702(1). Establishes the federal meaning of "affirmative consent". Its only statutory use is to relieve the "advertisement" labelling duty (§ 7704(a)(5)(B), s7): CAN-SPAM does not require affirmative consent to *send* commercial email — it is an opt-out statute.

<span id="s4"></span>
> (3) Inclusion of return address or comparable mechanism in commercial electronic mail (A) In general It is unlawful for any person to initiate the transmission to a protected computer of a commercial electronic mail message that does not contain a functioning return electronic mail address or other Internet-based mechanism, clearly and conspicuously displayed, that— (i) a recipient may use to submit, in a manner specified in the message, a reply electronic mail message or other form of Internet-based communication requesting not to receive future commercial electronic mail messages from that sender at the electronic mail address where the message was received; and (ii) remains capable of receiving such messages or communications for no less than 30 days after the transmission of the original message.

Scope: § 7704(a)(3)(A). Establishes that every commercial email needs a clearly displayed, functioning opt-out mechanism good for at least 30 days after sending. A one-click unsubscribe link whose token expires sooner than 30 days would not satisfy this.

<span id="s5"></span>
> (4) Prohibition of transmission of commercial electronic mail after objection (A) In general If a recipient makes a request using a mechanism provided pursuant to paragraph (3) not to receive some or any commercial electronic mail messages from such sender, then it is unlawful— (i) for the sender to initiate the transmission to the recipient, more than 10 business days after the receipt of such request, of a commercial electronic mail message that falls within the scope of the request; [...] (iv) for the sender, or any other person who knows that the recipient has made such a request, to sell, lease, exchange, or otherwise transfer or release the electronic mail address of the recipient (including through any transaction or other transfer involving mailing lists bearing the electronic mail address of the recipient) for any purpose other than compliance with this chapter or other provision of law. (B) Subsequent affirmative consent A prohibition in subparagraph (A) does not apply if there is affirmative consent by the recipient subsequent to the request under subparagraph (A).

Scope: § 7704(a)(4)(A)(i), (iv), (B). Establishes the 10-business-day honouring window, the ban on transferring an opted-out address, and that later affirmative consent re-permits sending. Opt-outs are address-plus-sender-scoped, not global.

<span id="s6"></span>
> (5) Inclusion of identifier, opt-out, and physical address in commercial electronic mail (A) It is unlawful for any person to initiate the transmission of any commercial electronic mail message to a protected computer unless the message provides— (i) clear and conspicuous identification that the message is an advertisement or solicitation; (ii) clear and conspicuous notice of the opportunity under paragraph (3) to decline to receive further commercial electronic mail messages from the sender; and (iii) a valid physical postal address of the sender.

Scope: § 7704(a)(5)(A). Establishes the three content requirements for every commercial email: ad identification, opt-out notice, and a *valid physical postal address* of the sender. This is the postal-address requirement the study question flags: it applies to the mailing list and to any promotional mail, and it does *not* apply to pure transactional/relationship messages (which are outside "commercial electronic mail message" altogether).

<span id="s7"></span>
> (B) Subparagraph (A)(i) does not apply to the transmission of a commercial electronic mail message if the recipient has given prior affirmative consent to receipt of the message.

Scope: § 7704(a)(5)(B). Establishes that affirmative consent waives only the "this is an advertisement" label — not the opt-out mechanism, not the postal address, not the header and subject rules. A double-opt-in list therefore still needs an unsubscribe link and a postal address in every message.

<span id="s8"></span>
> (b) State law (1) In general This chapter supersedes any statute, regulation, or rule of a State or political subdivision of a State that expressly regulates the use of electronic mail to send commercial messages, except to the extent that any such statute, regulation, or rule prohibits falsity or deception in any portion of a commercial electronic mail message or information attached thereto. (2) State law not specific to electronic mail This chapter shall not be construed to preempt the applicability of— (A) State laws that are not specific to electronic mail, including State trespass, contract, or tort law; or (B) other State laws to the extent that those laws relate to acts of fraud or computer crime.

Scope: § 7707(b). Establishes the preemption boundary: CAN-SPAM displaces *state spam statutes* (so a Colorado or California "email consent" law cannot add an opt-in rule for commercial email), but it does not preempt state laws "not specific to electronic mail" — which is why the CPA and CCPA still govern the underlying personal-data processing, and why state laws like California's " Shine the Light" or a state's consumer-protection statute on deceptive unsubscribe links survive.

<span id="s9"></span>
> (16) Sender (A) In general Except as provided in subparagraph (B), the term "sender", when used with respect to a commercial electronic mail message, means a person who initiates such a message and whose product, service, or Internet web site is advertised or promoted by the message.

Scope: § 7702(16)(A). Establishes who bears the obligations: the person whose product is promoted. If S/NC sends a promotional email on behalf of a creator (e.g., "this creator's new release"), both S/NC and the creator can be "senders"; the FTC rule lets a sole "from"-line sender take that role if compliant (see companion card).
