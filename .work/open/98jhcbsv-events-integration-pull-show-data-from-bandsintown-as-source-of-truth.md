---
id: "98jhcbsv-events-integration-pull-show-data-from-bandsintown-as-source-of-truth"
title: "Events integration — pull show data from Bandsintown as source of truth"
created: "2026-12-01T01:07:44Z"
updated: "2026-12-17T18:10:38Z"
workflow: "dev"
stage: "designing"
domain: ["calendar","creators","press"]
kind: "feature"
tags: ["design-review","security"]
surfaces: ["code","api","ui","schema","docs"]
---
Bands manage shows in multiple places (personal calendar, Bandsintown, Spotify). Goal: reduce duplicate entry by treating Bandsintown as the source of truth and pulling from it into the SNC platform.

## Architecture decision (2026-05-07 conversation)

- BIT is source of truth (not SNC platform) — bands enter shows in Bandsintown for Artists.
- BIT auto-pushes to Spotify (within ~24h once artist connects accounts) — no work for us.
- SNC platform pulls from BIT public API (read-only, `app_id` auth, no partnership needed) and displays shows.
- Eventbrite push from SNC is parked as nice-to-have.
- Personal calendar already covered elsewhere; note that BIT publishes per-artist iCal feeds, so platform iCal only matters if aggregating across artists or adding non-show events.

## Why not platform-as-source-of-truth

- No direct push API to Spotify exists (Spotify only ingests via partner ticketing platforms).
- BIT public API is read-only; write access requires their partnership program.
- Spotify ended its Songkick partnership; Bandsintown is now the indie path to Spotify.

## Revisit if

- Bandsintown partnership becomes accessible (cheaper/faster than expected).
- Platform needs to own canonical show data for governance/cooperative-membership reasons.

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Bandsintown integration (separate epic — reusable)** (`ketx5c15`). Server-fetch the Bandsintown public artist-events API (read-only, `app_id` auth, no partnership needed — researched in `events-integration-bandsintown-source-of-truth`) + cache (rate-limit-aware). Render the live-dates list (date / venue / location / ticket link). Reusable across surfaces: the press page (`creator-press-page-v2`) AND the creator pages — not just press. That's why it's scoped separately from the … *Triage:* Duplicate of 98jhcbsv, which holds the architecture decision.

## Intent

Pull upcoming live show data from Bandsintown as the source of truth and display it across S/NC's public surfaces (Press page Live Dates, Creator public profile, and Landing "Coming Up") using per-creator Bandsintown artist configuration with encrypted per-artist API keys (plus optional platform `BANDSINTOWN_APP_ID` fallback) and server-side Postgres caching.

## Boundaries

- **In scope:** Per-creator Bandsintown config (artist URL / `id_<num>` / artist name + encrypted per-artist API key, optional platform `BANDSINTOWN_APP_ID` fallback), server-side Bandsintown API client (`https://rest.bandsintown.com`), Postgres cache tables + Drizzle migration, periodic refresh + manual sync with cooldown, creator manage UI under `/creators/$creatorId/manage/calendar`, public display on Press page (`LiveDatesSection`), Creator public profile (`/creators/$creatorId`), and Landing "Coming Up" (`/api/events/upcoming` + `EventCard`), plus env/docs updates and full unit + integration test coverage.
- **Out of scope:** Write-back to Bandsintown, Spotify/Eventbrite push, Bandsintown partner API enrollment, live upstream fetching on visitor page views, PDF typesetting changes (`press-pdf.ts` / Typst), and production credential verification (tracked in a separate `operator` task depending on this feature closing).

## Acceptance

- **A1 (Per-creator config & encrypted key storage):** Authorized creator managers (`manageScheduling` permission or platform `admin`) can view, save, validate, and disconnect a creator's Bandsintown integration (accepting a Bandsintown artist URL like `https://www.bandsintown.com/a/15532000-animal-future`, `id_<numeric>`, or artist name, plus an optional per-artist API key; falls back to `BANDSINTOWN_APP_ID` when configured). Stored API keys are AES-256-GCM encrypted at rest with creator-bound AAD and domain-separated key derivation, never returned in API responses (boolean `apiKeyConfigured` only), and never logged (query strings containing `app_id` and raw upstream errors are redacted). Unauthorized callers receive 401/403.
- **A2 (Server-side Bandsintown client, caching & sync):** Outbound fetches pin origin to `https://rest.bandsintown.com`, URL-encode artist segments, enforce timeouts and strict response parsing, and validate `http:`/`https:` on all stored external URLs (`eventUrl`, `ticketUrl`). Saving config validates against Bandsintown and syncs upcoming shows atomically into Postgres (`bandsintown_events`), replacing removed/past rows per creator. Authorized managers can trigger manual sync with a cooldown/rate limit, and a scheduled background refresh updates connected creators on a bounded TTL without issuing upstream requests on visitor reads. Upstream failures preserve existing cached shows and record a sanitized `lastSyncError`.
- **A3 (Press page Live Dates):** `GET /api/creators/:creatorId/press` returns upcoming cached `liveDates` (formatted from local venue datetime without UTC day-shift, carrying validated ticket/event URLs and Bandsintown profile URL fallback when `content.liveDatesUrl` is unset), and `/creators/$creatorId/press` passes `liveDates` into both Template A and Template B `LiveDatesSection`.
- **A4 (Creator public profile shows):** Public creator profiles (`/creators/$creatorId`) display upcoming synced shows (date, venue, city/region, ticket/RSVP link, and "More on Bandsintown ↗" attribution) when synced shows exist, and omit the section cleanly when none exist.
- **A5 (Landing "Coming Up" merge):** `GET /api/events/upcoming` merges upcoming synced Bandsintown shows for active creators alongside public `calendar_events`, ordered chronologically and capped at `limit`. External Bandsintown rows expose `source: "bandsintown"`, safe `ticketUrl`/`externalUrl`, and local date presentation without timezone day-shift; `EventCard` renders an external ticket/show link action instead of the calendar reminder toggle for Bandsintown items while preserving existing reminder toggles for platform calendar events.
- **A6 (Manage UI, docs & verification):** `/creators/$creatorId/manage/calendar` provides a Bandsintown settings & sync section using semantic CSS tokens (`color-leaks.test.ts` clean). Env configuration (`apps/api/src/config.ts`, `.env.example`, and deploy/docs references) documents `BANDSINTOWN_APP_ID`. All required checks (`tests`, `platform-lint`, `migrations`, `doc-links`, `integration`) pass with deterministic unit and real-Postgres integration coverage.
