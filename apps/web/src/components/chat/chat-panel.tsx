import { useEffect, useRef, useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import type { ActiveRoomsResponse, BadgeType } from "@snc/shared";

import { Link } from "@tanstack/react-router";
import { useChat } from "../../contexts/chat-context.js";
import { apiGet } from "../../lib/fetch-utils.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { ChatModerationPanel } from "./chat-moderation-panel.js";
import { ChatUserCard } from "./chat-user-card.js";
import { ReactionPicker } from "./reaction-picker.js";

import styles from "./chat-panel.module.css";

// ── Constants ──

const BADGE_LABELS: Record<BadgeType, string> = {
  platform: "Patron",
  creator: "Sub",
  founder: "Founder",
};

const SIGN_IN_REDIRECT = buildLoginRedirect("/live");

// ── Component ──

/** Real-time chat panel. Auto-joins the channel room (by channelId) or the platform room. */
export function ChatPanel({
  channelId,
  onCollapse,
}: {
  readonly channelId?: string | null;
  readonly onCollapse?: () => void;
}): React.ReactElement {
  const { state, actions } = useChat();
  const [input, setInput] = useState("");
  const [usersExpanded, setUsersExpanded] = useState(false);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isAnonymous = state.currentUserId === null;

  // Load rooms on mount
  useEffect(() => {
    async function loadRooms(): Promise<void> {
      try {
        const res = await apiGet<ActiveRoomsResponse>("/api/chat/rooms");
        actions.setRooms(res.rooms);

        // Auto-join: prefer channel room if available, otherwise platform room
        const channelRoom = channelId
          ? res.rooms.find((r) => r.channelId === channelId)
          : null;
        const platformRoom = res.rooms.find((r) => r.type === "platform");
        const defaultRoom = channelRoom ?? platformRoom;

        if (defaultRoom && !state.activeRoomId) {
          actions.setActiveRoom(defaultRoom.id);
        }
      } catch {
        // Rooms unavailable — fall through to the "Chat unavailable" state
      } finally {
        setRoomsLoaded(true);
      }
    }
    void loadRooms();
  }, [channelId, actions, state.activeRoomId]);

  // When channelId changes (user switches channel), switch to that channel's room
  const prevChannelIdRef = useRef(channelId);
  useEffect(() => {
    if (!channelId || channelId === prevChannelIdRef.current) return;
    prevChannelIdRef.current = channelId;
    const channelRoom = state.rooms.find((r) => r.channelId === channelId);
    if (channelRoom) {
      actions.setActiveRoom(channelRoom.id);
    }
  }, [channelId, state.rooms, actions]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.messages]);

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    actions.sendMessage(trimmed);
    setInput("");
  };

  const activeRoom = state.rooms.find((r) => r.id === state.activeRoomId);

  // Only show the current channel's room + platform room as tabs
  const visibleRooms = state.rooms.filter(
    (r) => !r.closedAt && (r.type === "platform" || r.channelId === channelId),
  );

  const handleRoomTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ): void => {
    let targetIndex: number | null = null;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % visibleRooms.length;
    if (event.key === "ArrowLeft") targetIndex = (index - 1 + visibleRooms.length) % visibleRooms.length;
    if (event.key === "Home") targetIndex = 0;
    if (event.key === "End") targetIndex = visibleRooms.length - 1;
    if (targetIndex === null) return;

    event.preventDefault();
    const targetRoom = visibleRooms[targetIndex];
    if (!targetRoom) return;
    actions.setActiveRoom(targetRoom.id);
    document.getElementById(`chat-room-tab-${targetRoom.id}`)?.focus();
  };

  return (
    <div className={styles.panel}>
      {/* Tab bar with optional collapse button */}
      <div className={styles.tabBar}>
        {onCollapse && (
          <button
            type="button"
            className={styles.collapseButton}
            onClick={onCollapse}
            aria-label="Collapse chat"
            title="Collapse chat"
          >
            {"→"}
          </button>
        )}
        <div className={styles.roomTabs} role="tablist" aria-label="Chat rooms">
          {visibleRooms.map((room, index) => (
            <button
              key={room.id}
              id={`chat-room-tab-${room.id}`}
              type="button"
              role="tab"
              aria-selected={room.id === state.activeRoomId}
              tabIndex={room.id === state.activeRoomId || (state.activeRoomId === null && index === 0) ? 0 : -1}
              className={
                room.id === state.activeRoomId
                  ? styles.tabActive
                  : styles.tab
              }
              onClick={() => actions.setActiveRoom(room.id)}
              onKeyDown={(event) => handleRoomTabKeyDown(event, index)}
            >
              {room.name}
            </button>
          ))}
        </div>
        <span
          className={styles.viewerCount}
          title="Viewers in this room"
          aria-label={`${state.viewerCount} ${state.viewerCount === 1 ? "viewer" : "viewers"} in this room`}
        >
          {state.viewerCount}
        </span>
        {!state.isConnected && (
          <span className={styles.disconnected}>Reconnecting...</span>
        )}
      </div>

      {/* User list (authenticated viewers) */}
      {state.users.length > 0 && (
        <div className={styles.userList}>
          <button
            type="button"
            className={styles.userListToggle}
            onClick={() => setUsersExpanded((prev) => !prev)}
            aria-expanded={usersExpanded}
          >
            {usersExpanded ? "Hide" : "Show"} users ({state.users.length})
          </button>
          {usersExpanded && (
            <ul className={styles.userListItems}>
              {state.users.map((user) => (
                <li key={user.userId} className={styles.userListItem}>
                  {user.avatarUrl && (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className={styles.userListAvatar}
                      width={16}
                      height={16}
                      decoding="async"
                    />
                  )}
                  <span>{user.userName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Status banners */}
      {state.slowModeSeconds > 0 && (
        <div className={styles.slowModeBanner}>
          Slow mode: {state.slowModeSeconds}s between messages
        </div>
      )}
      {state.isTimedOut && state.timedOutUntil && (
        <div className={styles.timedOutBanner}>
          You are timed out until {new Date(state.timedOutUntil).toLocaleTimeString()}
        </div>
      )}
      {state.isBanned && (
        <div className={styles.bannedBanner}>
          You are banned from this room
        </div>
      )}
      {state.lastFilteredAt && (
        <div className={styles.filteredFlash}>
          Message blocked by filter
        </div>
      )}

      {/* Moderator controls — slow mode slider. Rendered above messages so
          moderators see it on entry without having to scroll past chat. */}
      {state.isModerator && activeRoom && !activeRoom.closedAt && (
        <ChatModerationPanel
          slowModeSeconds={state.slowModeSeconds}
          onSetSlowMode={actions.setSlowMode}
        />
      )}

      {/* Messages */}
      <div className={styles.messages}>
        {state.messages.length === 0 && (
          <p className={styles.emptyState}>No messages yet</p>
        )}
        {state.messages.map((msg) => {
          const msgReactions = state.reactions.get(msg.id) ?? [];
          return (
            <div
              key={msg.id}
              className={styles.message}
            >
              {msg.avatarUrl && (
                <img
                  src={msg.avatarUrl}
                  alt=""
                  className={styles.avatar}
                  width={20}
                  height={20}
                  decoding="async"
                />
              )}
              <ChatUserCard
                targetUserId={msg.userId}
                targetUserName={msg.userName}
                targetAvatarUrl={msg.avatarUrl}
                roomId={state.activeRoomId}
                badges={msg.badges}
              >
                {msg.userName}
              </ChatUserCard>
              {msg.badges.length > 0 && (
                <span className={styles.badges}>
                  {msg.badges.map((badge) => (
                    <span
                      key={badge}
                      className={styles.badge}
                      data-badge={badge}
                      title={BADGE_LABELS[badge]}
                    >
                      {BADGE_LABELS[badge]}
                    </span>
                  ))}
                </span>
              )}
              <span className={styles.content}>{msg.content}</span>
              {state.isConnected && !state.isBanned && activeRoom && !activeRoom.closedAt && (
                <ReactionPicker
                  messageId={msg.id}
                  existingReactions={msgReactions}
                  onReact={(emoji) => actions.addReaction(msg.id, emoji)}
                  onUnreact={(emoji) => actions.removeReaction(msg.id, emoji)}
                />
              )}
              {msgReactions.filter((r) => r.count > 0).length > 0 && (
                <div className={styles.reactionRow}>
                  {msgReactions.filter((r) => r.count > 0).map((reaction) => (
                    <button
                      key={reaction.emoji}
                      type="button"
                      className={
                        reaction.reactedByMe
                          ? styles.reactionPillActive
                          : styles.reactionPill
                      }
                      onClick={() =>
                        reaction.reactedByMe
                          ? actions.removeReaction(msg.id, reaction.emoji)
                          : actions.addReaction(msg.id, reaction.emoji)
                      }
                      title={`${reaction.count} reaction${reaction.count !== 1 ? "s" : ""}`}
                      aria-label={`${reaction.emoji} ${reaction.count}`}
                      aria-pressed={reaction.reactedByMe}
                    >
                      {reaction.emoji} {reaction.count}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input — four-way branch: open+anon, open+auth, closed, unavailable */}
      {activeRoom && !activeRoom.closedAt ? (
        isAnonymous ? (
          <div className={styles.inputForm}>
            <input
              type="text"
              className={styles.input}
              placeholder="Sign in to chat"
              disabled
              aria-label="Chat message (sign in to send)"
            />
            <Link
              to={SIGN_IN_REDIRECT.to}
              {...(SIGN_IN_REDIRECT.search ? { search: SIGN_IN_REDIRECT.search } : {})}
              className={styles.signInLink}
            >
              Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.inputForm}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Send a message..."
              className={styles.input}
              maxLength={500}
              disabled={!state.isConnected || state.isTimedOut || state.isBanned}
              aria-label="Chat message"
            />
            <button
              type="submit"
              className={styles.sendButton}
              disabled={!state.isConnected || !input.trim() || state.isTimedOut || state.isBanned}
            >
              Send
            </button>
          </form>
        )
      ) : activeRoom?.closedAt ? (
        <div className={styles.closedBanner}>Stream ended</div>
      ) : roomsLoaded ? (
        <div className={styles.closedBanner}>Chat unavailable</div>
      ) : null}
    </div>
  );
}
