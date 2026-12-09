import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { z } from "zod/mini";
import { useState, useEffect } from "react";
import type React from "react";
import type { FormEvent } from "react";

import type {
  StreamKeyResponse,
  StreamKeyCreatedResponse,
  CreateSimulcastDestination,
  UpdateSimulcastDestination,
} from "@snc/shared";
import {
  DESTINATION_NOT_CREATED_SEARCH_PARAM,
  MAX_CREATOR_SIMULCAST_DESTINATIONS,
  SIMULCAST_PLATFORMS,
  SIMULCAST_PLATFORM_KEYS,
} from "@snc/shared";

import { SimulcastDestinationManager } from "../../../../components/simulcast/simulcast-destination-manager.js";
import { ConfirmDialog } from "../../../../components/ui/confirm-dialog.js";
import { apiMutate } from "../../../../lib/fetch-utils.js";
import { navigateExternal } from "../../../../lib/url.js";
import {
  fetchStreamKeys,
  createStreamKey,
  revokeStreamKey,
  fetchCreatorSimulcastDestinations,
  createCreatorSimulcastDestination,
  updateCreatorSimulcastDestination,
  deleteCreatorSimulcastDestination,
} from "../../../../lib/streaming.js";

import buttonStyles from "../../../../styles/button.module.css";
import errorStyles from "../../../../styles/error-alert.module.css";
import formStyles from "../../../../styles/form.module.css";
import successStyles from "../../../../styles/success-alert.module.css";
import settingsStyles from "../../../../styles/settings-page.module.css";
import styles from "./streaming.module.css";

// ── Parent Route Reference ──

const parentRoute = getRouteApi("/creators/$creatorId/manage");

// ── Route ──

export const Route = createFileRoute(
  "/creators/$creatorId/manage/streaming",
)({
  validateSearch: z.object({
    connected: z.optional(z.string()),
    error: z.optional(z.string()),
    // Set by the streaming-connect callbacks. An unknown value reads as absent, so a stale or
    // hand-edited link cannot fail the page.
    [DESTINATION_NOT_CREATED_SEARCH_PARAM]: z.catch(
      z.optional(z.enum(SIMULCAST_PLATFORM_KEYS)),
      undefined,
    ),
  }),
  component: StreamingPage,
});

// ── ConnectButton ──

function ConnectButton({ platform, creatorId, label }: {
  readonly platform: "twitch" | "youtube";
  readonly creatorId: string;
  readonly label: string;
}) {
  const [isConnecting, setIsConnecting] = useState(false);

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const result = await apiMutate<{ authorizationUrl: string }>(
        `/api/streaming/connect/${platform}/start`,
        { method: "POST", body: { creatorId } },
      );
      navigateExternal(result.authorizationUrl);
    } catch {
      setIsConnecting(false);
    }
  };

  return (
    <button
      type="button"
      className={buttonStyles.secondaryButton}
      onClick={handleConnect}
      disabled={isConnecting}
    >
      {isConnecting ? `Connecting to ${label}…` : `Connect ${label}`}
    </button>
  );
}

// ── Component ──

