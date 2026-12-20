import { useEffect, useId, useRef, useState } from "react";
import type React from "react";

import type {
  ContentAsset,
  CreatorBandPaletteResponse,
  LookRecipeInput,
  PhotoMaskStateResponse,
  PhotoSubjectPrompts,
  PhotoTreatmentJobResponse,
} from "@snc/shared";

import {
  contentLibraryThumbnailUrl,
  fetchContentLibraryImages,
  uploadContentLibraryImage,
} from "../../lib/content-library.js";
import {
  createStarterBandPalette,
  deletePhotoMaskOverride,
  dispatchPhotoCandidates,
  dispatchPhotoPrompts,
  dispatchPhotoTreatmentJob,
  fetchCreatorBandPalettes,
  fetchPhotoMaskState,
  fetchPhotoTreatmentJobs,
  formatPhotoTreatmentError,
  uploadPhotoMaskOverride,
} from "../../lib/photo-treatment.js";
import { SubjectPickerDialog } from "./subject-picker-dialog.js";
import {
  TreatmentOutputInspector,
  type AttachablePressSlot,
} from "./treatment-output-inspector.js";
import { TreatmentRecipeForm } from "./treatment-recipe-form.js";
import styles from "./photo-treatment-studio.module.css";

// ── Constants ──

const POLL_INTERVAL_MS = 4000;

// ── Public Types ──

export interface PhotoTreatmentStudioProps {
  readonly canonicalCreatorId: string;
  readonly creatorName: string;
  readonly canEdit: boolean;
  readonly initialAssetId?: string | undefined;
  readonly onAttachToPress: (artifactKey: string, slot: AttachablePressSlot) => void;
}

// ── Public API ──

