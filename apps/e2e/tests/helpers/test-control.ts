import { randomBytes } from "node:crypto";

import type { APIRequestContext, APIResponse, TestInfo } from "@playwright/test";

import { stableTestId } from "./determinism.js";

export type MayaProgrammingSeedOptions = {
  pool?: boolean;
  queue?: boolean;
  fixtureId?: string;
  title?: string;
  timestampIso?: string;
  channelActive?: boolean;
  syncPlaybackEngine?: boolean;
};

export type MayaProgrammingState = {
  channelId: string;
  creatorId: string;
  contentId: string;
  title: string;
  fixtureId: string | null;
  seededPool: boolean;
  seededQueue: boolean;
  channelActive: boolean;
  playbackEngineSynced: boolean;
};

export type AdminPlayoutSeedOptions = {
  fixtureId: string;
  title?: string;
  lastPlayedAtIso?: string;
  playCount?: number;
  createdAtIso?: string;
};

export type AdminPlayoutPoolState = {
  channelId: string;
  channelName: string;
  playoutItemId: string;
  poolRowId: string;
  title: string;
  fixtureId: string;
  lastPlayedAt: string;
  playCount: number;
  createdChannel: boolean;
};

export type MailingListE2eTokens = {
  subscriberId: string;
  confirmToken: string;
  unsubscribeToken: string;
};

/** What the Founder seed ran the real checkout handler with. */
export type FounderSupporterSeed = {
  userId: string;
  stripeCheckoutSessionId: string;
  stripeSubscriptionId: string | null;
};

export type FounderSupporterSeedOptions = {
  readonly email: string;
  readonly cadence: "monthly" | "one_time";
  readonly amountCents: number;
  readonly preference?: { readonly option: string; readonly otherText?: string | null };
};

const DEFAULT_TEST_CONTROL_SECRET = "dev-e2e-test-control-secret-minimum-32-chars";
const TEST_CONTROL_HEADERS = {
  "x-test-control-secret": process.env.TEST_CONTROL_SECRET ?? DEFAULT_TEST_CONTROL_SECRET,
};

const parseJson = async (response: APIResponse) => {
  const text = await response.text();
  return text ? JSON.parse(text) : null;
};

const assertOk = async <T>(response: APIResponse, action: string): Promise<T> => {
  if (response.ok()) return (await parseJson(response)) as T;

  throw new Error(
    `Test-control ${action} failed with ${response.status()}: ${await response.text()}`,
  );
};

/**
 * Address inside the reserved soft-launch e2e namespace, unique per call, that
 * `cleanupSoftLaunchState` may delete. The domain is RFC 2606 `example.com` rather than
 * `.test`: the mail layer never sends to reserved `.test` addresses, and the join OTP and
 * studio confirmation journeys read their mail from the local Mailpit sink.
 */
export const reservedSoftLaunchAddress = (kind: "join" | "studio"): string =>
  `e2e-${kind}-${Date.now()}-${randomBytes(3).toString("hex")}@example.com`;

/**
 * A reserved mailing-list e2e address for one deterministic fixture family, built with
 * `stableTestId` so a rerun targets the same subscriber and its cleanup precisely. The API's
 * token helper serves only the `e2e-mailing-list-*@example.com` namespace.
 */
export const reservedMailingListAddress = (testInfo: TestInfo, label: string): string =>
  `${stableTestId(testInfo, label, { prefix: "e2e-mailing-list" })}@example.com`;

/**
 * The signed links a mailing-list journey would otherwise read from the confirmation email:
 * `POST /api/test-control/mailing-list-tokens` answers for a reserved address that has already
 * signed up. Returns null when no subscriber has the address, which is also how a journey
 * proves an erasure went through.
 */
export const issueMailingListTokens = async (
  request: APIRequestContext,
  email: string,
): Promise<MailingListE2eTokens | null> => {
  const response = await request.post("/api/test-control/mailing-list-tokens", {
    data: { email },
    headers: TEST_CONTROL_HEADERS,
  });
  if (response.status() === 404) return null;
  return assertOk<MailingListE2eTokens>(response, "issue mailing-list tokens");
}

