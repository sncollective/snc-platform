import { createFileRoute, redirect } from "@tanstack/react-router";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { resolveRouteAuthState } from "../../lib/route-auth.js";
import { ChangePasswordForm } from "../../components/auth/change-password-form.js";
import { SetPasswordBanner } from "../../components/auth/set-password-banner.js";
import { AppearanceSettings } from "../../components/settings/appearance-settings.js";
import { ProfileSettingsForm } from "../../components/settings/profile-settings-form.js";
import { PrivacyDataSettings } from "../../components/settings/privacy-data-settings.js";
import { SessionSecuritySettings } from "../../components/settings/session-security-settings.js";
import { TwoFactorSettings } from "../../components/settings/two-factor-settings.js";
import { FounderSummary } from "../../components/subscription/founder-supporter-card.js";
import { useSession } from "../../lib/auth.js";
import { useAuthExtras } from "../../contexts/auth-extras-context.js";
import settingsStyles from "../../styles/settings-page.module.css";
import listingStyles from "../../styles/listing-page.module.css";

export const Route = createFileRoute("/settings/")({
  beforeLoad: async ({ context, location }) => {
    const authState = await resolveRouteAuthState(context);
    if (!authState.user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }
    // Handed to the component: the profile form and the password banner render from it on the
    // server instead of waiting for the client session.
    return { authState };
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({ meta: [{ title: "Settings — S/NC" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const session = useSession();
  const { authState } = Route.useRouteContext();
  const { isFounder, founderSince } = useAuthExtras();
  // The server-rendered user stands in until the live session resolves, so nothing here starts blank.
  const user = session.isPending ? authState.user : session.data?.user ?? null;
  const userEmail = user?.email;
  const userName = user?.name;

  return (
    <div className={settingsStyles.page}>
      <h1 className={listingStyles.heading}>Settings</h1>
      {userEmail && <SetPasswordBanner email={userEmail} />}
      <ProfileSettingsForm
        email={userEmail ?? ""}
        initialName={userName ?? ""}
        isPending={session.isPending === true && user === null}
      />
      {isFounder && <FounderSummary founderSince={founderSince} />}
      <AppearanceSettings />
      <TwoFactorSettings enabled={user?.twoFactorEnabled === true} />
      <SessionSecuritySettings />
      <PrivacyDataSettings emailVerified={user?.emailVerified === true} />
      <section className={settingsStyles.sectionBlock} aria-labelledby="change-password-heading">
        <h2 id="change-password-heading">Change password</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
