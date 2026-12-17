import { useId, useState } from "react";
import type React from "react";

import {
  CORE_TOKEN_REFS,
  CUT_MODES,
  CUT_PROFILES,
  DEFAULT_TREATMENT_DIALS,
  FIXED_COLOR_MEDIUM_IDS,
  MEDIUM_IDS,
  MODEL_PROFILES,
  SURFACE_TIER_IDS,
  SURFACE_TIER_SPECS,
  TREATMENT_DIAL_SPECS,
  WEB_SAFE_FALLBACK_MEDIUM_IDS,
  isMediumWebSafe,
} from "@snc/shared";
import type {
  ContentAsset,
  CreatorBandPaletteResponse,
  CutMode,
  CutProfile,
  LookRecipeInput,
  MediumId,
  ModelProfile,
  PhotoMaskStateResponse,
  SurfaceTierId,
  TreatmentDials,
  WebSafeFallbackMediumId,
} from "@snc/shared";

import formStyles from "../../styles/form.module.css";
import styles from "./treatment-recipe-form.module.css";

// ── Constants ──

const TIER_LABELS: Record<SurfaceTierId, string> = {
  print_vinyl_12in: "Print — Vinyl 12\" (300 DPI, up to 3600px)",
  print_promo_hero: "Print — Promo Hero (300 DPI, up to 2400px)",
  print_spot_cutout: "Print — Spot Cutout (300 DPI, up to 1200px)",
  web_responsive: "Web — Responsive (up to 1400px, continuous-tone guard)",
};

const MEDIUM_LABELS: Record<MediumId, string> = {
  "xerox-flyer": "Xerox Flyer (continuous-tone)",
  "riso-poster": "Riso Poster (halftone)",
  "riso-2drum": "Riso 2-Drum (halftone)",
  sunprint: "Sunprint (continuous-tone at dot_mix = 0)",
  "bw-newsprint": "B&W Newsprint (halftone)",
  "bw-zine": "B&W Zine (1-bit dither)",
  "palette-screenprint": "Palette Screenprint",
  "pop-halftone": "Pop Halftone",
  "cmyk-newsprint": "CMYK Newsprint (halftone)",
  "brand-photo": "Brand Photo (continuous-tone)",
};

const FALLBACK_LABELS: Record<WebSafeFallbackMediumId, string> = {
  "brand-photo": "Brand Photo (continuous-tone)",
  sunprint: "Sunprint (continuous-tone)",
  "xerox-flyer": "Xerox Flyer (continuous-tone)",
};

const FIXED_MEDIUM_SET = new Set<string>(FIXED_COLOR_MEDIUM_IDS);

const DIAL_FIELDS = [
  { key: "alpha_thresh", label: "Alpha threshold" },
  { key: "contrast", label: "Contrast" },
  { key: "brightness", label: "Brightness" },
  { key: "sat", label: "Saturation" },
  { key: "period", label: "Halftone period" },
  { key: "angle", label: "Screen angle (deg)" },
  { key: "dither_algo", label: "Dither algorithm" },
  { key: "dither_strength", label: "Dither strength" },
  { key: "dot_mix", label: "Dot mix" },
  { key: "plate_drift", label: "Plate drift" },
  { key: "grow", label: "Cut grow" },
  { key: "snip", label: "Cut snip" },
  { key: "jitter", label: "Cut jitter" },
  { key: "spread", label: "Cut spread" },
  { key: "matte_edge", label: "Matte edge" },
  { key: "matte_pad", label: "Matte padding" },
  { key: "matte_tilt", label: "Matte tilt (deg)" },
  { key: "matte_scale", label: "Matte scale" },
  { key: "ra4_halation", label: "RA-4 halation" },
] as const;

type EditableDialKey = (typeof DIAL_FIELDS)[number]["key"];

// ── Public Types ──

