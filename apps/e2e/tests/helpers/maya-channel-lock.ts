import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const LOCK_DIR = path.join(os.tmpdir(), "snc-e2e-maya-channel.lock");
const OWNER_FILE = path.join(LOCK_DIR, "owner.json");
const POLL_MS = 100;
const STALE_MS = 5 * 60_000;
const ACQUIRE_TIMEOUT_MS = 3 * 60_000;

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function isLockStale(): Promise<boolean> {
  try {
    const raw = await readFile(OWNER_FILE, "utf-8");
    const parsed = JSON.parse(raw) as { pid?: number; acquiredAt?: number };
    if (typeof parsed.pid === "number" && !isProcessAlive(parsed.pid)) {
      return true;
    }
    if (typeof parsed.acquiredAt === "number" && Date.now() - parsed.acquiredAt > STALE_MS) {
      return true;
    }
    return false;
  } catch {
    try {
      const info = await stat(LOCK_DIR);
      return Date.now() - info.mtimeMs > STALE_MS;
    } catch {
      return false;
    }
  }
}

/**
 * Serialize Playwright workers that mutate Maya Chen's shared creator channel
 * and Liquidsoap engine across parallel specs.
 *
 * Returns a release callback that must be awaited after teardown completes.
 */
export async function acquireMayaChannelLock(label: string): Promise<() => Promise<void>> {
  const deadline = Date.now() + ACQUIRE_TIMEOUT_MS;

  while (true) {
    try {
      await mkdir(LOCK_DIR);
      await writeFile(
        OWNER_FILE,
        JSON.stringify({ pid: process.pid, label, acquiredAt: Date.now() }),
        "utf-8",
      );
      let released = false;
      return async () => {
        if (released) return;
        released = true;
        await rm(LOCK_DIR, { recursive: true, force: true });
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EEXIST") throw error;

      if (await isLockStale()) {
        await rm(LOCK_DIR, { recursive: true, force: true });
        continue;
      }

      if (Date.now() > deadline) {
        throw new Error(`Timed out waiting for Maya channel E2E lock (${label})`);
      }

      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }
}
