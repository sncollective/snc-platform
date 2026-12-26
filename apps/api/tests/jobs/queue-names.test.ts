import { describe, it, expect } from "vitest";

import { JOB_QUEUES } from "../../src/jobs/queue-names.js";

describe("JOB_QUEUES", () => {
  // pg-boss persists these strings as queue and job names in PostgreSQL, so a
  // changed constant strands whatever is already queued instead of failing a build.
  it("keeps the canonical queue names", () => {
    expect(JOB_QUEUES.PROBE_CODEC).toBe("media/probe-codec");
    expect(JOB_QUEUES.TRANSCODE).toBe("media/transcode");
    expect(JOB_QUEUES.EXTRACT_THUMBNAIL).toBe("media/extract-thumbnail");
    expect(JOB_QUEUES.VOD_REMUX).toBe("media/vod-remux");
    expect(JOB_QUEUES.PLAYOUT_INGEST).toBe("playout/ingest");
    expect(JOB_QUEUES.PRIVACY_MAINTENANCE).toBe("privacy/cleanup-expired-records");
  });
});
