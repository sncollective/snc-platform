import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
  DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
  DMCA_FALLBACK_AGENT_EMAIL,
  DMCA_PENDING_AGENT_CONFIG,
  DMCA_REPEAT_INFRINGER_THRESHOLD,
  DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
  DmcaAgentConfigResponseSchema,
} from "@snc/shared";

import { config } from "../config.js";

export const legalRoutes = new Hono();

legalRoutes.get(
  "/dmca",
  describeRoute({
    description: "Public designated-agent registration and copyright policy configuration",
    tags: ["legal"],
    responses: {
      200: {
        description: "Configured agent, or an explicit registration-pending fallback",
        content: { "application/json": { schema: resolver(DmcaAgentConfigResponseSchema) } },
      },
    },
  }),
  (c) => {
    const configured = config.DMCA_AGENT_NAME !== undefined
      && config.DMCA_AGENT_EMAIL !== undefined
      && config.DMCA_AGENT_ADDRESS !== undefined;
    c.header("Cache-Control", "public, max-age=300");
    if (!configured) return c.json(DMCA_PENDING_AGENT_CONFIG);
    return c.json({
      registrationPending: false,
      agent: {
        name: config.DMCA_AGENT_NAME,
        email: config.DMCA_AGENT_EMAIL,
        address: config.DMCA_AGENT_ADDRESS,
        phone: config.DMCA_AGENT_PHONE ?? null,
      },
      fallbackEmail: DMCA_FALLBACK_AGENT_EMAIL,
      repeatInfringerThreshold: DMCA_REPEAT_INFRINGER_THRESHOLD,
      repeatInfringerWindowDays: DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
      counterNoticeMinBusinessDays: DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
      counterNoticeMaxBusinessDays: DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
    });
  },
);
