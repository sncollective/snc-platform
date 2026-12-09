import { timingSafeEqual } from "node:crypto";

/**
 * Compare two UTF-8 secrets without content-dependent early exits.
 * Missing or empty values never match; different lengths fail before the
 * constant-time primitive, leaking only length as permitted by its contract.
 */
export const constantTimeSecretEqual = (
  provided: string | undefined,
  expected: string | undefined,
): boolean => {
  if (!provided || !expected) return false;

  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
};
