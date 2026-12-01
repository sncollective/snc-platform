---
id: "2xpm4448-logging-conventions-add-pino-section-to-claude-md"
title: "Logging Conventions — Add Pino Section to CLAUDE.md"
created: "2026-12-01T01:07:34Z"
updated: "2026-12-01T07:37:46Z"
workflow: "dev"
stage: "withdrawn"
domain: ["ops"]
---
Pino is used across 23+ files with structured JSON logging, request-scoped child loggers (`c.var.logger` vs `rootLogger`), header redaction, and audit logging for admin actions. No mention exists in CLAUDE.md coding conventions.

Add a Logging section covering: when to use which logger, what to log, and redaction rules.

Originated 2026-03-24. Target audience: developers reviewing agent work or contributing manually.
