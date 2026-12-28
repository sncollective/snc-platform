import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type React from "react";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
  type JoinPagePayload,
} from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { authClient } from "../../lib/auth-client.js";
import { useSession } from "../../lib/auth.js";
import { isApiServerError } from "../../lib/errors.js";
import { apiGet, apiMutate } from "../../lib/fetch-utils.js";
import { useCheckout } from "../../hooks/use-checkout.js";
import styles from "./join.module.css";

const JOIN_CONSENT_TEXT = CONSENT_TEXT_REGISTRY[CURRENT_JOIN_CONSENT_TEXT_VERSION];
const MFA_EMAIL_OTP_MESSAGE =
  "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.";

export const Route = createFileRoute("/join/$handle")({
  loader: async ({ params }): Promise<JoinPagePayload> => {
    try {
      return (await fetchApiServer({
        data: `/api/join/${encodeURIComponent(params.handle)}`,
      })) as JoinPagePayload;
    } catch (error) {
      if (isApiServerError(error) && error.statusCode === 404) throw notFound();
      throw error;
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { creator } = loaderData;
    const siteUrl = import.meta.env.VITE_SITE_URL ?? "";
    const canonicalSlug = creator.handle ?? creator.id;
    const canonicalUrl = `${siteUrl}/join/${canonicalSlug}`;
    const description = creator.handle
      ? `Follow ${creator.displayName} (@${creator.handle}) on S/NC for updates, releases, and live announcements.`
      : `Follow ${creator.displayName} on S/NC for updates, releases, and live announcements.`;
    const avatarSrc = creator.avatar?.src;
    const ogImageUrl = avatarSrc
      ? avatarSrc.startsWith("http://") || avatarSrc.startsWith("https://")
        ? avatarSrc
        : `${siteUrl}${avatarSrc.startsWith("/") ? "" : "/"}${avatarSrc}`
      : null;

    return {
      meta: [
        { title: `Follow ${creator.displayName} — S/NC` },
        { name: "description", content: description },
        { property: "og:title", content: `Follow ${creator.displayName} — S/NC` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        ...(ogImageUrl ? [{ property: "og:image", content: ogImageUrl }] : []),
      ],
      links: [
        { rel: "canonical", href: canonicalUrl },
      ],
    };
  },
  errorComponent: RouteErrorBoundary,
  component: JoinPage,
});

type Step = "capture" | "code" | "welcome" | "preferences" | "explainer" | "done";

type FollowStatus = {
  readonly key: string;
  readonly isFollowing: boolean;
};

function JoinPage(): React.ReactElement {
  const payload = Route.useLoaderData();
  const session = useSession();
  const sessionUser = session.data?.user as
    | { id?: string; email?: string; emailVerified?: boolean }
    | undefined;
  const isLoggedIn = sessionUser != null;
  // useSession resolves AFTER mount (no SSR priming), so derive the entry branch
  // live during render — never seed it into useState, or a logged-in fan whose
  // session resolves post-mount gets stranded on a stale initial step.
  const sessionPending = session.isPending === true;

  // `step` tracks progression WITHIN a flow only; the capture/authed entry is
  // render-derived from isLoggedIn below.
  const [step, setStep] = useState<Step>("capture");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [followStatus, setFollowStatus] = useState<FollowStatus | null>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  const { creator, config } = payload;
  const emailUnverified = sessionUser?.emailVerified === false || needsVerification;
  const sessionEmail = typeof sessionUser?.email === "string" ? sessionUser.email : null;

  // At entry (step hasn't advanced), the path is render-derived from the live
  // session state — never from a stale initial useState.
  const atEntry = step === "capture";
  const followStatusKey = atEntry && !sessionPending && isLoggedIn
    ? `${creator.id}:${sessionUser?.id ?? ""}`
    : null;
  const followStatusLoading = followStatusKey !== null && followStatus?.key !== followStatusKey;
  const isFollowing = followStatusKey !== null &&
    followStatus?.key === followStatusKey &&
    followStatus.isFollowing;

  useEffect(() => {
    if (followStatusKey === null) return;

    let cancelled = false;
    const loadFollowStatus = async (): Promise<void> => {
      try {
        const status = await apiGet<{ isFollowing: boolean }>(
          `/api/creators/${creator.id}/follow`,
        );
        if (!cancelled) {
          setFollowStatus({ key: followStatusKey, isFollowing: status.isFollowing });
        }
      } catch {
        if (!cancelled) setFollowStatus({ key: followStatusKey, isFollowing: false });
      }
    };

    void loadFollowStatus();
    return () => {
      cancelled = true;
    };
  }, [creator.id, followStatusKey]);

  // The follow + consent server action.
  const completeJoin = async (): Promise<void> => {
    await apiMutate(`/api/join/${creator.id}/complete`, {
      body: {
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
      },
    });
  };

  // Step 1 → send OTP.
  const handleSendOtp = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: otpError } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });
      if (otpError) {
        setError(otpError.code === "MFA_EMAIL_OTP_DISABLED"
          ? MFA_EMAIL_OTP_MESSAGE
          : "Couldn't send a code. Check the email and try again.");
        return;
      }
      setStep("code");
    } catch {
      setError("Couldn't send a code. Check the email and try again.");
    } finally {
      setBusy(false);
    }
  };

  // Step 2 → verify OTP, set name, follow + consent.
  const handleVerifyOtp = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await authClient.signIn.emailOtp({ email, otp });
    if (signInError) {
      setError(signInError.code === "MFA_EMAIL_OTP_DISABLED"
        ? MFA_EMAIL_OTP_MESSAGE
        : "That code didn't work. Please try again.");
      setBusy(false);
      return;
    }
    try {
      await authClient.updateUser({ name });
      await completeJoin();
      setStep("welcome");
    } catch {
      setError("Signed in, but couldn't finish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Authed short-circuit → one-tap follow + consent.
  const handleOneTapJoin = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await completeJoin();
      setStep("preferences");
    } catch (err) {
      if (
        isApiServerError(err) &&
        err.statusCode === 403 &&
        err instanceof Error &&
        /email not verified/i.test(err.message)
      ) {
        setNeedsVerification(true);
      } else {
        setError("Couldn't follow. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async (): Promise<void> => {
    if (!sessionEmail) return;
    setResendBusy(true);
    setResendError(null);
    setResendSent(false);
    try {
      const callbackSlug = encodeURIComponent(creator.handle ?? creator.id);
      const { error: sendError } = await authClient.sendVerificationEmail({
        email: sessionEmail,
        callbackURL: `/join/${callbackSlug}`,
      });
      if (sendError) throw new Error(sendError.message);
      setResendSent(true);
    } catch {
      setResendError("Couldn't resend the verification email. Please try again.");
    } finally {
      setResendBusy(false);
    }
  };

  const advanceFromWelcome = (): void => setStep("preferences");
  const advanceFromPreferences = (): void => {
    setStep(config.showSncExplainer || config.showSubscribeCta ? "explainer" : "done");
  };

  return (
    <main className={styles.page}>
      <BandHeader creator={creator} />

      {atEntry && sessionPending && <p className={styles.lead}>Loading…</p>}

      {atEntry && !sessionPending && isLoggedIn && followStatusLoading && (
        <p className={styles.lead}>Loading…</p>
      )}

      {atEntry && !sessionPending && isLoggedIn && !followStatusLoading && isFollowing && (
        <AlreadyFollowingStep
          displayName={creator.displayName}
          profileSlug={creator.handle ?? creator.id}
          onUpdatePreferences={() => setStep("preferences")}
        />
      )}

      {atEntry && !sessionPending && isLoggedIn && !followStatusLoading && !isFollowing && (
        <AuthedJoinStep
          displayName={creator.displayName}
          busy={busy}
          error={error}
          emailUnverified={emailUnverified}
          userEmail={sessionEmail}
          resendBusy={resendBusy}
          resendSent={resendSent}
          resendError={resendError}
          onJoin={handleOneTapJoin}
          onResendVerification={handleResendVerification}
        />
      )}

      {atEntry && !sessionPending && !isLoggedIn && (
        <CaptureStep
          name={name}
          email={email}
          consent={consent}
          incentiveText={config.incentiveText}
          busy={busy}
          error={error}
          onName={setName}
          onEmail={setEmail}
          onConsent={setConsent}
          onSubmit={handleSendOtp}
        />
      )}

      {step === "code" && (
        <CodeStep otp={otp} busy={busy} error={error} onOtp={setOtp} onSubmit={handleVerifyOtp} />
      )}

      {step === "welcome" && (
        <WelcomeStep
          displayName={creator.displayName}
          incentiveText={config.incentiveText}
          onNext={advanceFromWelcome}
        />
      )}

      {step === "preferences" && (
        <PreferencesStep onNext={advanceFromPreferences} />
      )}

      {step === "explainer" && (
        <ExplainerStep
          payload={payload}
          onDone={() => setStep("done")}
        />
      )}

      {step === "done" && (
        <p className={styles.done}>You're all set — thanks for joining {creator.displayName}.</p>
      )}
    </main>
  );
}

// ── Steps ──

function BandHeader({ creator }: { creator: JoinPagePayload["creator"] }): React.ReactElement {
  return (
    <header className={styles.bandHeader}>
      {creator.avatar && (
        <img
          className={styles.bandAvatar}
          src={creator.avatar.src}
          srcSet={creator.avatar.srcSet ?? undefined}
          alt=""
          decoding="async"
        />
      )}
      <h1 className={styles.bandName}>Join {creator.displayName}</h1>
    </header>
  );
}

function CaptureStep({
  name, email, consent, incentiveText, busy, error,
  onName, onEmail, onConsent, onSubmit,
}: {
  name: string; email: string; consent: boolean; incentiveText: string | null;
  busy: boolean; error: string | null;
  onName: (v: string) => void; onEmail: (v: string) => void;
  onConsent: (v: boolean) => void; onSubmit: (e: React.FormEvent) => void;
}): React.ReactElement {
  return (
    <form className={styles.step} onSubmit={onSubmit}>
      {incentiveText && <p className={styles.incentive}>{incentiveText}</p>}
      <label className={styles.label} htmlFor="join-name">Your name</label>
      <input id="join-name" className={styles.input} value={name} onChange={(e) => onName(e.target.value)} required />
      <label className={styles.label} htmlFor="join-email">Email</label>
      <input id="join-email" className={styles.input} type="email" value={email} onChange={(e) => onEmail(e.target.value)} required />
      <label className={styles.consent}>
        <input type="checkbox" checked={consent} onChange={(e) => onConsent(e.target.checked)} required />
        <span>
          {JOIN_CONSENT_TEXT.beforePrivacyPolicyLink}
          <a href="/privacy" target="_blank" rel="noreferrer">
            {JOIN_CONSENT_TEXT.privacyPolicyLinkText}
          </a>{JOIN_CONSENT_TEXT.afterPrivacyPolicyLink}
        </span>
      </label>
      <button type="submit" className={styles.submit} disabled={busy || !consent || !name || !email}>
        {busy ? "…" : "Continue"}
      </button>
      {error && <p className={styles.error}>{error}</p>}
    </form>
  );
}

function CodeStep({
  otp, busy, error, onOtp, onSubmit,
}: {
  otp: string; busy: boolean; error: string | null;
  onOtp: (v: string) => void; onSubmit: (e: React.FormEvent) => void;
}): React.ReactElement {
  return (
    <form className={styles.step} onSubmit={onSubmit}>
      <label className={styles.label} htmlFor="join-otp">Enter the code we emailed you</label>
      <input
        id="join-otp" className={styles.input} type="text" inputMode="numeric"
        autoComplete="one-time-code" value={otp} onChange={(e) => onOtp(e.target.value)} required
      />
      <button type="submit" className={styles.submit} disabled={busy || otp.length === 0}>
        {busy ? "…" : "Confirm"}
      </button>
      {error && <p className={styles.error}>{error}</p>}
    </form>
  );
}

function AlreadyFollowingStep({
  displayName,
  profileSlug,
  onUpdatePreferences,
}: {
  readonly displayName: string;
  readonly profileSlug: string;
  readonly onUpdatePreferences: () => void;
}): React.ReactElement {
  return (
    <div className={styles.step}>
      <p className={styles.lead}>You're already following {displayName}.</p>
      <button type="button" className={styles.submit} onClick={onUpdatePreferences}>
        Update notification preferences
      </button>
      <Link
        to="/creators/$creatorId"
        params={{ creatorId: profileSlug }}
        className={styles.profileLink}
      >
        View {displayName}'s profile
      </Link>
    </div>
  );
}

function AuthedJoinStep({
  displayName,
  busy,
  error,
  emailUnverified,
  userEmail,
  resendBusy,
  resendSent,
  resendError,
  onJoin,
  onResendVerification,
}: {
  displayName: string;
  busy: boolean;
  error: string | null;
  emailUnverified: boolean;
  userEmail: string | null;
  resendBusy: boolean;
  resendSent: boolean;
  resendError: string | null;
  onJoin: () => void;
  onResendVerification: () => void;
}): React.ReactElement {
  if (emailUnverified) {
    return (
      <div className={styles.step}>
        <div className={styles.verifyNotice} role="alert">
          <p className={styles.verifyText}>
            {userEmail
              ? `Verify ${userEmail} before following ${displayName}. Check your inbox for the verification link, then return here.`
              : `Verify your email address before following ${displayName}. Check your inbox for the verification link, then return here.`}
          </p>
          {userEmail && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onResendVerification}
              disabled={resendBusy}
            >
              {resendBusy ? "Sending…" : "Resend verification email"}
            </button>
          )}
          {resendSent && (
            <p className={styles.verifySent} role="status">
              Verification email sent. Check your inbox and open the link to finish.
            </p>
          )}
          {resendError && <p className={styles.error}>{resendError}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.step}>
      <p className={styles.lead}>Follow {displayName} and we'll keep you in the loop.</p>
      <p id="authed-join-consent" className={styles.consent}>
        <span>
          {JOIN_CONSENT_TEXT.beforePrivacyPolicyLink}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">
            {JOIN_CONSENT_TEXT.privacyPolicyLinkText}
          </a>
          {JOIN_CONSENT_TEXT.afterPrivacyPolicyLink}
        </span>
      </p>
      <button
        type="button"
        className={styles.submit}
        aria-describedby="authed-join-consent"
        onClick={onJoin}
        disabled={busy}
      >
        {busy ? "…" : `Follow ${displayName}`}
      </button>
      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}

function WelcomeStep({
  displayName, incentiveText, onNext,
}: {
  displayName: string; incentiveText: string | null; onNext: () => void;
}): React.ReactElement {
  return (
    <div className={styles.step}>
      <h2 className={styles.welcomeHeading}>You're in!</h2>
      <p className={styles.lead}>
        You're now following {displayName}. We'll let you know when there's something new.
      </p>
      {incentiveText && (
        <p className={styles.incentiveCallout}>
          Show this screen at the merch desk: <strong>{incentiveText}</strong>
        </p>
      )}
      <button type="button" className={styles.submit} onClick={onNext}>Next</button>
    </div>
  );
}

function PreferencesStep({ onNext }: { onNext: () => void }): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [goLive, setGoLive] = useState(true);
  const [newContent, setNewContent] = useState(true);

  const save = async (): Promise<void> => {
    setBusy(true);
    try {
      await apiMutate("/api/me/notifications", {
        method: "PUT",
        body: { eventType: "go_live", channel: "email", enabled: goLive },
      });
      await apiMutate("/api/me/notifications", {
        method: "PUT",
        body: { eventType: "new_content", channel: "email", enabled: newContent },
      });
    } finally {
      setBusy(false);
      onNext();
    }
  };

  return (
    <div className={styles.step}>
      <h2 className={styles.welcomeHeading}>How should we reach you?</h2>
      <label className={styles.consent}>
        <input type="checkbox" checked={goLive} onChange={(e) => setGoLive(e.target.checked)} />
        <span>Email me when this creator goes live</span>
      </label>
      <label className={styles.consent}>
        <input type="checkbox" checked={newContent} onChange={(e) => setNewContent(e.target.checked)} />
        <span>Email me about new releases</span>
      </label>
      <button type="button" className={styles.submit} onClick={() => void save()} disabled={busy}>
        {busy ? "…" : "Save & continue"}
      </button>
    </div>
  );
}

function ExplainerStep({
  payload, onDone,
}: {
  payload: JoinPagePayload; onDone: () => void;
}): React.ReactElement {
  const { config, creatorPlans } = payload;
  const { checkoutLoading, handleCheckout } = useCheckout();

  return (
    <div className={styles.explainer}>
      {config.showSncExplainer && (
        <section className={styles.sncBlock}>
          <h2 className={styles.sncHeading}>What is S/NC?</h2>
          <p className={styles.sncText}>
            This artist manages their community with the help of S/NC, a sustainably-governed
            creator platform. Subscribing allows the collective to continue funding artists
            and help produce their work with transparency about how your support is allocated.
          </p>
        </section>
      )}
      {config.showSubscribeCta && creatorPlans.length > 0 && (
        <section className={styles.plans}>
          {creatorPlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              className={styles.planCard}
              onClick={() => void handleCheckout(plan.id)}
              disabled={checkoutLoading}
            >
              <span className={styles.planName}>{plan.name}</span>
              <span className={styles.planPrice}>
                ${(plan.price / 100).toFixed(2)}/{plan.interval}
              </span>
            </button>
          ))}
        </section>
      )}
      <button type="button" className={styles.skip} onClick={onDone}>
        Done / maybe later
      </button>
    </div>
  );
}
