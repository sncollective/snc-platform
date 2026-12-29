import { PgBoss } from "pg-boss";
import type { Job } from "pg-boss";

import { ValidationError, requiresTranscode } from "@snc/shared";

import { probeMedia } from "../../services/media-processing.js";
import { getFileExtension } from "../../lib/file-utils.js";
import {
  createJob,
  updateJob,
  updateContentProcessing,
  getContentForJob,
  downloadToTemp,
  cleanupTemp,
} from "../../services/processing-jobs.js";
import { failContentJob } from "./job-error.js";
import { JOB_QUEUES } from "../queue-names.js";
import { rootLogger } from "../../logging/logger.js";
import { storage } from "../../storage/index.js";
import {
  isTransientMalwareScanError,
  scanUploadedFile,
} from "../../services/malware-scan.js";

export const PROBE_CODEC_RETRY_LIMIT = 2;

// ── Types ──

export type ProbeJobData = {
  readonly contentId: string;
};

// ── Handler ──

/** Handle a probe-codec job: download media, run ffprobe, store metadata, chain next jobs. */
export const handleProbeCodec = async (
  [job]: [Job<ProbeJobData>],
  boss: PgBoss,
): Promise<void> => {
  const { contentId } = job.data;
  const retryCount = "retryCount" in job && typeof job.retryCount === "number"
    ? job.retryCount
    : 0;
  const logger = rootLogger.child({ jobId: job.id, contentId, queue: JOB_QUEUES.PROBE_CODEC });

  const contentRow = await getContentForJob(contentId);
  if (!contentRow?.mediaKey) {
    logger.warn("Content or mediaKey not found — skipping probe");
    return;
  }

  const jobRecord = await createJob(contentId, "probe");
  await updateJob(jobRecord.id, { status: "processing" });

  let tempPath: string | null = null;

  try {
    const ext = getFileExtension(contentRow.mediaKey);
    const downloadResult = await downloadToTemp(contentRow.mediaKey, `probe.${ext}`);
    if (!downloadResult.ok) {
      await updateJob(jobRecord.id, { status: "failed", error: downloadResult.error.message });
      await updateContentProcessing(contentId, { processingStatus: "failed" });
      return;
    }
    tempPath = downloadResult.value;

    const scanResult = await scanUploadedFile(tempPath, {
      purpose: "content-media",
      resourceId: contentId,
      resourceIdField: "contentId",
    }, logger);
    if (!scanResult.ok) {
      if (scanResult.error instanceof ValidationError) {
        const deleteResult = await storage.delete(contentRow.mediaKey);
        if (!deleteResult.ok) {
          logger.warn(
            { contentId, error: deleteResult.error.message },
            "Failed to delete infected content media",
          );
        }
        await updateContentProcessing(contentId, {
          mediaKey: null,
          processingStatus: "failed",
        });
        await updateJob(jobRecord.id, { status: "failed", error: "Malware detected" });
        return;
      }
      throw scanResult.error;
    }

    const probeResult = await probeMedia(tempPath);
    if (!probeResult.ok) {
      await updateJob(jobRecord.id, { status: "failed", error: probeResult.error.message });
      await updateContentProcessing(contentId, { processingStatus: "failed" });
      return;
    }

    const probe = probeResult.value;

    await updateContentProcessing(contentId, {
      videoCodec: probe.videoCodec,
      audioCodec: probe.audioCodec,
      width: probe.width,
      height: probe.height,
      duration: probe.duration,
      bitrate: probe.bitrate,
    });

    await updateJob(jobRecord.id, { status: "completed", progress: 100, completedAt: new Date() });

    if (probe.isHdr) {
      logger.info({ contentId, colorTransfer: probe.colorTransfer }, "hdr-upload-detected");
      logger.info({ colorTransfer: probe.colorTransfer, colorPrimaries: probe.colorPrimaries }, "HDR content detected — will tone-map during transcode");
    }

    if (requiresTranscode(probe.videoCodec) || probe.isHdr) {
      logger.info({ videoCodec: probe.videoCodec, isHdr: probe.isHdr }, "Queuing transcode job");
      await boss.send(JOB_QUEUES.TRANSCODE, { contentId, isHdr: probe.isHdr, sourceHeight: probe.height });
    } else {
      await updateContentProcessing(contentId, { processingStatus: "ready" });
      logger.info("Codec compatible and SDR — marking ready");
    }

    if (!contentRow.thumbnailKey && (probe.videoCodec || contentRow.type === "video")) {
      await boss.send(JOB_QUEUES.EXTRACT_THUMBNAIL, { contentId });
    }
  } catch (e) {
    if (isTransientMalwareScanError(e) && retryCount < PROBE_CODEC_RETRY_LIMIT) {
      // Mark only this processing attempt failed; pg-boss owns the retry and the
      // content remains processing until a clean scan or the terminal attempt.
      await updateJob(jobRecord.id, {
        status: "failed",
        error: e instanceof Error ? e.message : "Malware scanning service is unavailable",
      });
      throw e;
    }
    await failContentJob(
      jobRecord.id,
      contentId,
      e,
      logger,
      isTransientMalwareScanError(e) ? "Probe job malware scan" : "Probe job",
    );
  } finally {
    if (tempPath) await cleanupTemp(tempPath);
  }
};
