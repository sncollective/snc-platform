---
kind: source
fetched: 2026-12-27T21:20:09Z
version: "17 U.S.C. § 512 as published by the U.S. Copyright Office (copyright.gov/title17/92chap5.html), current text fetched 2026-12-27 (HTTP 200)"
source_url: https://www.copyright.gov/title17/92chap5.html
status: active
provenance: source-direct
---

# 17 U.S.C. § 512 — Limitations on liability relating to material online: complete subsection text

Retrieval note: Fetched directly as HTML from the U.S. Copyright Office's online Title 17 on
2026-12-27 UTC (HTTP 200). Statutory text; quoted verbatim with whitespace normalised. This card
completes the earlier `compliance-regimes-usc-17-512-safe-harbor.md`, which already carries
verbatim spans for § 512(a) (conduit), § 512(c)(1) (hosting conditions), § 512(c)(2) (designated
agent), § 512(c)(3)(A)–(B) (notice elements and deficient notices), § 512(g)(1)–(2) (no liability
for takedown; counter-notice put-back) and § 512(i)(1) (repeat-infringer policy and standard
technical measures); those spans are cited from that card rather than duplicated.

<span id="s1"></span>
> (b) System Caching.—
> (1) Limitation on liability.—A service provider shall not be liable for monetary relief, or, except as provided in subsection (j), for injunctive or other equitable relief, for infringement of copyright by reason of the intermediate and temporary storage of material on a system or network controlled or operated by or for the service provider in a case in which—
> (A) the material is made available online by a person other than the service provider;
> (B) the material is transmitted from the person described in subparagraph (A) through the system or network to a person other than the person described in subparagraph (A) at the direction of that other person; and
> (C) the storage is carried out through an automatic technical process for the purpose of making the material available to users of the system or network who, after the material is transmitted as described in subparagraph (B), request access to the material from the person described in subparagraph (A), if the conditions set forth in paragraph (2) are met.

Scope: Establishes the § 512(b) "system caching" limitation: intermediate, temporary, automatic
storage of material *made available by someone else* (the originating site) for later requesters.
It is a cache of a third party's content, not of user-uploaded material stored at the user's
direction — that is § 512(c). Whether a CDN edge cache or an HLS segment cache fits depends on
whose content is cached and on the (2) conditions.

<span id="s2"></span>
> (2) Conditions.—The conditions referred to in paragraph (1) are that—
> (A) the material described in paragraph (1) is transmitted to the subsequent users described in paragraph (1)(C) without modification to its content from the manner in which the material was transmitted from the person described in paragraph (1)(A);
> (B) the service provider described in paragraph (1) complies with rules concerning the refreshing, reloading, or other updating of the material when specified by the person making the material available online in accordance with a generally accepted industry standard data communications protocol for the system or network through which that person makes the material available, except that this subparagraph applies only if those rules are not used by the person described in paragraph (1)(A) to prevent or unreasonably impair the intermediate storage to which this subsection applies;
> (C) the service provider does not interfere with the ability of technology associated with the material to return to the person described in paragraph (1)(A) the information that would have been available to that person if the material had been obtained by the subsequent users described in paragraph (1)(C) directly from that person, except that this subparagraph applies only if that technology—
> (i) does not significantly interfere with the performance of the provider’s system or network or with the intermediate storage of the material;
> (ii) is consistent with generally accepted industry standard communications protocols; and
> (iii) does not extract information from the provider’s system or network other than the information that would have been available to the person described in paragraph (1)(A) if the subsequent users had gained access to the material directly from that person;
> (D) if the person described in paragraph (1)(A) has in effect a condition that a person must meet prior to having access to the material, such as a condition based on payment of a fee or provision of a password or other information, the service provider permits access to the stored material in significant part only to users of its system or network that have met those conditions and only in accordance with those conditions; and
> (E) if the person described in paragraph (1)(A) makes that material available online without the authorization of the copyright owner of the material, the service provider responds expeditiously to remove, or disable access to, the material that is claimed to be infringing upon notification of claimed infringement as described in subsection (c)(3), except that this subparagraph applies only if—
> (i) the material has previously been removed from the originating site or access to it has been disabled, or a court has ordered that the material be removed from the originating site or that access to the material on the originating site be disabled; and
> (ii) the party giving the notification includes in the notification a statement confirming that the material has been removed from the originating site or access to it has been disabled or that a court has ordered that the material be removed from the originating site or that access to the material on the originating site be disabled.

Scope: The five cumulative conditions for § 512(b): no content modification on re-transmission;
compliance with origin refresh/reload rules; non-interference with hit-counting technology that
meets (i)–(iii); honouring the origin's access conditions (paywalls, passwords); and expeditious
removal on notice — but only once the origin has removed or disabled the material (or a court has
ordered it) and the notice says so. Condition (A) is the second "without modification" limit in
the statute after § 512(a)(5).

