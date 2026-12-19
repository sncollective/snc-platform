import { acquireSharedStateLock } from "./shared-state-lock.js";

const MAYA_CHANNEL_STATE_KEY = "maya-channel";

/**
 * Serialize Playwright workers that mutate Maya Chen's shared creator channel
 * and Liquidsoap engine across parallel specs.
 *
 * Returns a release callback that must be awaited after teardown completes.
 */
export async function acquireMayaChannelLock(label: string): Promise<() => Promise<void>> {
  // The state key keeps the historical `snc-e2e-maya-channel.lock` directory, so a run
  // mixing workers of both vintages still serializes on the same lock.
  return acquireSharedStateLock(MAYA_CHANNEL_STATE_KEY, label);
}