/** Creator Studio workspace for palette-driven photo treatments, interactive cutout picking, and staged exports. */
export function PhotoTreatmentStudio({
  canonicalCreatorId,
  creatorName,
  canEdit,
  initialAssetId,
  onAttachToPress,
}: PhotoTreatmentStudioProps): React.ReactElement {
  const uploadInputId = useId();
  const [assets, setAssets] = useState<ContentAsset[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string>(initialAssetId ?? "");
  const [palettes, setPalettes] = useState<CreatorBandPaletteResponse[]>([]);
  const [selectedPaletteId, setSelectedPaletteId] = useState<string>("");
  const [maskState, setMaskState] = useState<PhotoMaskStateResponse | null>(null);
  const [jobs, setJobs] = useState<PhotoTreatmentJobResponse[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(true);
  const [isUploadingAsset, setIsUploadingAsset] = useState<boolean>(false);
  const [isCreatingPalette, setIsCreatingPalette] = useState<boolean>(false);
  const [isSubmittingJob, setIsSubmittingJob] = useState<boolean>(false);
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [isApplyingPrompts, setIsApplyingPrompts] = useState<boolean>(false);
  const [isUploadingMask, setIsUploadingMask] = useState<boolean>(false);
  const [hasDetectedOnce, setHasDetectedOnce] = useState<boolean>(false);
  const [pickerStatus, setPickerStatus] = useState<string>("");
  const [pickerError, setPickerError] = useState<string>("");
  const [bannerError, setBannerError] = useState<string>("");
  const [bannerStatus, setBannerStatus] = useState<string>("");
  const [pollHalted, setPollHalted] = useState<boolean>(false);

  const pendingCandidateJobIdRef = useRef<string | null>(null);
  const pendingPromptJobIdRef = useRef<string | null>(null);
  const completedJobIdsRef = useRef<Set<string>>(new Set());
  const consecutivePollErrorsRef = useRef<number>(0);

  useEffect(() => {
    if (!canEdit) {
      setIsLoadingWorkspace(false);
      return;
    }
    const controller = new AbortController();
    setIsLoadingWorkspace(true);
    setBannerError("");

    void Promise.all([
      fetchContentLibraryImages(canonicalCreatorId, undefined, controller.signal),
      fetchCreatorBandPalettes(canonicalCreatorId, controller.signal),
    ])
      .then(([libraryPage, loadedPalettes]) => {
        if (controller.signal.aborted) return;
        const usable = libraryPage.items.filter((item) => item.canUse);
        setAssets(usable);
        setPalettes(loadedPalettes);
        setSelectedPaletteId((current) => {
          if (current && loadedPalettes.some((p) => p.id === current)) return current;
          const defaultPalette = loadedPalettes.find((p) => p.isDefault) ?? loadedPalettes[0];
          return defaultPalette?.id ?? "";
        });
        setSelectedAssetId((current) => {
          if (initialAssetId && usable.some((a) => a.id === initialAssetId)) return initialAssetId;
          if (current && usable.some((a) => a.id === current)) return current;
          return usable[0]?.id ?? "";
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setBannerError(formatPhotoTreatmentError(error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingWorkspace(false);
      });

    return () => controller.abort();
  }, [canonicalCreatorId, canEdit, initialAssetId]);

  useEffect(() => {
    if (!canEdit || !selectedAssetId) {
      setMaskState(null);
      setJobs([]);
      setSelectedJobId(null);
      return;
    }
    const controller = new AbortController();
    setHasDetectedOnce(false);
    setPickerStatus("");
    setPickerError("");
    setPollHalted(false);
    consecutivePollErrorsRef.current = 0;
    pendingCandidateJobIdRef.current = null;
    pendingPromptJobIdRef.current = null;

    void Promise.all([
      fetchPhotoMaskState(canonicalCreatorId, selectedAssetId, controller.signal),
      fetchPhotoTreatmentJobs(canonicalCreatorId, { assetId: selectedAssetId, limit: 20 }, controller.signal),
    ])
      .then(([loadedMask, loadedJobs]) => {
        if (controller.signal.aborted) return;
        completedJobIdsRef.current = new Set(
          loadedJobs.filter((j) => j.status === "completed").map((j) => j.id),
        );
        setMaskState(loadedMask);
        setJobs(loadedJobs);
        setSelectedJobId((current) =>
          current && loadedJobs.some((j) => j.id === current) ? current : (loadedJobs[0]?.id ?? null),
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setBannerError(formatPhotoTreatmentError(error).message);
      });

    return () => controller.abort();
  }, [canonicalCreatorId, canEdit, selectedAssetId]);

  const hasActiveJobs = jobs.some((job) => job.status === "queued" || job.status === "running");

  useEffect(() => {
    if (!canEdit || !selectedAssetId || !hasActiveJobs || pollHalted) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void fetchPhotoTreatmentJobs(canonicalCreatorId, { assetId: selectedAssetId, limit: 20 })
        .then(async (nextJobs) => {
          if (cancelled) return;
          consecutivePollErrorsRef.current = 0;
          setJobs(nextJobs);

          const newlyCompleted = nextJobs.filter(
            (job) => job.status === "completed" && !completedJobIdsRef.current.has(job.id),
          );
          for (const job of newlyCompleted) {
            completedJobIdsRef.current.add(job.id);
          }

          let refreshedMask: PhotoMaskStateResponse | null = null;
          const loadUpdatedMask = async (): Promise<PhotoMaskStateResponse> => {
            if (!refreshedMask) {
              refreshedMask = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
            }
            return refreshedMask;
          };

          const candidateId = pendingCandidateJobIdRef.current;
          if (candidateId) {
            const candidateJob = nextJobs.find((j) => j.id === candidateId);
            if (candidateJob && (candidateJob.status === "completed" || candidateJob.status === "failed")) {
              pendingCandidateJobIdRef.current = null;
              setIsDetecting(false);
              setHasDetectedOnce(true);
              if (candidateJob.status === "completed") {
                const updatedMask = await loadUpdatedMask();
                if (!cancelled) {
                  setMaskState(updatedMask);
                  setPickerStatus(
                    updatedMask.candidates.length > 0
                      ? `Detected ${updatedMask.candidates.length} subject${updatedMask.candidates.length === 1 ? "" : "s"}.`
                      : "No subjects detected in this photo.",
                  );
                }
              } else {
                setPickerError(candidateJob.errorMessage ?? "Subject detection failed.");
              }
            }
          }

          const promptId = pendingPromptJobIdRef.current;
          if (promptId) {
            const promptJob = nextJobs.find((j) => j.id === promptId);
            if (promptJob && (promptJob.status === "completed" || promptJob.status === "failed")) {
              pendingPromptJobIdRef.current = null;
              setIsApplyingPrompts(false);
              if (promptJob.status === "completed") {
                const updatedMask = await loadUpdatedMask();
                if (!cancelled) {
                  setMaskState(updatedMask);
                  if (promptJob.maskOverrideId === null) {
                    setPickerStatus("A newer uploaded mask was kept instead of this prompted result.");
                  } else {
                    setPickerStatus("Cutout mask updated and ready for downstream treatments.");
                  }
                }
              } else {
                setPickerError(promptJob.errorMessage ?? "Prompted segmentation failed.");
              }
            }
          }

          // Refresh mask state whenever any job (e.g. first treat running Stage 1) completes.
          if (newlyCompleted.length > 0 && !refreshedMask) {
            const updatedMask = await loadUpdatedMask();
            if (!cancelled) {
              setMaskState(updatedMask);
            }
          }
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          const formatted = formatPhotoTreatmentError(error);
          consecutivePollErrorsRef.current += 1;
          const isAuthFailure = formatted.status === 401 || formatted.status === 403;
          if (isAuthFailure || consecutivePollErrorsRef.current >= 3) {
            setPollHalted(true);
            pendingCandidateJobIdRef.current = null;
            pendingPromptJobIdRef.current = null;
            setIsDetecting(false);
            setIsApplyingPrompts(false);
            setBannerError(formatted.message);
            setPickerError(formatted.message);
          }
        });
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [canonicalCreatorId, canEdit, selectedAssetId, hasActiveJobs, pollHalted]);

  if (!canEdit) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Photo Studio</h1>
        <div className={styles.permissionNotice} role="alert">
          You need creator owner or editor permissions for {creatorName} to run photo treatments, adjust cutouts, or attach staged press assets.
        </div>
      </div>
    );
  }

  const selectedAsset = assets.find((asset) => asset.id === selectedAssetId) ?? null;

  const handleUploadSource = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setIsUploadingAsset(true);
    setBannerError("");
    try {
      const uploaded = await uploadContentLibraryImage(canonicalCreatorId, file);
      setAssets((current) => [uploaded, ...current.filter((a) => a.id !== uploaded.id)]);
      setSelectedAssetId(uploaded.id);
      setBannerStatus(`Uploaded ${uploaded.originalFilename ?? "image"} to your media library.`);
    } catch (error) {
      setBannerError(formatPhotoTreatmentError(error).message);
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleCreateStarterPalette = async (): Promise<void> => {
    setIsCreatingPalette(true);
    setBannerError("");
    try {
      const created = await createStarterBandPalette(canonicalCreatorId);
      setPalettes((current) => [created, ...current]);
      setSelectedPaletteId(created.id);
      setBannerStatus(`Created starter palette "${created.label}" as your default.`);
    } catch (error) {
      setBannerError(formatPhotoTreatmentError(error).message);
    } finally {
      setIsCreatingPalette(false);
    }
  };

  const handleSubmitTreatment = async (payload: {
    readonly assetId: string;
    readonly paletteId: string;
    readonly recipe: LookRecipeInput;
    readonly maskOverrideId?: string | undefined;
  }): Promise<void> => {
    setIsSubmittingJob(true);
    setBannerError("");
    setBannerStatus("");
    setPollHalted(false);
    consecutivePollErrorsRef.current = 0;
    try {
      const created = await dispatchPhotoTreatmentJob(canonicalCreatorId, payload);
      setJobs((current) => [created, ...current.filter((j) => j.id !== created.id)]);
      setSelectedJobId(created.id);
      setBannerStatus("Photo treatment queued. Staged outputs will appear below once completed.");
    } catch (error) {
      const formatted = formatPhotoTreatmentError(error);
      setBannerError(formatted.message);
      if (formatted.code === "STALE_MASK_OVERRIDE" && selectedAssetId) {
        try {
          const refreshed = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
          setMaskState(refreshed);
        } catch {
          // Keep formatted error banner
        }
      }
    } finally {
      setIsSubmittingJob(false);
    }
  };

  const handleDetectCandidates = async (includeInstruments: boolean): Promise<void> => {
    if (!selectedAssetId) return;
    setIsDetecting(true);
    setPickerError("");
    setPickerStatus("Queueing subject detection…");
    setPollHalted(false);
    consecutivePollErrorsRef.current = 0;
    try {
      const job = await dispatchPhotoCandidates(canonicalCreatorId, selectedAssetId, includeInstruments);
      setJobs((current) => [job, ...current.filter((j) => j.id !== job.id)]);
      if (job.status === "completed") {
        setIsDetecting(false);
        setHasDetectedOnce(true);
        const updatedMask = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
        setMaskState(updatedMask);
        setPickerStatus(
          updatedMask.candidates.length > 0
            ? `Detected ${updatedMask.candidates.length} subject${updatedMask.candidates.length === 1 ? "" : "s"}.`
            : "No subjects detected in this photo.",
        );
      } else {
        pendingCandidateJobIdRef.current = job.id;
        setPickerStatus("Detecting subjects…");
      }
    } catch (error) {
      setIsDetecting(false);
      setPickerStatus("");
      setPickerError(formatPhotoTreatmentError(error).message);
    }
  };

  const handleApplyPrompts = async (prompts: PhotoSubjectPrompts): Promise<void> => {
    if (!selectedAssetId) return;
    setIsApplyingPrompts(true);
    setPickerError("");
    setPickerStatus("Queueing cutout update…");
    setPollHalted(false);
    consecutivePollErrorsRef.current = 0;
    try {
      const job = await dispatchPhotoPrompts(canonicalCreatorId, selectedAssetId, prompts);
      setJobs((current) => [job, ...current.filter((j) => j.id !== job.id)]);
      if (job.status === "completed") {
        setIsApplyingPrompts(false);
        const updatedMask = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
        setMaskState(updatedMask);
        setPickerStatus(
          job.maskOverrideId === null
            ? "A newer uploaded mask was kept instead of this prompted result."
            : "Cutout mask updated and ready for downstream treatments.",
        );
      } else {
        pendingPromptJobIdRef.current = job.id;
        setPickerStatus("Updating cutout mask…");
      }
    } catch (error) {
      setIsApplyingPrompts(false);
      setPickerStatus("");
      setPickerError(formatPhotoTreatmentError(error).message);
    }
  };

  const handleUploadMask = async (file: File): Promise<void> => {
    if (!selectedAssetId) return;
    setIsUploadingMask(true);
    setPickerError("");
    setPickerStatus("");
    try {
      await uploadPhotoMaskOverride(canonicalCreatorId, selectedAssetId, file);
      const updatedMask = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
      setMaskState(updatedMask);
      setPickerStatus("Uploaded edited PNG mask. Future treatments will reuse it automatically.");
    } catch (error) {
      setPickerError(formatPhotoTreatmentError(error).message);
    } finally {
      setIsUploadingMask(false);
    }
  };

  const handleResetOverride = async (): Promise<void> => {
    if (!selectedAssetId) return;
    setPickerError("");
    try {
      await deletePhotoMaskOverride(canonicalCreatorId, selectedAssetId);
      const updatedMask = await fetchPhotoMaskState(canonicalCreatorId, selectedAssetId);
      setMaskState(updatedMask);
      setPickerStatus("Mask override cleared.");
    } catch (error) {
      setPickerError(formatPhotoTreatmentError(error).message);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Photo Studio</h1>
          <p className={styles.subtitle}>
            Run palette-driven printmaking treatments on your press photos, refine cutouts, and explicitly attach staged layers to your press kit.
          </p>
        </div>
        <label htmlFor={uploadInputId} className={styles.uploadButton}>
          <span>{isUploadingAsset ? "Uploading…" : "Upload source photo"}</span>
          <input
            id={uploadInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isUploadingAsset}
            onChange={(e) => {
              void handleUploadSource(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </header>

      {bannerError && (
        <div className={styles.errorBanner} role="alert">
          {bannerError}
        </div>
      )}
      {bannerStatus && (
        <div className={styles.statusBanner} role="status">
          {bannerStatus}
        </div>
      )}

      {isLoadingWorkspace ? (
        <p role="status" className={styles.loading}>Loading Photo Studio…</p>
      ) : (
        <>
          {palettes.length === 0 && (
            <div className={styles.paletteBootstrap}>
              <div>
                <strong>No band palette configured yet.</strong>
                <p className={styles.metaText}>
                  Create a starter color palette to start running printmaking treatments immediately.
                </p>
              </div>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isCreatingPalette}
                onClick={() => void handleCreateStarterPalette()}
              >
                {isCreatingPalette ? "Creating palette…" : "Create starter palette"}
              </button>
            </div>
          )}

          <section className={styles.sourceSection} aria-labelledby="source-photo-heading">
            <div className={styles.sourceHeader}>
              <h2 id="source-photo-heading" className={styles.sectionHeading}>Source Photo &amp; Cutout</h2>
              {selectedAsset && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setPickerOpen(true)}
                >
                  Adjust Cutout
                </button>
              )}
            </div>

            {assets.length === 0 ? (
              <p className={styles.metaText}>
                No usable photos in your media library yet. Upload a JPEG, PNG, or WebP photo above to begin.
              </p>
            ) : (
              <>
                <ul className={styles.assetStrip} aria-label="Source library photos">
                  {assets.map((asset) => {
                    const isSelected = asset.id === selectedAssetId;
                    return (
                      <li key={asset.id}>
                        <button
                          type="button"
                          className={isSelected ? styles.assetCardActive : styles.assetCard}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedAssetId(asset.id)}
                        >
                          <img
                            src={contentLibraryThumbnailUrl(asset.storageKey)}
                            alt=""
                            className={styles.assetThumb}
                            loading="lazy"
                            decoding="async"
                          />
                          <span className={styles.assetName}>
                            {asset.originalFilename ?? "Untitled image"}
                          </span>
                          <span className={styles.metaText}>
                            {asset.width && asset.height ? `${asset.width} × ${asset.height} px` : "Dimensions pending"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {selectedAsset && (
                  <div className={styles.maskStatusRow}>
                    <span className={styles.metaText}>
                      {maskState?.override
                        ? `Active cutout: confirmed override (${maskState.override.origin === "upload" ? "uploaded PNG" : "subject selection"})`
                        : maskState?.segmentation
                          ? `Active cutout: cached segmentation (${maskState.segmentation.modelProfile === "fast-union" ? "Standard" : "Detailed"} · ${maskState.segmentation.resolvedCutProfile})`
                          : "No cutout mask saved yet — subject cutout runs automatically on your first treatment, or click Adjust Cutout."}
                    </span>
                  </div>
                )}
              </>
            )}
          </section>

          {selectedAsset && (
            <>
              <TreatmentRecipeForm
                asset={selectedAsset}
                palettes={palettes}
                selectedPaletteId={selectedPaletteId}
                onSelectPaletteId={setSelectedPaletteId}
                maskState={maskState}
                isSubmitting={isSubmittingJob}
                onSubmit={handleSubmitTreatment}
              />

              <TreatmentOutputInspector
                canonicalCreatorId={canonicalCreatorId}
                jobs={jobs}
                selectedJobId={selectedJobId}
                onSelectJobId={setSelectedJobId}
                onAttachToPress={onAttachToPress}
              />
            </>
          )}
        </>
      )}

      {pickerOpen && selectedAsset && (
        <SubjectPickerDialog
          canonicalCreatorId={canonicalCreatorId}
          asset={selectedAsset}
          maskState={maskState}
          isDetecting={isDetecting}
          isApplyingPrompts={isApplyingPrompts}
          isUploadingMask={isUploadingMask}
          statusMessage={pickerStatus}
          errorMessage={pickerError}
          hasDetectedOnce={hasDetectedOnce}
          onDetectCandidates={handleDetectCandidates}
          onApplyPrompts={handleApplyPrompts}
          onUploadMask={handleUploadMask}
          onResetOverride={handleResetOverride}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
