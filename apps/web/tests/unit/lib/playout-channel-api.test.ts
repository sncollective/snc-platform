import { describe, it, expect } from "vitest";

import * as adminChannels from "../../../src/lib/playout-channels.js";
import * as creatorChannels from "../../../src/lib/creator-playout-channels.js";
import { createPlayoutChannelApi } from "../../../src/lib/playout-channel-api.js";
import { setupFetchMock } from "../../helpers/fetch-mock.js";

// ── Test Lifecycle ──

const { getMockFetch } = setupFetchMock();

function okJson(body: unknown = { ok: true }): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

/** The eight per-channel operations both scopes expose, in the contract's order. */
const SHARED_OPERATIONS = [
  "fetchChannelQueue",
  "fetchChannelContent",
  "searchAvailableContent",
  "skipChannelTrack",
  "insertQueueItem",
  "removeQueueItem",
  "assignChannelContent",
  "removeChannelContent",
] as const;

const credentials = { credentials: "include" };

// The load-bearing assertion: every operation of each client targets its own scope's
// base path, so a creator never reaches the admin `/api/playout/*` routes (a 403) and
// the admin console never reaches the creator routes. Both clients are built from one
// factory, so their requests differ in nothing else.

describe.each([
  ["admin", adminChannels, "/api/playout/channels"],
  ["creator", creatorChannels, "/api/creator/playout/channels"],
] as const)("%s playout channel client", (_scope, channels, base) => {
  it("fetchChannelQueue reads the channel queue", async () => {
    getMockFetch().mockResolvedValue(okJson({ upcoming: [] }));
    await channels.fetchChannelQueue("ch_1");
    expect(getMockFetch()).toHaveBeenCalledWith(`${base}/ch_1/queue`, expect.objectContaining(credentials));
  });

  it("insertQueueItem POSTs a playout source at a position", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await channels.insertQueueItem("ch_1", { playoutItemId: "item_9" }, 1);
    expect(getMockFetch()).toHaveBeenCalledWith(
      `${base}/ch_1/queue/items`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ playoutItemId: "item_9", position: 1 }),
      }),
    );
  });

  it("insertQueueItem POSTs a content source to the end of the queue when no position is given", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await channels.insertQueueItem("ch_1", { contentId: "content_9" });
    expect(getMockFetch()).toHaveBeenCalledWith(
      `${base}/ch_1/queue/items`,
      expect.objectContaining({
        method: "POST",
        // position omitted = end of queue; the source carries only contentId.
        body: JSON.stringify({ contentId: "content_9" }),
      }),
    );
  });

  it("removeQueueItem DELETEs the queue entry", async () => {
    getMockFetch().mockResolvedValue(new Response(null, { status: 204 }));
    await channels.removeQueueItem("ch_1", "entry_3");
    expect(getMockFetch()).toHaveBeenCalledWith(`${base}/ch_1/queue/items/entry_3`, expect.objectContaining({ method: "DELETE" }));
  });

  it("skipChannelTrack POSTs to the skip route", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await channels.skipChannelTrack("ch_1");
    expect(getMockFetch()).toHaveBeenCalledWith(`${base}/ch_1/skip`, expect.objectContaining({ method: "POST" }));
  });

  it("fetchChannelContent reads the channel's content pool", async () => {
    getMockFetch().mockResolvedValue(okJson({ items: [] }));
    await channels.fetchChannelContent("ch_1");
    expect(getMockFetch()).toHaveBeenCalledWith(`${base}/ch_1/content`, expect.objectContaining(credentials));
  });

  it("searchAvailableContent reads the search route with the query", async () => {
    getMockFetch().mockResolvedValue(okJson({ items: [] }));
    await channels.searchAvailableContent("ch_1", "nosferatu");
    expect(getMockFetch()).toHaveBeenCalledWith(`${base}/ch_1/content/search?q=nosferatu`, expect.objectContaining(credentials));
  });

  it("assignChannelContent POSTs the pool additions", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await channels.assignChannelContent("ch_1", ["item_5"]);
    expect(getMockFetch()).toHaveBeenCalledWith(
      `${base}/ch_1/content`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ playoutItemIds: ["item_5"], contentIds: undefined }),
      }),
    );
  });

  it("removeChannelContent DELETEs the pool removals", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await channels.removeChannelContent("ch_1", undefined, ["content_2"]);
    expect(getMockFetch()).toHaveBeenCalledWith(
      `${base}/ch_1/content`,
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ playoutItemIds: undefined, contentIds: ["content_2"] }),
      }),
    );
  });
});

describe("admin-only channel management", () => {
  it("createChannel POSTs the channel name", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await adminChannels.createChannel("S/NC Radio");
    expect(getMockFetch()).toHaveBeenCalledWith(
      "/api/playout/channels",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "S/NC Radio" }) }),
    );
  });

  it("deleteChannel DELETEs the channel", async () => {
    getMockFetch().mockResolvedValue(okJson());
    await adminChannels.deleteChannel("ch_1");
    expect(getMockFetch()).toHaveBeenCalledWith("/api/playout/channels/ch_1", expect.objectContaining({ method: "DELETE" }));
  });

  it("is absent from the creator client", () => {
    expect("createChannel" in creatorChannels).toBe(false);
    expect("deleteChannel" in creatorChannels).toBe(false);
  });
});

describe("createPlayoutChannelApi", () => {
  it("builds exactly the shared operations against the given base path", async () => {
    const api = createPlayoutChannelApi("/api/example/playout");
    expect(Object.keys(api)).toEqual([...SHARED_OPERATIONS]);

    getMockFetch().mockResolvedValue(okJson({ upcoming: [] }));
    await api.fetchChannelQueue("ch_1");
    expect(getMockFetch()).toHaveBeenCalledWith("/api/example/playout/ch_1/queue", expect.objectContaining(credentials));
  });
});
