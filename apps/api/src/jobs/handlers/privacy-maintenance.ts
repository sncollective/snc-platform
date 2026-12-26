import type { Job } from "pg-boss";

import { rootLogger } from "../../logging/logger.js";
import { cleanupExpiredRecords } from "../../services/privacy-maintenance.js";
import { JOB_QUEUES } from "../queue-names.js";

/**
 * Run expired-record cleanup for one scheduled job. Failures propagate to pg-boss for retry;
 * the completion log carries counts only, never record contents.
 */
export const handlePrivacyMaintenance = async (jobs: [Job]): Promise<void> => {
  const [job] = jobs;
  const logger = rootLogger.child({ jobId: job.id, queue: JOB_QUEUES.PRIVACY_MAINTENANCE });
  const counts = await cleanupExpiredRecords();
  logger.info({ event: "expired_records_cleaned", ...counts }, "Expired records cleaned up");
};