export interface TreatmentRecipeFormProps {
  readonly asset: ContentAsset;
  readonly palettes: readonly CreatorBandPaletteResponse[];
  readonly selectedPaletteId: string;
  readonly onSelectPaletteId: (paletteId: string) => void;
  readonly maskState: PhotoMaskStateResponse | null;
  readonly isSubmitting: boolean;
  readonly onSubmit: (payload: {
    readonly assetId: string;
    readonly paletteId: string;
    readonly recipe: LookRecipeInput;
    readonly maskOverrideId?: string | undefined;
  }) => Promise<void>;
}

// ── Private Helpers ──

function slugifyRecipeKey(parts: readonly string[]): string {
  return parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

// ── Public API ──

/** Palette, surface-tier, printmaking medium, and bounded-dial form for dispatching photo treatments. */
export function TreatmentRecipeForm({
  asset,
  palettes,
  selectedPaletteId,
  onSelectPaletteId,
  maskState,
  isSubmitting,
  onSubmit,
}: TreatmentRecipeFormProps): React.ReactElement {
  const idPrefix = useId();
  const [tier, setTier] = useState<SurfaceTierId>("print_promo_hero");
  const [maxPx, setMaxPx] = useState<number>(SURFACE_TIER_SPECS.print_promo_hero.renderDefaultPx);
  const [medium, setMedium] = useState<MediumId>("riso-poster");
  const [mediumColor, setMediumColor] = useState<string>("auto");
  const [cutMode, setCutMode] = useState<CutMode>("scissor");
  const [cutProfile, setCutProfile] = useState<CutProfile>("auto");
  const [modelProfile, setModelProfile] = useState<ModelProfile>("fast-union");
  const [matteMode, setMatteMode] = useState<"none" | "silhouette" | "scrap">("none");
  const [matteColor, setMatteColor] = useState<string>("auto");
  const [userSeed, setUserSeed] = useState<number>(1);
  const [emitSvg, setEmitSvg] = useState<boolean>(false);
  const [fallbackMedium, setFallbackMedium] = useState<WebSafeFallbackMediumId | "">("");
  const [fallbackColor, setFallbackColor] = useState<string>("auto");
  const [dials, setDials] = useState<TreatmentDials>({ ...DEFAULT_TREATMENT_DIALS });
  const [showDials, setShowDials] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>("");

  const activePalette = palettes.find((entry) => entry.id === selectedPaletteId) ?? palettes[0] ?? null;
  const tierSpec = SURFACE_TIER_SPECS[tier];
  const isFixedMedium = FIXED_MEDIUM_SET.has(medium);
  const requiresWebSafeFallback = tier === "web_responsive" && !isMediumWebSafe(medium, dials);

  const colorTokenOptions: readonly { value: string; label: string }[] = [
    { value: "auto", label: "Auto (palette default)" },
    ...(activePalette?.palette.swatches.map((swatch) => ({
      value: swatch.id,
      label: `${swatch.label} (${swatch.$value.hex})`,
    })) ?? []),
    ...CORE_TOKEN_REFS.map((ref) => ({ value: ref, label: ref })),
  ];

  const handleTierChange = (nextTier: SurfaceTierId): void => {
    setTier(nextTier);
    setMaxPx(SURFACE_TIER_SPECS[nextTier].renderDefaultPx);
    setFormError("");
  };

  const handleMediumChange = (nextMedium: MediumId): void => {
    setMedium(nextMedium);
    if (FIXED_MEDIUM_SET.has(nextMedium)) {
      setMediumColor("auto");
    }
    setFormError("");
  };

  const handleFallbackMediumChange = (nextFallback: WebSafeFallbackMediumId | ""): void => {
    setFallbackMedium(nextFallback);
    if (nextFallback === "brand-photo") {
      setFallbackColor("auto");
    }
    setFormError("");
  };

  const updateDial = (key: EditableDialKey, value: number | string | boolean): void => {
    setDials((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setFormError("");

    if (!activePalette) {
      setFormError("Select or create a starter band palette before running a treatment.");
      return;
    }

    if (maxPx < 256 || maxPx > tierSpec.maxDimensionPx) {
      setFormError(`Output size must be between 256 and ${tierSpec.maxDimensionPx} px for ${tier}.`);
      return;
    }

    if (requiresWebSafeFallback && !fallbackMedium) {
      setFormError(
        "Responsive web slots require a continuous-tone web-safe fallback when using a halftone or 1-bit medium.",
      );
      return;
    }

    const clampedSeed = Math.max(0, Math.min(2_147_483_647, Math.trunc(userSeed) || 0));
    const recipeId = slugifyRecipeKey([medium, cutMode, tier]);
    const effectiveMediumColor = isFixedMedium ? "auto" : mediumColor;

    const recipe: LookRecipeInput = {
      schema: "snc.look-recipe/v1",
      recipe_id: recipeId,
      execution_lane: "internal_service",
      tier,
      max_px: maxPx,
      model_profile: modelProfile,
      segmentation_provider: "rembg",
      cut_profile: cutProfile,
      medium,
      medium_color: effectiveMediumColor,
      medium_engine: "auto",
      cut_mode: cutMode,
      matte_mode: matteMode,
      matte_color: matteColor,
      ...(requiresWebSafeFallback && fallbackMedium
        ? {
            web_safe_fallback: {
              medium: fallbackMedium,
              medium_color: fallbackMedium === "brand-photo" ? "auto" : fallbackColor,
            },
          }
        : {}),
      seed_input: {
        user_seed: clampedSeed,
        source_sha256: asset.blobSha256,
        canonical_variant_key: recipeId,
      },
      dials,
      emit_svg: emitSvg,
      ...(emitSvg && tier === "web_responsive" ? { svg_delivery: "attachment_only" as const } : {}),
      palette_ref: activePalette.palette.id,
    };

    await onSubmit({
      assetId: asset.id,
      paletteId: activePalette.id,
      recipe,
      ...(maskState?.override ? { maskOverrideId: maskState.override.id } : {}),
    });
  };

  return (
    <form className={styles.form} onSubmit={(e) => void handleSubmit(e)} noValidate>
      <div className={styles.header}>
        <h2 className={styles.heading}>Treatment Recipe</h2>
        <p className={styles.subtext}>
          Outputs are staged creator assets only — your live press kit stays unchanged until you attach and publish.
        </p>
      </div>

      {maskState?.override && (
        <div className={styles.maskNotice} role="status">
          Using your confirmed cutout mask ({maskState.override.origin === "upload" ? "uploaded PNG" : "subject selection"}).
          Stage 1 segmentation will be skipped and reused across print mediums.
        </div>
      )}

      {formError && (
        <div className={formStyles.serverError} role="alert">
          {formError}
        </div>
      )}

      <div className={styles.grid}>
        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-palette`} className={formStyles.label}>
            Band palette
          </label>
          <select
            id={`${idPrefix}-palette`}
            className={formStyles.select}
            value={activePalette?.id ?? ""}
            onChange={(e) => onSelectPaletteId(e.target.value)}
            disabled={palettes.length === 0}
          >
            {palettes.length === 0 ? (
              <option value="">No palettes yet</option>
            ) : (
              palettes.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}{entry.isDefault ? " (default)" : ""}
                </option>
              ))
            )}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-tier`} className={formStyles.label}>
            Surface tier
          </label>
          <select
            id={`${idPrefix}-tier`}
            className={formStyles.select}
            value={tier}
            onChange={(e) => handleTierChange(e.target.value as SurfaceTierId)}
          >
            {SURFACE_TIER_IDS.map((tierId) => (
              <option key={tierId} value={tierId}>
                {TIER_LABELS[tierId]}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-medium`} className={formStyles.label}>
            Print medium
          </label>
          <select
            id={`${idPrefix}-medium`}
            className={formStyles.select}
            value={medium}
            onChange={(e) => handleMediumChange(e.target.value as MediumId)}
          >
            {MEDIUM_IDS.map((mediumId) => (
              <option key={mediumId} value={mediumId}>
                {MEDIUM_LABELS[mediumId]}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-medium-color`} className={formStyles.label}>
            Medium ink / stock color
          </label>
          <select
            id={`${idPrefix}-medium-color`}
            className={formStyles.select}
            value={isFixedMedium ? "auto" : mediumColor}
            onChange={(e) => setMediumColor(e.target.value)}
            disabled={isFixedMedium}
          >
            {colorTokenOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {isFixedMedium && (
            <span className={formStyles.fieldHint}>Fixed-color medium uses palette automatic mapping.</span>
          )}
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-cut-mode`} className={formStyles.label}>
            Cut mode
          </label>
          <select
            id={`${idPrefix}-cut-mode`}
            className={formStyles.select}
            value={cutMode}
            onChange={(e) => setCutMode(e.target.value as CutMode)}
          >
            {CUT_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-cut-profile`} className={formStyles.label}>
            Cut profile
          </label>
          <select
            id={`${idPrefix}-cut-profile`}
            className={formStyles.select}
            value={cutProfile}
            onChange={(e) => setCutProfile(e.target.value as CutProfile)}
          >
            {CUT_PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-matte-mode`} className={formStyles.label}>
            Matte treatment
          </label>
          <select
            id={`${idPrefix}-matte-mode`}
            className={formStyles.select}
            value={matteMode}
            onChange={(e) => setMatteMode(e.target.value as "none" | "silhouette" | "scrap")}
          >
            <option value="none">None</option>
            <option value="silhouette">Silhouette</option>
            <option value="scrap">Scrap</option>
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-matte-color`} className={formStyles.label}>
            Matte color
          </label>
          <select
            id={`${idPrefix}-matte-color`}
            className={formStyles.select}
            value={matteColor}
            onChange={(e) => setMatteColor(e.target.value)}
            disabled={matteMode === "none"}
          >
            {colorTokenOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-max-px`} className={formStyles.label}>
            Max output dimension (px)
          </label>
          <input
            id={`${idPrefix}-max-px`}
            type="number"
            className={formStyles.input}
            min={256}
            max={tierSpec.maxDimensionPx}
            step={50}
            value={maxPx}
            onChange={(e) => setMaxPx(Number(e.target.value))}
          />
          <span className={formStyles.fieldHint}>
            Tier default {tierSpec.renderDefaultPx}px · cap {tierSpec.maxDimensionPx}px
            {tierSpec.targetDpi ? ` · ${tierSpec.targetDpi} DPI` : " · screen"}
          </span>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-model-profile`} className={formStyles.label}>
            Segmentation model profile
          </label>
          <select
            id={`${idPrefix}-model-profile`}
            className={formStyles.select}
            value={modelProfile}
            onChange={(e) => setModelProfile(e.target.value as ModelProfile)}
          >
            {MODEL_PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile === "fast-union" ? "fast-union (Apache-2.0 default)" : "union (internal full cutout)"}
              </option>
            ))}
          </select>
        </div>

        <div className={formStyles.fieldGroup}>
          <label htmlFor={`${idPrefix}-seed`} className={formStyles.label}>
            Deterministic seed
          </label>
          <input
            id={`${idPrefix}-seed`}
            type="number"
            className={formStyles.input}
            min={0}
            max={2_147_483_647}
            step={1}
            value={userSeed}
            onChange={(e) => setUserSeed(Number(e.target.value))}
          />
        </div>
      </div>

      {activePalette && (
        <div className={styles.swatchList} aria-label="Selected palette swatches">
          <span className={styles.swatchListLabel}>Palette tokens:</span>
          {activePalette.palette.swatches.map((swatch) => (
            <span key={swatch.id} className={styles.swatchChip}>
              {swatch.label} · {swatch.$value.hex}
            </span>
          ))}
        </div>
      )}

      {requiresWebSafeFallback && (
        <fieldset className={styles.fallbackFieldset}>
          <legend className={styles.fallbackLegend}>
            Web-safe fallback (required for responsive web)
          </legend>
          <p className={styles.fallbackNote}>
            Halftone and 1-bit mediums darken under browser sRGB downsampling. Choose a continuous-tone fallback for{" "}
            <code>web_responsive</code> delivery.
          </p>
          <div className={styles.grid}>
            <div className={formStyles.fieldGroup}>
              <label htmlFor={`${idPrefix}-fallback-medium`} className={formStyles.label}>
                Fallback medium
              </label>
              <select
                id={`${idPrefix}-fallback-medium`}
                className={formStyles.select}
                value={fallbackMedium}
                onChange={(e) => handleFallbackMediumChange(e.target.value as WebSafeFallbackMediumId | "")}
                required
              >
                <option value="">Select a continuous-tone fallback…</option>
                {WEB_SAFE_FALLBACK_MEDIUM_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FALLBACK_LABELS[id]}
                  </option>
                ))}
              </select>
            </div>
            <div className={formStyles.fieldGroup}>
              <label htmlFor={`${idPrefix}-fallback-color`} className={formStyles.label}>
                Fallback color token
              </label>
              <select
                id={`${idPrefix}-fallback-color`}
                className={formStyles.select}
                value={fallbackMedium === "brand-photo" ? "auto" : fallbackColor}
                onChange={(e) => setFallbackColor(e.target.value)}
                disabled={!fallbackMedium || fallbackMedium === "brand-photo"}
              >
                {colorTokenOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>
      )}

      <label className={styles.checkboxRow}>
        <input
          type="checkbox"
          checked={emitSvg}
          onChange={(e) => setEmitSvg(e.target.checked)}
        />
        <span>
          Emit downloadable vector SVG cutpath (served strictly as an attachment download, never rendered inline)
        </span>
      </label>

      <div className={styles.dialsSection}>
        <div className={styles.dialsHeader}>
          <button
            type="button"
            className={styles.toggleButton}
            aria-expanded={showDials}
            onClick={() => setShowDials((open) => !open)}
          >
            {showDials ? "Hide treatment dials" : "Show treatment dials"}
          </button>
          {showDials && (
            <button
              type="button"
              className={styles.resetButton}
              onClick={() => setDials({ ...DEFAULT_TREATMENT_DIALS })}
            >
              Reset dials
            </button>
          )}
        </div>

        {showDials && (
          <div className={styles.dialsGrid}>
            {DIAL_FIELDS.map(({ key, label }) => {
              const spec = TREATMENT_DIAL_SPECS[key];
              const inputId = `${idPrefix}-dial-${key}`;

              if (spec.kind === "boolean") {
                return (
                  <label key={key} htmlFor={inputId} className={styles.checkboxRow}>
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={Boolean(dials[key])}
                      onChange={(e) => updateDial(key, e.target.checked)}
                    />
                    <span>{label}</span>
                  </label>
                );
              }

              if (spec.kind === "enum") {
                return (
                  <div key={key} className={formStyles.fieldGroup}>
                    <label htmlFor={inputId} className={formStyles.label}>
                      {label}
                    </label>
                    <select
                      id={inputId}
                      className={formStyles.select}
                      value={String(dials[key])}
                      onChange={(e) => updateDial(key, e.target.value)}
                    >
                      {spec.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              return (
                <div key={key} className={formStyles.fieldGroup}>
                  <label htmlFor={inputId} className={formStyles.label}>
                    {label} ({spec.min}–{spec.max})
                  </label>
                  <input
                    id={inputId}
                    type="number"
                    className={formStyles.input}
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={Number(dials[key] ?? spec.defaultValue ?? spec.min)}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (raw === "") {
                        updateDial(key, spec.defaultValue);
                        return;
                      }
                      const parsed = Number(raw);
                      if (!Number.isFinite(parsed)) return;
                      const bounded = Math.max(spec.min, Math.min(spec.max, parsed));
                      updateDial(key, spec.integer ? Math.round(bounded) : bounded);
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={styles.actions}>
        <button
          type="submit"
          className={formStyles.submitButton}
          disabled={isSubmitting || palettes.length === 0}
        >
          {isSubmitting ? "Queueing treatment…" : "Run photo treatment"}
        </button>
      </div>
    </form>
  );
}
