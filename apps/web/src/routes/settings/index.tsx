import { createFileRoute, redirect } from "@tanstack/react-router";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { fetchAuthStateServer } from "../../lib/api-server.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { ChangePasswordForm } from "../../components/auth/change-password-form.js";
import { SetPasswordBanner } from "../../components/auth/set-password-banner.js";
import { AppearanceSettings } from "../../components/settings/appearance-settings.js";
import { ProfileSettingsForm } from "../../components/settings/profile-settings-form.js";
import { useSession } from "../../lib/auth.js";
import settingsStyles from "../../styles/settings-page.module.css";
import listingStyles from "../../styles/listing-page.module.css";

export const Route = createFileRoute("/settings/")({
  beforeLoad: async ({ location }) => {
    const { user } = await fetchAuthStateServer();
    if (!user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({ meta: [{ title: "Settings — S/NC" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const session = useSession();
  const userEmail = session.data?.user?.email;
  const userName = session.data?.user?.name;

  return (
    <div className={settingsStyles.page}>
      <h1 className={listingStyles.heading}>Settings</h1>
      {userEmail && <SetPasswordBanner email={userEmail} />}
      <ProfileSettingsForm
        email={userEmail ?? ""}
        initialName={userName ?? ""}
        isPending={session.isPending === true}
      />
      <AppearanceSettings />
      <h2>Change password</h2>
      <ChangePasswordForm />
    </div>
  );
}
