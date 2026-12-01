---
id: "z6d8ya4x-s-nc-tv-parity-chat-and-engagement"
title: "S/NC TV parity: chat and engagement"
created: "2026-12-01T07:34:17Z"
updated: "2026-12-01T07:34:17Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["streaming","community"]
---
## Intent

The goal for S/NC TV is to reach parity with YouTube and Twitch, so that S/NC is the first-class destination rather than the simulcasts (`docs/direction.md`). This theme is the part of parity that covers what viewers and creators do together during a stream: reactions, polls, commands, emotes, raids, hosting, supporter recognition, moderation and bots.

Horizon: **Next**. This item is parked direction, not a commitment to build. It
replaces 10 separate backlog ideas so the direction is kept in one place.

## State today

Chat, basic moderation mechanics and patron badges are already shipped; several ideas here extend them rather than start from nothing.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Chat Reactions, Polls, and Chat Commands** (`82w5jhbg`; built so far: partly; first recorded 2026-04-21). Interactive live chat features: emoji reactions on messages, real-time polls (creator-initiated, viewer-respondable), and a chat command system (e.g., `!uptime`, `!socials`, custom creator commands). All require WebSocket …
- **Live Chat Moderation — governance, transparency & viewer-safety layer** (`nnhxvrfv`; built so far: partly; first recorded 2026-04-21). Scope reframed 2026-06-18. The core moderation *mechanics* — slow mode, timeouts, bans, word filters, server-enforced with a moderator UI — shipped in 0.3.0 (`feature-chat-moderation`). This item now tracks only what 0.3.0 did …
- **Custom Emotes** (`90ry77mz`; built so far: no). Platform-wide and creator-specific custom emotes in live chat. Platform-wide emotes are available to all; creator-specific emotes are uploaded by creators and scoped to their channel. Requires emote upload/management UI, storage …
- **Raids** (`c0n47g5r`; built so far: no). Allow a creator to redirect their live viewers to another channel at stream end (or mid-stream). Natural fit for the TV model's multi-channel architecture — when one creator wraps, they can send their audience to another live …
- **Creator-to-creator hosting (presentation re-point, viewer layer)** (`jzfsmz3b`; built so far: no). A creator's public page, when that creator is offline, displays another creator's live stream — Twitch-style "hosting." The viewer lands on creator A's page and sees creator B's broadcast embedded, with attribution. This is a …
- **Channel Points / Engagement Currency** (`jz6v3f1k`; built so far: no). A per-channel engagement currency that viewers earn by watching and participating. Points can be redeemed for channel rewards defined by the creator (e.g., highlight a message, request a song, unlock an emote). Requires a points …
- **Patron Highlights and Supporter Shoutouts** (`d4f8rns1`; built so far: no). Surface patron activity during live streams: highlight new subscribers/patrons in chat with a distinct visual treatment, give creators a one-click "shoutout" action to thank a supporter on stream, and show a supporter leaderboard …
- **Patron/Sub badges — icon variant** (`yvh9w1v8`; built so far: no; first recorded 2026-04-22). Currently chat badges render as text pills ("Patron", "Sub") per the shipped `patron-badges` feature spec. Surfaced 2026-04-22 during feature review: an icon variant (e.g. lucide `badge-check` / `star` / `gem`) would be more …
- **Chatbot Integration Support** (`sjxj4m3c`; built so far: no). Allow creators to connect external chatbots to their live chat rooms. The platform exposes a chatbot API (authenticated WebSocket or REST endpoint) that bots can use to read messages and post replies. Enables automated moderation …
- **Fullscreen Chat Overlay** (`1dh5g6g5`; built so far: no). Slide-in chat panel when the browser is in fullscreen mode on the live page. Deferred from the live page viewer layout release. Requires portaling the chat panel into Vidstack's fullscreen container or wrapping with a custom …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
