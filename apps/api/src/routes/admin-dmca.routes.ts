import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  CreateDmcaNoticeSchema,
  DmcaNoticeResponseSchema,
  DmcaRestoreResponseSchema,
  DmcaStrikeResponseSchema,
  DmcaTakedownResponseSchema,
  ExecuteDmcaTakedownSchema,
  ListDmcaNoticesQuerySchema,
  ListDmcaNoticesResponseSchema,
  ListDmcaStrikesQuerySchema,
  ListDmcaStrikesResponseSchema,
  RecordDmcaCounterNoticeSchema,
  RecordDmcaLitigationHoldSchema,
  RecordDmcaNotificationsSchema,
  RejectDmcaNoticeSchema,
  ResolveDmcaNoticeSchema,
  RestoreDmcaNoticeSchema,
  RetractDmcaStrikeSchema,
} from "@snc/shared";

import { ERROR_400, ERROR_401, ERROR_403, ERROR_404, ERROR_409 } from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import { validator } from "../lib/validator.js";
import { rootLogger } from "../logging/logger.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import {
  closeDmcaNotice,
  createDmcaNotice,
  executeDmcaTakedown,
  getDmcaNotice,
  listDmcaNotices,
  listDmcaStrikes,
  recordDmcaCounterNotice,
  recordDmcaLitigationHold,
  recordDmcaNotifications,
  rejectDmcaNotice,
  restoreDmcaNotice,
  retractDmcaStrike,
} from "../services/dmca.js";
import { IdParam } from "./route-params.js";

export const adminDmcaRoutes = new Hono<AuthEnv>();

const LIST_RESPONSES = {
  200: {
    description: "Cursor-paginated DMCA records",
    content: { "application/json": { schema: resolver(ListDmcaNoticesResponseSchema) } },
  },
  400: ERROR_400,
  401: ERROR_401,
  403: ERROR_403,
} as const;
const NOTICE_RESPONSES = {
  200: {
    description: "DMCA notice",
    content: { "application/json": { schema: resolver(DmcaNoticeResponseSchema) } },
  },
  400: ERROR_400,
  401: ERROR_401,
  403: ERROR_403,
  404: ERROR_404,
  409: ERROR_409,
} as const;

adminDmcaRoutes.get(
  "/notices",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "List DMCA notices with target, state, and put-back filters", tags: ["admin", "dmca"], responses: LIST_RESPONSES }),
  validator("query", ListDmcaNoticesQuerySchema),
  async (c) => {
    const result = await listDmcaNotices(c.req.valid("query"));
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Record a copyright takedown notice", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("json", CreateDmcaNoticeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await createDmcaNotice(c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_notice_created",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin recorded DMCA notice");
    return c.json(result.value);
  },
);

