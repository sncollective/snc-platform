"use no memo";

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type React from "react";
import type { ReactNode } from "react";

// ── Public Types ──

export type MediaContentType = "audio" | "video" | "live" | "playout";

export type PlayerPresentation = "expanded" | "collapsed" | "hidden";

export type LiveLayout = "default" | "theater";

export interface MediaMetadata {
  readonly id: string;
  readonly contentType: MediaContentType;
  readonly title: string;
  readonly artist: string;
  readonly posterUrl: string | null;
  readonly source: string | { readonly src: string; readonly type: string };
  readonly captionsUrl?: string | null;
  readonly captionsLanguage?: string | null;
  readonly streamType: "on-demand" | "live";
  /** Canonical URL for "return to content" link in collapsed player. */
  readonly contentUrl: string;
}

export interface GlobalPlayerState {
  readonly media: MediaMetadata | null;
  /** ID of the content whose detail page is currently mounted. Set by detail components. */
  readonly activeDetailId: string | null;
  /** True only when playback was triggered by a user gesture via play(). False on page load. */
  readonly shouldAutoPlay: boolean;
  /** Layout signal from the live page. Null when not on /live. */
  readonly liveLayout: LiveLayout | null;
  /** Whether the chat panel is collapsed. Set by the live page. */
  readonly chatCollapsed: boolean;
  /** Whether the mobile live layout shows the chat tab. Set by the live page. */
  readonly liveMobileChatOpen: boolean;
  /**
   * True while the live player must not present its stream as a live broadcast — scheduled
   * playout, and the offline hold after a stream ends. Set by the live page; the player hides
   * its LIVE badge while it is set.
   */
  readonly liveBadgeHidden: boolean;
}

export interface GlobalPlayerActions {
  /** Load new content and begin playback. Replaces any current media. */
  readonly play: (media: MediaMetadata) => void;
  /** Stop playback and clear the loaded media entirely. */
  readonly clear: () => void;
  /** Signal that a detail page for this content ID is mounted (expanded mode). Pass null on unmount. */
  readonly setActiveDetail: (id: string | null) => void;
  /** Signal live page layout mode. Pass null on unmount. */
  readonly setLiveLayout: (layout: LiveLayout | null) => void;
  /** Signal whether the chat panel is collapsed. Pass false on unmount. */
  readonly setChatCollapsed: (collapsed: boolean) => void;
  /** Signal whether the mobile chat tab is open. Pass false on unmount. */
  readonly setLiveMobileChatOpen: (open: boolean) => void;
  /** Signal whether the player should hide its LIVE badge. Pass false on unmount. */
  readonly setLiveBadgeHidden: (hidden: boolean) => void;
}

export interface GlobalPlayerContextValue {
  readonly state: GlobalPlayerState;
  readonly presentation: PlayerPresentation;
  readonly actions: GlobalPlayerActions;
  /** Ref to the chat portal target element, set by root layout. Null when not mounted. */
  readonly chatPortalRef: React.RefObject<HTMLDivElement | null>;
  /**
   * The expanded player's chrome layer (a pointer-transparent overlay the size of the
   * video box). The live page portals its player controls and theater overlay into it, so they
   * track the video box wherever the layout places it. Stored in state rather than a mutable ref
   * so consumers re-render as soon as it mounts or unmounts on expansion/collapse. Null unless
   * the player is expanded.
   */
  readonly playerChrome: HTMLDivElement | null;
  /** Callback ref attached by GlobalPlayer to its expanded chrome layer. */
  readonly setPlayerChrome: (element: HTMLDivElement | null) => void;
}

// ── Constants ──

export const INITIAL_STATE: GlobalPlayerState = {
  media: null,
  activeDetailId: null,
  shouldAutoPlay: false,
  liveLayout: null,
  chatCollapsed: false,
  liveMobileChatOpen: false,
  liveBadgeHidden: false,
};

// ── Reducer ──

