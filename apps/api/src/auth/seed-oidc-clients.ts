import { createHash } from "node:crypto";

import { db } from "../db/connection.js";
import { oauthClients } from "../db/schema/oidc.schema.js";
import { config } from "../config.js";
import { rootLogger } from "../logging/logger.js";

// ── Private Helpers ──

/**
 * Hash an OAuth client secret using `@better-auth/oauth-provider`'s default
 * SHA-256 unpadded base64url digest so seeded secrets verify cleanly at runtime.
 */
const hashOAuthClientSecret = (secret: string): string =>
  createHash("sha256").update(secret).digest("base64url");

// ── Public API ──

/**
 * Ensures trusted OIDC clients from config exist in the database.
 * Called once at startup — uses INSERT ... ON CONFLICT DO UPDATE so
 * config changes (name, redirects, secret) are picked up on redeploy.
 */
export async function seedOidcClients(): Promise<void> {
  if (!config.SEAFILE_OIDC_CLIENT_ID || !config.SEAFILE_OIDC_CLIENT_SECRET) {
    return;
  }

  const now = new Date();
  const hashedSecret = hashOAuthClientSecret(config.SEAFILE_OIDC_CLIENT_SECRET);

  await db
    .insert(oauthClients)
    .values({
      id: config.SEAFILE_OIDC_CLIENT_ID,
      clientId: config.SEAFILE_OIDC_CLIENT_ID,
      clientSecret: hashedSecret,
      name: "Seafile",
      redirectUris: ["https://files.s-nc.org/oauth/callback/"],
      grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"],
      applicationType: "web",
      disabled: false,
      skipConsent: true,
      requirePKCE: false,
      metadata: null,
      userId: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: oauthClients.clientId,
      set: {
        id: config.SEAFILE_OIDC_CLIENT_ID,
        clientSecret: hashedSecret,
        name: "Seafile",
        redirectUris: ["https://files.s-nc.org/oauth/callback/"],
        grantTypes: ["authorization_code", "refresh_token"],
        responseTypes: ["code"],
        applicationType: "web",
        disabled: false,
        skipConsent: true,
        requirePKCE: false,
        updatedAt: now,
      },
    });

  rootLogger.info("OIDC client seeded: Seafile");
}
