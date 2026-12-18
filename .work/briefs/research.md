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

The synthesis, `.research/studies/<slug>.md`, is the study's durable artifact
and stands on its own: it states its question, bounds, evidence and limits
without citing the item that commissioned it, and a reader need not open the
item to follow it. Keep in the item what the synthesis does not hold, such as
the decisions taken and what remains open. A study under the `counterevidence`
guard or at `standard` or `thorough` rigor gives its synthesis one
`## Contradictions` section recording genuine disagreement and its resolution,
or stating what search found none; one under the `empirical` guard gives it
one `## Local probes` section. Write each as a level-two heading outside
fenced code: the workflow's checks require them there.

Pin each synthesis with its own flag: repeat `--field artifacts=<path>` on
`new` or `set` for every file. Never join paths with a comma;
`--field artifacts=a.md,b.md` is one pattern that names no file, so the checks
that pin `artifacts` cannot resolve their subject.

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

Use `version` instead of `published` for an unversioned-by-date source, and
`source_path` instead of `source_url` for a local source. Give every quoted
span its own clickable anchor and scope note:

```md
<span id="s1"></span>
> The source's exact words.

Scope: what this quotation does and does not establish.
```

Number later spans `s2`, `s3`, and so on. Quote verbatim, keep retrieval and
publication metadata honest, and mark a card `superseded` or `retracted` when
its source should no longer support new work.