<span id="s3"></span>
> (d) Information Location Tools.—A service provider shall not be liable for monetary relief, or, except as provided in subsection (j), for injunctive or other equitable relief, for infringement of copyright by reason of the provider referring or linking users to an online location containing infringing material or infringing activity, by using information location tools, including a directory, index, reference, pointer, or hypertext link, if the service provider—
> (1) (A) does not have actual knowledge that the material or activity is infringing;
> (A) in the absence of such actual knowledge, is not aware of facts or circumstances from which infringing activity is apparent; or
> (B) upon obtaining such knowledge or awareness, acts expeditiously to remove, or disable access to, the material;
> (2) does not receive a financial benefit directly attributable to the infringing activity, in a case in which the service provider has the right and ability to control such activity; and
> (3) upon notification of claimed infringement as described in subsection (c)(3), responds expeditiously to remove, or disable access to, the material that is claimed to be infringing or to be the subject of infringing activity, except that, for purposes of this paragraph, the information described in subsection (c)(3)(A)(iii) shall be identification of the reference or link, to material or activity claimed to be infringing, that is to be removed or access to which is to be disabled, and information reasonably sufficient to permit the service provider to locate that reference or link.

Scope: Establishes the § 512(d) limitation for directories, indexes, references, pointers and
links — the category for a catalogue, search result or "related links" feature. The conditions
mirror § 512(c)(1) except that the notice must identify the *reference or link* rather than stored
material. The second "(A)" in (1) is reproduced exactly as the Copyright Office publishes it
(the Statutes at Large letter it "(B)"); the catalogue does not correct the source.

<span id="s4"></span>
> (e) Limitation on Liability of Nonprofit Educational Institutions.—
> (1) When a public or other nonprofit institution of higher education is a service provider, and when a faculty member or graduate student who is an employee of such institution is performing a teaching or research function, for the purposes of subsections (a) and (b) such faculty member or graduate student shall be considered to be a person other than the institution, and for the purposes of subsections (c) and (d) such faculty member’s or graduate student’s knowledge or awareness of his or her infringing activities shall not be attributed to the institution, if—
> (A) such faculty member’s or graduate student’s infringing activities do not involve the provision of online access to instructional materials that are or were required or recommended, within the preceding 3-year period, for a course taught at the institution by such faculty member or graduate student;
> (B) the institution has not, within the preceding 3-year period, received more than 2 notifications described in subsection (c)(3) of claimed infringement by such faculty member or graduate student, and such notifications of claimed infringement were not actionable under subsection (f); and
> (C) the institution provides to all users of its system or network informational materials that accurately describe, and promote compliance with, the laws of the United States relating to copyright.
> (2) For the purposes of this subsection, the limitations on injunctive relief contained in subsections (j)(2) and (j)(3), but not those in (j)(1), shall apply.

Scope: Establishes the § 512(e) faculty/graduate-student non-attribution rule for *nonprofit
institutions of higher education* — a category-defined limitation that does not extend to other
nonprofits. It is catalogued for completeness; its text confines it to higher education.

<span id="s5"></span>
> (f) Misrepresentations.—Any person who knowingly materially misrepresents under this section—
> (1) that material or activity is infringing, or
> (2) that material or activity was removed or disabled by mistake or misidentification, shall be liable for any damages, including costs and attorneys’ fees, incurred by the alleged infringer, by any copyright owner or copyright owner’s authorized licensee, or by a service provider, who is injured by such misrepresentation, as the result of the service provider relying upon such misrepresentation in removing or disabling access to the material or activity claimed to be infringing, or in replacing the removed material or ceasing to disable access to it.

Scope: Establishes § 512(f) liability for *knowing material* misrepresentation — in either a
takedown notice or a counter-notice — including a service provider's own costs. It is the
counterweight to the notice-and-takedown regime and does not require the provider to adjudicate
notices.

<span id="s6"></span>
> (3) Contents of counter notification.—To be effective under this subsection, a counter notification must be a written communication provided to the service provider’s designated agent that includes substantially the following:
> (A) A physical or electronic signature of the subscriber.
> (B) Identification of the material that has been removed or to which access has been disabled and the location at which the material appeared before it was removed or access to it was disabled.
> (C) A statement under penalty of perjury that the subscriber has a good faith belief that the material was removed or disabled as a result of mistake or misidentification of the material to be removed or disabled.
> (D) The subscriber’s name, address, and telephone number, and a statement that the subscriber consents to the jurisdiction of Federal District Court for the judicial district in which the address is located, or if the subscriber’s address is outside of the United States, for any judicial district in which the service provider may be found, and that the subscriber will accept service of process from the person who provided notification under subsection (c)(1)(C) or an agent of such person.

