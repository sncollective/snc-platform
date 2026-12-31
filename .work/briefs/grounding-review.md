# Grounding review

Use a reviewer from a different model family when one is available, and retain
the reviewer-supplied `actual_model` claim. Read the synthesis beside the cited
`#s<N>` spans and each source's scope bounds. Check that every material claim
follows from the cited evidence, that primary sources outrank
commentary, and that compared numbers use the same units, population, period,
and method. Check retrieval and publication metadata where freshness matters,
including an undated publication or a cited edition. For each non-verbatim
span, check its `span_mode`, reason, inline label, and scope; where access is
not full, check that every dependent claim retains the partial-access or
reduced-confidence qualifier. The mechanical check validates frontmatter and
anchors, not those prose qualifications.

When `previous-review` is present with no substantive change to the item's
question, bounds, or `Acceptance` and no newly added sources, verify the prior
blocking findings and inspect only the revised claims, citations, and their
direct blast radius rather than re-auditing untouched sections from scratch.
The bounded `previous-review` re-check applies equally when the prior
`grounding` review already passed and re-ran only because a sibling review's
edits touched the artifact; inspect those edits and their direct blast radius
under the same bounds.

When `counterevidence` applies, use the synthesis links and the work report's
search trail to identify and read every source card gathered for the study, not
only the spans the synthesis selected. Look for omitted
disconfirming results, repeated claims tracing to one origin, and sources that
merely echo each other. Require the search trail and synthesis bounds to record
plausible sources examined and intentionally excluded with reasons (PRISMA 16b)
alongside dead ends. If the review examines and excludes additional plausible
sources, record them and their reasons in the review findings too. Require
`## Contradictions` in the synthesis to frame each disagreement around a shared
question, distinguish incompatible answers from scope or research-purpose
divergences, and record the resolution or state what search found none; the
workflow's check verifies only that the section exists, so judge whether it is
honest.

Every blocking finding must break one of the five declared grounding
categories (`[grounding]`, `[primary-source]`, `[comparability]`,
`[contradiction]`, or `[freshness]`) or `Acceptance`; stylistic or phrasing
observations that threaten none of them are verdict-neutral and do not fail
the review.

Prefix each finding with the useful category: `[grounding]` for unsupported or
out-of-scope claims, `[primary-source]` for indirect evidence or synthesis
laundering, `[comparability]` for unlike measurements, `[contradiction]` for
missing or mishandled counterevidence, and `[freshness]` for stale, superseded,
or retracted support. Give the artifact and span, the failed claim, and a pass
or fail verdict.