adminDmcaRoutes.get(
  "/notices/:id",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Inspect a DMCA notice and statutory audit timestamps", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  async (c) => {
    const result = await getDmcaNotice(c.req.valid("param").id);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

adminDmcaRoutes.patch(
  "/notices/:id/notifications",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Record subject notification or claimant counter-notice forwarding", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  validator("json", RecordDmcaNotificationsSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await recordDmcaNotifications(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_notifications_recorded",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin recorded DMCA statutory notifications");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/takedown",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Disable identified content reversibly and issue its idempotent strike",
    tags: ["admin", "dmca"],
    responses: {
      ...NOTICE_RESPONSES,
      200: {
        description: "Takedown, strike, repeat-infringer, and shared-asset outcome",
        content: { "application/json": { schema: resolver(DmcaTakedownResponseSchema) } },
      },
    },
  }),
  validator("param", IdParam),
  validator("json", ExecuteDmcaTakedownSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await executeDmcaTakedown(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    const logger = c.var?.logger ?? rootLogger;
    logger.info({
      event: "dmca_takedown_executed",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      strikeId: result.value.strike?.id ?? null,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin executed DMCA takedown");
    if (result.value.repeatInfringerThresholdReached) {
      logger.info({
        event: "dmca_repeat_infringer_action",
        actorId,
        noticeId: result.value.notice.id,
        contentId: result.value.notice.contentId,
        creatorId: result.value.notice.targetCreatorId,
        strikeId: result.value.strike?.id ?? null,
        status: result.value.creatorDeactivated ? "creator_deactivated" : "threshold_reached",
        ip: getClientIp(c),
      }, "DMCA repeat-infringer threshold reached");
    }
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/reject",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Reject a received DMCA notice without content action", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  validator("json", RejectDmcaNoticeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await rejectDmcaNotice(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_notice_rejected",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin rejected DMCA notice");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/counter-notice",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Record a counter-notice and its federal-business-day put-back window", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  validator("json", RecordDmcaCounterNoticeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await recordDmcaCounterNotice(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_counter_notice_received",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin recorded DMCA counter-notice");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/litigation-hold",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Keep counter-noticed content disabled during litigation", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  validator("json", RecordDmcaLitigationHoldSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await recordDmcaLitigationHold(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_litigation_hold_recorded",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin recorded DMCA litigation hold");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/restore",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Resolve a takedown and restore content when its basis and overlap rules permit",
    tags: ["admin", "dmca"],
    responses: {
      ...NOTICE_RESPONSES,
      200: {
        description: "Restoration, strike-retraction, and overlap outcome",
        content: { "application/json": { schema: resolver(DmcaRestoreResponseSchema) } },
      },
    },
  }),
  validator("param", IdParam),
  validator("json", RestoreDmcaNoticeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await restoreDmcaNotice(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_content_restored",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      claimantForwardUnrecorded: result.value.claimantForwardUnrecorded,
      ip: getClientIp(c),
    }, "Admin resolved DMCA notice restoration");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/notices/:id/close",
  requireAuth,
  requireRole("admin"),
  describeRoute({ description: "Permanently close an eligible notice without restoring content or retracting a strike", tags: ["admin", "dmca"], responses: NOTICE_RESPONSES }),
  validator("param", IdParam),
  validator("json", ResolveDmcaNoticeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await closeDmcaNotice(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_notice_closed",
      actorId,
      noticeId: result.value.notice.id,
      contentId: result.value.notice.contentId,
      creatorId: result.value.notice.targetCreatorId,
      status: result.value.notice.status,
      ip: getClientIp(c),
    }, "Admin closed DMCA notice");
    return c.json(result.value);
  },
);

adminDmcaRoutes.get(
  "/strikes",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "List DMCA strikes with rolling target counts",
    tags: ["admin", "dmca"],
    responses: {
      ...LIST_RESPONSES,
      200: {
        description: "Cursor-paginated DMCA strikes",
        content: { "application/json": { schema: resolver(ListDmcaStrikesResponseSchema) } },
      },
    },
  }),
  validator("query", ListDmcaStrikesQuerySchema),
  async (c) => {
    const result = await listDmcaStrikes(c.req.valid("query"));
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

adminDmcaRoutes.post(
  "/strikes/:id/retract",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Retract an active DMCA strike without automatic creator reinstatement",
    tags: ["admin", "dmca"],
    responses: {
      ...NOTICE_RESPONSES,
      200: {
        description: "Retracted DMCA strike",
        content: { "application/json": { schema: resolver(DmcaStrikeResponseSchema) } },
      },
    },
  }),
  validator("param", IdParam),
  validator("json", RetractDmcaStrikeSchema),
  async (c) => {
    const actorId = c.get("user").id;
    const result = await retractDmcaStrike(c.req.valid("param").id, c.req.valid("json"), actorId);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    (c.var?.logger ?? rootLogger).info({
      event: "dmca_strike_retracted",
      actorId,
      noticeId: result.value.strike.noticeId,
      creatorId: result.value.strike.creatorId,
      strikeId: result.value.strike.id,
      status: result.value.strike.status,
      ip: getClientIp(c),
    }, "Admin retracted DMCA strike");
    return c.json(result.value);
  },
);