function StreamingPage(): React.ReactElement {
  const { creator, memberRole, isAdmin } = parentRoute.useLoaderData();
  const creatorId = creator.id;
  const isOwner = isAdmin || memberRole === "owner";
  const search = Route.useSearch();
  const { connected, error: connectError } = search;
  const notCreatedPlatform = search[DESTINATION_NOT_CREATED_SEARCH_PARAM];

  const [keys, setKeys] = useState<StreamKeyResponse[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<StreamKeyCreatedResponse | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);
  const [keyPendingRevoke, setKeyPendingRevoke] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadKeys = async (): Promise<void> => {
    try {
      const res = await fetchStreamKeys(creatorId);
      setKeys(res.keys);
    } catch {
      setError("Failed to load stream keys");
    }
  };

  useEffect(() => {
    if (isOwner) void loadKeys();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- creatorId is stable for the route lifetime
  }, [isOwner]);

  const handleCreate = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    setIsCreating(true);
    setError("");
    setSuccess("");
    setNewlyCreatedKey(null);
    setKeyCopied(false);

    try {
      const created = await createStreamKey(creatorId, newKeyName.trim());
      setNewlyCreatedKey(created);
      setNewKeyName("");
      setSuccess(`Key "${created.name}" created. Copy the key now — it won't be shown again.`);
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create key");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopyKey = async (): Promise<void> => {
    if (!newlyCreatedKey) return;
    try {
      await navigator.clipboard.writeText(newlyCreatedKey.rawKey);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 2000);
    } catch {
      // Clipboard unavailable — user can still select-all from the code element
    }
  };

  const handleRevoke = async (keyId: string, keyName: string): Promise<void> => {
    setError("");
    setSuccess("");
    setNewlyCreatedKey(null);

    try {
      await revokeStreamKey(creatorId, keyId);
      setSuccess(`Key "${keyName}" revoked`);
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke key");
    }
  };

  const handleConfirmRevoke = async (): Promise<void> => {
    if (!keyPendingRevoke) return;
    const { id, name } = keyPendingRevoke;
    setKeyPendingRevoke(null);
    await handleRevoke(id, name);
  };

  // ── Simulcast API callbacks (closed over creatorId) ──

  const fetchDestinations = async () =>
    fetchCreatorSimulcastDestinations(creatorId);

  const createDest = async (input: CreateSimulcastDestination) =>
    createCreatorSimulcastDestination(creatorId, input);

  const updateDest = async (id: string, input: UpdateSimulcastDestination) =>
    updateCreatorSimulcastDestination(creatorId, id, input);

  const deleteDest = async (id: string) =>
    deleteCreatorSimulcastDestination(creatorId, id);

  if (!isOwner) {
    return (
      <div className={settingsStyles.page}>
        <h1 className={styles.pageHeading}>Streaming</h1>
        <p>Only creator owners can manage stream keys.</p>
      </div>
    );
  }

  const activeKeys = keys.filter((k) => !k.revokedAt);
  const revokedKeys = keys.filter((k) => k.revokedAt);

  return (
    <div className={settingsStyles.page}>
      <h1 className={styles.pageHeading}>Streaming</h1>

      <h2 className={styles.heading}>Stream Keys</h2>
      <p className={styles.description}>
        Use these keys to connect OBS or other streaming software. Each key
        identifies your stream — keep them secret.
      </p>

      {error && (
        <div className={errorStyles.error} role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className={successStyles.success} role="status">
          {success}
        </div>
      )}

      {newlyCreatedKey && (
        <div className={styles.newKeyBanner} role="alert">
          <p className={styles.newKeyLabel}>New stream key (copy now):</p>
          <div className={styles.newKeyRow}>
            <code className={styles.newKeyValue}>{newlyCreatedKey.rawKey}</code>
            <button
              type="button"
              className={styles.copyKeyButton}
              onClick={() => { void handleCopyKey(); }}
              aria-label="Copy stream key to clipboard"
            >
              {keyCopied ? "Copied!" : "Copy"}
            </button>
          </div>
          <p className={styles.newKeyHint}>
            RTMP URL: <code>rtmp://stream.s-nc.tv/live/livestream?key={newlyCreatedKey.rawKey}</code>
          </p>
        </div>
      )}

      {/* Create Key Form */}
      <form onSubmit={handleCreate} className={styles.createForm}>
        <input
          type="text"
          value={newKeyName}
          onChange={(e) => setNewKeyName(e.target.value)}
          placeholder="Key name (e.g., OBS Home)"
          className={formStyles.input}
          disabled={isCreating}
          maxLength={100}
          aria-label="Stream key name"
        />
        <button
          type="submit"
          className={buttonStyles.primaryButton}
          disabled={isCreating || !newKeyName.trim()}
        >
          {isCreating ? "Creating\u2026" : "Create Key"}
        </button>
      </form>

      {/* Active Keys */}
      {activeKeys.length > 0 && (
        <section>
          <h3 className={styles.subheading}>Active Keys</h3>
          <ul className={styles.keyList}>
            {activeKeys.map((key) => (
              <li key={key.id} className={styles.keyItem}>
                <div className={styles.keyInfo}>
                  <span className={styles.keyName}>{key.name}</span>
                  <code className={styles.keyPrefix}>{key.keyPrefix}\u2026</code>
                  <span className={styles.keyDate}>
                    Created {new Date(key.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.revokeButton}
                  onClick={() => setKeyPendingRevoke({ id: key.id, name: key.name })}
                  aria-label={`Revoke key ${key.name}`}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Revoked Keys */}
      {revokedKeys.length > 0 && (
        <section>
          <h3 className={styles.subheading}>Revoked Keys</h3>
          <ul className={styles.keyList}>
            {revokedKeys.map((key) => (
              <li key={key.id} className={styles.keyItemRevoked}>
                <div className={styles.keyInfo}>
                  <span className={styles.keyName}>{key.name}</span>
                  <code className={styles.keyPrefix}>{key.keyPrefix}\u2026</code>
                  <span className={styles.keyDate}>
                    Revoked {new Date(key.revokedAt!).toLocaleDateString()}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Connect Streaming Accounts ── */}
      <section className={styles.connectSection}>
        <h2 className={styles.heading}>Connect Streaming Accounts</h2>
        <p className={styles.description}>
          Auto-fill your stream key and RTMP URL from your streaming platform.
        </p>

        {connected && (
          <div className={successStyles.success} role="status">
            {connected === "twitch" ? "Twitch" : "YouTube"} account connected!
            Review the new destination below and activate it when ready.
          </div>
        )}

        {connectError && (
          <div className={errorStyles.error} role="alert">
            {connectError}
          </div>
        )}

        {notCreatedPlatform !== undefined && (
          <div className={errorStyles.error} role="alert">
            The {SIMULCAST_PLATFORMS[notCreatedPlatform].label} destination was not created
            automatically. Review your simulcast destinations below and add it yourself if it is
            missing.
          </div>
        )}

        <div className={styles.connectButtons}>
          <ConnectButton platform="twitch" creatorId={creatorId} label="Twitch" />
          <ConnectButton platform="youtube" creatorId={creatorId} label="YouTube" />
        </div>
      </section>

      {/* ── Simulcast Destinations ── */}
      <section className={styles.simulcastSection}>
        <h2 className={styles.heading}>Simulcast Destinations</h2>
        <p className={styles.description}>
          Simulcast your stream to external platforms like Twitch and YouTube.
          Destinations stay active across all your streams until you toggle them off.
          Changes apply the next time you start streaming.
        </p>

        <SimulcastDestinationManager
          fetchDestinations={fetchDestinations}
          createDestination={createDest}
          updateDestination={updateDest}
          deleteDestination={deleteDest}
          maxDestinations={MAX_CREATOR_SIMULCAST_DESTINATIONS}
          variant="list"
        />
      </section>

      {/* ── Revoke Confirmation Dialog ── */}
      <ConfirmDialog
        open={keyPendingRevoke !== null}
        title="Revoke key?"
        confirmLabel="Revoke key"
        onConfirm={() => { void handleConfirmRevoke(); }}
        onCancel={() => setKeyPendingRevoke(null)}
      >
        Revoking &ldquo;{keyPendingRevoke?.name ?? ""}&rdquo; will disconnect any streaming
        software using it. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
