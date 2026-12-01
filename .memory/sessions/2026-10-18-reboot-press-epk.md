# Reboot handoff — platform / Animal Future release EPK

Checkpoint: 2026-10-18, approximately 11:40 MDT, at fleet/operator request.
**HOLD: no new work until operator resumes. Do not reboot or terminate this session.**

**Recovery override recorded November 3:** Liquidsoap is now intentionally stopped
for operator-authorized quiet-box measurements. Do not start it during general
recovery/bootstrap without explicit operator restart direction. See
[the Liquidsoap hold](2026-11-03-liquidsoap-operator-pause.md). The operator lifted that
hold on 2026-12-01.

No model/config changes were made. Repo was clean on detached HEAD `f86a1242`
before this handoff commit; no pushes were performed.

## Immediate resume action

1. Read this handoff, then inspect `git status --short` and the current date.
2. Reconfirm the operator's latest picture/actual-render approval with the Animal
   Future campaign resident (discover its current address with `list_peers`).
   Last known state on October 13: **three verified candidates; NO winner or
   final-send approval; seed/persist pass pending**. Campaign peers were absent
   from the October 18 checkpoint inventory. Do not infer that their state has
   remained unchanged during the five-day pause. October 15 is now past.
3. Until an explicit pick/resume arrives, stay idle. Do not run autopilot, resume
   the parked crop feature, regenerate candidates, seed/publish, or push.
4. On an authorized persist pass, reconcile the selected candidate's exact inputs,
   the issued identifiers below, and the boundary between frozen PDF and public
   endpoint. **Seed-only changes cannot reproduce the approved runtime layout.**

## Durable local checkpoint (outside `/tmp`)

`.memory/scratchpad/reboot-2026-10-18-press-epk/`

This is an intentional reboot-preservation bundle: **retain until operator
accepts a successor checkpoint**, rather than treating it as disposable scratch.
It is gitignored/local-only, but lives on the project filesystem, not `/tmp`.
The tracked handoff is this file. Preserve the bundle if migrating the checkout.

Contents:
- `epk-s03-sweep/`: render recipes, exact input JSON, asset manifests, delivery
  JPGs, past diagnostic artifacts, and current reporting renders.
- `epk-qr-check/`: isolated `jsqr` / `pngjs` dependencies used for actual PDF QR
  decoding (no repo dependency was added).
- `decode-epk-qrs.cjs`, `prepare-epk-s03-photos.py`.
- `final-candidates/`: exact latest three verified PDFs/PNGs plus current INTERIM
  and accent evidence receipts, frozen independently of the campaign directory.
- `CHECKPOINT-MANIFEST.json`: per-file SHA-256 and size inventory. At copy time,
  all three final PDF hashes matched their verification receipt.

The main deliverables also remain in the campaign checkout:
`/home/agent/projects/SNC/records/animal-future/deliverables/output/`

- `its-a-scam-epk-INTERIM-R1-BandShow1.{pdf,png}`
- `its-a-scam-epk-INTERIM-R2-BandShow2.{pdf,png}`
- `its-a-scam-epk-INTERIM-R3-BandShow2-Pedals2.{pdf,png}`
- `its-a-scam-epk-INTERIM-evidence.json`
- `its-a-scam-epk-accent-evidence.json`

The frozen/current receipt's generated timestamp is October 13. Older TRY,
PROBE, and paragraph-fit artifacts are diagnostics, not the current candidates.

## Current exact treatment

- **R1:** BandShow1 hero; corrected JarodCharlesShow1 portrait RIGHT.
- **R2:** BandShow2 hero; corrected JarodCharlesShow1 portrait RIGHT.
- **R3:** BandShow2 hero; original unrotated/ungraded Pedals2 pedalboard LEFT.
- Both photos credited **Ariana Cord**, operator-confirmed. Corrected people
  photo is campaign-supplied, byte-identical upload; its declared grade and all
  storage keys/hashes are in the receipt. Original files remain untouched.
- Light theme. Hero delivery 1650×1100, no source crop; display band 528×329 CSS
  px, filter OFF, `object-position:center center`. This is a **deliberate 23px
  vertical cover crop** from a 352px full-native-height image (11.5px top/bottom,
  ~6.534% total), NOT full-frame output. Center remained the proposed review
  anchor; operator can still choose differently.
- Body crop: `{x:0.02779,y:0,width:0.94442,height:1}`. Legacy body raster cap
  413×656 remains; it was not silently repaired by these recipes.
- Full original **operator B** story: 457 characters, one intentionally authored
  paragraph with an explicit period inside `“You try.”` before the album sentence.
  It occupies FIVE lines / 85px. Exact text is in each saved release input.
  This supersedes the rejected accidental run-on and the separate-paragraph trial.
- Curly-quoted song title, `You try.`, and album title use red emphasis. All three
  accent spans have `white-space:nowrap`; `Survived By` stays whole on the last line.
- One large `You try` pull. No album row in the hero. Catalog number and duration
  are null by operator decision; header facts show date + genre only.
- Footer and QR destination:
  `https://distrokid.com/hyperfollow/animalfuture1/its-a-scam`
- Full-width 1px neutral upper divider matches the lower footer rule. Support
  allocation is 7px total: 1px rule + 3px above content + 3px below content.
  `.support` has padding-top 4px, padding-bottom 3px, margin-top 6px. Both photo
  and credits have exactly 3px clear inset between their box and each rule.
  Footer padding is 6px top / 8px bottom.
- **Extremely tight: only 0.234375 CSS px extra gap beyond declared margins.**
  No spare text capacity should be inferred. Reverify any content/layout change.

