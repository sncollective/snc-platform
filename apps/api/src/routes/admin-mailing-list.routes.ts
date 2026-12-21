import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import type { MiddlewareHandler } from "hono";

import {
  AdminDeleteMailingListResponseSchema,
  AdminUnsubscribeMailingListResponseSchema,
  ListMailingListQuerySchema,
  ListMailingListResponseSchema,
} from "@snc/shared";

import { ERROR_400, ERROR_401, ERROR_403, ERROR_404 } from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import { validator } from "../lib/validator.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import { rootLogger } from "../logging/logger.js";
import {
  adminDeleteMailingListSubscriber,
  adminUnsubscribeMailingListSubscriber,
  exportActiveMailingListCsv,
  listMailingListSubscribers,
} from "../services/mailing-list.js";
import { IdParam } from "./route-params.js";

// ── Route-private Helpers ──

/** Subscriber lists, and the export above all, are per-request responses that must not be cached. */
const noStore: MiddlewareHandler<AuthEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

// ── Route ──

/**
 * Administrator management of the mailing list, mounted at `/api/admin/mailing-list`. Every
 * route chains `requireAuth` then `requireRole("admin")`: the list holds names and email
 * addresses, and the export adds a working unsubscribe link per row.
 */
export const mailingListAdminRoutes = new Hono<AuthEnv>();

mailingListAdminRoutes.get(
  "/",
  requireAuth,
  requireRole("admin"),
  noStore,
  describeRoute({
    description:
      "List mailing-list subscribers newest-first with keyset pagination, and counts of " +
      "active, pending, unsubscribed and total subscribers across the whole list whatever the " +
      "status filter. Sends `Cache-Control: no-store`.",
    tags: ["admin", "mailing-list"],
    responses: {
      200: {
        description: "Paginated subscribers with counts",
        content: { "application/json": { schema: resolver(ListMailingListResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("query", ListMailingListQuerySchema),
  async (c) => {
    const result = await listMailingListSubscribers(c.req.valid("query"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

mailingListAdminRoutes.get(
  "/export",
  requireAuth,
  requireRole("admin"),
  noStore,
  describeRoute({
    description:
      "Export the active subscribers as RFC 4180 CSV (CRLF, header row), most recently " +
      "confirmed first. Columns: `name`, `email`, `confirmedAt`, `unsubscribeUrl`. Each row " +
      "carries a freshly signed unsubscribe link valid for 90 days, so a campaign sent from the " +
      "export has a working opt-out. A field a spreadsheet would read as a formula is prefixed " +
      "with an apostrophe. Sends `Cache-Control: no-store`.",
    tags: ["admin", "mailing-list"],
    responses: {
      200: {
        description: "CSV of active subscribers",
        content: { "text/csv": { schema: { type: "string" } } },
      },
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  async (c) => {
    const result = await exportActiveMailingListCsv();
    if (!result.ok) throw result.error;

    const logger = c.var?.logger ?? rootLogger;
    logger.info(
      {
        event: "mailing_list_exported",
        actorId: c.get("user").id,
        rowCount: result.value.rowCount,
        ip: getClientIp(c),
      },
      "Mailing list exported",
    );
    return c.body(result.value.csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="snc-mailing-list.csv"',
    });
  },
);

mailingListAdminRoutes.post(
  "/:id/unsubscribe",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description:
      "Opt a subscriber out on their behalf. A pending or active subscriber becomes " +
      "unsubscribed and an `admin_unsubscribed` consent event is appended; an already " +
      "unsubscribed subscriber is left as is.",
    tags: ["admin", "mailing-list"],
    responses: {
      200: {
        description: "Unsubscribed",
        content: {
          "application/json": { schema: resolver(AdminUnsubscribeMailingListResponseSchema) },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", IdParam),
  async (c) => {
    const id = c.req.valid("param").id;
    const result = await adminUnsubscribeMailingListSubscriber(id);
    if (!result.ok) throw result.error;

    const logger = c.var?.logger ?? rootLogger;
    logger.info(
      {
        event: "mailing_list_admin_unsubscribed",
        actorId: c.get("user").id,
        subscriberId: id,
        changed: result.value.changed,
        ip: getClientIp(c),
      },
      "Admin unsubscribed mailing-list subscriber",
    );
    return c.json({ unsubscribed: result.value.unsubscribed });
  },
);

mailingListAdminRoutes.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description:
      "Erase a subscriber and every consent event that records them (erasure request).",
    tags: ["admin", "mailing-list"],
    responses: {
      200: {
        description: "Deleted",
        content: {
          "application/json": { schema: resolver(AdminDeleteMailingListResponseSchema) },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", IdParam),
  async (c) => {
    const id = c.req.valid("param").id;
    const result = await adminDeleteMailingListSubscriber(id);
    if (!result.ok) throw result.error;

    const logger = c.var?.logger ?? rootLogger;
    logger.info(
      {
        event: "mailing_list_admin_deleted",
        actorId: c.get("user").id,
        subscriberId: id,
        ip: getClientIp(c),
      },
      "Admin deleted mailing-list subscriber",
    );
    return c.json({ deleted: result.value.deleted });
  },
);
