import { sql } from "../db/connection.js";

export const DEFAULT_READINESS_TIMEOUT_MS = 3_000;

export type ReadinessResult =
  | { readonly status: "ok"; readonly checks: { readonly database: "ok" } }
  | { readonly status: "unavailable"; readonly checks: { readonly database: "error" } };

type ReadinessProbe = () => Promise<unknown>;

const probeDatabase: ReadinessProbe = async () => {
  await sql`SELECT 1`;
};

/**
 * Probe PostgreSQL once and return only its public database readiness state.
 *
 * The default probe executes `SELECT 1`; callers may inject a probe for isolated tests.
 * The attempt is bounded by `timeoutMs`, and its timer is cleared on every outcome.
 * Successful probes return `ok`; rejections and timeouts return `unavailable` without
 * propagating or retaining internal diagnostics. Late probe rejections are consumed.
 */
export const checkReadiness = async (
  probe: ReadinessProbe = probeDatabase,
  timeoutMs = DEFAULT_READINESS_TIMEOUT_MS,
): Promise<ReadinessResult> => {
  const probePromise = Promise.resolve().then(probe);
  void probePromise.catch(() => undefined);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await Promise.race([
      probePromise.then(() => "ready" as const),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      }),
    ]);

    if (outcome === "timeout") {
      return { status: "unavailable", checks: { database: "error" } };
    }
    return { status: "ok", checks: { database: "ok" } };
  } catch {
    return { status: "unavailable", checks: { database: "error" } };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
};
