import type { Context } from "hono";

/** Extract the Caddy-observed client address from forwarding headers, or null for internal calls. */
export const getClientIp = (c: Context): string | null => {
  const forwardedValues = c.req.header("x-forwarded-for")
    ?.split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const forwarded = forwardedValues?.at(-1);
  if (forwarded) return forwarded;

  const realIp = c.req.header("x-real-ip")?.trim();
  return realIp || null;
};
