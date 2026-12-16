---
kind: source
fetched: 2026-12-11T00:58:54Z
version: "FSF GPL FAQ & AGPL-3.0 Section 13 legal commentary summaries (retrieved via search 2026-12-11)"
source_url: https://www.gnu.org/licenses/gpl-faq.html
status: active
---

# GPL Program Output vs. AGPL-3.0 Section 13 Remote Network Interaction

Retrieval note: Batch search grounding retrieved on 2026-12-11 UTC across `gnu.org` (FSF GPL FAQ) and third-party open-source compliance explanations (`safeguard.sh`, `aberlawfirm.com`, `opensource.com`). Informational synthesis only — not formal legal advice.

<span id="s1"></span>
> [Search-retrieved summary — FSF GPL FAQ (`gnu.org`)]: Under standard copyright and the FSF GPL FAQ, the GPL generally does not govern the output produced by running a GPL-covered program (such as compiled binaries, rendered media, or generated artwork), provided the program does not copy substantial GPL-licensed code or templates of itself into that output.

Scope: Establishes why running GPL-licensed CLI tools (`didder`, GIMP 3, Debian's `--enable-gpl` FFmpeg) internally to batch-render artwork does not encumber the output PNGs/PDFs themselves.

<span id="s2"></span>
> [Search-retrieved summary — GPL vs. AGPL-3.0 Section 13 compliance analyses (`safeguard.sh`, `aberlawfirm.com`, `opensource.com`)]: Standard GPL source-disclosure duties trigger on distribution (conveying copies to third parties), meaning internal server execution without external binary distribution does not ordinarily trigger GPL source release. By contrast, AGPL-3.0 Section 13 ("Remote Network Interaction") requires that if you modify an AGPL-covered program and allow users to interact with it remotely through a computer network, you must prominently offer all interacting network users the Corresponding Source of the modified version at no charge. While unmodified execution and strictly internal-organization network boundaries are treated as nuanced edge cases, compliance teams treat network-accessible AGPL services cautiously whenever external users interact with the pipeline over a network.

Scope: Explains the operational difference between GPL (distribution-triggered) and AGPL-3.0 Section 13 (remote network interaction when modified) for internal LAN/VLAN LXC services backing a public web platform. Flags borderline network-interaction boundaries for legal counsel rather than offering formal legal advice.
