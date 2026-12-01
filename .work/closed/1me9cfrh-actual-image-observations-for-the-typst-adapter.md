---
id: "1me9cfrh-actual-image-observations-for-the-typst-adapter"
title: "Actual image observations for the Typst adapter"
created: "2026-12-01T01:07:59Z"
updated: "2026-12-01T07:39:04Z"
workflow: "dev"
stage: "withdrawn"
domain: ["press"]
---
The first contained Typst adapter can use approved local image assets and report
real resource failures, but it does not claim a per-image placement/natural-pixel
collector. Its images observation remains not observed; callers requiring that
observation fail closed. CSS's existing DOM/image capture is not automatically
portable to Typst.

Useful later work: collect actual image readiness and placement from a verified
Typst observation surface, distinguishing declared width, supplied/read bytes,
decoded dimensions and final placement. Do not substitute package declarations
or fresh measurements under the wrong style context as actual rendered boxes.
Package asset hashes, permissions and missing-resource failures remain required
now; they are not deferred by this observation gap.
