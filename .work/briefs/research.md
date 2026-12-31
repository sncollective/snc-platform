# Research

Match the investigation to the question. A conversational lookup expected to
take two to five minutes stays in the conversation or scoping discussion; do
not mint an item for it. Use `scout` for a bounded feasibility or landscape
pass, `study` for one investigation with cited artifacts, and `campaign` when
separate child investigations need coordination.

Keep the question, bounds, and stopping condition visible in the item. Record
the searches and dead ends concisely in the work report so a reader can tell
what was actually examined. If a broken premise makes the accepted question
impossible to answer, stop early with a `stuck` account and the evidence
rather than manufacturing a synthesis.

The synthesis is the study's durable artifact and stands on its own. Use a flat
`.research/studies/<slug>.md` path or nest campaign syntheses as
`.research/studies/<campaign>/<slug>.md`. It states its question, bounds,
evidence and limits without citing the item that commissioned it, and a reader
need not open the item to follow it. Keep in the item what the synthesis does
not hold, such as the decisions taken and what remains open. A study under the
`counterevidence` guard or at `standard` or `thorough` rigor gives its
synthesis one `## Contradictions` section. Frame each disagreement around the
question both sources address: distinguish incompatible answers to that shared
question from divergences of scope or research purpose, then record the
resolution or state what search found none. One under the `empirical` guard
gives it one `## Local probes` section. Write each as a level-two heading
outside fenced code: the workflow's checks require them there.

Pin each synthesis with its own flag: repeat `--field artifacts=<path>` on
`new` or `set` for every file. Never join paths with a comma;
`--field artifacts=a.md,b.md` is one pattern that names no file, so the checks
that pin `artifacts` cannot resolve their subject.

When a completed synthesis grounds downstream work, the operator confirms the
handoff before a `.work/` item is created or updated. Connect that item to the
research item with `--relation grounded-by=<research-id>` (or the project's
relation name) and put clickable `.research/studies/<path>#<anchor>` links in
its `## Evidence` section. Leave the synthesis unchanged: it stands on its own
rather than citing the downstream items it informs.

A study or campaign synthesis cites source-card spans directly as its primary
evidence. A source card is `.research/sources/<handle>.md` with frontmatter
like this:

```yaml
---
kind: source
fetched: 2026-01-02T00:00:00Z
published: 2026-01-01
source_url: https://example.org/source
status: active
---
```

Use `version` instead of `published` for an unversioned-by-date source,
`edition` for a particular edition of a work, and `published: undated` when a
web page or other source has no publication date. The check requires `fetched`
plus at least one of `published`, `version`, or `edition`. Use `source_path`
instead of `source_url` for a local source. Give every evidence span its own
clickable anchor and scope note:

```md
<span id="s1"></span>
> The source's exact words.

Scope: what this quotation does and does not establish.
```

Number later spans `s2`, `s3`, and so on. Quote verbatim by default, keep
retrieval and publication metadata honest, and mark a card `superseded` or
`retracted` when its source should no longer support new work.

Optional `span_mode` records `verbatim` (the default), `paraphrase`,
`clean-room`, or `pii-redacted`; every non-verbatim mode requires a nonempty
`span_mode_reason`. Optional `access` records `full` (the default), `partial`,
`abstract-only`, or `metadata-only`. When a card mixes modes, set its
`span_mode` to the strictest non-verbatim mode present and explain that choice
in `span_mode_reason`; mark each affected span inline, for example
`[paraphrase — <reason>]`, beside its `Scope:` note. The citation check
validates these frontmatter values, not the inline prose. Carry each span's
mode and reduced-confidence or partial-access qualifier onto every synthesis
claim that depends on it.
