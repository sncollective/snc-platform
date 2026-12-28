import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { jwt } from "better-auth/plugins/jwt";
import { oauthProvider } from "@better-auth/oauth-provider";
import { emailOTP } from "better-auth/plugins/email-otp";

import { db } from "../db/connection.js";
import { config, parseOrigins } from "../config.js";
import * as userSchema from "../db/schema/user.schema.js";
import * as oidcSchema from "../db/schema/oidc.schema.js";
import { getUserRoles } from "./user-roles.js";
import { sendEmail } from "../email/send.js";
import { rootLogger } from "../logging/logger.js";
import {
  recordSignupAgeEligibilityConsent,
  requireSignupAgeEligibility,
} from "./signup-age-eligibility.js";

// ── Private Helpers ──

const schema = { ...userSchema, ...oidcSchema };

/** Read only the stable user id from a successful Better Auth sign-in response. */
function getReturnedUserId(returned: unknown): string | null {
  if (typeof returned !== "object" || returned === null || !("user" in returned)) return null;
  const user = returned.user;
  if (typeof user !== "object" || user === null || !("id" in user)) return null;
  return typeof user.id === "string" ? user.id : null;
}

/**
 * Build the socialProviders config object from env vars.
 * Each provider is only included when both its client ID and secret are present.
 */
function buildSocialProviders() {
  type SocialProviderConfig = Record<string, { clientId: string; clientSecret: string }>;
  const providers: SocialProviderConfig = {};

  if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: config.GOOGLE_CLIENT_ID,
      clientSecret: config.GOOGLE_CLIENT_SECRET,
    };
  }

  if (config.APPLE_CLIENT_ID && config.APPLE_CLIENT_SECRET) {
    providers.apple = {
      clientId: config.APPLE_CLIENT_ID,
      clientSecret: config.APPLE_CLIENT_SECRET,
    };
  }

  if (config.TWITCH_CLIENT_ID && config.TWITCH_CLIENT_SECRET) {
    providers.twitch = {
      clientId: config.TWITCH_CLIENT_ID,
      clientSecret: config.TWITCH_CLIENT_SECRET,
    };
  }

  return providers;
}

/** OTP email copy per better-auth OTP `type`. `email-verification` is unused (no copy). */
const OTP_EMAILS: Partial<
  Record<
    "forget-password" | "sign-in" | "email-verification" | "change-email",
    (otp: string) => { subject: string; html: string; text: string }
  >
> = {
  "forget-password": (otp) => ({
    subject: "Your S/NC password reset code",
    html: `<p>Your password reset code is: <strong>${otp}</strong></p><p>This code expires in 10 minutes.</p>`,
    text: `Your password reset code is: ${otp}\n\nThis code expires in 10 minutes.`,
  }),
  "sign-in": (otp) => ({
    subject: "Your S/NC sign-in code",
    html: `<p>Your sign-in code is: <strong>${otp}</strong></p><p>This code expires in 10 minutes.</p>`,
    text: `Your sign-in code is: ${otp}\n\nThis code expires in 10 minutes.`,
  }),
};

/**
 * Send an email-OTP for the given better-auth flow type. No-op for types without
 * configured copy. Failures are logged, never thrown (auth must not break on a mail
 * outage).
 */
export async function sendOtpEmail(
  email: string,
  otp: string,
  type: "forget-password" | "sign-in" | "email-verification" | "change-email",
): Promise<void> {
  const build = OTP_EMAILS[type];
  if (!build) return;
  const { subject, html, text } = build(otp);
  await sendEmail({ to: email, subject, html, text }).catch((e: unknown) =>
    rootLogger.error(
      { error: e instanceof Error ? e.message : String(e), type },
      "Failed to send OTP email",
    ),
  );
}

// ── Public API ──

/** Better Auth instance with Drizzle adapter, email/password, JWT, OIDC, email OTP. */
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
  }),
  secret: config.BETTER_AUTH_SECRET,
  baseURL: config.BETTER_AUTH_URL,
  basePath: "/api/auth",
  disabledPaths: ["/token"],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  socialProviders: buildSocialProviders(),
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "apple", "twitch"],
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          rootLogger.info(
            {
              event: "user_signup",
              userId: user.id,
              roles: ["subscriber"],
            },
            "New user registered",
          );
        },
      },
    },
  },
  hooks: {
    before: requireSignupAgeEligibility,
    after: createAuthMiddleware(async (ctx) => {
      const { path } = ctx;
      const { returned } = ctx.context;

      if (path === "/sign-up/email") {
        await recordSignupAgeEligibilityConsent(ctx);
        return;
      }

      if (path === "/sign-in/email" || path === "/sign-in/email-otp") {
        if (returned instanceof Error) {
          rootLogger.warn(
            { event: "auth_login_failed", path, method: "POST" },
            "Login failed",
          );
          return;
        }

        const userId = getReturnedUserId(returned);
        if (!userId) return;
        rootLogger.info(
          { event: "auth_login_succeeded", userId, path, method: "POST" },
          "Login succeeded",
        );
        return;
      }

      // Better Auth reports endpoint failures as APIError instances in context.returned.
      // Never audit a refused password change or session revocation as a success.
      if (returned instanceof Error) return;
      const userId = ctx.context.session?.user.id;
      if (!userId) return;

      if (path === "/change-password") {
        rootLogger.info(
          { event: "password_changed", userId, path, method: "POST" },
          "Password changed",
        );
        return;
      }

      if (path === "/revoke-other-sessions" || path === "/revoke-sessions") {
        rootLogger.info(
          {
            event: "sessions_revoked",
            userId,
            path,
            method: "POST",
            scope: path === "/revoke-other-sessions" ? "other" : "all",
          },
          "Sessions revoked",
        );
      }
    }),
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      await sendEmail({
        to: user.email,
        subject: "Verify your S/NC email",
        html: `<p>Click <a href="${url}">here</a> to verify your email address.</p>`,
        text: `Verify your email: ${url}`,
      }).catch((e: unknown) => rootLogger.error({ error: e instanceof Error ? e.message : String(e) }, "Failed to send verification email"));
    },
  },
  trustedOrigins: parseOrigins(config.CORS_ORIGIN),
  plugins: [
    jwt({
      disableSettingJwtHeader: true,
      jwks: {
        keyPairConfig: { alg: "RS256" },
      },
      jwt: {
        issuer: `${config.BETTER_AUTH_URL}/api/auth`,
      },
    }),
    oauthProvider({
      loginPage: "/login",
      consentPage: "/consent",
      ...(config.SEAFILE_OIDC_CLIENT_ID
        ? { cachedTrustedClients: new Set([config.SEAFILE_OIDC_CLIENT_ID]) }
        : {}),
      schema: {
        oauthAccessToken: { modelName: "oauthProviderAccessToken" },
        oauthConsent: { modelName: "oauthProviderConsent" },
      },
      async customUserInfoClaims({ user }) {
        const roles = await getUserRoles(user.id);
        return { roles };
      },
    }),
    emailOTP({
      expiresIn: 600,
      storeOTP: "hashed",
      // OTP sign-in auto-creates the account (the load-bearing behavior for the
      // email-capture / notify-me capture flows). Explicit for clarity.
      disableSignUp: false,
      async sendVerificationOTP({ email, otp, type }) {
        await sendOtpEmail(email, otp, type);
      },
    }),
  ],
});
