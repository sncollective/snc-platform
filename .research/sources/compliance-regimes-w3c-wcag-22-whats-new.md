---
kind: source
fetched: 2026-12-26T13:55:00Z
published: 2024-12-12
source_url: https://www.w3.org/TR/WCAG22/
status: active
---

# W3C — Web Content Accessibility Guidelines (WCAG) 2.2 (W3C Recommendation, dated 12 December 2024) and "What's New in WCAG 2.2"

Retrieval note: Fetched directly as HTML from w3.org on 2026-12-26 UTC (HTTP 200): the WCAG 2.2
Recommendation page (`/TR/WCAG22/`, `<time>` 12 December 2024; first published 5 October 2023)
and the WAI explainer page `/WAI/standards-guidelines/wcag/new-in-22/`. Quoted verbatim.

<span id="s1"></span>
> WCAG 2.2 was published as a "W3C Recommendation" web standard on 5 October 2023.
> WCAG 2.2 provides 9 additional success criteria since WCAG 2.1. They are introduced on this page.
> The 2.0 and 2.1 success criteria are essentially the same in 2.2, with one exception: 4.1.1 Parsing is obsolete and removed from WCAG 2.2.

Scope: Establishes the relationship between 2.1 and 2.2: nine additions and one removal, so a
2.1 AA page is six criteria short of 2.2 AA (the six new A/AA criteria listed in [s2](#s2)). The
DOJ Title II rule names 2.1 AA, not 2.2; whether to adopt 2.2 is a policy choice the synthesis
makes explicitly.

<span id="s2"></span>
> 2.4.11 Focus Not Obscured (Minimum) (AA)
> 2.4.12 Focus Not Obscured (Enhanced) (AAA)
> 2.4.13 Focus Appearance (AAA)
> 2.5.7 Dragging Movements (AA)
> 2.5.8 Target Size (Minimum) (AA)
> 3.2.6 Consistent Help (A)
> 3.3.7 Redundant Entry (A)
> 3.3.8 Accessible Authentication (Minimum) (AA)
> 3.3.9 Accessible Authentication (Enhanced) (AAA)

Scope: The complete list of new criteria with their levels. Six are A or AA (2.4.11, 2.5.7,
2.5.8, 3.2.6, 3.3.7, 3.3.8) and therefore enter the AA conformance set in 2.2.

<span id="s3"></span>
> Success Criterion 2.4.11 Focus Not Obscured (Minimum) (Level AA) New
> When a user interface component receives keyboard focus, the component is not entirely hidden due to author-created content.

Scope: Establishes the 2.2 AA requirement that a focused component is never completely hidden by
author-created content (e.g. a sticky banner or cookie bar). Relevant to any fixed-position UI
S/NC renders; the criterion allows partial obscuring at AA.

<span id="s4"></span>
> Success Criterion 2.5.8 Target Size (Minimum) (Level AA) New
> The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when: Spacing — Undersized targets (those less than 24 by 24 CSS pixels) are positioned so that if a 24 CSS pixel diameter circle is centered on the bounding box of each, the circles do not intersect another target or the circle for another undersized target; Equivalent — The function can be achieved through a different control on the same page that meets this criterion; …

Scope: Establishes the 24×24 CSS-pixel target floor with a spacing exception and an
equivalent-control exception (the quote is cut after the "Equivalent" exception; "Inline",
"User agent control" and "Essential" exceptions follow). The numeric floor is lower than the
44×44 often cited from platform guidelines; that figure is not in WCAG.

<span id="s5"></span>
> Success Criterion 3.3.8 Accessible Authentication (Minimum) (Level AA) New
> A cognitive function test (such as remembering a password or solving a puzzle) is not required for any step in an authentication process unless that step provides at least one of the following: Alternative — Another authentication method that does not rely on a cognitive function test. Mechanism — A mechanism is available to assist the user in completing the cognitive function test. Object Recognition — The cognitive function test is to recognize objects. Personal Content — The cognitive function test is to identify non-text content the user provided to the website.

Scope: Establishes the 2.2 AA authentication rule. For an email one-time-code sign-in the
question is whether the step offers an assistive "mechanism" (e.g. paste or autofill of the
code) or a non-cognitive-test alternative; the criterion's text does not name paste or OTP, so
applying it to an OTP flow is the synthesis's reading and must be checked against the
Understanding document or by testing.

<span id="s6"></span>
> 3.3.8 Accessible Authentication (Minimum) (AA) — In brief: What to do — Don't make people solve, recall, or transcribe something to log in.

Scope: The explainer's plain-language gloss of 3.3.8, which is what makes "transcribe a code"
relevant to OTP flows. It is explanatory, not normative; the normative text is [s5](#s5).

<span id="s7"></span>
> 3.2.6 Consistent Help (A) — In brief: What to do — Put help in the same place when it is on multiple pages.
> 3.3.7 Redundant Entry (Level A) New — Information previously entered by or provided to the user that is required to be entered again in the same process is either: auto-populated, or available for the user to select. Except when: re-entering the information is essential, the information is required to ensure the security of the content, or previously entered information is no longer valid.

Scope: Glosses two new Level A criteria relevant to multi-step forms (checkout, studio inquiry,
upload): repeated help mechanisms keep their relative position, and previously entered
information is auto-populated or selectable rather than retyped, subject to the three listed
exceptions. The 3.3.7 text is the normative text from the Recommendation page; the 3.2.6 line is
the explainer's gloss.
