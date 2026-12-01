---
id: "zqs7wp0h-s-nc-tv-parity-recordings-vod-and-clips"
title: "S/NC TV parity: recordings, VOD and clips"
created: "2026-12-01T07:34:03Z"
updated: "2026-12-01T07:34:03Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["streaming","content"]
---
## Intent

The goal for S/NC TV is to reach parity with YouTube and Twitch, so that S/NC is the first-class destination rather than the simulcasts (`docs/direction.md`). This theme is the part of parity that covers a stream's life beyond the live moment: recording it, rewinding it, publishing recordings as video on demand, and letting people clip and share it.

Horizon: **Next**. This item is parked direction, not a commitment to build. It
replaces 11 separate backlog ideas so the direction is kept in one place.

## State today

Nothing here is built. Recording depends on enabling SRS DVR, which the clip ideas also name as their prerequisite, so that is the natural first slice.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Enable SRS DVR + on_dvr ingest (stream-clip prerequisite)** (`backr65v`; built so far: no). The prerequisite for stream-derived clips (live + post-stream). The platform records nothing persistent today — `srs.conf` enables no DVR, and the HLS window is a ~10s ephemeral buffer. (Clips from an already-uploaded VOD need …
- **SRS DVR Recording Trigger** (`vt1bcwzn`; built so far: no). Configure SRS DVR to start FLV recording triggered by the `on_publish` callback (depends on Phase 4 callback infrastructure, which shipped). SRS native DVR writes the live stream to disk as FLV when a creator starts publishing. …
- **VOD Recording Post-Processing** (`kp0mm8sj`; built so far: no). s-nc.tv Phase 7 integration point. SRS DVR records the live stream as FLV; a job queue entry picks up the file, runs `ffmpeg -c copy` to remux to MP4 with faststart, then uploads the result to Garage S3. Uses the same FFmpeg …
- **DVR/Rewind Live** (`w2msz3d9`; built so far: no). YouTube-style live rewind — viewers can pause and rewind a live stream by up to a configurable window (e.g., 30 minutes). Enabled by SRS native DVR maintaining a rolling buffer. Vidstack player needs a DVR-aware seek bar that …
- **VOD Publish Flow** (`f5n7x2e3`; built so far: no). Allow creators to publish a VOD recording to their content feed. Default visibility: `"subscribers"`. Flow: creator selects a processed recording from their recordings page, sets title/description/thumbnail, chooses visibility, …
- **Creator Recordings Management Page** (`wf5frw6x`; built so far: no). A management page for creators to view, rename, and delete their past VOD recordings. Lists recordings from the creator's stream history with status (processing, ready, failed), duration, and file size. Scoped to Phase 7 VOD …
- **Clip Creation and Sharing** (`pspb5n2r`; built so far: no). Allow viewers and creators to create shareable clips from live streams or VODs using SRS DVR output and timestamp access. A clip is a short excerpt (e.g., 30 seconds to 3 minutes) extracted from a recorded stream, stored as its …
- **Instant live-edge clipping (Twitch-parity "full" target)** (`rdjs5985`; built so far: no). The harder, later target beyond the YouTube-style MVP (clip a recording after the fact). Twitch's differentiator is instant live-clip from a ~85-second rolling buffer — "clip what just happened" during the broadcast. S/NC's …
- **Clip moderation + DMCA §512 safe harbor (viewer-UGC)** (`c5ghhnhe`; built so far: no). Viewer-created clips are user-generated content — this is the moderation + legal workstream around them, distinct from clip creation itself. Scope: - Post-moderation default — clips publish immediately (pre-moderation kills the …
- **Chat Replay Synced with VOD Playback** (`beb3k6ny`; built so far: no). Replay the original live chat alongside VOD playback — messages appear at the timestamp they were sent during the stream. Requires storing chat message timestamps relative to stream start time (or absolute timestamp paired with …
- **Community Highlights Reel** (`mv8txgy9`; built so far: no). A curated reel of best clips from streams and VODs, assembled by creators or surfaced by viewer vote. The reel appears on creator or channel pages and gives the community a way to surface standout moments. Depends on the clip …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
