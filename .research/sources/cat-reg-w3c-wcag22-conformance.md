---
kind: source
fetched: 2026-12-27T21:20:04Z
published: 2024-12-12
source_url: https://www.w3.org/TR/WCAG22/
status: active
provenance: source-direct
---

# W3C — Web Content Accessibility Guidelines (WCAG 2.2): conformance requirements, claims and partial conformance

Retrieval note: Fetched directly as HTML from w3.org on 2026-12-27 UTC (HTTP 200; the W3C
origin serves a Cloudflare challenge to browser-like user agents and the document to a plain
HTTP client). The page header reads "W3C Recommendation 12 December 2024" (first published
5 October 2023). This card carries the conformance chapter (§5) and the 4.1.1 removal note; the
55 Level A/AA success criteria themselves are quoted from the machine-readable export on the
`wcag.json` card. Quoted verbatim with whitespace normalised.

<span id="s1"></span>
> W3C Recommendation 12 December 2024
> WCAG 2.2 extends Web Content Accessibility Guidelines 2.1 [WCAG21], which was published as a W3C Recommendation June 2018. Content that conforms to WCAG 2.2 also conforms to WCAG 2.0 and WCAG 2.1. The WG intends that for policies requiring conformance to WCAG 2.0 or WCAG 2.1, WCAG 2.2 can provide an alternate means of conformance. The publication of WCAG 2.2 does not deprecate or supersede WCAG 2.0 or WCAG 2.1. While WCAG 2.0 and WCAG 2.1 remain W3C Recommendations, the W3C advises the use of WCAG 2.2 to maximize future applicability of accessibility efforts. The W3C also encourages use of the most current version of WCAG when developing or updating web accessibility policies.

Scope: Establishes the W3C's own relationship statement between 2.1 and 2.2: 2.2 conformance
implies 2.1 conformance, 2.2 is an *alternate means* for a 2.1 policy, 2.1 is not superseded,
and the W3C advises using 2.2 in new policies. It is this paragraph that makes a 2.2 AA build
defensible against a policy (such as the U.S. Title II rule) that names 2.1 AA. The paragraph
does not bind any regulator.

<span id="s2"></span>
> 5.2 Conformance Requirements
> In order for a web page to conform to WCAG 2.2, all of the following conformance requirements must be satisfied:
> 5.2.1 Conformance Level
> One of the following levels of conformance is met in full.
> For Level A conformance (the minimum level of conformance), the web page satisfies all the Level A success criteria, or a conforming alternate version is provided.
> For Level AA conformance, the web page satisfies all the Level A and Level AA success criteria, or a Level AA conforming alternate version is provided.

Scope: Establishes that WCAG 2.2 Level AA means *all* Level A and *all* Level AA success
criteria — per the JSON card, 31 + 24 = 55 criteria — met in full, or a conforming alternate
version. It does not provide for partial AA conformance claims.

<span id="s3"></span>
> 5.2.2 Full pages
> Conformance (and conformance level) is for full web page(s) only, and cannot be achieved if part of a web page is excluded.
> Note 2
> Authors of web pages that cannot conform due to content outside of the author's control may consider a Statement of Partial Conformance.
> Note 3
> A full page includes each variation of the page that is automatically presented by the page for various screen sizes (e.g. variations in a responsive web page). Each of these variations needs to conform (or needs to have a conforming alternate version) in order for the entire page to conform.

Scope: Establishes that conformance is assessed per full page, including every responsive
variation, and that content outside the author's control is handled through a Statement of
Partial Conformance (5.4) rather than exclusion. It does not exempt the platform's own chrome,
player, chat or upload UI.

<span id="s4"></span>
> 5.2.3 Complete processes
> When a web page is one of a series of web pages presenting a process (i.e., a sequence of steps that need to be completed in order to accomplish an activity), all web pages in the process conform at the specified level or better. (Conformance is not possible at a particular level if any page in the process does not conform at that level or better.)
> Example
> An online store has a series of pages that are used to select and purchase products. All pages in the series from start to finish (checkout) conform in order for any page that is part of the process to conform.

Scope: Establishes that a multi-step activity (sign in → pick a plan → check out; upload →
publish) must conform across every step. The criterion speaks of web pages in the process; it
does not reach a third-party-hosted page on another origin, which 5.4 addresses.

<span id="s5"></span>
> 5.2.4 Only Accessibility-Supported Ways of Using Technologies
> Only accessibility-supported ways of using technologies are relied upon to satisfy the success criteria. Any information or functionality that is provided in a way that is not accessibility supported is also available in a way that is accessibility supported.

Scope: Establishes that a technique only counts toward conformance if it works with assistive
technology; functionality provided only in a non-accessibility-supported way fails unless an
accessible alternative is also available. It does not define "accessibility supported" (the
glossary does).

<span id="s6"></span>
> 5.2.5 Non-Interference
> If technologies are used in a way that is not accessibility supported, or if they are used in a non-conforming way, then they do not block the ability of users to access the rest of the page. In addition, the web page as a whole continues to meet the conformance requirements under each of the following conditions:
> when any technology that is not relied upon is turned on in a user agent,
> when any technology that is not relied upon is turned off in a user agent, and
> when any technology that is not relied upon is not supported by a user agent
> In addition, the following success criteria apply to all content on the page, including content that is not otherwise relied upon to meet conformance, because failure to meet them could interfere with any use of the page:
> 1.4.2 - Audio Control,
> 2.1.2 - No Keyboard Trap,
> 2.3.1 - Three Flashes or Below Threshold, and
> 2.2.2 - Pause, Stop, Hide.

