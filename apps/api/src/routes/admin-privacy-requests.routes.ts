import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  CreatePrivacyRequestSchema,
  ListPrivacyRequestsQuerySchema,
  ListPrivacyRequestsResponseSchema,
  PrivacyRequestResponseSchema,
  UpdatePrivacyRequestSchema,
} from "@snc/shared";

import { ERROR_400, ERROR_401, ERROR_403, ERROR_404, ERROR_409 } from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import { validator } from "../lib/validator.js";
import { rootLogger } from "../logging/logger.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import {
  createPrivacyRequest,
  listPrivacyRequests,
  updatePrivacyRequest,
} from "../services/privacy-requests.js";
import { IdParam } from "./route-params.js";

export const adminPrivacyRequestRoutes = new Hono<AuthEnv>();

adminPrivacyRequestRoutes.get(
  "/",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "List pseudonymous privacy requests and appeals newest-first",
    tags: ["admin", "privacy"],
    responses: {
      200: {
        description: "Cursor-paginated privacy requests",
        content: { "application/json": { schema: resolver(ListPrivacyRequestsResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("query", ListPrivacyRequestsQuerySchema),
  async (c) => {
    const result = await listPrivacyRequests(c.req.valid("query"));
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

adminPrivacyRequestRoutes.post(
  "/",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Record an email-admin privacy request without retaining its subject email",
    tags: ["admin", "privacy"],
    responses: {
      200: {
        description: "Created privacy request",
        content: { "application/json": { schema: resolver(PrivacyRequestResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("json", CreatePrivacyRequestSchema),
  async (c) => {
    const result = await createPrivacyRequest(c.req.valid("json"), c.get("user").id);
    const logger = c.var?.logger ?? rootLogger;
    logger.info({
      event: "privacy_request_created",
      actorId: c.get("user").id,
      requestId: result.request.id,
      requestType: result.request.requestType,
      status: result.request.status,
      ip: getClientIp(c),
    }, "Admin created privacy request");
    return c.json(result);
  },
);

adminPrivacyRequestRoutes.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Apply an allowed privacy-request or appeal lifecycle transition",
    tags: ["admin", "privacy"],
    responses: {
      200: {
        description: "Updated privacy request",
        content: { "application/json": { schema: resolver(PrivacyRequestResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
      409: ERROR_409,
    },
  }),
  validator("param", IdParam),
  validator("json", UpdatePrivacyRequestSchema),
  async (c) => {
    const result = await updatePrivacyRequest(
      c.req.valid("param").id,
      c.req.valid("json"),
      c.get("user").id,
    );
    if (!result.ok) throw result.error;
    const logger = c.var?.logger ?? rootLogger;
    logger.info({
      event: "privacy_request_updated",
      actorId: c.get("user").id,
      requestId: result.value.request.id,
      requestType: result.value.request.requestType,
      status: result.value.request.status,
      ip: getClientIp(c),
    }, "Admin updated privacy request");
    return c.json(result.value);
  },
);
