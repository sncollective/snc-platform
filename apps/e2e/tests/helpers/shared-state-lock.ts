import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const POLL_MS = 100;
const STALE_MS = 5 * 60_000;
const ACQUIRE_TIMEOUT_MS = 3 * 60_000;

interface LockOwner {
  readonly pid?: number;
  readonly acquiredAt?: number;
  /** What the holder is doing, for whoever inspects a stuck lock. */
  readonly label?: string;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function isLockStale(lockDir: string, ownerFile: string): Promise<boolean> {
  try {
    const raw = await readFile(ownerFile, "utf-8");
    const parsed = JSON.parse(raw) as LockOwner;
    if (typeof parsed.pid === "number" && !isProcessAlive(parsed.pid)) return true;
    if (typeof parsed.acquiredAt === "number" && Date.now() - parsed.acquiredAt > STALE_MS) {
      return true;
    }
    return false;
  } catch {
    try {
      const info = await stat(lockDir);
      return Date.now() - info.mtimeMs > STALE_MS;
    } catch {
      return false;
    }
  }
}

/**
 * Serialize Playwright processes that mutate the same seeded demo entity.
 *
 * The lock is a directory in the OS temp directory (`snc-e2e-<state-key>.lock`) whose
 * creation is atomic; a lock is stolen only once its owner process is gone or has held it
 * past the stale window. The release callback must be awaited after state restoration
 * completes.
 */
export async function acquireSharedStateLock(
  stateKey: string,
  label: string,
): Promise<() => Promise<void>> {
  const safeKey = stateKey.replace(/[^a-z0-9-]/gi, "-");
  const lockDir = path.join(os.tmpdir(), `snc-e2e-${safeKey}.lock`);
  const ownerFile = path.join(lockDir, "owner.json");
  const deadline = Date.now() + ACQUIRE_TIMEOUT_MS;

  while (true) {
    try {
      await mkdir(lockDir);
      await writeFile(
        ownerFile,
        JSON.stringify({ pid: process.pid, label, acquiredAt: Date.now() } satisfies LockOwner),
        "utf-8",
      );
      let released = false;
      return async () => {
        if (released) return;
        released = true;
        await rm(lockDir, { recursive: true, force: true });
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EEXIST") throw error;

      if (await isLockStale(lockDir, ownerFile)) {
        await rm(lockDir, { recursive: true, force: true });
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error(`Timed out waiting for shared E2E state lock (${stateKey}: ${label})`);
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }
}
