import { and, asc, eq, gt, inArray, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { NotFoundError } from "@snc/shared";

import { db } from "../db/connection.js";
import { bookingRequests } from "../db/schema/booking.schema.js";
import { calendarEvents, calendarFeedTokens, customEventTypes } from "../db/schema/calendar.schema.js";
import { chatMessages, chatModerationActions } from "../db/schema/chat.schema.js";
import { consentLog } from "../db/schema/consent.schema.js";
import { creatorMembers } from "../db/schema/creator.schema.js";
import { eventReminders } from "../db/schema/event-reminder.schema.js";
import { inviteTokens } from "../db/schema/invite.schema.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../db/schema/mailing-list.schema.js";
import { inboxNotifications } from "../db/schema/notification-inbox.schema.js";
import {
  channelNotifySubscriptions,
  creatorFollows,
  notificationPreferences,
} from "../db/schema/notification.schema.js";
import { oauthProviderConsents } from "../db/schema/oidc.schema.js";
import { projects } from "../db/schema/project.schema.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import {
  founderContributions,
  founderSupporters,
  userSubscriptions,
} from "../db/schema/subscription.schema.js";
import { accounts, sessions, userRoles, users } from "../db/schema/user.schema.js";

import { recordSelfServiceExport } from "./privacy-requests.js";

const EXPORT_BATCH_SIZE = 500;
export const UNVERIFIED_EMAIL_DATA_NOTICE =
  "Email-keyed mailing-list and Studio inquiry data was omitted because this account's email is not verified. Verify your email or contact admin@s-nc.org.";

/** Read every chat message in deterministic keyset batches rather than truncating at a page size. */
const readAllChatMessages = async (userId: string) => {
  const items = [];
  let cursor: { createdAt: Date; id: string } | null = null;
  do {
    const cursorCondition: SQL | undefined = cursor === null ? undefined : or(
      gt(chatMessages.createdAt, cursor.createdAt),
      and(eq(chatMessages.createdAt, cursor.createdAt), gt(chatMessages.id, cursor.id)),
    );
    const batch = await db.select({
      id: chatMessages.id,
      roomId: chatMessages.roomId,
      content: chatMessages.content,
      createdAt: chatMessages.createdAt,
    }).from(chatMessages).where(and(eq(chatMessages.userId, userId), cursorCondition))
      .orderBy(asc(chatMessages.createdAt), asc(chatMessages.id)).limit(EXPORT_BATCH_SIZE);
    items.push(...batch);
    const last = batch.at(-1);
    cursor = batch.length === EXPORT_BATCH_SIZE && last
      ? { createdAt: last.createdAt, id: last.id }
      : null;
  } while (cursor !== null);
  return items;
};

/** Read every inbox notification in deterministic keyset batches rather than truncating at a page size. */
const readAllInboxNotifications = async (userId: string) => {
  const items = [];
  let cursor: { createdAt: Date; id: string } | null = null;
  do {
    const cursorCondition: SQL | undefined = cursor === null ? undefined : or(
      gt(inboxNotifications.createdAt, cursor.createdAt),
      and(eq(inboxNotifications.createdAt, cursor.createdAt), gt(inboxNotifications.id, cursor.id)),
    );
    const batch = await db.select({
      id: inboxNotifications.id,
      type: inboxNotifications.type,
      title: inboxNotifications.title,
      body: inboxNotifications.body,
      actionUrl: inboxNotifications.actionUrl,
      read: inboxNotifications.read,
      createdAt: inboxNotifications.createdAt,
    }).from(inboxNotifications).where(and(eq(inboxNotifications.userId, userId), cursorCondition))
      .orderBy(asc(inboxNotifications.createdAt), asc(inboxNotifications.id)).limit(EXPORT_BATCH_SIZE);
    items.push(...batch);
    const last = batch.at(-1);
    cursor = batch.length === EXPORT_BATCH_SIZE && last
      ? { createdAt: last.createdAt, id: last.id }
      : null;
  } while (cursor !== null);
  return items;
};