## Verification completed on October 13

All three: one 396×612pt half-Letter PDF; fit:true; exact full-copy extraction;
Node production-renderer vs native-Bun reporting render pixel-identical at 1600px
page height; unchanged image boxes after nowrap; three accents each one DOM client
rect and one extracted PDF line. Actual PDF rasters at 300dpi decode with jsqr to
exact HyperFollow URL. This is not a physical phone/printed-sheet qualification or
an external-site availability check.

Latest vision worker `653fd264-e883-42c` (Sol) read all current PNGs, using source
crops where necessary: intact nonbreaking red phrases, natural five-line flow,
no visible clipping/overlap/footer problem, balanced support and correct photo
sides. No winner or operator approval was implied.

## Persistence boundary — do not lose this

Only `epkBodyPhotoSide?: "left" | "right"` is implemented as a permanent release
input. Omission preserves left. Implementation `78bcc907`, bounded review
`1f8c76d0`, archived story at
`.work/archive/stories/press-release-epk-body-photo-side.md`.
Shared/API suites, API integration (87 tests), and typechecks passed; running
OpenAPI exposed the field on October 13.

Hero ratio/filter/crop anchoring, compact margins, balanced divider, and nowrap
are **declared runtime recipe overrides**, not persisted product settings.
Neither the ordinary public PDF endpoint nor the campaign's usual fetch script
reproduces this treatment merely by updating the seed. Do not overwrite a chosen
artifact through that old path and call it the same approved layout.

No seed, published release content, or global template was changed during the
candidate work. A chosen PDF may be retained as an approved frozen artifact;
permanent parameter implementation requires separate authorization.

Pending identifiers for the selected seed pass (operator supplied):
- ISRC: **QTA2W2636835**
- UPC: **700566168021**

Saved candidate release objects still derive from earlier null identifier values;
merge the above deliberately on the authorized persist pass. Remove the stale
pending-issuance comment then. These fields are not displayed by the current EPK.
Campaign owns the copy/asset-selection and seed/publish coordination.

## Parked work

- `.work/active/features/press-release-epk-editorial-crop-fidelity.md`: **explicit
  operator hold at drafting**. Preserve slot-ratio policy, bounded consumable
  margins, per-release controls, and nonbreaking-emphasis guidance. No resume
  without operator direction.
- `.work/backlog/idea-press-report-tsx-serialization.md`: reporting callback hits
  `__name is not defined` under Node+tsx. Reporting runs under native Bun; actual
  production Node rendering was independently verified. Do not confuse them.
- `.work/backlog/idea-press-story-paragraph-structure.md`: `truncateAtWord()`
  collapses whitespace even below the cap, then the EPK uses a single `<p>`.
  True two-paragraph layout cost five lines, not the apparent four-line continuous
  proof. Current B deliberately chooses one paragraph; the product issue remains.

## Services and reboot care

Checkpoint tool registry: **no background jobs or monitors registered**. All
render/verification workers completed; no agent-owned server/watch process to
stop. No technical agent-job reboot blocker identified.

Observed online: PM2 `api`, `web`, `web-staging`; platform Docker containers
`snc-postgres`, `snc-garage`, `snc-imgproxy`, `snc-tusd`, `snc-mailpit`,
`snc-srs`, `snc-liquidsoap`, `platform-caddy-1`. Most report healthy. Do not
remove volumes or reseed. Reboot interrupts these services, including streaming;
**human/live-stream activity was not audited** and requires operator/fleet outage
coordination. No services were stopped or restarted for this checkpoint.

Fleet supplied these manual recovery flags after the initial checkpoint:

- `snc-postgres` has restart policy **no**: explicitly start it and wait for
  healthy state under fleet coordination before bringing dependent applications up.
- PM2 has **no boot unit**. Its stale September 26 dump includes an absent wiki
  process. **Do not blindly run `pm2 resurrect`.**
- After dependencies are ready and the operator resumes, coordinate this exact
  application start with fleet from the platform root:
  `pm2 start ecosystem.config.cjs --only api,web,web-staging`.
- Inspect service state first; do not start duplicate processes. The generic
  `scripts/dev/start-dev.sh` bootstrap is not a substitute for these recovery
  checks and must not be launched blindly against the stale PM2 dump.

These are post-resume instructions, not actions performed during checkpoint.
No recovery commands, recipes, or new jobs were started.

## Recipe recovery — only when an authorized regeneration is needed

Restore the checkpoint's `epk-s03-sweep/`, `epk-qr-check/`, and decoder/preparation
scripts to their original `/tmp/` locations; avoid overwriting newer work without
checking hashes/state. The recipes contain those absolute scratch paths.

Copy `epk-s03-sweep/render-epk-interim.mts` and `audit-epk-accents.mts` into
`apps/api/` as their former `*.tmp.mts` names because imports are relative to that
workspace. Then, only on explicit regeneration authorization, from `apps/api/`:

```sh
EPK_NATIVE_REPORT=1 bun --preload ./src/env.ts render-epk-interim.tmp.mts
bun --preload ./src/env.ts audit-epk-accents.tmp.mts
node --import tsx --import ./src/env.ts render-epk-interim.tmp.mts
```

Run sequentially with `&&` and through the background tool. The first two commands
are fit/span gates; **do not run the final command on a failed gate**. They overwrite
candidate receipts/PDFs and are not initialization steps. Recreate PDF PNGs/text,
repeat QR decoding and fresh vision validation before another completion claim.
Do not open `.env*`; the sanctioned env loader reads configuration privately.
