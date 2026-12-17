import type React from "react";
import { useEffect, useState } from "react";
import * as z from "zod/mini";

import type { BandsintownConfigResponse } from "@snc/shared";
import { BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS } from "@snc/shared";

import {
  BandsintownCooldownError,
  disconnectBandsintown,
  fetchBandsintownConfig,
  saveBandsintownConfig,
  syncBandsintown,
} from "../../lib/bandsintown.js";
import styles from "./bandsintown-settings-panel.module.css";

// ── Types ──

export interface BandsintownSettingsPanelProps {
  readonly creatorId: string;
}

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "loaded"; readonly config: BandsintownConfigResponse }
  | { readonly status: "error"; readonly message: string };

type BusyAction = "save" | "sync" | "disconnect";

interface Notice {
  readonly kind: "status" | "alert";
  readonly text: string;
}

// ── Validation ──

const formSchema = z.object({
  artistIdentifier: z.string().check(
    z.trim(),
    z.minLength(1, "Enter a Bandsintown artist URL, an id_<number>, or the artist name"),
    z.maxLength(300),
  ),
  apiKey: z.string(),
  clearKey: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

// ── Private Helpers ──

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong";

const lastSyncedLabel = (config: BandsintownConfigResponse): string =>
  config.lastSyncedAt ? new Date(config.lastSyncedAt).toLocaleString() : "Never synced";

/** Which key field to send: a typed key replaces the stored one, a tick clears it, otherwise omit to keep it. */
const apiKeyField = (values: FormValues): { apiKey: string | null } | Record<never, never> => {
  if (values.clearKey) return { apiKey: null };
  if (values.apiKey.trim().length > 0) return { apiKey: values.apiKey.trim() };
  return {};
};

// ── Public API ──

/**
 * Manage a creator's Bandsintown connection: connect or update the artist and API key, sync
 * now, and disconnect. Expects the route to supply the section's `h2`; the panel renders
 * `h3` sub-headings only. The API key is never echoed back by the server, so after a save
 * the input is cleared and only "a key is saved" is shown.
 */
export function BandsintownSettingsPanel({
  creatorId,
}: BandsintownSettingsPanelProps): React.ReactElement {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [artistIdentifier, setArtistIdentifier] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState<BusyAction | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // Bumped by Retry to run the load again for the same creator.
  const [loadNonce, setLoadNonce] = useState(0);

  const applyConfig = (config: BandsintownConfigResponse): void => {
    setState({ status: "loaded", config });
    setArtistIdentifier(config.artistIdentifier ?? "");
  };

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    void fetchBandsintownConfig(creatorId)
      .then((config) => {
        if (!cancelled) applyConfig(config);
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", message: errorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [creatorId, loadNonce]);

  const handleSave = async (): Promise<void> => {
    const parsed = z.safeParse(formSchema, { artistIdentifier, apiKey, clearKey });
    if (!parsed.success) {
      setNotice({ kind: "alert", text: parsed.error.issues[0]?.message ?? "Check the Bandsintown settings" });
      return;
    }
    setBusy("save");
    setNotice(null);
    try {
      const config = await saveBandsintownConfig(creatorId, {
        artistIdentifier: parsed.data.artistIdentifier,
        ...apiKeyField(parsed.data),
      });
      applyConfig(config);
      setApiKey("");
      setClearKey(false);
      setNotice({
        kind: "status",
        text: `Connected to ${config.artistDisplayName ?? config.artistIdentifier}. ${config.upcomingCount} upcoming show${config.upcomingCount === 1 ? "" : "s"} synced.`,
      });
    } catch (error) {
      setNotice({ kind: "alert", text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const handleSync = async (): Promise<void> => {
    setBusy("sync");
    setNotice(null);
    try {
      const config = await syncBandsintown(creatorId);
      applyConfig(config);
      setNotice({
        kind: "status",
        text: `${config.upcomingCount} upcoming show${config.upcomingCount === 1 ? "" : "s"} synced.`,
      });
    } catch (error) {
      if (error instanceof BandsintownCooldownError) {
        // Saving also syncs, so this is the expected answer right after a save.
        setNotice({ kind: "status", text: `Sync is cooling down. Try again in ${error.retryAfterSeconds} seconds.` });
      } else {
        setNotice({ kind: "alert", text: errorMessage(error) });
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async (): Promise<void> => {
    setBusy("disconnect");
    setNotice(null);
    try {
      await disconnectBandsintown(creatorId);
      applyConfig(await fetchBandsintownConfig(creatorId));
      setApiKey("");
      setClearKey(false);
      setNotice({ kind: "status", text: "Disconnected from Bandsintown. Cached shows were removed." });
    } catch (error) {
      setNotice({ kind: "alert", text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  if (state.status === "loading") {
    return <p className={styles.status}>Loading Bandsintown settings…</p>;
  }

  if (state.status === "error") {
    return (
      <p className={styles.alert} role="alert">
        {state.message}{" "}
        <button type="button" className={styles.secondaryButton} onClick={() => setLoadNonce((nonce) => nonce + 1)}>
          Retry
        </button>
      </p>
    );
  }

  const { config } = state;
  const disabled = busy !== null;
  const canClear = config.apiKeyConfigured && config.platformFallbackAvailable;

  return (
    <div className={styles.panel}>
      {config.lastSyncError && (
        <p className={styles.alert} role="alert">
          Last sync failed: {config.lastSyncError}
        </p>
      )}
      {notice && (
        <p className={notice.kind === "alert" ? styles.alert : styles.status} role={notice.kind}>
          {notice.text}
        </p>
      )}

      <dl className={styles.summary}>
        <div className={styles.summaryItem}>
          <dt>Status</dt>
          <dd>{config.connected ? `Connected to ${config.artistDisplayName ?? config.artistIdentifier}` : "Not connected"}</dd>
        </div>
        <div className={styles.summaryItem}>
          <dt>Last synced</dt>
          <dd>{config.connected ? lastSyncedLabel(config) : "—"}</dd>
        </div>
        <div className={styles.summaryItem}>
          <dt>Upcoming shows</dt>
          <dd>{config.upcomingCount}</dd>
        </div>
        <div className={styles.summaryItem}>
          <dt>API key</dt>
          <dd>
            {config.apiKeyConfigured
              ? "A per-artist key is saved"
              : config.platformFallbackAvailable
                ? "Using the platform key"
                : "None"}
          </dd>
        </div>
      </dl>

      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <div className={styles.field}>
          <label htmlFor="bandsintown-artist">Bandsintown artist</label>
          <input
            id="bandsintown-artist"
            type="text"
            value={artistIdentifier}
            onChange={(event) => setArtistIdentifier(event.target.value)}
            placeholder="https://www.bandsintown.com/a/15532000-animal-future"
            autoComplete="off"
            disabled={disabled}
            aria-describedby="bandsintown-artist-hint"
            maxLength={300}
          />
          <p id="bandsintown-artist-hint" className={styles.hint}>
            Paste the artist&rsquo;s Bandsintown page URL, an <code>id_&lt;number&gt;</code>, or the artist name.
            Upcoming shows are pulled from Bandsintown automatically.
          </p>
        </div>

        <div className={styles.field}>
          <label htmlFor="bandsintown-api-key">Bandsintown API key</label>
          <input
            id="bandsintown-api-key"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={config.apiKeyConfigured ? "A key is saved. Enter a new key to replace it." : "Paste the artist's API key"}
            autoComplete="new-password"
            spellCheck={false}
            disabled={disabled}
            maxLength={512}
            aria-describedby="bandsintown-api-key-hint"
          />
          <p id="bandsintown-api-key-hint" className={styles.hint}>
            In Bandsintown for Artists, open Settings &rarr; General &rarr; Get API Key. Leave blank to keep the
            saved key{config.platformFallbackAvailable ? " or use the platform key" : ""}.
          </p>
        </div>

        {canClear && (
          <div className={styles.field}>
            <label htmlFor="bandsintown-clear-key" className={styles.checkboxLabel}>
              <input
                id="bandsintown-clear-key"
                type="checkbox"
                checked={clearKey}
                onChange={(event) => setClearKey(event.target.checked)}
                disabled={disabled}
              />
              Clear the saved API key and use the platform key
            </label>
          </div>
        )}

        <div className={styles.actions}>
          {/* Enabled while blank on purpose: the schema answers a blank submit with a reason. */}
          <button type="submit" className={styles.primaryButton} disabled={disabled}>
            {busy === "save" ? "Saving…" : config.connected ? "Save and sync" : "Connect"}
          </button>
          {config.connected && (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={disabled}
              onClick={() => void handleSync()}
            >
              {busy === "sync" ? "Syncing…" : "Sync now"}
            </button>
          )}
          {config.connected && (
            <button
              type="button"
              className={styles.dangerButton}
              disabled={disabled}
              onClick={() => void handleDisconnect()}
            >
              {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
            </button>
          )}
        </div>
        {config.connected && (
          <p className={styles.hint}>
            Manual syncs are limited to one every {BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS / 1000} seconds; shows
            refresh automatically about once an hour.
          </p>
        )}
      </form>
    </div>
  );
}