/**
 * A reserved Founder e2e address for one deterministic fixture family. `stableTestId` keeps it
 * the same across reruns and retries, so the cleanup before and after each journey targets
 * exactly the user that journey registers; the API's Founder adapters serve no other namespace.
 */
export const reservedFounderAddress = (testInfo: TestInfo, label: string): string =>
  `${stableTestId(testInfo, label, { prefix: "e2e-founder" })}@example.com`;

/**
 * Mark a registered reserved Founder e2e user as a paid Founder Supporter by running the real
 * checkout handler over a synthetic settled Stripe session. Monthly also records an active
 * subscription against the canonical Founder plan.
 */
export const seedFounderSupporter = async (
  request: APIRequestContext,
  options: FounderSupporterSeedOptions,
): Promise<FounderSupporterSeed> => {
  const response = await request.post("/api/test-control/founder-supporter", {
    data: options,
    headers: TEST_CONTROL_HEADERS,
  });
  return assertOk<FounderSupporterSeed>(response, "seed founder supporter");
};

/**
 * Delete a reserved Founder e2e user with their Founder contributions, supporter row and
 * subscriptions. A user who was never seeded is still removed, so an interrupted journey's
 * registration never blocks the rerun.
 */
export const cleanupFounderSupporter = async (
  request: APIRequestContext,
  email: string,
): Promise<void> => {
  const response = await request.delete("/api/test-control/founder-supporter", {
    params: { email },
    headers: TEST_CONTROL_HEADERS,
  });
  if (!response.ok()) {
    throw new Error(
      `Test-control founder supporter cleanup failed with ${response.status()}: ${await response.text()}`,
    );
  }
};;

/** Delete a temporary soft-launch user and any Studio inquiry with the same unique address. */
export const cleanupSoftLaunchState = async (
  request: APIRequestContext,
  email: string,
): Promise<void> => {
  const response = await request.post("/api/test-control/soft-launch/cleanup", {
    data: { email },
    headers: TEST_CONTROL_HEADERS,
  });
  if (!response.ok()) {
    throw new Error(
      `Test-control soft-launch cleanup failed with ${response.status()}: ${await response.text()}`,
    );
  }
};

/** Reset Maya's creator-programming pool/queue to a clean state without UI surgery. */
export const resetMayaProgramming = async (
  request: APIRequestContext,
  options: Pick<
    MayaProgrammingSeedOptions,
    "fixtureId" | "title" | "channelActive" | "syncPlaybackEngine"
  > = {},
): Promise<MayaProgrammingState> => {
  const response = await request.post("/api/test-control/creator-programming/maya/reset", {
    data: options,
    headers: TEST_CONTROL_HEADERS,
  });
  return assertOk<MayaProgrammingState>(response, "reset Maya programming");
};

/** Reset Maya's programming state, then seed deterministic pool/queue rows as requested. */
export const seedMayaProgramming = async (
  request: APIRequestContext,
  options: MayaProgrammingSeedOptions = {},
): Promise<MayaProgrammingState> => {
  const response = await request.post("/api/test-control/creator-programming/maya/seed", {
    data: options,
    headers: TEST_CONTROL_HEADERS,
  });
  return assertOk<MayaProgrammingState>(response, "seed Maya programming");
};

/** Remove deterministic admin-playout fixture rows for a single fixtureId. */
export const resetAdminPlayoutPool = async (
  request: APIRequestContext,
  options: Pick<AdminPlayoutSeedOptions, "fixtureId">,
): Promise<{ fixtureId: string; reset: true }> => {
  const response = await request.post("/api/test-control/admin-playout/reset", {
    data: options,
    headers: TEST_CONTROL_HEADERS,
  });
  return assertOk<{ fixtureId: string; reset: true }>(
    response,
    "reset admin playout pool",
  );
};

/** Reset then seed a played platform-channel pool row (non-null last_played_at). */
export const seedAdminPlayoutPool = async (
  request: APIRequestContext,
  options: AdminPlayoutSeedOptions,
): Promise<AdminPlayoutPoolState> => {
  const response = await request.post("/api/test-control/admin-playout/seed", {
    data: options,
    headers: TEST_CONTROL_HEADERS,
  });
  return assertOk<AdminPlayoutPoolState>(response, "seed admin playout pool");
};
