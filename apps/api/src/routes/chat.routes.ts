import { Hono } from "hono";
import type { WSContext } from "hono/ws";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  AppError,
  ClientEventSchema,
  ChatHistoryQuerySchema,
  ChatHistoryResponseSchema,
  ActiveRoomsResponseSchema,
  ModerationHistoryQuerySchema,
  CreateWordFilterSchema,
} from "@snc/shared";
import type { ClientEvent, ServerEvent } from "@snc/shared";

import { validator } from "../lib/validator.js";
import { optionalAuth } from "../middleware/optional-auth.js";
import {
  CHAT_REST_RATE_LIMIT_MAX,
  getScopedRateLimitMax,
  rateLimiter,
} from "../middleware/rate-limit.js";
import { config, parseOrigins } from "../config.js";
import type { OptionalAuthEnv } from "../middleware/optional-auth.js";
import {
  createMessage,
  getMessageHistory,
  getActiveRooms,
} from "../services/chat.js";
import {
  joinRoom,
  leaveRoom,
  leaveAllRooms,
  broadcastToRoom,
  getRoomPresence,
  registerClient,
  unregisterClient,
} from "../services/chat-rooms.js";
import type { ChatClient } from "../services/chat-rooms.js";
import {
  timeoutUser,
  banUser,
  unbanUser,
  setSlowMode,
  getModerationHistory,
  getActiveSanctions,
} from "../services/chat-moderation.js";
import {
  addWordFilter,
  removeWordFilter,
  getWordFilters,
} from "../services/chat-word-filters.js";
import {
  canModerateRoom,
  getRoomState,
} from "../services/chat-moderation-auth.js";
import {
  addReaction,
  removeReaction,
  getReactionsForMessage,
  getReactionsBatch,
} from "../services/chat-reactions.js";
import { createWebSocketOriginGuard, upgradeWebSocket } from "../ws.js";
import { ERROR_400, ERROR_403, ERROR_429 } from "../lib/openapi-errors.js";
import { rootLogger } from "../logging/logger.js";

// ── Param Schemas ──

const RoomIdParam = z.object({ roomId: z.string().min(1) });

const WS_MESSAGE_WINDOW_MS = 10_000;
const WS_MESSAGE_MAX = 10;
const WS_JOIN_WINDOW_MS = 60_000;
const WS_JOIN_MAX = 10;

// ── Private Helpers ──

const sendEvent = (ws: WSContext, event: ServerEvent): void => {
  ws.send(JSON.stringify(event));
};

const sendError = (ws: WSContext, code: string, message: string): void => {
  sendEvent(ws, { type: "error", code, message });
};

const runChatTask = (ws: WSContext, task: Promise<unknown>): void => {
  void task.catch((error: unknown) => {
    rootLogger.error({ err: error }, "Chat WebSocket task failed");
    sendError(ws, "INTERNAL_ERROR", "An error occurred");
  });
};

/** Create a fixed-window frame budget whose state belongs to one WebSocket connection. */
const createConnectionRateLimit = (
  windowMs: number,
  max: number,
): (() => boolean) => {
  let windowStartedAt: number | null = null;
  let count = 0;

  return () => {
    const now = Date.now();
    if (windowStartedAt === null || now - windowStartedAt >= windowMs) {
      windowStartedAt = now;
      count = 0;
    }
    if (count >= max) return false;
    count++;
    return true;
  };
};

// ── Public API ──

/** WebSocket chat room management and history. */
export const chatRoutes = new Hono<OptionalAuthEnv>();

// Bounds REST reads, moderation calls and WebSocket upgrade attempts per client IP.
// Individual WebSocket messages are not counted here.
const chatRestLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, CHAT_REST_RATE_LIMIT_MAX),
});
const chatWebSocketOriginGuard = createWebSocketOriginGuard(
  parseOrigins(config.CORS_ORIGIN),
);
chatRoutes.use("*", chatRestLimiter);

// ── REST: Get Active Rooms ──

chatRoutes.get(
  "/rooms",
  describeRoute({
    description: "List active (non-closed) chat rooms",
    tags: ["chat"],
    responses: {
      200: {
        description: "Active rooms",
        content: {
          "application/json": { schema: resolver(ActiveRoomsResponseSchema) },
        },
      },
      429: ERROR_429,
    },
  }),
  async (c) => {
    const rooms = await getActiveRooms();
    return c.json({ rooms });
  },
);

// ── REST: Get Message History ──

