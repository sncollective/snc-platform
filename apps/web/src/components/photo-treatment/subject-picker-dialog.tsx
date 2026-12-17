import { useId, useState } from "react";
import type React from "react";

import type {
  ContentAsset,
  PhotoMaskStateResponse,
  PhotoSubjectCandidate,
  PhotoSubjectPrompts,
  PhotoWorkingFrame,
} from "@snc/shared";

import {
  MAX_MASK_UPLOAD_BYTES,
  clientPointerToWorkingFrame,
  deriveBrowserWorkingFrame,
  photoAssetMaskDownloadUrl,
  workingBoxToPercentRect,
} from "../../lib/photo-treatment.js";
import { contentLibraryRawUrl } from "../../lib/press-images.js";
import {
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../ui/dialog.js";
import styles from "./subject-picker-dialog.module.css";

// ── Types ──

type PointerMode = "select" | "positive" | "negative";

export interface SubjectPickerDialogProps {
  readonly canonicalCreatorId: string;
  readonly asset: ContentAsset;
  readonly maskState: PhotoMaskStateResponse | null;
  readonly isDetecting: boolean;
  readonly isApplyingPrompts: boolean;
  readonly isUploadingMask: boolean;
  readonly statusMessage: string;
  readonly errorMessage: string;
  readonly hasDetectedOnce: boolean;
  readonly onDetectCandidates: (includeInstruments: boolean) => Promise<void>;
  readonly onApplyPrompts: (prompts: PhotoSubjectPrompts) => Promise<void>;
  readonly onUploadMask: (file: File) => Promise<void>;
  readonly onResetOverride: () => Promise<void>;
  readonly onClose: () => void;
}

// ── Private Helpers ──

function defaultSelectedIds(candidates: readonly PhotoSubjectCandidate[]): Set<string> {
  return new Set(candidates.filter((c) => c.default_selected).map((c) => c.id));
}

// ── Public API ──

/** Optional "Adjust Cutout" dialog for subject candidate toggles, +/- points, and editable mask round-trips. */
export function SubjectPickerDialog({
  canonicalCreatorId,
  asset,
  maskState,
  isDetecting,
  isApplyingPrompts,
  isUploadingMask,
  statusMessage,
  errorMessage,
  hasDetectedOnce,
  onDetectCandidates,
  onApplyPrompts,
  onUploadMask,
  onResetOverride,
  onClose,
}: SubjectPickerDialogProps): React.ReactElement {
  const uploadId = useId();
  const candidates = maskState?.candidates ?? [];
  const [includeInstruments, setIncludeInstruments] = useState<boolean>(true);
  const [pointerMode, setPointerMode] = useState<PointerMode>("select");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => defaultSelectedIds(candidates));
  const [syncedCandidateKey, setSyncedCandidateKey] = useState<string>(() =>
    candidates.map((c) => c.id).join(","),
  );
  const [positivePoints, setPositivePoints] = useState<Array<readonly [number, number]>>([]);
  const [negativePoints, setNegativePoints] = useState<Array<readonly [number, number]>>([]);
  const [showMaskOverlay, setShowMaskOverlay] = useState<boolean>(Boolean(maskState?.override || maskState?.segmentation));
  const [browserFrame, setBrowserFrame] = useState<PhotoWorkingFrame | null>(null);
  const [localError, setLocalError] = useState<string>("");

  const currentCandidateKey = candidates.map((c) => c.id).join(",");
  if (currentCandidateKey !== syncedCandidateKey) {
    setSyncedCandidateKey(currentCandidateKey);
    setSelectedIds(defaultSelectedIds(candidates));
  }

  const effectiveFrame = maskState?.workingFrame ?? browserFrame;
  const hasActiveMask = Boolean(maskState?.override || maskState?.segmentation);
  const maskCacheKey = maskState?.override?.maskSha256 ?? maskState?.segmentation?.id;
  const maskUrl = hasActiveMask
    ? photoAssetMaskDownloadUrl(canonicalCreatorId, asset.id, maskCacheKey)
    : "";

  const toggleCandidate = (candidateId: string): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
    setLocalError("");
  };

  const handleCanvasClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (pointerMode === "select" || !effectiveFrame) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const point = clientPointerToWorkingFrame(relX, relY, effectiveFrame);
    if (pointerMode === "positive") {
      setPositivePoints((current) => [...current, point]);
    } else {
      setNegativePoints((current) => [...current, point]);
    }
    setLocalError("");
  };

  const includedBoxes = candidates
    .filter((candidate) => selectedIds.has(candidate.id))
    .map((candidate) => candidate.bbox_xyxy);

  const canApplyPrompts = includedBoxes.length > 0 || positivePoints.length > 0;

  const handleApplyPrompts = async (): Promise<void> => {
    setLocalError("");
    if (!canApplyPrompts) {
      setLocalError("Include at least one detected subject or add an include (+) point before applying.");
      return;
    }
    await onApplyPrompts({
      include_boxes: includedBoxes,
      exclude_boxes: [],
      positive_points: positivePoints.map(([x, y]) => [x, y]),
      negative_points: negativePoints.map(([x, y]) => [x, y]),
    });
  };

  const handleFileUpload = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setLocalError("");
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setLocalError("Mask override must be a PNG file (active_mask.png).");
      return;
    }
    if (file.size > MAX_MASK_UPLOAD_BYTES) {
      setLocalError("Mask override exceeds the 16 MiB upload limit.");
      return;
    }
    await onUploadMask(file);
  };

  const rawUrl = contentLibraryRawUrl(asset.storageKey, canonicalCreatorId);

  return (
    <DialogRoot open onOpenChange={(details) => { if (!details.open) onClose(); }}>
      <DialogBackdrop />
      <DialogContent className={styles.dialog!}>
        <DialogTitle>Adjust Cutout</DialogTitle>
        <DialogDescription>
          Detect and include subjects (people, instruments, pets), place include/exclude points, or download and re-upload{" "}
          <code>active_mask.png</code>. Confirmed masks are reused across print mediums without re-running Stage 1.
        </DialogDescription>

        {(errorMessage || localError) && (
          <div className={styles.error} role="alert">
            {localError || errorMessage}
          </div>
        )}
        {statusMessage && (
          <div className={styles.status} role="status">
            {statusMessage}
          </div>
        )}

        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={isDetecting}
            onClick={() => void onDetectCandidates(includeInstruments)}
          >
            {isDetecting ? "Detecting subjects…" : "Detect subjects"}
          </button>

          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={includeInstruments}
              onChange={(e) => setIncludeInstruments(e.target.checked)}
            />
            <span>Include instruments &amp; props</span>
          </label>

          {hasActiveMask && (
            <label className={styles.checkbox}>
              <input
                type="checkbox"
                checked={showMaskOverlay}
                onChange={(e) => setShowMaskOverlay(e.target.checked)}
              />
              <span>Preview active mask</span>
            </label>
          )}
        </div>

        <div className={styles.workspace}>
          <div className={styles.canvasColumn}>
            <div className={styles.modeRow} role="group" aria-label="Canvas pointer mode">
              <button
                type="button"
                className={pointerMode === "select" ? styles.modeActive : styles.modeButton}
                aria-pressed={pointerMode === "select"}
                onClick={() => setPointerMode("select")}
              >
                Select subjects
              </button>
              <button
                type="button"
                className={pointerMode === "positive" ? styles.modeActive : styles.modeButton}
                aria-pressed={pointerMode === "positive"}
                disabled={!effectiveFrame}
                onClick={() => setPointerMode("positive")}
              >
                Include (+) point
              </button>
              <button
                type="button"
                className={pointerMode === "negative" ? styles.modeActive : styles.modeButton}
                aria-pressed={pointerMode === "negative"}
                disabled={!effectiveFrame}
                onClick={() => setPointerMode("negative")}
              >
                Exclude (−) point
              </button>
            </div>

            <div
              className={pointerMode === "select" ? styles.canvasFrame : styles.canvasFrameCrosshair}
              onClick={handleCanvasClick}
              data-testid="subject-picker-canvas"
            >
              {rawUrl && (
                <img
                  src={rawUrl}
                  alt={asset.originalFilename ?? "Source photo"}
                  className={styles.sourceImg}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    const derived = deriveBrowserWorkingFrame(img.naturalWidth, img.naturalHeight);
                    if (derived) setBrowserFrame(derived);
                  }}
                />
              )}

              {showMaskOverlay && maskUrl && (
                <img
                  src={maskUrl}
                  alt=""
                  aria-hidden="true"
                  className={styles.maskOverlay}
                />
              )}

              {effectiveFrame && candidates.map((candidate) => {
                const rect = workingBoxToPercentRect(candidate.bbox_xyxy, effectiveFrame);
                const isSelected = selectedIds.has(candidate.id);
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    className={isSelected ? styles.boxSelected : styles.boxUnselected}
                    style={{
                      left: `${rect.leftPct}%`,
                      top: `${rect.topPct}%`,
                      width: `${rect.widthPct}%`,
                      height: `${rect.heightPct}%`,
                    }}
                    aria-pressed={isSelected}
                    aria-label={`${isSelected ? "Exclude" : "Include"} ${candidate.label} (${Math.round(candidate.score * 100)}%)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCandidate(candidate.id);
                    }}
                  >
                    <span className={styles.boxTag}>
                      {candidate.label} {Math.round(candidate.score * 100)}%
                    </span>
                  </button>
                );
              })}

              {effectiveFrame && positivePoints.map(([x, y], index) => (
                <span
                  key={`pos-${index}`}
                  className={styles.pointPositive}
                  style={{
                    left: `${(x / effectiveFrame.width) * 100}%`,
                    top: `${(y / effectiveFrame.height) * 100}%`,
                  }}
                  aria-hidden="true"
                >
                  +
                </span>
              ))}

              {effectiveFrame && negativePoints.map(([x, y], index) => (
                <span
                  key={`neg-${index}`}
                  className={styles.pointNegative}
                  style={{
                    left: `${(x / effectiveFrame.width) * 100}%`,
                    top: `${(y / effectiveFrame.height) * 100}%`,
                  }}
                  aria-hidden="true"
                >
                  −
                </span>
              ))}
            </div>

            {effectiveFrame && (
              <p className={styles.frameMeta}>
                Working frame: {effectiveFrame.width} × {effectiveFrame.height} px
                {maskState?.workingFrame ? " (worker post-EXIF)" : " (estimated from browser image)"}
              </p>
            )}
          </div>

          <div className={styles.controlsColumn}>
            <section className={styles.panel} aria-labelledby="picker-subjects-heading">
              <h3 id="picker-subjects-heading" className={styles.panelHeading}>
                Included subjects
              </h3>
              {isDetecting ? (
                <p className={styles.hint}>Detecting subjects…</p>
              ) : candidates.length === 0 ? (
                <p className={styles.hint}>
                  {hasDetectedOnce
                    ? "No subjects detected in this photo. Place include (+) points or upload an edited PNG mask."
                    : "Run Detect subjects to list selectable people, instruments, or pets."}
                </p>
              ) : (
                <ul className={styles.candidateList}>
                  {candidates.map((candidate) => {
                    const checked = selectedIds.has(candidate.id);
                    return (
                      <li key={candidate.id}>
                        <label className={styles.candidateItem}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCandidate(candidate.id)}
                          />
                          <span>{candidate.label}</span>
                          <span className={styles.score}>{Math.round(candidate.score * 100)}%</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className={styles.panel} aria-labelledby="picker-points-heading">
              <div className={styles.panelHeaderRow}>
                <h3 id="picker-points-heading" className={styles.panelHeading}>
                  Prompt points ({positivePoints.length} +, {negativePoints.length} −)
                </h3>
                {(positivePoints.length > 0 || negativePoints.length > 0) && (
                  <button
                    type="button"
                    className={styles.textButton}
                    onClick={() => {
                      setPositivePoints([]);
                      setNegativePoints([]);
                    }}
                  >
                    Clear points
                  </button>
                )}
              </div>
              {positivePoints.length === 0 && negativePoints.length === 0 ? (
                <p className={styles.hint}>Switch to Include (+) or Exclude (−) point mode and click the photo.</p>
              ) : (
                <ul className={styles.pointList}>
                  {positivePoints.map(([x, y], index) => (
                    <li key={`p-${index}`} className={styles.pointRow}>
                      <span>Include ({Math.round(x)}, {Math.round(y)})</span>
                      <button
                        type="button"
                        className={styles.textButton}
                        onClick={() => setPositivePoints((cur) => cur.filter((_, i) => i !== index))}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                  {negativePoints.map(([x, y], index) => (
                    <li key={`n-${index}`} className={styles.pointRow}>
                      <span>Exclude ({Math.round(x)}, {Math.round(y)})</span>
                      <button
                        type="button"
                        className={styles.textButton}
                        onClick={() => setNegativePoints((cur) => cur.filter((_, i) => i !== index))}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isApplyingPrompts || !canApplyPrompts}
                onClick={() => void handleApplyPrompts()}
              >
                {isApplyingPrompts ? "Updating cutout…" : "Apply cutout"}
              </button>
            </section>

            <section className={styles.panel} aria-labelledby="picker-mask-io-heading">
              <h3 id="picker-mask-io-heading" className={styles.panelHeading}>
                Editable mask round-trip
              </h3>
              <div className={styles.maskActions}>
                {hasActiveMask ? (
                  <a
                    href={maskUrl}
                    download="active_mask.png"
                    className={styles.secondaryButton}
                  >
                    Download active_mask.png
                  </a>
                ) : (
                  <span className={styles.hint}>No mask generated yet — run a treatment or Detect subjects first.</span>
                )}

                <label htmlFor={uploadId} className={styles.uploadLabel}>
                  <span>{isUploadingMask ? "Uploading mask…" : "Upload edited mask (.png)"}</span>
                  <input
                    id={uploadId}
                    type="file"
                    accept="image/png"
                    disabled={isUploadingMask}
                    onChange={(e) => {
                      void handleFileUpload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                {maskState?.override && (
                  <button
                    type="button"
                    className={styles.dangerButton}
                    onClick={() => void onResetOverride()}
                  >
                    Reset mask override
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>

        <div className={styles.footer}>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Done
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
