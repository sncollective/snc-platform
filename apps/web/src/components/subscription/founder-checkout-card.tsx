import { useEffect, useRef, useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import { Link, useNavigate } from "@tanstack/react-router";
import { z, safeParse } from "zod/mini";

import type {
  FounderCadence,
  FounderConfigResponse,
  FounderPreference,
} from "@snc/shared";
import { FOUNDER_CADENCES } from "@snc/shared";

import { clsx } from "clsx/lite";

import { createFounderCheckout, fetchMyFounder } from "../../lib/founder.js";
import {
  isFounderPreferenceKey,
  validateFounderPreference,
} from "../../lib/founder-preference.js";
import {
  clearFounderDraft,
  readFounderDraft,
  writeFounderDraft,
} from "../../lib/founder-draft.js";
import { navigateExternal } from "../../lib/url.js";
import { formatPrice } from "../../lib/format.js";
import buttonStyles from "../../styles/button.module.css";
import errorStyles from "../../styles/error-alert.module.css";
import formStyles from "../../styles/form.module.css";
import { FounderPreferencePicker } from "./founder-preference-picker.js";
import styles from "./founder-checkout-card.module.css";

// ── Public Types ──

export interface FounderCheckoutCardProps {
  /** The live Founder config: bounds, presets and preference options. */
  readonly config: FounderConfigResponse;
  readonly isAuthenticated: boolean;
  /**
   * The signed-in visitor is a Founder Supporter, which is whose stored preference can be
   * prefilled. Anyone else never asks for `/api/me/founder`.
   */
  readonly isFounder: boolean;
  /**
   * The user holds an active or pending platform subscription. The API refuses a monthly
   * Founder checkout with `409 ALREADY_SUBSCRIBED`, so Monthly is switched off up front.
   */
  readonly monthlyBlocked: boolean;
}

// ── Private Constants ──

/** A dollar amount typed by a visitor: up to seven whole dollars and up to two cents. */
const DOLLARS_PATTERN = /^(\d{1,7})(?:\.(\d{0,2}))?$/;

const CADENCE_LABELS: Record<FounderCadence, string> = {
  monthly: "Monthly",
  one_time: "One-time",
};

const CADENCE_COPY: Record<FounderCadence, string> = {
  monthly: "Repeats every month. Cancel any time from your settings.",
  one_time: "A single contribution. Nothing renews.",
};

const PREFERENCE_LEGEND = "What would you most like to see us focus on?";
const PREFERENCE_HINT = "You can change this at any time in your settings.";

// ── Private Helpers ──

/** `12.5` becomes `1250`; anything that is not a plain dollar amount becomes `null`. */
const dollarsToCents = (input: string): number | null => {
  const match = DOLLARS_PATTERN.exec(input.trim());
  if (match === null) return null;
  const dollars = Number(match[1]);
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  return dollars * 100 + cents;
};

type AmountValidation = { readonly ok: true } | { readonly ok: false; readonly message: string };

/**
 * Validate cents against the live bounds with zod/mini, then name the rule that failed. A
 * missing amount means the custom input is empty; `null` cents from a non-empty input means
 * it did not parse as dollars.
 */
const validateAmount = (
  amountCents: number | null,
  config: FounderConfigResponse,
  customIsEmpty: boolean,
): AmountValidation => {
  if (amountCents === null) {
    return {
      ok: false,
      message: customIsEmpty
        ? `Enter an amount of at least ${formatPrice(config.minAmountCents)}.`
        : "Enter a dollar amount, like 10 or 12.50.",
    };
  }
  const schema = z.object({
    amountCents: z.int().check(z.minimum(config.minAmountCents), z.maximum(config.maxAmountCents)),
  });
  if (safeParse(schema, { amountCents }).success) return { ok: true };
  if (amountCents < config.minAmountCents) {
    return { ok: false, message: `The minimum is ${formatPrice(config.minAmountCents)}.` };
  }
  return { ok: false, message: `The maximum is ${formatPrice(config.maxAmountCents)}.` };
};

const presetsFor = (config: FounderConfigResponse, cadence: FounderCadence): readonly number[] =>
  cadence === "monthly" ? config.monthlyPresetsCents : config.oneTimePresetsCents;

/** The middle preset is the suggested amount when nothing has been chosen yet. */
const defaultPreset = (presets: readonly number[]): number | "custom" =>
  presets[Math.floor(presets.length / 2)] ?? "custom";

/** A restored draft's amount: a preset when it matches one exactly, otherwise the custom input. */
const selectionForAmount = (
  amountCents: number,
  presets: readonly number[],
): { readonly selection: number | "custom"; readonly customAmount: string } =>
  presets.includes(amountCents)
    ? { selection: amountCents, customAmount: "" }
    : { selection: "custom", customAmount: (amountCents / 100).toFixed(2) };

// ── Public API ──

/**
 * The pay-what-you-want Founder card on `/pricing`: a Monthly / One-time toggle, the suggested
 * presets with a free-form amount, and the content/services preference picker.
 *
 * Logged out, Continue saves the choice to `sessionStorage` (thirty-minute TTL) and sends the
 * visitor to `/register?returnTo=/pricing`. Back on the page, the draft is restored in an
 * effect (never during render), cleared from storage, and confirmed by a banner; the visitor
 * then clicks Continue themselves to reach Stripe Checkout. A signed-in Founder without a
 * draft gets their stored preference prefilled instead.
 */
export function FounderCheckoutCard({
  config,
  isAuthenticated,
  isFounder,
  monthlyBlocked,
}: FounderCheckoutCardProps): React.ReactElement {
  const navigate = useNavigate();
  const [cadence, setCadence] = useState<FounderCadence>("monthly");
  const [selection, setSelection] = useState<number | "custom">(() =>
    defaultPreset(config.monthlyPresetsCents),
  );
  const [customAmount, setCustomAmount] = useState("");
  const [preference, setPreference] = useState<FounderPreference | null>(null);
  const [amountError, setAmountError] = useState<string | undefined>(undefined);
  const [otherError, setOtherError] = useState<string | undefined>(undefined);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set once a draft has been restored, so the stored-preference prefill never overwrites it.
  const restoredDraftRef = useRef(false);

  const presets = presetsFor(config, cadence);
  const amountCents = selection === "custom" ? dollarsToCents(customAmount) : selection;

  // Restore at most once, in an effect: a pending draft first, else a signed-in Founder's
  // stored preference. Once a draft has been restored the ref short-circuits every later run,
  // so a session that flips from pending to known (SSR hydration, an OAuth return, a StrictMode
  // replay) never fetches the stored preference over the restored choice.
  useEffect(() => {
    if (restoredDraftRef.current) return;

    const draft = readFounderDraft(config);
    if (draft !== null) {
      restoredDraftRef.current = true;
      setCadence(draft.cadence);
      const restored = selectionForAmount(draft.amountCents, presetsFor(config, draft.cadence));
      setSelection(restored.selection);
      setCustomAmount(restored.customAmount);
      setPreference(draft.preference);
      setRestoredFromDraft(true);
      clearFounderDraft();
      return;
    }

    if (!isAuthenticated || !isFounder) return;

    const controller = new AbortController();
    void (async () => {
      try {
        const me = await fetchMyFounder(undefined, controller.signal);
        if (controller.signal.aborted || me.preference === null || !me.preference.isListed) return;
        if (!isFounderPreferenceKey(me.preference.option)) return;
        setPreference({ option: me.preference.option, otherText: me.preference.otherText });
      } catch {
        // The prefill is a convenience; checkout works without it.
      }
    })();
    return () => controller.abort();
  }, [config, isAuthenticated, isFounder]);

  // A blocking platform subscription takes Monthly off the table, and the visitor keeps their
  // amount: on the one-time preset when it has one, otherwise on Custom with the same dollars.
  // Reconciling through the same helper as the draft restore keeps the checked radio identical
  // to what Continue submits. An unparseable custom amount has nothing to carry, so Custom simply
  // stays on what was typed.
  useEffect(() => {
    if (!monthlyBlocked || cadence !== "monthly") return;
    setCadence("one_time");
    if (amountCents === null) return;
    const carried = selectionForAmount(amountCents, presetsFor(config, "one_time"));
    setSelection(carried.selection);
    setCustomAmount(carried.customAmount);
  }, [monthlyBlocked, cadence, amountCents, config]);

  const changeCadence = (next: FounderCadence): void => {
    setCadence(next);
    setSelection(defaultPreset(presetsFor(config, next)));
    setCustomAmount("");
    setAmountError(undefined);
  };

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);

    const amount = validateAmount(amountCents, config, customAmount.trim() === "");
    if (!amount.ok) {
      setAmountError(amount.message);
      return;
    }
    setAmountError(undefined);

    const pref = validateFounderPreference(preference);
    if (!pref.ok) {
      setOtherError(pref.message);
      return;
    }
    setOtherError(undefined);

    const request = { cadence, amountCents: amountCents ?? config.minAmountCents, preference };

    if (!isAuthenticated) {
      writeFounderDraft(request);
      void navigate({ to: "/register", search: { returnTo: "/pricing" } });
      return;
    }

    setIsSubmitting(true);
    try {
      const url = await createFounderCheckout(request);
      navigateExternal(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Checkout could not be started. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitLabel = isSubmitting
    ? "Starting checkout…"
    : isAuthenticated
      ? "Continue to Stripe Checkout"
      : "Continue";

  return (
    <form className={styles.card} onSubmit={(e) => { void handleSubmit(e); }} noValidate>
      <h2 className={styles.cardHeading}>Founder Supporter</h2>

      {restoredFromDraft && (
        <p className={styles.restoredBanner} role="status">
          {isAuthenticated
            ? "Welcome back! Your earlier choices were restored. Continue to Stripe Checkout when you're ready."
            : "We restored the support you chose earlier."}
        </p>
      )}

      <fieldset className={styles.fieldset}>
        <legend className={formStyles.label}>How would you like to support?</legend>
        <div className={styles.cadenceOptions}>
          {FOUNDER_CADENCES.map((option) => {
            const isDisabled = option === "monthly" && monthlyBlocked;
            return (
              <label
                key={option}
                className={styles.cadenceOption}
                data-selected={cadence === option}
              >
                <input
                  type="radio"
                  name="founder-cadence"
                  value={option}
                  checked={cadence === option}
                  disabled={isDisabled}
                  onChange={() => changeCadence(option)}
                />
                <span>{CADENCE_LABELS[option]}</span>
              </label>
            );
          })}
        </div>
        <p className={formStyles.fieldHint}>{CADENCE_COPY[cadence]}</p>
        {monthlyBlocked && (
          <p className={formStyles.fieldHint}>
            Monthly is off because you already have a platform subscription. You can manage it in{" "}
            <Link to="/settings/subscriptions" className={styles.textLink}>
              your settings
            </Link>
            ; a one-time contribution still works.
          </p>
        )}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend className={formStyles.label}>Amount</legend>
        <div className={styles.amountOptions}>
          {presets.map((preset) => (
            <label
              key={preset}
              className={styles.amountOption}
              data-selected={selection === preset}
            >
              <input
                type="radio"
                name="founder-amount"
                value={preset}
                checked={selection === preset}
                onChange={() => {
                  setSelection(preset);
                  setCustomAmount("");
                  setAmountError(undefined);
                }}
              />
              <span>{formatPrice(preset)}</span>
            </label>
          ))}
          <label className={styles.amountOption} data-selected={selection === "custom"}>
            <input
              type="radio"
              name="founder-amount"
              value="custom"
              checked={selection === "custom"}
              onChange={() => {
                setSelection("custom");
                setAmountError(undefined);
              }}
            />
            <span>Custom</span>
          </label>
        </div>
        {selection === "custom" && (
          <div className={formStyles.fieldGroup}>
            <label htmlFor="founder-custom-amount" className={formStyles.label}>
              Amount in dollars
            </label>
            <input
              id="founder-custom-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder={`${formatPrice(config.minAmountCents)} or more`}
              className={clsx(formStyles.input, amountError !== undefined && formStyles.inputError)}
              value={customAmount}
              aria-invalid={amountError !== undefined ? true : undefined}
              aria-describedby={amountError !== undefined ? "founder-amount-error" : undefined}
              onChange={(e) => setCustomAmount(e.target.value)}
            />
          </div>
        )}
        {amountError !== undefined && (
          <span id="founder-amount-error" className={formStyles.fieldError} role="alert">
            {amountError}
          </span>
        )}
      </fieldset>

      <FounderPreferencePicker
        id="founder-preference"
        legend={PREFERENCE_LEGEND}
        hint={PREFERENCE_HINT}
        options={config.preferenceOptions}
        value={preference}
        onChange={(next) => {
          setPreference(next);
          setOtherError(undefined);
        }}
        otherError={otherError}
      />

      {error !== null && (
        <div className={errorStyles.error} role="alert">
          {error}
        </div>
      )}

      <button type="submit" className={buttonStyles.primaryButton} disabled={isSubmitting}>
        {submitLabel}
      </button>
    </form>
  );
}
