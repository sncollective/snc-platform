import {
  createRootRoute,
  HeadContent,
  Scripts,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { useEffect } from "react";

import { logClientError } from "../lib/client-logger.js";
import { installGlobalErrorHandlers } from "../lib/global-error-handlers.js";
import { resolveRouteVoice, RouteVoiceOutlet } from "../lib/route-voice/route-voice.js";
import { APPEARANCE_BOOTSTRAP_SCRIPT } from "../lib/appearance/appearance-bootstrap.js";
import { buildContentSecurityPolicy } from "../lib/csp.js";
import { AppearanceControllerLifecycle } from "../lib/appearance/appearance.js";
import { useRouteAnnouncer } from "../hooks/use-route-announcer.js";
import type { AuthState } from "../lib/auth.js";

import { ErrorPage } from "../components/error/error-page.js";
import { UNEXPECTED_ERROR_DESCRIPTION } from "../components/error/route-error-boundary.js";
import { NavBar } from "../components/layout/nav-bar.js";
import { Footer } from "../components/layout/footer.js";
import { DemoBanner } from "../components/layout/demo-banner.js";
import { AuthExtrasProvider } from "../contexts/auth-extras-context.js";
import { GlobalPlayerProvider, useGlobalPlayer } from "../contexts/global-player-context.js";
import { NotificationProvider } from "../contexts/notification-context.js";
import { UploadProvider } from "../contexts/upload-context.js";
import { GlobalPlayer } from "../components/media/global-player.js";
import { MiniUploadIndicator } from "../components/upload/mini-upload-indicator.js";
import { BottomTabBar } from "../components/layout/bottom-tab-bar.js";
import { DEMO_MODE, isMinimalLaunchMode } from "../lib/config.js";
import { siteUrl } from "../lib/site-url.js";
import { fetchAuthStateServer } from "../lib/api-server.js";
import { ToastProvider } from "../components/ui/toast.js";
import globalCss from "../styles/global.css?url";
import sourceSansRomanUrl from "@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2?url";
import styles from "./__root.module.css";

// The minimal launch surface shares a card that makes no claim about the cooperative entity.
const defaultOgImageUrl = isMinimalLaunchMode()
  ? `${siteUrl()}/og/launch.png`
  : `${siteUrl()}/og/default.png`;

export const Route = createRootRoute({
  // Resolved here, ahead of every child guard and loader, so they read `context.authState` instead
  // of each fetching `GET /api/me` again for the same server render.
  beforeLoad: async (): Promise<{ authState: AuthState }> => {
    const authState = await fetchAuthStateServer();
    return { authState };
  },
  // The same answer again, as loader data, for the shell below to read. Loader data is what the
  // router dehydrates into the SSR markup and restores onto the match before anything renders on
  // the client, so the shell's auth providers hold the server's user from the first client render
  // and never mistake a signed-in session settling for a sign-in (which would invalidate every
  // route on load). `beforeLoad` context is what the guards read, but the client rebuilds it only
  // for a match once its chunk has been verified, so it can arrive late or be dropped; loader
  // data cannot. No request of its own: the loader only forwards what `beforeLoad` resolved.
  loader: ({ context }): { authState: AuthState } => ({ authState: context.authState }),
  errorComponent: RootErrorFallback,
  notFoundComponent: NotFoundPage,
  headers: ({ ssr }) => ssr?.nonce === undefined
    ? undefined
    : {
        "Content-Security-Policy": buildContentSecurityPolicy({
          nonce: ssr.nonce,
          siteUrl: siteUrl(),
          imgProxyUrl: process.env["IMGPROXY_URL"],
          mediaUrl: process.env["SRS_HLS_URL"],
          storageUrl: process.env["S3_ENDPOINT"],
          mediaOriginUrl: process.env["MEDIA_ORIGIN_URL"],
          shopifyStoreDomain: process.env["SHOPIFY_STORE_DOMAIN"],
        }),
      },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: "S/NC" },
      { property: "og:title", content: "S/NC" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "S/NC" },
      // No global og:image dimensions: routes override og:image with arbitrary-size
      // media (avatars, thumbnails) and TanStack dedups per-property — global dims
      // would survive those overrides and misdescribe their images (review finding).
      // Scrapers measure dimensionless og:images natively.
      { property: "og:image", content: defaultOgImageUrl },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "S/NC" },
      { name: "twitter:image", content: defaultOgImageUrl },
    ],
    links: [
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      {
        rel: "icon",
        href: "/favicon-32-light.png",
        type: "image/png",
        sizes: "32x32",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "icon",
        href: "/favicon-32-dark.png",
        type: "image/png",
        sizes: "32x32",
        media: "(prefers-color-scheme: dark)",
      },
      {
        rel: "icon",
        href: "/favicon-16-light.png",
        type: "image/png",
        sizes: "16x16",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "icon",
        href: "/favicon-16-dark.png",
        type: "image/png",
        sizes: "16x16",
        media: "(prefers-color-scheme: dark)",
      },
      {
        rel: "apple-touch-icon",
        href: "/apple-touch-icon-light.png",
        sizes: "180x180",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "apple-touch-icon",
        href: "/apple-touch-icon-dark.png",
        sizes: "180x180",
        media: "(prefers-color-scheme: dark)",
      },
      {
        rel: "preload",
        href: sourceSansRomanUrl,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: globalCss },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  useEffect(() => {
    installGlobalErrorHandlers();
  }, []);

  return (
    <RootDocument>
      <RootLayout />
    </RootDocument>
  );
}