Scope: The four statutory elements of a valid counter notification — signature, identification
and prior location, a perjury-backed good-faith mistake statement, and the subscriber's name,
address, phone, consent to federal jurisdiction and acceptance of service. These are the fields a
counter-notice intake must collect; the statute does not mandate a format.

<span id="s7"></span>
> (4) Limitation on other liability.—A service provider’s compliance with paragraph (2) shall not subject the service provider to liability for copyright infringement with respect to the material identified in the notice provided under subsection (c)(1)(C).

Scope: Confirms that following the § 512(g)(2) notice/counter-notice/put-back procedure does not
itself create infringement liability for the noticed material. It does not shield material the
provider knows is infringing after put-back.

<span id="s8"></span>
> (h) Subpoena to Identify Infringer.—
> (1) Request.—A copyright owner or a person authorized to act on the owner’s behalf may request the clerk of any United States district court to issue a subpoena to a service provider for identification of an alleged infringer in accordance with this subsection.
> (2) Contents of request.—The request may be made by filing with the clerk—
> (A) a copy of a notification described in subsection (c)(3)(A);
> (B) a proposed subpoena; and
> (C) a sworn declaration to the effect that the purpose for which the subpoena is sought is to obtain the identity of an alleged infringer and that such information will only be used for the purpose of protecting rights under this title.
> (3) Contents of subpoena.—The subpoena shall authorize and order the service provider receiving the notification and the subpoena to expeditiously disclose to the copyright owner or person authorized by the copyright owner information sufficient to identify the alleged infringer of the material described in the notification to the extent such information is available to the service provider.
> (4) Basis for granting subpoena.—If the notification filed satisfies the provisions of subsection (c)(3)(A), the proposed subpoena is in proper form, and the accompanying declaration is properly executed, the clerk shall expeditiously issue and sign the proposed subpoena and return it to the requester for delivery to the service provider.
> (5) Actions of service provider receiving subpoena.—Upon receipt of the issued subpoena, either accompanying or subsequent to the receipt of a notification described in subsection (c)(3)(A), the service provider shall expeditiously disclose to the copyright owner or person authorized by the copyright owner the information required by the subpoena, notwithstanding any other provision of law and regardless of whether the service provider responds to the notification.
> (6) Rules applicable to subpoena.—Unless otherwise provided by this section or by applicable rules of the court, the procedure for issuance and delivery of the subpoena, and the remedies for noncompliance with the subpoena, shall be governed to the greatest extent practicable by those provisions of the Federal Rules of Civil Procedure governing the issuance, service, and enforcement of a subpoena duces tecum.

Scope: Establishes the § 512(h) clerk-issued subpoena mechanism: a copyright owner with a
compliant notice can obtain a subpoena and the provider "shall expeditiously disclose" identifying
information it holds, regardless of whether it acted on the notice. It is the procedural basis for
a data-handling requirement on uploader identity records and is not a notice-and-takedown duty.

<span id="s9"></span>
> (2) Definition.—As used in this subsection, the term “standard technical measures” means technical measures that are used by copyright owners to identify or protect copyrighted works and—
> (A) have been developed pursuant to a broad consensus of copyright owners and service providers in an open, fair, voluntary, multi-industry standards process;
> (B) are available to any person on reasonable and nondiscriminatory terms; and
> (C) do not impose substantial costs on service providers or substantial burdens on their systems or networks.

Scope: Defines the "standard technical measures" a provider must accommodate and not interfere
with under § 512(i)(1)(B): only measures meeting all three of open multi-industry consensus,
reasonable and non-discriminatory availability, and no substantial cost or burden. A proprietary
fingerprinting or watermarking scheme that fails any prong is not a standard technical measure.

<span id="s10"></span>
> (j) Injunctions.—The following rules shall apply in the case of any application for an injunction under section 502 against a service provider that is not subject to monetary remedies under this section:
> (1) Scope of relief.—(A) With respect to conduct other than that which qualifies for the limitation on remedies set forth in subsection (a), the court may grant injunctive relief with respect to a service provider only in one or more of the following forms:
> (i) An order restraining the service provider from providing access to infringing material or activity residing at a particular online site on the provider’s system or network.
> (ii) An order restraining the service provider from providing access to a subscriber or account holder of the service provider’s system or network who is engaging in infringing activity and is identified in the order, by terminating the accounts of the subscriber or account holder that are specified in the order.
> (iii) Such other injunctive relief as the court may consider necessary to prevent or restrain infringement of copyrighted material specified in the order of the court at a particular online location, if such relief is the least burdensome to the service provider among the forms of relief comparably effective for that purpose.
> (B) If the service provider qualifies for the limitation on remedies described in subsection (a), the court may only grant injunctive relief in one or both of the following forms:
> (i) An order restraining the service provider from providing access to a subscriber or account holder of the service provider’s system or network who is using the provider’s service to engage in infringing activity and is identified in the order, by terminating the accounts of the subscriber or account holder that are specified in the order.
> (ii) An order restraining the service provider from providing access, by taking reasonable steps specified in the order to block access, to a specific, identified, online location outside the United States.

