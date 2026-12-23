// ── Public Constants ──

export const SOCIAL_PLATFORMS = [
  "bandcamp",
  "spotify",
  "apple-music",
  "soundcloud",
  "youtube-music",
  "tidal",
  "instagram",
  "tiktok",
  "twitter",
  "mastodon",
  "youtube",
  "website",
] as const;

/** A supported external platform for creator social links. */
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** Display names and optional URL validation patterns per social platform. */
export const PLATFORM_CONFIG: Record<
  SocialPlatform,
  { readonly displayName: string; readonly urlPattern?: RegExp }
> = {
  bandcamp: {
    displayName: "Bandcamp",
    urlPattern: /^https?:\/\/[a-zA-Z0-9-]+\.bandcamp\.com(\/.*)?$/,
  },
  spotify: {
    displayName: "Spotify",
    urlPattern: /^https?:\/\/(open\.)?spotify\.com\/.+$/,
  },
  "apple-music": {
    displayName: "Apple Music",
    urlPattern: /^https?:\/\/music\.apple\.com\/.+$/,
  },
  soundcloud: {
    displayName: "SoundCloud",
    urlPattern: /^https?:\/\/(www\.)?soundcloud\.com\/.+$/,
  },
  "youtube-music": {
    displayName: "YouTube Music",
    urlPattern: /^https?:\/\/music\.youtube\.com\/.+$/,
  },
  tidal: {
    displayName: "Tidal",
    urlPattern: /^https?:\/\/(www\.|listen\.)?tidal\.com\/.+$/,
  },
  instagram: {
    displayName: "Instagram",
    urlPattern: /^https?:\/\/(www\.)?instagram\.com\/.+$/,
  },
  tiktok: {
    displayName: "TikTok",
    urlPattern: /^https?:\/\/(www\.)?tiktok\.com\/.+$/,
  },
  twitter: {
    displayName: "Twitter / X",
    urlPattern: /^https?:\/\/(www\.)?(twitter\.com|x\.com)\/.+$/,
  },
  mastodon: { displayName: "Mastodon" },
  youtube: {
    displayName: "YouTube",
    urlPattern: /^https?:\/\/(www\.)?youtube\.com\/.+$/,
  },
  website: { displayName: "Website" },
};

/** Maximum number of social links per creator profile. */
export const MAX_SOCIAL_LINKS = 20;

// ── Creator Status ──

export const CREATOR_STATUSES = ["active", "inactive", "archived"] as const;
/** Lifecycle status of a creator profile. */
export type CreatorStatus = (typeof CREATOR_STATUSES)[number];

// ── Creator Member Roles ──

export const CREATOR_MEMBER_ROLES = ["owner", "editor", "viewer"] as const;
/** Role a user holds within a creator team (owner, editor, or viewer). */
export type CreatorMemberRole = (typeof CREATOR_MEMBER_ROLES)[number];

/** Permission matrix mapping each creator member role to its allowed actions. */
export const CREATOR_ROLE_PERMISSIONS = {
  owner:  { editProfile: true,  manageContent: true,  manageScheduling: true,  manageMembers: true,  viewPrivate: true, manageStreaming: true  },
  editor: { editProfile: true,  manageContent: true,  manageScheduling: true,  manageMembers: false, viewPrivate: true, manageStreaming: false },
  viewer: { editProfile: false, manageContent: false, manageScheduling: false, manageMembers: false, viewPrivate: true, manageStreaming: false },
} as const satisfies Record<CreatorMemberRole, Record<string, boolean>>;

/** An individual permission that can be checked against a creator member role. */
export type CreatorPermission = keyof (typeof CREATOR_ROLE_PERMISSIONS)["owner"];

// ── Identity ──

/** Validation pattern for creator handles: 3-30 lowercase alphanumeric, underscore, or hyphen. */
export const HANDLE_REGEX = /^[a-z0-9_-]{3,30}$/;

/** Curated brand accents with at least 4.5:1 contrast against #1a1a2e. */
export const CREATOR_BRAND_COLORS = [
  "#f4a261",
  "#e9c46a",
  "#a8dadc",
  "#90be6d",
  "#f28482",
  "#cdb4db",
  "#ffd166",
  "#8ecae6",
] as const;

export type CreatorBrandColor = (typeof CREATOR_BRAND_COLORS)[number];
