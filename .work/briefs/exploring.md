# Exploring UX

Read the item, existing `.mockups/`, and the project's current visual system
before creating anything. Treat locked tokens, signed-off components, and
established interaction patterns as contracts: reuse them and never overwrite
them without explicit confirmation. Inspect prior mockups and screenshots when
they answer the new question.

Interview conversationally only while an answer changes what gets made. Establish
the audience, use context, desired feel, and interaction priorities as needed;
do not run a fixed questionnaire. A new or unlocked visual direction or token
system needs an interactive UX session with the operator. During an autonomous
run without an interactive operator, pause and report that need rather than
inventing aesthetic taste or filing a prose `operator` multiple-choice memo.
The orchestrator may queue an interactive-session task; it is not a request for
a text-only design decision.

Once direction and tokens are locked, concrete visual options may be drafted
without another interview. Make genuinely distinct options where the item asks
for comparison, rather than superficial color variations. Use the project's
UX/UI skill or mockup practice, keep sources under `.mockups/`, and capture a
non-empty raster screenshot of each option that will be judged. Screenshots are
the alignment record: an HTML or CSS file alone does not show the rendered
result.

Pin the relevant `.mockups/` files, directory, or globs in `mockups` as the
`ux` base brief describes. Record in `## Mockups` the options and their
screenshot paths, relevant interview answers, and the proposed or chosen
direction, including any hybrid to be reviewed. Then return the work report;
the orchestrator submits the item for the mechanical mockup check and `person`
`signoff`. When sign-off fails, the returned feedback is the rework: revise the
artifacts and summary against it and report again. Once it passes, the
orchestrator closes the item at `done` and releases dependent `dev` work.