Scope: Establishes the § 512(j) injunction rules: for § 512(a) conduits, only account termination
or blocking of identified foreign locations; for all other qualifying providers, site-specific
restraint, account termination, or other least-burdensome comparably effective relief. It is
what "except as provided in subsection (j)" in each limitation refers to.

<span id="s11"></span>
> (2) Considerations.—The court, in considering the relevant criteria for injunctive relief under applicable law, shall consider—
> (A) whether such an injunction, either alone or in combination with other such injunctions issued against the same service provider under this subsection, would significantly burden either the provider or the operation of the provider’s system or network;
> (B) the magnitude of the harm likely to be suffered by the copyright owner in the digital network environment if steps are not taken to prevent or restrain the infringement;
> (C) whether implementation of such an injunction would be technically feasible and effective, and would not interfere with access to noninfringing material at other online locations; and
> (D) whether other less burdensome and comparably effective means of preventing or restraining access to the infringing material are available.
> (3) Notice and ex parte orders.—Injunctive relief under this subsection shall be available only after notice to the service provider and an opportunity for the service provider to appear are provided, except for orders ensuring the preservation of evidence or other orders having no material adverse effect on the operation of the service provider’s communications network.

Scope: The four statutory injunction considerations (burden, harm, feasibility, less burdensome
means) and the notice-and-opportunity-to-be-heard rule with a narrow evidence-preservation
exception. These limit *court* relief against a qualifying provider; they do not limit a
provider's own takedown decisions.

<span id="s12"></span>
> (k) Definitions.—
> (1) Service provider.—(A) As used in subsection (a), the term “service provider” means an entity offering the transmission, routing, or providing of connections for digital online communications, between or among points specified by a user, of material of the user’s choosing, without modification to the content of the material as sent or received.
> (B) As used in this section, other than subsection (a), the term “service provider” means a provider of online services or network access, or the operator of facilities therefor, and includes an entity described in subparagraph (A).
> (2) Monetary relief.—As used in this section, the term “monetary relief ” means damages, costs, attorneys’ fees, and any other form of monetary payment.

Scope: Defines "service provider" narrowly for § 512(a) (conduit without modification) and broadly
for every other subsection (any provider of online services or network access). The stray space
in "monetary relief ”" is the Copyright Office's rendering and is reproduced as published.

<span id="s13"></span>
> (l) Other Defenses Not Affected.—The failure of a service provider’s conduct to qualify for limitation of liability under this section shall not bear adversely upon the consideration of a defense by the service provider that the service provider’s conduct is not infringing under this title or any other defense.

Scope: Establishes that failing a § 512 condition does not prejudice other defences (e.g. fair
use). It is a savings clause, not a limitation.

<span id="s14"></span>
> (m) Protection of Privacy.—Nothing in this section shall be construed to condition the applicability of subsections (a) through (d) on—
> (1) a service provider monitoring its service or affirmatively seeking facts indicating infringing activity, except to the extent consistent with a standard technical measure complying with the provisions of subsection (i); or
> (2) a service provider gaining access to, removing, or disabling access to material in cases in which such conduct is prohibited by law.

Scope: Establishes that § 512(a)–(d) eligibility does not depend on monitoring or affirmative
fact-seeking (beyond standard technical measures), and does not require accessing material where
that would be unlawful. It removes a monitoring *duty*; it does not create a monitoring *ban*,
and case law on monitoring that changes knowledge is outside this card.

<span id="s15"></span>
> (n) Construction.—Subsections (a), (b), (c), and (d) describe separate and distinct functions for purposes of applying this section. Whether a service provider qualifies for the limitation on liability in any one of those subsections shall be based solely on the criteria in that subsection, and shall not affect a determination of whether that service provider qualifies for the limitations on liability under any other such subsection.

Scope: Establishes that each limitation stands alone and is assessed on its own criteria — a
provider can be a § 512(c) host for uploads and fail § 512(a) for a repackaged live relay
without affecting the other. It is the textual basis for analysing live streams and uploads
separately.
