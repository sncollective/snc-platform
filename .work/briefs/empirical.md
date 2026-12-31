# Empirical guard

Where a claim about behavior can be exercised locally, record `## Local probes`
in the study's flat `.research/studies/<slug>.md` or nested
`.research/studies/<campaign>/<slug>.md` synthesis, outside fenced code.
The synthesis stands on its own: a reader finds each probe there without the
work item. For each probe give the exact command, required local setup,
expected observation, and actual result. Make the smallest reproducible probe
that distinguishes the claim from a plausible alternative; a quotation about
behavior is not a substitute for running it.

Keep probes deterministic and record relevant versions or platform limits in
the work report. If a claim cannot be tested locally, say why and narrow the
claim instead of presenting an unrun command as evidence. The workflow's
`local-probes` check requires the section in every pinned synthesis; it checks
that the section exists, not that the probes prove what they claim.

To review the guard, check that each probe distinguishes its claim from a
plausible alternative, that the recorded result is what its command produces,
and that a claim left unprobed is narrowed or justified. Prefix a finding about
a probe with `[empirical]`.
