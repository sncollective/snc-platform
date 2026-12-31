# UX exploration

Use the `ux` workflow when the open choice is experiential: visual direction,
design tokens, layout and hierarchy, a multi-screen journey, or tactile
interaction. Choose `direction` for product-wide identity or tokens, `surface`
for one screen or surface, and `flow` for a journey across screens or states.

Keep three kinds of work distinct:

- A discrete contract, policy, or privileged choice that prose can settle goes
  to an `operator` `decision`, or to a direct hold where no operator inbox is
  installed. Do not turn an aesthetic interview into an `operator`
  multiple-choice memo.
- An experiential or visual choice gets a `ux` item. A dependent `dev` UI item
  waits on `<ux-id>@done`, so unrelated implementation can continue and a
  withdrawn exploration does not release implementation.
- Settled implementation and minor extensions of an already-mocked pattern stay
  ordinary `dev` items; another `ux` item is unnecessary when no visual choice
  remains.

The checkout's `.mockups/` tree is the default artifact home for throwaway
HTML, CSS, images, and other mockup media. A project may tailor that directory
in its briefs and `validate-mockups.awk`. Pin selected files, a directory, or
globs in the item's `mockups` field with one repeated `--field mockups=<path>`
per pin on `new` or `set`; never join paths with a comma, because
`--field mockups=a.png,b.png` is one pattern that names no file and leaves the
checks that pin `mockups` unable to resolve their subject. Every selected path
must be a non-empty regular file under the configured mockup tree, and the
selection must include at least one captured raster screenshot (`.png`, `.jpg`,
`.jpeg`, or `.webp`, case-insensitive), not only source markup. Keep the
options, screenshot locations, and proposed or chosen direction in the item's
`## Mockups` section. The screenshot check and person sign-off both follow those
exact bytes, so later artifact or section changes require fresh verification
and sign-off.

Use whatever UX/UI skill or project mockup practice fits the work; this pack
supplies the durable artifact and sign-off contract, not a design method or a
mandatory tool. The `ux-ui` skill in
[https://github.com/nklisch/skills](https://github.com/nklisch/skills) is one
optional companion for conversational interviewing, visual mockups, and
screenshot capture.