chatRoutes.get(
  "/rooms/:roomId/messages",
  describeRoute({
    description: "Get message history for a chat room (cursor-paginated)",
    tags: ["chat"],
    responses: {
      200: {
        description: "Message history",
        content: {
          "application/json": { schema: resolver(ChatHistoryResponseSchema) },
        },
      },
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  validator("param", RoomIdParam),
  validator("query", ChatHistoryQuerySchema),
  async (c) => {
    const { roomId } = c.req.valid("param");
    const { before, limit } = c.req.valid("query");

    const result = await getMessageHistory({
      roomId,
      limit,
      ...(before !== undefined && { before }),
    });
    if (!result.ok) throw result.error;

    return c.json(result.value);
  },
);

// ── WebSocket: Chat ──

chatRoutes.get(
  "/ws",
  describeRoute({
    description: "Chat room WebSocket (upgrade request)",
    tags: ["chat"],
    responses: {
      200: { description: "WebSocket upgrade" },
      403: ERROR_403,
      429: ERROR_429,
    },
  }),
  chatWebSocketOriginGuard,
  optionalAuth,
  upgradeWebSocket((c) => {
    const user = c.get("user");
    const allowMessage = createConnectionRateLimit(WS_MESSAGE_WINDOW_MS, WS_MESSAGE_MAX);
    const allowJoin = createConnectionRateLimit(WS_JOIN_WINDOW_MS, WS_JOIN_MAX);

    const client: ChatClient = {
      ws: null as unknown as WSContext,
      userId: user?.id ?? null,
      userName: user?.name ?? null,
      avatarUrl: user?.image ?? null,
    };

    return {
      onOpen(_event, ws) {
        // Patch the ws reference now that it's available
        (client as { ws: WSContext }).ws = ws;
        registerClient(client);
      },

      onMessage(event, ws) {
        const raw = typeof event.data === "string" ? event.data : "";

        let parsed: ClientEvent;
        try {
          parsed = ClientEventSchema.parse(JSON.parse(raw));
        } catch {
          sendError(ws, "INVALID_MESSAGE", "Invalid message format");
          return;
        }

        switch (parsed.type) {
          case "join": {
            if (!allowJoin()) {
              sendError(ws, "RATE_LIMIT_EXCEEDED", "Too many room joins; please wait before joining again");
              return;
            }

            joinRoom(parsed.roomId, client);

            // Send current presence state to the joining client
            const presence = getRoomPresence(parsed.roomId);
            sendEvent(ws, {
              type: "presence",
              roomId: parsed.roomId,
              viewerCount: presence.viewerCount,
              users: presence.users,
            });

            // Send moderator-status (sender-only) so the UI can reveal
            // moderation controls on join. Anonymous joiners get false.
            if (client.userId) {
              runChatTask(ws, canModerateRoom(client.userId, parsed.roomId).then((result) => {
                sendEvent(ws, {
                  type: "moderator_status",
                  roomId: parsed.roomId,
                  isModerator: result.ok,
                });
              }));
            } else {
              sendEvent(ws, {
                type: "moderator_status",
                roomId: parsed.roomId,
                isModerator: false,
              });
            }

            // Send room-state (sender-only) for session rehydration: slow mode,
            // ban, and timeout status. Lets the client restore UI on reconnect
            // or room switch without waiting for a server broadcast.
            runChatTask(ws, getRoomState(client.userId, parsed.roomId).then((roomState) => {
              if (!roomState) return; // room not found — skip
              sendEvent(ws, {
                type: "room_state",
                roomId: parsed.roomId,
                slowModeSeconds: roomState.slowModeSeconds,
                isBanned: roomState.isBanned,
                banModeratorUserName: roomState.banModeratorUserName,
                isTimedOut: roomState.isTimedOut,
                timedOutUntil: roomState.timedOutUntil,
                timeoutModeratorUserName: roomState.timeoutModeratorUserName,
              });
            }));

            // Send recent history on join, followed by reactions batch
            runChatTask(ws, getMessageHistory({ roomId: parsed.roomId, limit: 50 }).then(
              async (result) => {
                if (result.ok) {
                  sendEvent(ws, {
                    type: "history",
                    roomId: parsed.roomId,
                    messages: result.value.messages,
                    hasMore: result.value.hasMore,
                  });

                  // Send reactions for the history batch immediately after
                  const messageIds = result.value.messages.map((m) => m.id);
                  const reactionsResult = await getReactionsBatch(messageIds, client.userId);
                  if (reactionsResult.ok) {
                    sendEvent(ws, {
                      type: "reactions_batch",
                      roomId: parsed.roomId,
                      reactions: reactionsResult.value,
                    });
                  }
                }
              },
            ));
            break;
          }

          case "leave": {
            leaveRoom(parsed.roomId, client);
            break;
          }

          case "message": {
            if (!allowMessage()) {
              sendError(ws, "RATE_LIMIT_EXCEEDED", "Too many messages; please wait before sending again");
              return;
            }

            if (!client.userId || !client.userName) {
              sendError(ws, "UNAUTHORIZED", "Authentication required to send messages");
              return;
            }

            runChatTask(ws, createMessage({
              roomId: parsed.roomId,
              userId: client.userId,
              userName: client.userName,
              avatarUrl: client.avatarUrl,
              content: parsed.content,
            }).then((result) => {
              if (!result.ok) {
                if (result.error.code === "MESSAGE_FILTERED") {
                  sendEvent(ws, { type: "message_filtered", roomId: parsed.roomId });
                  return;
                }
                // Defense-in-depth: only forward known AppError messages
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "message",
                message: result.value,
              });
            }));
            break;
          }

          case "timeout": {
            if (!client.userId || !client.userName) {
              sendError(ws, "UNAUTHORIZED", "Authentication required");
              return;
            }
            runChatTask(ws, timeoutUser({
              roomId: parsed.roomId,
              targetUserId: parsed.targetUserId,
              moderatorUserId: client.userId,
              moderatorUserName: client.userName,
              durationSeconds: parsed.durationSeconds,
              ...(parsed.reason !== undefined && { reason: parsed.reason }),
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "user_timed_out",
                roomId: parsed.roomId,
                targetUserId: parsed.targetUserId,
                targetUserName: result.value.targetUserName,
                moderatorUserName: client.userName!,
                durationSeconds: parsed.durationSeconds,
                expiresAt: result.value.expiresAt!,
              });
            }));
            break;
          }

          case "ban": {
            if (!client.userId || !client.userName) {
              sendError(ws, "UNAUTHORIZED", "Authentication required");
              return;
            }
            runChatTask(ws, banUser({
              roomId: parsed.roomId,
              targetUserId: parsed.targetUserId,
              moderatorUserId: client.userId,
              moderatorUserName: client.userName,
              ...(parsed.reason !== undefined && { reason: parsed.reason }),
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "user_banned",
                roomId: parsed.roomId,
                targetUserId: parsed.targetUserId,
                targetUserName: result.value.targetUserName,
                moderatorUserName: client.userName!,
              });
            }));
            break;
          }

          case "unban": {
            if (!client.userId || !client.userName) {
              sendError(ws, "UNAUTHORIZED", "Authentication required");
              return;
            }
            runChatTask(ws, unbanUser({
              roomId: parsed.roomId,
              targetUserId: parsed.targetUserId,
              moderatorUserId: client.userId,
              moderatorUserName: client.userName,
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "user_unbanned",
                roomId: parsed.roomId,
                targetUserId: parsed.targetUserId,
                targetUserName: result.value.targetUserName,
                moderatorUserName: client.userName!,
              });
            }));
            break;
          }

          case "set_slow_mode": {
            if (!client.userId || !client.userName) {
              sendError(ws, "UNAUTHORIZED", "Authentication required");
              return;
            }
            runChatTask(ws, setSlowMode({
              roomId: parsed.roomId,
              moderatorUserId: client.userId,
              seconds: parsed.seconds,
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "slow_mode_changed",
                roomId: parsed.roomId,
                seconds: parsed.seconds,
                moderatorUserName: client.userName!,
              });
            }));
            break;
          }

          case "add_reaction": {
            if (!client.userId) {
              sendError(ws, "UNAUTHORIZED", "Authentication required to react");
              return;
            }
            runChatTask(ws, addReaction({
              messageId: parsed.messageId,
              roomId: parsed.roomId,
              userId: client.userId,
              emoji: parsed.emoji,
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "reaction_updated",
                roomId: parsed.roomId,
                messageId: parsed.messageId,
                emoji: parsed.emoji,
                count: result.value.count,
                reactedByUserId: client.userId!,
                userIds: result.value.userIds,
              });
            }));
            break;
          }

          case "remove_reaction": {
            if (!client.userId) {
              sendError(ws, "UNAUTHORIZED", "Authentication required to react");
              return;
            }
            runChatTask(ws, removeReaction({
              messageId: parsed.messageId,
              roomId: parsed.roomId,
              userId: client.userId,
              emoji: parsed.emoji,
            }).then((result) => {
              if (!result.ok) {
                const errorMessage = result.error instanceof AppError
                  ? result.error.message
                  : "An error occurred";
                sendError(ws, result.error.code ?? "INTERNAL_ERROR", errorMessage);
                return;
              }
              broadcastToRoom(parsed.roomId, {
                type: "reaction_updated",
                roomId: parsed.roomId,
                messageId: parsed.messageId,
                emoji: parsed.emoji,
                count: result.value.count,
                reactedByUserId: null,
                userIds: result.value.userIds,
              });
            }));
            break;
          }
        }
      },

      onClose() {
        leaveAllRooms(client);
        unregisterClient(client);
      },
    };
  }),
);

