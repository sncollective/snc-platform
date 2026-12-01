---
id: "rgewvvtr-interoperability-for-discovery-and-exposure"
title: "Interoperability for discovery and exposure"
created: "2026-12-01T07:34:43Z"
updated: "2026-12-01T07:34:43Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["federation"]
---
## Intent

The platform is meant to be built with interoperability in mind, for maximum discovery and exposure (`docs/direction.md`). This is about open protocols and portability — it is separate from S/NC being a "federation of services", which describes the creator services themselves. Which protocols and when are undecided.

Horizon: **Next**. This item is parked direction, not a commitment to build. It
replaces 8 separate backlog ideas so the direction is kept in one place.

## State today

An adapter scaffold and a working ActivityPub discovery layer exist; the breadth is unbuilt. The open-questions note folded in here lists what the earlier design left unresolved.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Adapter Architecture** (`8f8r6rst`; built so far: partly). Protocol adapter layer implementing ActivityPub, AT Protocol, Nostr, and Polycentric as pluggable adapters behind a common internal event interface, with a protocol registry for runtime feature-flag control. Bullets to split / …
- **Interoperability** (`4b4v6nvn`; built so far: no). External standards integrations — MusicBrainz/ListenBrainz for music metadata and scrobbling, plus a deferred Matrix governance communications channel via Synapse homeserver. Bullets to split / scope out when this is promoted: - …
- **Federated Identity** (`djcna6gq`; built so far: no). Protocol-specific identity projection layer — WebFinger, DID documents, AT Protocol OAuth, Mastodon OAuth, IndieAuth, NIP-05 verification, Polycentric key linking, and portable identity export — all anchored to the canonical S/NC …
- **Federated Content Distribution** (`y0m4v960`; built so far: no). Pushing S/NC content outward to all enabled protocol networks — ActivityPub outbox dispatchers, AT Protocol PDS mirroring, Nostr NOM events, Polycentric comment anchoring, RSS/Atom syndication, IPFS CID provenance, and …
- **Federated Social Interactions** (`4r6pxfsk`; built so far: no). Cross-protocol social layer — unified reactions, threaded comments, Nostr payments, cross-protocol follows, @-mention resolution, and moderation propagation across ActivityPub, AT Protocol, Nostr, and Polycentric. Bullets to …
- **Streaming-Specific Federation** (`t309hhq4`; built so far: no). Federation features specific to live streaming — ActivityPub go-live notifications (previously free with Owncast, now platform-built in line with the unified streaming server decision), AT Protocol streaming lexicon adoption, and …
- **Data Portability & Export** (`bhma24bb`; built so far: no). Per-protocol and full-archive export formats — ActivityStreams JSON-LD, AT Protocol CAR files, Nostr signed JSON events, Polycentric signed event log, full JSON archive, and scheduled opt-in automated backups. Bullets to split / …
- **Open Questions** (`6ka27ep9`; built so far: n/a). Unresolved design questions that need answers before or during scoping — content gating granularity across protocols, federated comment moderation ownership, and inbound federation policy (open vs. allowlist/blocklist). Bullets …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
