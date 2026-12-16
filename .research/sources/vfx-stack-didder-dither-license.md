---
kind: source
fetched: 2026-12-11T00:58:54Z
version: "makeworld-the-better-one/didder & dither repository license summaries (retrieved via search 2026-12-11)"
source_url: https://github.com/makeworld-the-better-one/didder
status: active
---

# `didder` CLI & `dither` Go Library — License Terms (`GPL-3.0` vs. `MPL-2.0`)

Retrieval note: Batch search grounding retrieved on 2026-12-11 UTC across GitHub repository metadata for `makeworld-the-better-one/didder` and `makeworld-the-better-one/dither`. Exact `LICENSE` file blob paths sat behind search grounding redirects and were not directly crawled.

<span id="s1"></span>
> [Search-retrieved summary — GitHub (`github.com/makeworld-the-better-one/didder`)]: The command-line image dithering utility `didder` (`makeworld-the-better-one/didder` / `makew0rld/didder`) is licensed under the GNU General Public License v3.0 (`GPL-3.0`). Under GPL-3.0 strong copyleft, distributing a derivative application that incorporates or links `didder`'s code requires releasing the combined distributed work under GPL-3.0.

Scope: Establishes that the `didder` CLI tool is GPL-3.0 (not MIT or Apache-2.0). Does not claim GPL-3.0 restricts artwork images output by running the CLI internally.

<span id="s2"></span>
> [Search-retrieved summary — GitHub (`github.com/makeworld-the-better-one/dither`)]: The underlying Go image dithering library `makeworld-the-better-one/dither` (used under the hood by `didder` for linearized color and luminance-weighted dithering) is licensed under the Mozilla Public License 2.0 (`MPL-2.0`), not MIT. MPL-2.0 is a file-level weak copyleft license that permits static or dynamic linking in proprietary or closed-source commercial software, provided any modifications to existing MPL-2.0 library files themselves remain under MPL-2.0.

Scope: Distinguishes the underlying `dither` Go library (`MPL-2.0`) from the `didder` CLI (`GPL-3.0`), establishing an embeddable weak-copyleft alternative when a distributed Go binary cannot adopt GPL-3.0.