// ── REST: Get Moderation History ──

chatRoutes.get(
  "/rooms/:roomId/moderation",
  describeRoute({
    description: "Get moderation action history for a room",
    tags: ["chat"],
    responses: { 200: { description: "Moderation history" }, 429: ERROR_429 },
  }),
  optionalAuth,
  validator("param", RoomIdParam),
  validator("query", ModerationHistoryQuerySchema),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const { roomId } = c.req.valid("param");
    const { before, limit } = c.req.valid("query");

    const modCheck = await canModerateRoom(user.id, roomId);
    if (!modCheck.ok) throw modCheck.error;

    const result = await getModerationHistory({
      roomId,
      limit,
      ...(before !== undefined && { before }),
    });
    if (!result.ok) throw result.error;

    return c.json(result.value);
  },
);

// ── REST: Get Active Sanctions ──

chatRoutes.get(
  "/rooms/:roomId/moderation/active",
  describeRoute({
    description: "Get active bans and timeouts for a room",
    tags: ["chat"],
    responses: { 200: { description: "Active sanctions" }, 429: ERROR_429 },
  }),
  optionalAuth,
  validator("param", RoomIdParam),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const { roomId } = c.req.valid("param");

    const modCheck = await canModerateRoom(user.id, roomId);
    if (!modCheck.ok) throw modCheck.error;

    const result = await getActiveSanctions(roomId);
    if (!result.ok) throw result.error;

    return c.json({ sanctions: result.value });
  },
);