type GlobalPlayerAction =
  | { readonly type: "PLAY"; readonly media: MediaMetadata }
  | { readonly type: "CLEAR" }
  | { readonly type: "SET_ACTIVE_DETAIL"; readonly id: string | null }
  | { readonly type: "SET_LIVE_LAYOUT"; readonly layout: LiveLayout | null }
  | { readonly type: "SET_CHAT_COLLAPSED"; readonly collapsed: boolean }
  | { readonly type: "SET_LIVE_MOBILE_CHAT"; readonly open: boolean }
  | { readonly type: "SET_LIVE_BADGE_HIDDEN"; readonly hidden: boolean };

/** Pure reducer for global player state. */
export function globalPlayerReducer(
  state: GlobalPlayerState,
  action: GlobalPlayerAction,
): GlobalPlayerState {
  switch (action.type) {
    case "PLAY":
      return { ...state, media: action.media, shouldAutoPlay: true };
    case "CLEAR":
      return INITIAL_STATE;
    case "SET_ACTIVE_DETAIL":
      return { ...state, activeDetailId: action.id };
    case "SET_LIVE_LAYOUT":
      return { ...state, liveLayout: action.layout };
    case "SET_CHAT_COLLAPSED":
      return { ...state, chatCollapsed: action.collapsed };
    case "SET_LIVE_MOBILE_CHAT":
      return { ...state, liveMobileChatOpen: action.open };
    case "SET_LIVE_BADGE_HIDDEN":
      return { ...state, liveBadgeHidden: action.hidden };
  }
}

// ── Context ──

const GlobalPlayerContext = createContext<GlobalPlayerContextValue | null>(null);

// ── Provider ──

/** Global media playback state. Manages one-at-a-time playback for all content types. */
export function GlobalPlayerProvider({
  children,
}: Readonly<{ children: ReactNode }>): React.ReactElement {
  const [state, dispatch] = useReducer(globalPlayerReducer, INITIAL_STATE);
  const chatPortalRef = useRef<HTMLDivElement | null>(null);
  const [playerChrome, setPlayerChrome] = useState<HTMLDivElement | null>(null);

  const presentation = useMemo<PlayerPresentation>(() => {
    if (!state.media) return "hidden";
    if (state.activeDetailId === state.media.id) return "expanded";
    return "collapsed";
  }, [state.media, state.activeDetailId]);

  const actions = useMemo<GlobalPlayerActions>(
    () => ({
      play(media: MediaMetadata) {
        if (media.id === state.media?.id) return;
        dispatch({ type: "PLAY", media });
      },
      clear() {
        dispatch({ type: "CLEAR" });
      },
      setActiveDetail(id: string | null) {
        dispatch({ type: "SET_ACTIVE_DETAIL", id });
      },
      setLiveLayout(layout: LiveLayout | null) {
        dispatch({ type: "SET_LIVE_LAYOUT", layout });
      },
      setChatCollapsed(collapsed: boolean) {
        dispatch({ type: "SET_CHAT_COLLAPSED", collapsed });
      },
      setLiveMobileChatOpen(open: boolean) {
        dispatch({ type: "SET_LIVE_MOBILE_CHAT", open });
      },
      setLiveBadgeHidden(hidden: boolean) {
        dispatch({ type: "SET_LIVE_BADGE_HIDDEN", hidden });
      },
    }),
    [state.media?.id],
  );

  const value = useMemo<GlobalPlayerContextValue>(
    () => ({ state, presentation, actions, chatPortalRef, playerChrome, setPlayerChrome }),
    [state, presentation, actions, playerChrome],
  );

  return (
    <GlobalPlayerContext value={value}>
      {children}
    </GlobalPlayerContext>
  );
}

// ── Hook ──

/** Access global player state, presentation mode, and actions. Must be used within `GlobalPlayerProvider`. */
export function useGlobalPlayer(): GlobalPlayerContextValue {
  const context = useContext(GlobalPlayerContext);
  if (!context) {
    throw new Error("useGlobalPlayer must be used within a GlobalPlayerProvider");
  }
  return context;
}