export function RootLayout(): ReactElement {
  useRouteAnnouncer();
  // Loader data, not route context: see the root loader above.
  const { authState } = Route.useLoaderData();

  // Custom properties set on this wrapper override their token defaults for the whole shell.
  const shellVariables = {
    ...(DEMO_MODE && { "--demo-banner-height": "32px" }),
    // The minimal launch surface renders no bottom tab bar, so nothing reserves room for one.
    ...(isMinimalLaunchMode() && { "--tab-bar-height": "0px" }),
  } as CSSProperties;

  return (
    <div style={shellVariables}>
      <DemoBanner />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <NotificationProvider serverUserId={authState?.user?.id ?? null}>
        <GlobalPlayerProvider>
          <UploadProvider>
            <AppShell serverAuth={authState} />
          </UploadProvider>
        </GlobalPlayerProvider>
      </NotificationProvider>
      <ToastProvider />
    </div>
  );
}

/**
 * Inner shell that consumes GlobalPlayerContext for layout signals. The root route's SSR auth
 * state seeds one `AuthExtrasProvider` around the header and the outlet, so every reader in the
 * shell shares a single resolution of roles and supporter status.
 */
function AppShell({ serverAuth }: { readonly serverAuth?: AuthState }) {
  const { state: playerState, chatPortalRef } = useGlobalPlayer();
  // Only the pathname is read: it names the route whose voice the live player takes.
  const currentPath = useRouterState({ select: (state) => state.location.pathname });

  const isLiveLayout = playerState.liveLayout !== null;
  const isTheater = playerState.liveLayout === "theater";
  const isChatCollapsed = playerState.chatCollapsed;
  const isMobileChatOpen = playerState.liveMobileChatOpen;
  // In the live layout the expanded player is the first cell of the route's content grid, so it
  // takes that route's voice scope like the outlet below it: on /live, TV's 2px frame radius.
  const playerVoiceAttributes = isLiveLayout
    ? { "data-route": resolveRouteVoice(currentPath) }
    : undefined;

  return (
    <AuthExtrasProvider {...(serverAuth !== undefined && { serverAuth })}>
      {!isTheater && <NavBar {...(serverAuth !== undefined && { serverAuth })} />}
      <main
        id="main-content"
        className={clsx(
          "main-content",
          isLiveLayout && styles.liveGrid,
          isTheater && styles.liveGridTheater,
          isLiveLayout && isChatCollapsed && styles.liveGridChatCollapsed,
          isLiveLayout && isMobileChatOpen && styles.liveGridMobileChat,
        )}
      >
        <GlobalPlayer
          {...(playerVoiceAttributes !== undefined
            ? { routeVoiceAttributes: playerVoiceAttributes }
            : {})}
        />
        <div className={clsx(isLiveLayout && styles.outletColumn)}>
          <RouteVoiceOutlet />
        </div>
        {/* In the live layout the footer is a grid cell of its own, under the status row, so
            the viewport-height grid never clips it. Elsewhere it follows <main> as usual. */}
        {isLiveLayout && !isTheater && (
          <div className={styles.liveGridFooter}>
            <Footer />
          </div>
        )}
        <div
          ref={chatPortalRef}
          className={clsx(
            isLiveLayout && styles.chatPortal,
            !isLiveLayout && styles.chatPortalHidden,
          )}
        />
      </main>
      <MiniUploadIndicator />
      {!isTheater && !isMinimalLaunchMode() && <BottomTabBar />}
      {!isLiveLayout && !isTheater && <Footer />}
    </AuthExtrasProvider>
  );
}

export function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const nonce = useRouter().options.ssr?.nonce;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The production CSP admits this first-paint script with the request's nonce. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOTSTRAP_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        <AppearanceControllerLifecycle />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootErrorFallback({ error, reset }: ErrorComponentProps) {
  logClientError({
    source: "error-boundary",
    location: "RootErrorFallback",
    error: error instanceof Error ? error.message : String(error),
    errorType: error instanceof Error ? error.name : undefined,
    url: typeof window !== "undefined" ? window.location.href : undefined,
  });

  return (
    <RootDocument>
      <ErrorPage
        statusCode={500}
        title="Something went wrong"
        description={UNEXPECTED_ERROR_DESCRIPTION}
        showRetry
        onRetry={reset}
      />
    </RootDocument>
  );
}

function NotFoundPage() {
  return (
    <ErrorPage
      statusCode={404}
      title="Page not found"
      description="The page you're looking for doesn't exist or has been moved."
    />
  );
}
