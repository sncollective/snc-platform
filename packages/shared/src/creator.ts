import { z } from "zod";

import {
  CREATOR_BRAND_COLORS,
  CREATOR_MEMBER_ROLES,
  CREATOR_STATUSES,
  HANDLE_REGEX,
  MAX_SOCIAL_LINKS,
  PLATFORM_CONFIG,
  SOCIAL_PLATFORMS,
} from "./creator-constants.js";
import { DprImageSchema, ResponsiveImageSchema } from "./content.js";
import { createPaginationQuery } from "./pagination.js";

// Pure constants live in their own zero-dependency module so root-loaded client code can read
// them without pulling this file's zod schemas into the root bundle. Re-exported here so callers
// of this entry keep the same names.
export {
  CREATOR_BRAND_COLORS,
  CREATOR_MEMBER_ROLES,
  CREATOR_ROLE_PERMISSIONS,
  CREATOR_STATUSES,
  HANDLE_REGEX,
  MAX_SOCIAL_LINKS,
  PLATFORM_CONFIG,
  SOCIAL_PLATFORMS,
} from "./creator-constants.js";
export type {
  CreatorBrandColor,
  CreatorMemberRole,
  CreatorPermission,
  CreatorStatus,
  SocialPlatform,
} from "./creator-constants.js";

// ── Public Schemas ──

export const SocialLinkSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
  url: z.string().url(),
  label: z.string().max(100).optional(),
});

export type SocialLink = z.infer<typeof SocialLinkSchema>;

export const CreatorStatusSchema = z.enum(CREATOR_STATUSES);

export const CreatorMemberRoleSchema = z.enum(CREATOR_MEMBER_ROLES);

export const CreatorBrandColorSchema = z.enum(CREATOR_BRAND_COLORS);

export const UpdateCreatorProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  bio: z.string().max(2000).optional(),
  handle: z
    .string()
    .regex(HANDLE_REGEX, "Handle must be 3–30 characters: lowercase letters, digits, _ or -")
    .optional()
    .nullable(),
  brandColor: CreatorBrandColorSchema.nullable().optional(),
  socialLinks: z
    .array(SocialLinkSchema)
    .max(MAX_SOCIAL_LINKS, `Maximum ${MAX_SOCIAL_LINKS} links allowed`)
    .optional()
    .refine(
      (links) => {
        if (!links) return true;
        for (const link of links) {
          const config = PLATFORM_CONFIG[link.platform];
          if (config.urlPattern && !config.urlPattern.test(link.url)) {
            return false;
          }
        }
        return true;
      },
      { message: "One or more URLs do not match their platform's expected format" },
    )
    .refine(
      (links) => {
        if (!links) return true;
        const platforms = links.map((l) => l.platform);
        return new Set(platforms).size === platforms.length;
      },
      { message: "Duplicate platforms are not allowed" },
    ),
});

export const CreatorProfileResponseSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
  handle: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  bannerUrl: z.string().nullable(),
  brandColor: CreatorBrandColorSchema.nullable(),
  avatar: DprImageSchema.nullable(),
  banner: ResponsiveImageSchema.nullable(),
  socialLinks: z.array(SocialLinkSchema),
  hasPressKit: z.boolean().optional(),
  contentCount: z.number().int().min(0),
  status: CreatorStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CreatorListItemSchema = CreatorProfileResponseSchema.extend({
  canManage: z.boolean().optional(),
  isSubscribed: z.boolean().optional(),
  subscriberCount: z.number().int().min(0).optional(),
  lastPublishedAt: z.string().nullable().optional(),
});

export const CreatorListQuerySchema = createPaginationQuery({ max: 50, default: 24 });

export const CreatorListResponseSchema = z.object({
  items: z.array(CreatorListItemSchema),
  nextCursor: z.string().nullable(),
});

export const CreateCreatorSchema = z.object({
  displayName: z.string().min(1).max(100),
  handle: z.string().regex(HANDLE_REGEX).optional(),
});

export const CreatorMemberSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  role: CreatorMemberRoleSchema,
  joinedAt: z.string(),
});

export const AddCreatorMemberSchema = z.object({
  userId: z.string(),
  role: CreatorMemberRoleSchema,
});

export const UpdateCreatorMemberSchema = z.object({
  role: CreatorMemberRoleSchema,
});

export const CreatorMembersResponseSchema = z.object({
  members: z.array(CreatorMemberSchema),
});

export const CreatorMemberCandidateSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  roles: z.array(z.string()),
});

export const CandidatesQuerySchema = createPaginationQuery({ max: 50, default: 20 })
  .omit({ cursor: true })
  .extend({ q: z.string().optional() });

export const CandidatesResponseSchema = z.object({
  candidates: z.array(CreatorMemberCandidateSchema),
});

// ── Public Types ──

export type UpdateCreatorProfile = z.infer<typeof UpdateCreatorProfileSchema>;
export type CreatorProfileResponse = z.infer<typeof CreatorProfileResponseSchema>;
export type CreatorListItem = z.infer<typeof CreatorListItemSchema>;
export type CreatorListQuery = z.infer<typeof CreatorListQuerySchema>;
export type CreatorListResponse = z.infer<typeof CreatorListResponseSchema>;
export type CreateCreator = z.infer<typeof CreateCreatorSchema>;
export type CreatorMember = z.infer<typeof CreatorMemberSchema>;
export type AddCreatorMember = z.infer<typeof AddCreatorMemberSchema>;
export type UpdateCreatorMember = z.infer<typeof UpdateCreatorMemberSchema>;
export type CreatorMembersResponse = z.infer<typeof CreatorMembersResponseSchema>;
export type CreatorMemberCandidate = z.infer<typeof CreatorMemberCandidateSchema>;
export type CandidatesQuery = z.infer<typeof CandidatesQuerySchema>;
export type CandidatesResponse = z.infer<typeof CandidatesResponseSchema>;