// ── REST: List Word Filters ──

chatRoutes.get(
  "/rooms/:roomId/filters",
  describeRoute({
    description: "List word filters for a room",
    tags: ["chat"],
    responses: { 200: { description: "Word filters" }, 429: ERROR_429 },
  }),
  optionalAuth,
  validator("param", RoomIdParam),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const { roomId } = c.req.valid("param");

    const modCheck = await canModerateRoom(user.id, roomId);
    if (!modCheck.ok) throw modCheck.error;

    const result = await getWordFilters(roomId);
    if (!result.ok) throw result.error;

    return c.json({ filters: result.value });
  },
);

// ── REST: Add Word Filter ──

chatRoutes.post(
  "/rooms/:roomId/filters",
  describeRoute({
    description: "Add a word filter to a room",
    tags: ["chat"],
    responses: {
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  optionalAuth,
  validator("param", RoomIdParam),
  validator("json", CreateWordFilterSchema),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const { roomId } = c.req.valid("param");
    const body = c.req.valid("json");

    const modCheck = await canModerateRoom(user.id, roomId);
    if (!modCheck.ok) throw modCheck.error;

    const result = await addWordFilter({
      roomId,
      moderatorUserId: user.id,
      pattern: body.pattern,
      isRegex: body.isRegex,
    });
    if (!result.ok) throw result.error;

    return c.json(result.value, 201);
  },
);

// ── REST: Remove Word Filter ──

chatRoutes.delete(
  "/rooms/:roomId/filters/:filterId",
  describeRoute({
    description: "Remove a word filter from a room",
    tags: ["chat"],
    responses: { 204: { description: "Word filter removed" }, 429: ERROR_429 },
  }),
  optionalAuth,
  validator("param", z.object({ roomId: z.string().min(1), filterId: z.string().min(1) })),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const { roomId, filterId } = c.req.valid("param");

    const modCheck = await canModerateRoom(user.id, roomId);
    if (!modCheck.ok) throw modCheck.error;

    const result = await removeWordFilter({
      filterId,
      moderatorUserId: user.id,
    });
    if (!result.ok) throw result.error;

    return c.body(null, 204);
  },
);

// ── REST: Get Reactions for a Message ──

const MessageReactionParams = z.object({
  roomId: z.string().min(1),
  messageId: z.string().min(1),
});

chatRoutes.get(
  "/rooms/:roomId/messages/:messageId/reactions",
  describeRoute({
    description: "Get all reactions for a message (lazy load)",
    tags: ["chat"],
    responses: {
      200: {
        description: "Reactions by emoji",
        content: { "application/json": { schema: resolver(z.object({ reactions: z.array(z.object({})) })) } },
      },
      429: ERROR_429,
    },
  }),
  optionalAuth,
  validator("param", MessageReactionParams),
  async (c) => {
    const user = c.get("user");
    const { messageId } = c.req.valid("param");

    const result = await getReactionsForMessage(messageId, user?.id ?? null);
    if (!result.ok) throw result.error;

    return c.json({ reactions: result.value });
  },
);
