import { randomBytes } from "node:crypto";

import type { APIRequestContext } from "@playwright/test";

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

const DEFAULT_TEST_CONTROL_SECRET = "dev-e2e-test-control-secret-minimum-32-chars";
const TEST_CONTROL_HEADERS = {
  "x-test-control-secret": process.env.TEST_CONTROL_SECRET ?? DEFAULT_TEST_CONTROL_SECRET,
};

const parseJson = async (response: Awaited<ReturnType<APIRequestContext["post"]>>) => {
  const text = await response.text();
  return text ? JSON.parse(text) : null;
};

const assertOk = async <T>(
  response: Awaited<ReturnType<APIRequestContext["post"]>>,
  action: string,
): Promise<T> => {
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
