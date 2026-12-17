import { useState } from "react";
import type React from "react";

import type {
  PhotoTreatmentArtifactManifest,
  PhotoTreatmentJobResponse,
  PhotoTreatmentStoredArtifact,
} from "@snc/shared";

import {
  fetchPhotoTreatmentManifest,
  isAttachablePressArtifact,
  isPreviewableRasterArtifact,
  mapWorkerCodeMessage,
  photoTreatmentArtifactUrl,
} from "../../lib/photo-treatment.js";
import styles from "./treatment-output-inspector.module.css";

// ── Types ──

export type AttachablePressSlot = "banner" | "about" | "gallery";

type PreviewBackdrop = "default" | "elevated" | "media";

export interface TreatmentOutputInspectorProps {
  readonly canonicalCreatorId: string;
  readonly jobs: readonly PhotoTreatmentJobResponse[];
  readonly selectedJobId: string | null;
  readonly onSelectJobId: (jobId: string) => void;
  readonly onAttachToPress: (artifactKey: string, slot: AttachablePressSlot) => void;
}

// ── Constants ──

const ARTIFACT_KIND_LABELS: Record<PhotoTreatmentStoredArtifact["kind"], string> = {
  subject_cutout: "Subject cutout",
  silhouette_halo: "Silhouette halo",
  paper_box: "Paper box",
  active_mask: "Active mask",
  cutout_svg: "Vector cutpath (SVG)",
  manifest: "Look recipe manifest",
};

const STATUS_LABELS: Record<PhotoTreatmentJobResponse["status"], string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
};

const SLOT_OPTIONS: readonly { readonly value: AttachablePressSlot; readonly label: string }[] = [
  { value: "banner", label: "Banner image" },
  { value: "about", label: "About image" },
  { value: "gallery", label: "Gallery image" },
];