/** Read verified-email-keyed subscriber, consent, and inquiry rows without staff-authored notes. */
const readEmailKeyedData = async (normalizedEmail: string) => {
  const [subscribers, inquiries] = await Promise.all([
    db.select({
      id: mailingListSubscribers.id,
      email: mailingListSubscribers.email,
      name: mailingListSubscribers.name,
      status: mailingListSubscribers.status,
      confirmedAt: mailingListSubscribers.confirmedAt,
      unsubscribedAt: mailingListSubscribers.unsubscribedAt,
      createdAt: mailingListSubscribers.createdAt,
    }).from(mailingListSubscribers)
      .where(sql`lower(${mailingListSubscribers.email}) = ${normalizedEmail}`)
      .orderBy(asc(mailingListSubscribers.createdAt), asc(mailingListSubscribers.id)),
    db.select({
      id: studioInquiries.id,
      name: studioInquiries.name,
      bandOrProjectName: studioInquiries.bandOrProjectName,
      email: studioInquiries.email,
      phone: studioInquiries.phone,
      preferredContactMethod: studioInquiries.preferredContactMethod,
      services: studioInquiries.services,
      projectType: studioInquiries.projectType,
      projectDetails: studioInquiries.projectDetails,
      availability: studioInquiries.availability,
      budgetRange: studioInquiries.budgetRange,
      newsletterOptIn: studioInquiries.newsletterOptIn,
      status: studioInquiries.status,
      createdAt: studioInquiries.createdAt,
    }).from(studioInquiries).where(sql`lower(${studioInquiries.email}) = ${normalizedEmail}`)
      .orderBy(asc(studioInquiries.createdAt), asc(studioInquiries.id)),
  ]);
  const consentEvents = subscribers.length === 0 ? [] : await db.select({
    id: mailingListConsentEvents.id,
    eventType: mailingListConsentEvents.eventType,
    policyVersion: mailingListConsentEvents.policyVersion,
    consentTextVersion: mailingListConsentEvents.consentTextVersion,
    source: mailingListConsentEvents.source,
    createdAt: mailingListConsentEvents.createdAt,
  }).from(mailingListConsentEvents)
    .where(inArray(mailingListConsentEvents.subscriberId, subscribers.map((row) => row.id)))
    .orderBy(asc(mailingListConsentEvents.createdAt), asc(mailingListConsentEvents.id));
  return { subscribers, consentEvents, inquiries };
};

