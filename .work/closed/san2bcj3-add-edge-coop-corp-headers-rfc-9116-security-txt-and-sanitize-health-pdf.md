---
id: "san2bcj3-add-edge-coop-corp-headers-rfc-9116-security-txt-and-sanitize-health-pdf"
title: "Add edge COOP/CORP headers, RFC 9116 security.txt, and sanitize /health/pdf"
created: "2026-12-28T05:30:32Z"
updated: "2026-12-28T06:15:09Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","ui","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["ops"]
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
---
## Intent

Close edge, browser-isolation, vulnerability-disclosure, and health-endpoint information-disclosure hardening gaps (`CTL-CFG-02`, `CTL-CFG-04`, `CTL-CHG-04`) across Caddy, `@snc/web`, and `@snc/api`.

## Acceptance

- A1. Add RFC 9116 vulnerability disclosure file at `apps/web/public/.well-known/security.txt` with `Contact: mailto:admin@s-nc.org`, `Preferred-Languages: en`, `Canonical: https://s-nc.org/.well-known/security.txt`, and `Expires:` set ~12 months out in valid RFC 3339 UTC format (`2027-12-31T23:59:59.000Z`). Verify Vite/Nitro serves `.well-known/security.txt` cleanly (and add a unit/build check or test if appropriate).
- A2. Update `deploy/Caddyfile.prod.example` `(security_headers)` snippet to emit `Cross-Origin-Opener-Policy "same-origin"` and `Cross-Origin-Resource-Policy "same-site"` (confirming `same-origin` COOP preserves full-page top-level navigation to `checkout.stripe.com` and OAuth redirects, and `same-site` CORP permits `s-nc.org` ↔ `storage.s-nc.org` / imgproxy subdomains). Also fix the minor stale comment on `deploy/Caddyfile.prod.example` lines 27–30 to include `Liquidsoap` alongside `web SSR, tusd, and SRS` as authorized internal callers to `APP_IP:3000`.
- A3. Sanitize unauthenticated `GET /health/pdf` in `apps/api/src/app.ts` (and its schema/service): omit internal `browserVersion` (and avoid leaking detailed Chromium engine/build strings) from the public unauthenticated response, returning only operational readiness status (`{ status: "ok" | "unavailable" }`, or non-sensitive readiness boolean/status matching its OpenAPI schema `PdfHealthResponse`). Update existing tests for `/health/pdf` and add a regression test asserting `browserVersion` is never exposed on `/health/pdf`.
- A4. All API & Web unit tests, typecheck, and `doc-links` pass cleanly.
