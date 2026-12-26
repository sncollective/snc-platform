import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  CreateStudioInquiryResponseSchema,
  CreateStudioInquirySchema,
  ListStudioInquiriesQuerySchema,
  ListStudioInquiriesResponseSchema,
  StudioConfigResponseSchema,
  StudioInquiryResponseEnvelopeSchema,
  UpdateStudioInquirySchema,
} from "@snc/shared";

import { config } from "../config.js";
import {
  ERROR_400,
  ERROR_401,
  ERROR_403,
  ERROR_404,
  ERROR_429,
} from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import { validator } from "../lib/validator.js";
import { rootLogger } from "../logging/logger.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { rateLimiter } from "../middleware/rate-limit.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import {
  deleteStudioInquiry,
  getStudioInquiryById,
  listStudioInquiries,
  submitStudioInquiry,
  updateStudioInquiry,
} from "../services/studio-inquiries.js";
import { IdParam } from "./route-params.js";

const inquiryLimiter = rateLimiter({ windowMs: 60_000, max: 5 });

export const studioRoutes = new Hono<AuthEnv>();

studioRoutes.get(
  "/config",
  describeRoute({
    description: "Read public studio intake configuration",
    tags: ["studio"],
    responses: {
      200: {
        description: "Public studio configuration",
        content: { "application/json": { schema: resolver(StudioConfigResponseSchema) } },
      },
    },
  }),
  (c) => c.json({ freeDemoEnabled: config.STUDIO_FREE_DEMO_ENABLED }),
);

studioRoutes.post(
  "/inquiries",
  inquiryLimiter,
  describeRoute({
    description: "Submit a public studio client interest inquiry",
    tags: ["studio"],
    responses: {
      201: {
        description: "Inquiry accepted",
        content: { "application/json": { schema: resolver(CreateStudioInquiryResponseSchema) } },
      },
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  validator("json", CreateStudioInquirySchema),
  async (c) => {
    const result = await submitStudioInquiry(c.req.valid("json"), c.var?.logger ?? rootLogger);
    if (!result.ok) throw result.error;
    return c.json({ success: true as const }, 201);
  },
);

studioRoutes.get(
  "/inquiries",
  requireAuth,
  requireRole("stakeholder", "admin"),
  describeRoute({
    description: "List studio inquiries for stakeholder triage",
    tags: ["studio"],
    responses: {
      200: {
        description: "Paginated studio inquiries",
        content: { "application/json": { schema: resolver(ListStudioInquiriesResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("query", ListStudioInquiriesQuerySchema),
  async (c) => {
    const result = await listStudioInquiries(c.req.valid("query"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

studioRoutes.get(
  "/inquiries/:id",
  requireAuth,
  requireRole("stakeholder", "admin"),
  describeRoute({
    description: "Read one studio inquiry for stakeholder triage",
    tags: ["studio"],
    responses: {
      200: {
        description: "Studio inquiry detail",
        content: { "application/json": { schema: resolver(StudioInquiryResponseEnvelopeSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", IdParam),
  async (c) => {
    const result = await getStudioInquiryById(c.req.valid("param").id);
    if (!result.ok) throw result.error;
    return c.json({ inquiry: result.value });
  },
);

studioRoutes.delete(
  "/inquiries/:id",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Permanently delete a studio inquiry for an erasure request",
    tags: ["studio"],
    responses: {
      204: { description: "Studio inquiry deleted" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", IdParam),
  async (c) => {
    const id = c.req.valid("param").id;
    const result = await deleteStudioInquiry(id);
    if (!result.ok) throw result.error;

    const logger = c.var?.logger ?? rootLogger;
    logger.info(
      {
        event: "studio_inquiry_deleted",
        actorId: c.get("user").id,
        inquiryId: id,
        ip: getClientIp(c),
      },
      "Admin deleted studio inquiry",
    );
    return c.body(null, 204);
  },
);

studioRoutes.patch(
  "/inquiries/:id",
  requireAuth,
  requireRole("stakeholder", "admin"),
  describeRoute({
    description: "Update studio inquiry triage status or internal notes",
    tags: ["studio"],
    responses: {
      200: {
        description: "Updated studio inquiry",
        content: { "application/json": { schema: resolver(StudioInquiryResponseEnvelopeSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", IdParam),
  validator("json", UpdateStudioInquirySchema),
  async (c) => {
    const result = await updateStudioInquiry(
      c.req.valid("param").id,
      c.req.valid("json"),
      c.get("user").id,
    );
    if (!result.ok) throw result.error;
    return c.json({ inquiry: result.value });
  },
);