const buildAccountDataExport = async (userId: string, exportedAt: Date) => {
  const [account] = await db.select({
    id: users.id,
    name: users.name,
    email: users.email,
    emailVerified: users.emailVerified,
    image: users.image,
    twoFactorEnabled: users.twoFactorEnabled,
    createdAt: users.createdAt,
    updatedAt: users.updatedAt,
  }).from(users).where(eq(users.id, userId));
  if (!account) return null;

  const emailVerified = account.emailVerified === true;
  const normalizedEmail = account.email.trim().toLowerCase();
  const emailKeyedPromise = emailVerified
    ? readEmailKeyedData(normalizedEmail)
    : Promise.resolve({ subscribers: [], consentEvents: [], inquiries: [] });

  const [
    linkedProviders,
    sessionRows,
    roles,
    creatorMemberships,
    creatorFollowsRows,
    channelSubscriptions,
    preferences,
    inbox,
    consent,
    founderSupporterRows,
    contributions,
    subscriptions,
    bookings,
    events,
    eventTypes,
    feedTokens,
    reminders,
    projectRows,
    invitesCreated,
    messages,
    moderationActions,
    oauthConsents,
    emailKeyed,
  ] = await Promise.all([
    db.select({ providerId: accounts.providerId, createdAt: accounts.createdAt })
      .from(accounts).where(eq(accounts.userId, userId)),
    db.select({
      id: sessions.id,
      ipAddress: sessions.ipAddress,
      userAgent: sessions.userAgent,
      createdAt: sessions.createdAt,
      updatedAt: sessions.updatedAt,
      expiresAt: sessions.expiresAt,
    }).from(sessions).where(eq(sessions.userId, userId)),
    db.select({ role: userRoles.role, createdAt: userRoles.createdAt })
      .from(userRoles).where(eq(userRoles.userId, userId)),
    db.select({ creatorId: creatorMembers.creatorId, role: creatorMembers.role, createdAt: creatorMembers.createdAt })
      .from(creatorMembers).where(eq(creatorMembers.userId, userId)),
    db.select({ creatorId: creatorFollows.creatorId, createdAt: creatorFollows.createdAt })
      .from(creatorFollows).where(eq(creatorFollows.userId, userId)),
    db.select({ channelId: channelNotifySubscriptions.channelId, createdAt: channelNotifySubscriptions.createdAt })
      .from(channelNotifySubscriptions).where(eq(channelNotifySubscriptions.userId, userId)),
    db.select({
      eventType: notificationPreferences.eventType,
      channel: notificationPreferences.channel,
      enabled: notificationPreferences.enabled,
      updatedAt: notificationPreferences.updatedAt,
    }).from(notificationPreferences).where(eq(notificationPreferences.userId, userId)),
    readAllInboxNotifications(userId),
    db.select({
      id: consentLog.id,
      consentType: consentLog.consentType,
      policyVersion: consentLog.policyVersion,
      consentTextVersion: consentLog.consentTextVersion,
      source: consentLog.source,
      capturedAt: consentLog.capturedAt,
    }).from(consentLog).where(eq(consentLog.userId, userId)),
    db.select({
      founderSince: founderSupporters.founderSince,
      preferenceOption: founderSupporters.preferenceOption,
      preferenceOther: founderSupporters.preferenceOther,
      preferenceUpdatedAt: founderSupporters.preferenceUpdatedAt,
      createdAt: founderSupporters.createdAt,
    }).from(founderSupporters).where(eq(founderSupporters.userId, userId)).limit(1),
    db.select({
      id: founderContributions.id,
      cadence: founderContributions.cadence,
      amountCents: founderContributions.amountCents,
      currency: founderContributions.currency,
      status: founderContributions.status,
      createdAt: founderContributions.createdAt,
    }).from(founderContributions).where(eq(founderContributions.userId, userId)),
    db.select({
      id: userSubscriptions.id,
      planId: userSubscriptions.planId,
      status: userSubscriptions.status,
      currentPeriodEnd: userSubscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: userSubscriptions.cancelAtPeriodEnd,
      customPriceCents: userSubscriptions.customPriceCents,
      createdAt: userSubscriptions.createdAt,
    }).from(userSubscriptions).where(eq(userSubscriptions.userId, userId)),
    db.select({
      id: bookingRequests.id,
      serviceId: bookingRequests.serviceId,
      preferredDates: bookingRequests.preferredDates,
      notes: bookingRequests.notes,
      status: bookingRequests.status,
      createdAt: bookingRequests.createdAt,
      updatedAt: bookingRequests.updatedAt,
    }).from(bookingRequests).where(eq(bookingRequests.userId, userId)),
    db.select({
      id: calendarEvents.id,
      title: calendarEvents.title,
      description: calendarEvents.description,
      startAt: calendarEvents.startAt,
      endAt: calendarEvents.endAt,
      allDay: calendarEvents.allDay,
      eventType: calendarEvents.eventType,
      location: calendarEvents.location,
      visibility: calendarEvents.visibility,
      creatorId: calendarEvents.creatorId,
      projectId: calendarEvents.projectId,
      createdAt: calendarEvents.createdAt,
      updatedAt: calendarEvents.updatedAt,
    }).from(calendarEvents).where(eq(calendarEvents.createdBy, userId)),
    db.select({
      id: customEventTypes.id,
      label: customEventTypes.label,
      slug: customEventTypes.slug,
      createdAt: customEventTypes.createdAt,
    }).from(customEventTypes).where(eq(customEventTypes.createdBy, userId)),
    db.select({ id: calendarFeedTokens.id, createdAt: calendarFeedTokens.createdAt })
      .from(calendarFeedTokens).where(eq(calendarFeedTokens.userId, userId)),
    db.select({ eventId: eventReminders.eventId, createdAt: eventReminders.createdAt })
      .from(eventReminders).where(eq(eventReminders.userId, userId)),
    db.select({
      id: projects.id,
      title: projects.name,
      description: projects.description,
      creatorId: projects.creatorId,
      completed: projects.completed,
      completedAt: projects.completedAt,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    }).from(projects).where(eq(projects.createdBy, userId)),
    db.select({
      id: inviteTokens.id,
      type: inviteTokens.type,
      email: inviteTokens.email,
      expiresAt: inviteTokens.expiresAt,
      acceptedAt: inviteTokens.acceptedAt,
      createdAt: inviteTokens.createdAt,
    }).from(inviteTokens).where(eq(inviteTokens.createdBy, userId)),
    readAllChatMessages(userId),
    db.select({
      id: chatModerationActions.id,
      roomId: chatModerationActions.roomId,
      action: chatModerationActions.action,
      durationSeconds: chatModerationActions.durationSeconds,
      reason: chatModerationActions.reason,
      createdAt: chatModerationActions.createdAt,
      expiresAt: chatModerationActions.expiresAt,
    }).from(chatModerationActions).where(eq(chatModerationActions.targetUserId, userId)),
    db.select({
      id: oauthProviderConsents.id,
      clientId: oauthProviderConsents.clientId,
      scopes: oauthProviderConsents.scopes,
      createdAt: oauthProviderConsents.createdAt,
      updatedAt: oauthProviderConsents.updatedAt,
    }).from(oauthProviderConsents).where(eq(oauthProviderConsents.userId, userId)),
    emailKeyedPromise,
  ]);

  return {
    schemaVersion: "1.0" as const,
    exportedAt: exportedAt.toISOString(),
    emailKeyedDataOmitted: !emailVerified,
    emailKeyedDataNotice: emailVerified ? null : UNVERIFIED_EMAIL_DATA_NOTICE,
    account,
    linkedProviders,
    sessions: sessionRows,
    roles,
    creatorMemberships,
    creatorFollows: creatorFollowsRows,
    channelNotifySubscriptions: channelSubscriptions,
    notificationPreferences: preferences,
    inboxNotifications: inbox,
    consentLog: consent,
    founderSupporter: founderSupporterRows[0] ?? null,
    founderContributions: contributions,
    subscriptions,
    bookingRequests: bookings,
    calendarEvents: events,
    customEventTypes: eventTypes,
    calendarFeedTokens: feedTokens,
    eventReminders: reminders,
    projects: projectRows,
    invitesCreated,
    chatMessages: messages,
    chatModerationActions: moderationActions,
    oauthConsents,
    mailingList: {
      subscribers: emailKeyed.subscribers,
      consentEvents: emailKeyed.consentEvents,
    },
    studioInquiries: emailKeyed.inquiries,
  };
};

export type AccountDataExport = NonNullable<Awaited<ReturnType<typeof buildAccountDataExport>>>;

/** Build the complete allowlisted account export and atomically record its once-per-UTC-day completion. */
export const exportAccountData = async (
  userId: string,
  now: Date = new Date(),
): Promise<AccountDataExport> => {
  const data = await buildAccountDataExport(userId, now);
  if (!data) throw new NotFoundError("Account not found");
  await recordSelfServiceExport({ id: data.account.id, email: data.account.email }, now);
  return data;
};