// ── Helpers ──

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function readRecipeField(job: PhotoTreatmentJobResponse, key: string): string | null {
  const recipe = job.requestPayload.recipe;
  if (typeof recipe !== "object" || recipe === null || Array.isArray(recipe)) return null;
  const value = (recipe as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

// ── Public API ──

/** Staged job history, composable raster layer preview, attachment-only SVG links, and explicit press attach. */
export function TreatmentOutputInspector({
  canonicalCreatorId,
  jobs,
  selectedJobId,
  onSelectJobId,
  onAttachToPress,
}: TreatmentOutputInspectorProps): React.ReactElement {
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>("media");
  const [attachSlot, setAttachSlot] = useState<AttachablePressSlot>("banner");
  const [manifestByJobId, setManifestByJobId] = useState<Record<string, PhotoTreatmentArtifactManifest>>({});
  const [manifestError, setManifestError] = useState<string>("");
  const [loadingManifestJobId, setLoadingManifestJobId] = useState<string | null>(null);

  const selectedJob = jobs.find((job) => job.id === selectedJobId) ?? jobs[0] ?? null;

  const loadManifest = async (job: PhotoTreatmentJobResponse, artifactIndex: number): Promise<void> => {
    setLoadingManifestJobId(job.id);
    setManifestError("");
    try {
      const parsed = await fetchPhotoTreatmentManifest(canonicalCreatorId, job.id, artifactIndex);
      setManifestByJobId((current) => ({ ...current, [job.id]: parsed }));
    } catch (error) {
      setManifestError(error instanceof Error ? error.message : "Could not load manifest JSON");
    } finally {
      setLoadingManifestJobId(null);
    }
  };

  if (jobs.length === 0) {
    return (
      <section className={styles.section} aria-labelledby="inspector-heading">
        <h2 id="inspector-heading" className={styles.heading}>Staged Outputs &amp; Jobs</h2>
        <p className={styles.empty}>
          No photo treatments run for this image yet. Choose a palette and recipe above to stage composable outputs.
        </p>
      </section>
    );
  }

  const indexedArtifacts = (selectedJob?.artifacts ?? []).map((artifact, index) => ({
    artifact,
    index,
  }));
  const rasterLayers = indexedArtifacts.filter(({ artifact }) => isPreviewableRasterArtifact(artifact));
  const svgDownloads = indexedArtifacts.filter(({ artifact }) => artifact.kind === "cutout_svg");
  const manifestEntry = indexedArtifacts.find(({ artifact }) => artifact.kind === "manifest") ?? null;
  const loadedManifest = selectedJob ? manifestByJobId[selectedJob.id] ?? null : null;

  const backdropClass =
    backdrop === "default"
      ? styles.previewDefault
      : backdrop === "elevated"
        ? styles.previewElevated
        : styles.previewMedia;

  return (
    <section className={styles.section} aria-labelledby="inspector-heading">
      <div className={styles.headerRow}>
        <h2 id="inspector-heading" className={styles.heading}>Staged Outputs &amp; Jobs</h2>
        <div className={styles.backdropGroup} role="group" aria-label="Layer preview backdrop">
          <button
            type="button"
            className={backdrop === "default" ? styles.toggleActive : styles.toggleButton}
            aria-pressed={backdrop === "default"}
            onClick={() => setBackdrop("default")}
          >
            Default
          </button>
          <button
            type="button"
            className={backdrop === "elevated" ? styles.toggleActive : styles.toggleButton}
            aria-pressed={backdrop === "elevated"}
            onClick={() => setBackdrop("elevated")}
          >
            Elevated
          </button>
          <button
            type="button"
            className={backdrop === "media" ? styles.toggleActive : styles.toggleButton}
            aria-pressed={backdrop === "media"}
            onClick={() => setBackdrop("media")}
          >
            Dark media
          </button>
        </div>
      </div>

      <div className={styles.layout}>
        <ul className={styles.jobList} aria-label="Photo treatment jobs">
          {jobs.map((job) => {
            const isSelected = selectedJob?.id === job.id;
            const medium = readRecipeField(job, "medium");
            const tier = readRecipeField(job, "tier");
            const badgeClass =
              job.status === "completed"
                ? styles.badgeSuccess
                : job.status === "failed"
                  ? styles.badgeError
                  : styles.badgeInfo;

            return (
              <li key={job.id}>
                <button
                  type="button"
                  className={isSelected ? styles.jobButtonActive : styles.jobButton}
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelectJobId(job.id)}
                >
                  <div className={styles.jobRowTop}>
                    <span className={styles.jobTitle}>
                      {job.op === "treat" ? (medium ?? "Treatment") : "Segmentation"}
                    </span>
                    <span className={badgeClass}>{STATUS_LABELS[job.status]}</span>
                  </div>
                  <span className={styles.jobMeta}>
                    {tier ?? job.resolvedCutProfile ?? job.op} · {job.artifacts.length}{" "}
                    {job.artifacts.length === 1 ? "file" : "files"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {selectedJob && (
          <div className={styles.detail}>
            <div className={styles.summaryCard}>
              <div className={styles.summaryTop}>
                <h3 className={styles.subheading}>
                  {selectedJob.op === "treat"
                    ? `${readRecipeField(selectedJob, "medium") ?? "Treatment"} (${readRecipeField(selectedJob, "cut_mode") ?? "cut"})`
                    : "Segmentation job"}
                </h3>
                <span className={styles.metaText}>
                  Status: {STATUS_LABELS[selectedJob.status]}
                </span>
              </div>

              {selectedJob.status === "failed" && (
                <div className={styles.errorBox} role="alert">
                  <strong>{selectedJob.errorCode ?? "JOB_FAILED"}:</strong>{" "}
                  {mapWorkerCodeMessage(selectedJob.errorCode, selectedJob.errorMessage)}
                </div>
              )}

              <dl className={styles.metadataGrid}>
                {readRecipeField(selectedJob, "tier") && (
                  <div>
                    <dt>Tier</dt>
                    <dd>{readRecipeField(selectedJob, "tier")}</dd>
                  </div>
                )}
                {selectedJob.resolvedCutProfile && (
                  <div>
                    <dt>Cut profile</dt>
                    <dd>{selectedJob.resolvedCutProfile}</dd>
                  </div>
                )}
                {selectedJob.resolvedMaskSource && (
                  <div>
                    <dt>Mask source</dt>
                    <dd>{selectedJob.resolvedMaskSource}</dd>
                  </div>
                )}
                {selectedJob.resolvedMediumEngine && (
                  <div>
                    <dt>Medium engine</dt>
                    <dd>{selectedJob.resolvedMediumEngine}</dd>
                  </div>
                )}
                {readRecipeField(selectedJob, "recipe_id") && (
                  <div>
                    <dt>Recipe ID</dt>
                    <dd>{readRecipeField(selectedJob, "recipe_id")}</dd>
                  </div>
                )}
              </dl>

              {manifestEntry && (
                <div className={styles.manifestBar}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={loadingManifestJobId === selectedJob.id}
                    onClick={() => void loadManifest(selectedJob, manifestEntry.index)}
                  >
                    {loadingManifestJobId === selectedJob.id ? "Loading manifest…" : "Inspect manifest.json"}
                  </button>
                  <a
                    href={photoTreatmentArtifactUrl(canonicalCreatorId, selectedJob.id, manifestEntry.index)}
                    download={manifestEntry.artifact.fileName}
                    className={styles.linkAction}
                  >
                    Download manifest JSON ({formatBytes(manifestEntry.artifact.bytes)})
                  </a>
                </div>
              )}

              {manifestError && (
                <p className={styles.errorText} role="alert">{manifestError}</p>
              )}

              {loadedManifest && (
                <div className={styles.manifestDetails}>
                  <p className={styles.manifestMeta}>
                    <strong>Schema:</strong> {loadedManifest.schema} ·{" "}
                    <strong>Recipe:</strong> {loadedManifest.recipe.schema} ({loadedManifest.recipe.recipe_id})
                    {loadedManifest.resolvedMatteColor ? ` · Matte: ${loadedManifest.resolvedMatteColor}` : ""}
                    {loadedManifest.trimBox ? ` · Trim box: [${loadedManifest.trimBox.join(", ")}]` : ""}
                  </p>
                </div>
              )}
            </div>

            {rasterLayers.length > 0 && (
              <div className={styles.layersBlock}>
                <div className={styles.layersHeader}>
                  <h3 className={styles.subheading}>Composable Raster Layers</h3>
                  <label className={styles.slotLabel}>
                    <span>Attach target slot:</span>
                    <select
                      className={styles.slotSelect}
                      value={attachSlot}
                      onChange={(e) => setAttachSlot(e.target.value as AttachablePressSlot)}
                    >
                      {SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <ul className={styles.layerGrid} aria-label="Composable raster layers">
                  {rasterLayers.map(({ artifact, index }) => {
                    const url = photoTreatmentArtifactUrl(canonicalCreatorId, selectedJob.id, index);
                    const attachable = isAttachablePressArtifact(artifact, canonicalCreatorId);
                    return (
                      <li key={`${selectedJob.id}-${index}`} className={styles.layerCard}>
                        <div className={backdropClass}>
                          <img
                            src={url}
                            alt={`${ARTIFACT_KIND_LABELS[artifact.kind]} (${artifact.fileName})`}
                            className={styles.layerImage}
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className={styles.layerInfo}>
                          <strong>{ARTIFACT_KIND_LABELS[artifact.kind]}</strong>
                          <span className={styles.metaText}>
                            {artifact.fileName}
                            {artifact.width && artifact.height ? ` · ${artifact.width} × ${artifact.height} px` : ""}
                            {` · ${formatBytes(artifact.bytes)}`}
                          </span>
                          <div className={styles.layerActions}>
                            <a href={url} download={artifact.fileName} className={styles.linkAction}>
                              Download PNG
                            </a>
                            {attachable && (
                              <button
                                type="button"
                                className={styles.attachButton}
                                onClick={() => onAttachToPress(artifact.key, attachSlot)}
                              >
                                Attach to press kit…
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {svgDownloads.length > 0 && (
              <div className={styles.svgBlock} aria-labelledby="svg-downloads-heading">
                <h3 id="svg-downloads-heading" className={styles.subheading}>
                  Downloadable Vector SVGs
                </h3>
                <p className={styles.metaText}>
                  Vector cutpaths are delivered strictly as attachment downloads for design and print tools and are never rendered inline.
                </p>
                <ul className={styles.svgList}>
                  {svgDownloads.map(({ artifact, index }) => (
                    <li key={`${selectedJob.id}-svg-${index}`} className={styles.svgRow}>
                      <div>
                        <strong>{artifact.fileName}</strong>
                        <span className={styles.svgBadge}>Attachment download (SVG)</span>
                        <span className={styles.metaText}>{formatBytes(artifact.bytes)}</span>
                      </div>
                      <a
                        href={photoTreatmentArtifactUrl(canonicalCreatorId, selectedJob.id, index)}
                        download={artifact.fileName}
                        className={styles.secondaryButton}
                      >
                        Download SVG
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