Scope: Establishes the non-interference rule and names the four criteria (1.4.2, 2.1.2, 2.3.1,
2.2.2) that apply to *all* content on a page, including third-party embeds and user-contributed
content not otherwise relied upon. It is the textual basis for requiring autoplay control, no
keyboard traps, no flashing and a pause control on embedded players regardless of who supplies
them.

<span id="s7"></span>
> 5.3.1 Required Components of a Conformance Claim
> Conformance claims are not required. Authors can conform to WCAG 2.2 without making a claim. However, if a conformance claim is made, then the conformance claim must include the following information:
> Date of the claim
> Guidelines title, version and URI "Web Content Accessibility Guidelines 2.2 at https://www.w3.org/TR/WCAG22/"
> Conformance level satisfied: (Level A, AA or AAA)
> A concise description of the web pages, such as a list of URIs for which the claim is made, including whether subdomains are included in the claim.
> A list of the web content technologies relied upon.
> Note 3
> If a conformance logo is used, it would constitute a claim and must be accompanied by the required components of a conformance claim listed above.

Scope: Establishes that a public accessibility statement claiming WCAG 2.2 conformance must
carry all five components: a date, the exact guideline title/version/URI, the level, the pages
covered, and the web content technologies relied upon. A conformance logo itself constitutes a
claim and must be accompanied by those components. A conformance claim is optional; an
inaccurate one is not excused.

<span id="s8"></span>
> 5.4 Statement of Partial Conformance - Third Party Content
> Web pages that will later have additional content added can use a 'statement of partial conformance'. For example, an email program, a blog, an article that allows users to add comments, or applications supporting user-contributed content. Another example would be a page, such as a portal or news site, composed of content aggregated from multiple contributors, or sites that automatically insert content from other sources over time, such as when advertisements are inserted dynamically.
> In these cases, it is not possible to know at the time of original posting what the uncontrolled content of the pages will be. It is important to note that the uncontrolled content can affect the accessibility of the controlled content as well. Two options are available:
> A determination of conformance can be made based on best knowledge. If a page of this type is monitored and repaired (non-conforming content is removed or brought into conformance) within two business days, then a determination or claim of conformance can be made since, except for errors in externally contributed content which are corrected or removed when encountered, the page conforms. No conformance claim can be made if it is not possible to monitor or correct non-conforming content;
> OR
> A "statement of partial conformance" may be made that the page does not conform, but could conform if certain parts were removed. The form of that statement would be, "This page does not conform, but would conform to WCAG 2.2 at level X if the following parts from uncontrolled sources were removed." In addition, the following would also be true of uncontrolled content that is described in the statement of partial conformance:
> It is not content that is under the author's control.
> It is described in a way that users can identify (e.g., they cannot be described as "all parts that we do not control" unless they are clearly marked as such.)

Scope: Establishes WCAG 2.2's own treatment of user-contributed content — creator uploads,
chat, fan pages: either monitor and repair non-conforming contributed content within two
business days (which lets a conformance claim stand), or publish a statement of partial
conformance naming the uncontrolled parts. It does not exempt the platform's own player, chat UI
or upload flows, and it is a WCAG conformance mechanism, not a legal safe harbor. The text is
the same as the WCAG 2.1 provision quoted on the 2.1 conformance card, with "2.2" substituted.

<span id="s9"></span>
> 5.6 Privacy Considerations
> This section is non-normative.
> Success criteria within this specification which the Working Group has identified possible implications for privacy, either by providing protections for end users or which are important for website providers to take in to consideration when implementing features designed to protect user privacy, are listed below. This list reflects the current understanding of the Working Group but other Success criteria may have privacy implications that the Working Group is not aware of at the time of publishing.
> Success criteria within this specification that may relate to privacy are:
> 2.2.6 Timeouts (AAA)
> 3.3.7 Redundant Entry (A)
> 5.7 Security Considerations
> This section is non-normative.
> Success criteria within this specification which the Working Group has identified possible implications for security, either by providing protections for end users or which are important for website providers to take in to consideration when implementing features designed to protect user security, are listed below. This list reflects the current understanding of the Working Group but other Success criteria may have security implications that the Working Group is not aware of at the time of publishing.
> Success criteria within this specification that may relate to security are:
> 1.1.1 Non-text Content (A)
> 1.3.5 Identify Input Purpose (AA)
> 1.4.7 Low or No Background Audio (AAA)
> 2.2.1 Timing Adjustable (A)
> 2.2.5 Re-authenticating (AAA)
> 2.2.6 Timeouts (AAA)
> 2.5.6 Concurrent Input Mechanisms (AAA)
> 3.3.3 Error Suggestion (AA)
> 3.3.7 Redundant Entry (A)
> 3.3.8 Accessible Authentication (Minimum) (AA)
> 3.3.9 Accessible Authentication (Enhanced) (AAA)

Scope: The W3C's own non-normative pointers to where WCAG intersects privacy and security —
notably 1.3.5 (autocomplete purposes on personal-data fields), 2.2.1 (session timeouts),
3.3.8 (authentication) and 3.3.7 (retaining previously entered data). It records the overlap the
Contradictions section returns to between accessibility and data-minimisation instincts; it
imposes no requirement.

<span id="s10"></span>
> Success Criterion 4.1.1 Parsing (Obsolete and removed)
> Note
> This criterion was originally adopted to address problems that assistive technology had directly parsing HTML. Assistive technology no longer has any need to directly parse HTML. Consequently, these problems either no longer exist or are addressed by other criteria. This criterion no longer has utility and is removed.

Scope: The Recommendation page's own statement on 4.1.1 Parsing. It confirms the removal in
2.2 from the second W3C surface (the JSON card carries the same sentence). A WCAG 2.1 AA
conformance set has 30 A + 20 AA = 50 criteria including 4.1.1; the 2.2 AA set has 31 + 24 = 55
excluding it.
