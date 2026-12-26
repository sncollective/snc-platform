---
kind: source
fetched: 2026-12-26T13:55:00Z
published: 2025-05-06
source_url: https://www.w3.org/TR/WCAG21/
status: active
---

# W3C — Web Content Accessibility Guidelines (WCAG) 2.1 (W3C Recommendation, dated 06 May 2025)

Retrieval note: Fetched directly as HTML from w3.org on 2026-12-26 UTC (HTTP 200). The page's
`<time>` element reads "06 May 2025", i.e. the current edited Recommendation edition of WCAG 2.1
(first published 5 June 2018). WCAG 2.1 Level AA is the technical standard named in the U.S. DOJ's
Title II web rule (see the DOJ fact sheet card). Quoted verbatim with whitespace normalised.

<span id="s1"></span>
> 5.2.1 Conformance Level
> One of the following levels of conformance is met in full.
> For Level A conformance (the minimum level of conformance), the web page satisfies all the Level A success criteria, or a conforming alternate version is provided.
> For Level AA conformance, the web page satisfies all the Level A and Level AA success criteria, or a Level AA conforming alternate version is provided.

Scope: Establishes what "WCAG 2.1 AA" means: every Level A and Level AA success criterion is met,
in full. It is an all-or-nothing conformance level per page; the text does not provide for partial
AA conformance claims.

<span id="s2"></span>
> 5.2.2 Full pages
> Conformance (and conformance level) is for full web page(s) only, and cannot be achieved if part of a web page is excluded.
> Note 2 — Authors of web pages that cannot conform due to content outside of the author's control may consider a Statement of Partial Conformance.
> Note 3 — A full page includes each variation of the page that is automatically presented by the page for various screen sizes (e.g. variations in a responsive web page).

Scope: Establishes that conformance is assessed per full page, including every responsive
variation, and that content outside the author's control is handled through a Statement of
Partial Conformance rather than exclusion. What such a statement involves is in [s5](#s5).

<span id="s3"></span>
> 5.2.3 Complete processes
> When a web page is one of a series of web pages presenting a process (i.e., a sequence of steps that need to be completed in order to accomplish an activity), all web pages in the process conform at the specified level or better. (Conformance is not possible at a particular level if any page in the process does not conform at that level or better.)

Scope: Establishes that an activity such as "sign in → pick a plan → check out" must conform across
every step. The criterion speaks of web pages in the process; it does not reach a
third-party-hosted page on another origin, which the partial-conformance mechanism (5.4)
addresses.

<span id="s4"></span>
> 5.2.4 Only Accessibility-Supported Ways of Using Technologies
> Only accessibility-supported ways of using technologies are relied upon to satisfy the success criteria. Any information or functionality that is provided in a way that is not accessibility supported is also available in a way that is accessibility supported.

Scope: Establishes that a technique only counts toward conformance if it works with assistive
technology; functionality provided only in a non-accessibility-supported way fails unless an
accessible alternative is also available. Does not define "accessibility supported" (the
glossary does).

<span id="s5"></span>
> 5.4 Statement of Partial Conformance - Third Party Content
> Sometimes, Web pages are created that will later have additional content added to them. For example, an email program, a blog, an article that allows users to add comments, or applications supporting user-contributed content. Another example would be a page, such as a portal or news site, composed of content aggregated from multiple contributors, or sites that automatically insert content from other sources over time, such as when advertisements are inserted dynamically.
> In these cases, it is not possible to know at the time of original posting what the uncontrolled content of the pages will be. It is important to note that the uncontrolled content can affect the accessibility of the controlled content as well. Two options are available:
> A determination of conformance can be made based on best knowledge. If a page of this type is monitored and repaired (non-conforming content is removed or brought into conformance) within two business days, then a determination or claim of conformance can be made since, except for errors in externally contributed content which are corrected or removed when encountered, the page conforms. No conformance claim can be made if it is not possible to monitor or correct non-conforming content; OR
> A "statement of partial conformance" may be made that the page does not conform, but could conform if certain parts were removed.

Scope: Establishes the W3C's own treatment of user-contributed content — directly relevant to
creator uploads, chat and fan pages: either monitor and repair non-conforming contributed
content within two business days (which lets a conformance claim stand), or publish a statement
of partial conformance. It does not exempt the platform's own player, chat UI or upload flows,
and it is a WCAG conformance mechanism, not a legal safe harbor.
