---
id: "g5pe5jgt-studio-booking-request-system-phase-2"
title: "Studio Booking Request System (Phase 2)"
created: "2026-12-01T01:08:43Z"
updated: "2026-12-01T07:34:57Z"
workflow: "dev"
stage: "withdrawn"
domain: ["studio"]
---
Authenticated booking request flow for studio sessions.

- Authenticated booking request form (extends existing service booking pattern)
- Request includes: service type, preferred dates, session details, notes
- Co-op member dashboard for incoming requests
- Status tracking (inquiry > quoted > confirmed > completed)
- Notifications on status changes
