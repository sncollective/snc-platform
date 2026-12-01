---
id: "swbc4zvd-grafana-dashboards-and-alerts"
title: "Grafana Dashboards and Alerts"
created: "2026-12-01T01:07:51Z"
updated: "2026-12-01T07:43:17Z"
workflow: "dev"
stage: "backlog"
domain: ["ops"]
kind: "feature"
---
Decide what views and alerting to set up now that the log pipeline is live. The log aggregation stack (Grafana + Loki + Promtail) is deployed; structured logging from pino + hono-pino is in place across the API and web layers. Next step is designing the dashboard layout and defining alert rules for production visibility.
