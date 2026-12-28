import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";

// ── Hoisted Mocks ──

const {
  mockUppyOn,
  mockUppyOff,
  mockUppyCancelAll,
  mockUppyAddFile,
  mockUppyRemoveFile,
  mockUppyGetFile,
  mockUppyDestroy,
  mockUppySetFileMeta,
  mockUppyUse,
  mockUppyCtor,
  mockUppyInstances,
} = vi.hoisted(() => ({
  mockUppyOn: vi.fn(),
  mockUppyOff: vi.fn(),
  mockUppyCancelAll: vi.fn(),
  mockUppyAddFile: vi.fn().mockReturnValue("uppy-file-id"),
  mockUppyRemoveFile: vi.fn(),
  mockUppyGetFile: vi.fn().mockReturnValue(undefined),
  mockUppyDestroy: vi.fn(),
  mockUppySetFileMeta: vi.fn(),
  mockUppyUse: vi.fn(),
  /** Every constructed instance, in creation order (tus first, then S3). */
  mockUppyInstances: [] as unknown[],
  mockUppyCtor: vi.fn(),
}));

vi.mock("@uppy/core", () => {
  function MockUppy(this: any) {
    mockUppyCtor(this);
    mockUppyInstances.push(this);
    this.on = mockUppyOn;
    this.off = mockUppyOff;
    this.cancelAll = mockUppyCancelAll;
    this.addFile = mockUppyAddFile;
    this.removeFile = mockUppyRemoveFile;
    this.getFile = mockUppyGetFile;
    this.destroy = mockUppyDestroy;
    this.setFileMeta = mockUppySetFileMeta;
    this.use = mockUppyUse.mockReturnThis();
  }
  return { default: MockUppy };
});

vi.mock("@uppy/aws-s3", () => ({ default: vi.fn() }));
vi.mock("@uppy/tus", () => ({ default: vi.fn() }));

vi.mock("../../../src/lib/uploads.js", () => ({
  presignUpload: vi.fn(),
  createMultipartUpload: vi.fn(),
  signPart: vi.fn(),
  completeMultipartUpload: vi.fn(),
  abortMultipartUpload: vi.fn(),
  listParts: vi.fn(),
  completeUpload: vi.fn().mockResolvedValue(undefined),
  retryWithBackoff: vi.fn((fn: () => Promise<unknown>) => fn()),
}));

vi.mock("../../../src/lib/content.js", () => ({
  uploadContentFile: vi.fn().mockResolvedValue({}),
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiUpload: vi.fn().mockResolvedValue({}),
}));

// ── Import after mocks ──

import {
  uploadReducer,
  INITIAL_UPLOAD_STATE,
  UploadProvider,
  useUpload,
} from "../../../src/contexts/upload-context.js";
import type { UploadState } from "../../../src/contexts/upload-context.js";
import { presignUpload, completeUpload } from "../../../src/lib/uploads.js";
import { uploadContentFile } from "../../../src/lib/content.js";
import { ApiServerError } from "../../../src/lib/errors.js";
// The mocked plugin constructors, to tell the tus and S3 registrations apart.
import Tus from "@uppy/tus";
import AwsS3 from "@uppy/aws-s3";

// ── Wrapper ──

function wrapper({ children }: Readonly<{ children: ReactNode }>): React.ReactElement {
  return <UploadProvider>{children}</UploadProvider>;
}

// ── Reducer Tests ──

describe("uploadReducer", () => {
  it("ADD_UPLOAD adds upload to array and sets isUploading true", () => {
    const result = uploadReducer(INITIAL_UPLOAD_STATE, {
      type: "ADD_UPLOAD",
      id: "file-1",
      filename: "video.mp4",
      resourceId: "content-1",
      purpose: "content-media",
    });

    expect(result.activeUploads).toHaveLength(1);
    expect(result.activeUploads[0]).toEqual({
      id: "file-1",
      filename: "video.mp4",
      progress: 0,
      status: "uploading",
      resourceId: "content-1",
      purpose: "content-media",
    });
    expect(result.isUploading).toBe(true);
  });

  it("ADD_UPLOAD with resourceId and purpose stores both fields on the upload entry", () => {
    const result = uploadReducer(INITIAL_UPLOAD_STATE, {
      type: "ADD_UPLOAD",
      id: "file-2",
      filename: "audio.mp3",
      resourceId: "content-42",
      purpose: "content-thumbnail",
    });

    const upload = result.activeUploads[0];
    expect(upload?.resourceId).toBe("content-42");
    expect(upload?.purpose).toBe("content-thumbnail");
  });

  it("resourceId persists through UPDATE_PROGRESS", () => {
    const afterAdd = uploadReducer(INITIAL_UPLOAD_STATE, {
      type: "ADD_UPLOAD",
      id: "file-1",
      filename: "video.mp4",
      resourceId: "content-7",
      purpose: "content-media",
    });

    const afterProgress = uploadReducer(afterAdd, {
      type: "UPDATE_PROGRESS",
      id: "file-1",
      progress: 75,
    });

    expect(afterProgress.activeUploads[0]?.resourceId).toBe("content-7");
    expect(afterProgress.activeUploads[0]?.purpose).toBe("content-media");
  });

  it("resourceId persists through SET_STATUS", () => {
    const afterAdd = uploadReducer(INITIAL_UPLOAD_STATE, {
      type: "ADD_UPLOAD",
      id: "file-1",
      filename: "video.mp4",
      resourceId: "content-7",
      purpose: "content-media",
    });

    const afterStatus = uploadReducer(afterAdd, {
      type: "SET_STATUS",
      id: "file-1",
      status: "completing",
    });

    expect(afterStatus.activeUploads[0]?.resourceId).toBe("content-7");
    expect(afterStatus.activeUploads[0]?.purpose).toBe("content-media");
  });

  it("UPDATE_PROGRESS updates the correct upload's progress", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 0, status: "uploading", resourceId: "c-1", purpose: "content-media" },
        { id: "file-2", filename: "b.mp4", progress: 0, status: "uploading", resourceId: "c-2", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, {
      type: "UPDATE_PROGRESS",
      id: "file-1",
      progress: 50,
    });

    expect(result.activeUploads[0]!.progress).toBe(50);
    expect(result.activeUploads[1]!.progress).toBe(0);
  });

  it("SET_STATUS updates status and recalculates isUploading", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 100, status: "uploading", resourceId: "c-1", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, {
      type: "SET_STATUS",
      id: "file-1",
      status: "complete",
    });

    expect(result.activeUploads[0]!.status).toBe("complete");
    expect(result.isUploading).toBe(false);
  });

  it("SET_STATUS with error sets error message", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 0, status: "uploading", resourceId: "c-1", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, {
      type: "SET_STATUS",
      id: "file-1",
      status: "error",
      error: "Network failure",
    });

    expect(result.activeUploads[0]!.status).toBe("error");
    expect(result.activeUploads[0]!.error).toBe("Network failure");
  });

  it("REMOVE_UPLOAD removes upload and recalculates isUploading", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 0, status: "uploading", resourceId: "c-1", purpose: "content-media" },
        { id: "file-2", filename: "b.mp4", progress: 0, status: "uploading", resourceId: "c-2", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, {
      type: "REMOVE_UPLOAD",
      id: "file-1",
    });

    expect(result.activeUploads).toHaveLength(1);
    expect(result.activeUploads[0]!.id).toBe("file-2");
    expect(result.isUploading).toBe(true);
  });

  it("REMOVE_UPLOAD sets isUploading false when all removed", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 0, status: "uploading", resourceId: "c-1", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, {
      type: "REMOVE_UPLOAD",
      id: "file-1",
    });

    expect(result.activeUploads).toHaveLength(0);
    expect(result.isUploading).toBe(false);
  });

  it("CLEAR_COMPLETED removes complete and error uploads, keeps active", () => {
    const state: UploadState = {
      ...INITIAL_UPLOAD_STATE,
      activeUploads: [
        { id: "file-1", filename: "a.mp4", progress: 100, status: "complete", resourceId: "c-1", purpose: "content-media" },
        { id: "file-2", filename: "b.mp4", progress: 0, status: "uploading", resourceId: "c-2", purpose: "content-media" },
        { id: "file-3", filename: "c.mp4", progress: 0, status: "error", error: "fail", resourceId: "c-3", purpose: "content-media" },
      ],
      isUploading: true,
    };

    const result = uploadReducer(state, { type: "CLEAR_COMPLETED" });

    expect(result.activeUploads).toHaveLength(1);
    expect(result.activeUploads[0]!.id).toBe("file-2");
  });

  it("TOGGLE_EXPANDED flips the isExpanded boolean", () => {
    const result = uploadReducer(INITIAL_UPLOAD_STATE, { type: "TOGGLE_EXPANDED" });
    expect(result.isExpanded).toBe(true);

    const result2 = uploadReducer(result, { type: "TOGGLE_EXPANDED" });
    expect(result2.isExpanded).toBe(false);
  });
});

// ── Provider + Hook Tests ──

describe("useUpload", () => {
  beforeEach(() => {
    mockUppyOn.mockReset();
    mockUppyOff.mockReset();
    mockUppyAddFile.mockReturnValue("uppy-file-id");
    mockUppyGetFile.mockReturnValue(undefined);
    vi.mocked(presignUpload).mockReset();
    vi.mocked(presignUpload).mockRejectedValue(
      new ApiServerError(
        "Direct uploads require S3 storage backend",
        503,
        "S3_NOT_CONFIGURED",
      ),
    );
  });

  it("throws when used outside UploadProvider", () => {
    expect(() => {
      renderHook(() => useUpload());
    }).toThrow("useUpload must be used within an UploadProvider");
  });

  it("initializes with empty state", () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    expect(result.current.state).toEqual(INITIAL_UPLOAD_STATE);
  });

  it("startUpload dispatches ADD_UPLOAD via legacy path (S3 not configured)", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-1",
      });
      // Allow async probe to settle
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(result.current.state.activeUploads.length).toBeGreaterThan(0);
  });

  it("routes captions through the direct content upload fallback when S3 is unavailable", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    const file = new File(["WEBVTT\n"], "captions.vtt", { type: "" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-captions",
        resourceId: "video-1",
      });
    });

    await waitFor(() => {
      expect(uploadContentFile).toHaveBeenCalledWith("video-1", "captions", file);
    });
  });

  it("startUpload reports an error for playout media when S3 is not configured", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    const onComplete = vi.fn();
    const onError = vi.fn();
    const file = new File(["data"], "movie.mp4", { type: "video/mp4" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "playout-media",
        resourceId: "playout-1",
        onComplete,
        onError,
      });
    });

    await waitFor(() => {
      expect(result.current.state.activeUploads).toHaveLength(1);
      expect(result.current.state.activeUploads[0]?.status).not.toBe("uploading");
    });

    expect(result.current.state.activeUploads[0]).toMatchObject({
      status: "error",
      error: "Playout media uploads require S3 storage",
    });
    expect(onError).toHaveBeenCalledWith(
      new Error("Playout media uploads require S3 storage"),
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("startUpload surfaces presign errors that only mention S3 configuration", async () => {
    const probeError = new Error("Direct uploads require S3 storage backend");
    vi.mocked(presignUpload).mockRejectedValueOnce(probeError);
    const { result } = renderHook(() => useUpload(), { wrapper });
    const onError = vi.fn();
    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-1",
        onError,
      });
    });

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(probeError);
    });
    expect(result.current.state.activeUploads).toHaveLength(0);
  });

  it("startUpload includes resourceId and purpose on the created upload entry", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-99",
      });
      await new Promise((r) => setTimeout(r, 10));
    });

    const upload = result.current.state.activeUploads[0];
    expect(upload?.resourceId).toBe("content-99");
    expect(upload?.purpose).toBe("content-media");
  });

  it("cancelUpload removes upload from state", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-1",
      });
      await new Promise((r) => setTimeout(r, 10));
    });

    const uploadId = result.current.state.activeUploads[0]?.id;
    expect(uploadId).toBeDefined();

    act(() => {
      result.current.actions.cancelUpload(uploadId!);
    });

    expect(result.current.state.activeUploads.find((u) => u.id === uploadId)).toBeUndefined();
  });

  it("toggleExpanded flips isExpanded", () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    expect(result.current.state.isExpanded).toBe(false);

    act(() => {
      result.current.actions.toggleExpanded();
    });

    expect(result.current.state.isExpanded).toBe(true);
  });

  it("dismissCompleted clears completed uploads", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });

    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-1",
      });
      await new Promise((r) => setTimeout(r, 20));
    });

    act(() => {
      result.current.actions.dismissCompleted();
    });

    expect(
      result.current.state.activeUploads.filter(
        (u) => u.status === "complete" || u.status === "error",
      ),
    ).toHaveLength(0);
  });

  it("beforeunload listener registered when isUploading", async () => {
    const addEventListenerSpy = vi.spyOn(window, "addEventListener");

    const { result } = renderHook(() => useUpload(), { wrapper });

    const file = new File(["data"], "audio.mp3", { type: "audio/mpeg" });

    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-media",
        resourceId: "content-1",
      });
      await new Promise((r) => setTimeout(r, 5));
    });

    // If an upload is in uploading state, beforeunload should be registered
    if (result.current.state.isUploading) {
      expect(addEventListenerSpy).toHaveBeenCalledWith(
        "beforeunload",
        expect.any(Function),
      );
    }

    addEventListenerSpy.mockRestore();
  });
});

// ── Lazily loaded Uppy ──
// Uppy is imported and instantiated inside `startUpload`, never at render: the root bundle
// carries none of it, and neither SSR nor idle browsing creates an instance.

describe("UploadProvider — lazily loaded Uppy", () => {
  const FILE = () => new File(["data"], "cover.png", { type: "image/png" });

  /** The presign probe succeeds, so uploads take the Uppy path rather than the legacy fallback. */
  function s3Available(): void {
    vi.mocked(presignUpload).mockResolvedValue({
      url: "https://s3.example/cover.png",
      key: "uploads/cover.png",
      method: "PUT",
    });
  }

  /** Starts an upload and waits until Uppy has registered the file in provider state. */
  async function startUpload(
    result: { current: ReturnType<typeof useUpload> },
    overrides: Partial<Parameters<typeof result.current.actions.startUpload>[0]> = {},
  ): Promise<void> {
    const file = FILE();
    await act(async () => {
      result.current.actions.startUpload({
        file,
        purpose: "content-thumbnail",
        resourceId: "content-1",
        ...overrides,
      });
    });
    await waitFor(() => expect(result.current.state.activeUploads[0]?.id).toBe("uppy-file-id"));
  }

  /** The handler an instance registered for an event. */
  function handlerFor(instance: unknown, event: string): (...args: unknown[]) => void {
    const index = mockUppyOn.mock.calls.findIndex(
      ([registered], i) => registered === event && mockUppyOn.mock.contexts[i] === instance,
    );
    expect(index).toBeGreaterThanOrEqual(0);
    return mockUppyOn.mock.calls[index]![1] as (...args: unknown[]) => void;
  }

  /**
   * Holds the `@uppy/aws-s3` import open until released, standing in for a chunk download still in
   * flight. `entered` resolves once the loader has reached the import, `release` lets it land.
   */
  function holdAwsS3Import(): { readonly entered: Promise<void>; readonly release: () => void } {
    let signalEntered!: () => void;
    let release!: () => void;
    const entered = new Promise<void>((resolve) => { signalEntered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.doMock("@uppy/aws-s3", async () => {
      signalEntered();
      await gate;
      return { default: vi.fn() };
    });
    return { entered, release };
  }

  /** Resolves the import module of a fresh provider, so a `doMock` placed now applies to it. */
  async function freshProvider(): Promise<{
    readonly UploadProvider: typeof UploadProvider;
    readonly useUpload: typeof useUpload;
  }> {
    vi.resetModules();
    return import("../../../src/contexts/upload-context.js");
  }

  /** Wraps a provider for `renderHook`. */
  function wrap(Provider: typeof UploadProvider) {
    return ({ children }: Readonly<{ children: ReactNode }>): React.ReactElement => (
      <Provider>{children}</Provider>
    );
  }

  function tusInstance(): unknown {
    return mockUppyInstances[0];
  }

  function s3Instance(): unknown {
    return mockUppyInstances[1];
  }

  beforeEach(() => {
    mockUppyOn.mockReset();
    mockUppyOff.mockReset();
    mockUppyCancelAll.mockReset();
    mockUppyAddFile.mockReset().mockReturnValue("uppy-file-id");
    mockUppyRemoveFile.mockReset();
    mockUppyGetFile.mockReset().mockReturnValue(undefined);
    mockUppyDestroy.mockReset();
    mockUppyUse.mockReset();
    mockUppyCtor.mockReset();
    mockUppyInstances.length = 0;
    vi.mocked(presignUpload).mockReset();
    vi.mocked(completeUpload).mockReset().mockResolvedValue(undefined);
    s3Available();
  });

  it("creates no Uppy instance on the server, while browsing, or on a non-upload action", () => {
    const html = renderToString(
      <UploadProvider>
        <div>shell</div>
      </UploadProvider>,
    );
    expect(html).toContain("shell");

    const { result } = renderHook(() => useUpload(), { wrapper });
    act(() => {
      result.current.actions.toggleExpanded();
      result.current.actions.cancelAll();
      result.current.actions.dismissCompleted();
    });

    expect(result.current.state.isExpanded).toBe(true);
    expect(mockUppyCtor).not.toHaveBeenCalled();
  });

  it("loads Uppy on the first upload, registering tus and S3 plugins on two instances", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result);

    expect(mockUppyCtor).toHaveBeenCalledTimes(2);
    const tus = tusInstance();
    const s3 = s3Instance();
    expect(mockUppyUse.mock.calls[0]![0]).toBe(Tus);
    expect(mockUppyUse.mock.calls[0]![1]).toMatchObject({ endpoint: "/uploads/" });
    expect(mockUppyUse.mock.calls[1]![0]).toBe(AwsS3);
    // Thumbnails, captions, avatars and banners go to S3, not tus.
    expect(mockUppyAddFile.mock.contexts[0]).toBe(s3);
    expect(mockUppyAddFile).toHaveBeenCalledWith({
      name: "cover.png",
      type: "image/png",
      data: expect.any(File),
      meta: { purpose: "content-thumbnail", resourceId: "content-1" },
    });
  });

  it("normalizes empty or generic caption MIME types for presign and Uppy", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    const file = new File(["WEBVTT\n"], "captions.vtt", { type: "application/octet-stream" });
    await startUpload(result, { file, purpose: "content-captions" });

    expect(presignUpload).toHaveBeenCalledWith(expect.objectContaining({
      purpose: "content-captions",
      contentType: "text/vtt",
    }));
    expect(mockUppyAddFile).toHaveBeenCalledWith(expect.objectContaining({
      name: "captions.vtt",
      type: "text/vtt",
      meta: { purpose: "content-captions", resourceId: "content-1" },
    }));
  });

  it("routes large media through the tus instance", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { purpose: "content-media" });

    expect(mockUppyAddFile.mock.contexts[0]).toBe(tusInstance());
    expect(mockUppyAddFile.mock.calls[0]![0].meta.purpose).toBe("content-media");
  });

  it("builds the two instances once and reuses them across uploads", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result);
    mockUppyAddFile.mockReturnValueOnce("uppy-file-id-2");
    await act(async () => {
      result.current.actions.startUpload({
        file: FILE(),
        purpose: "creator-avatar",
        resourceId: "creator-1",
      });
    });
    await waitFor(() => expect(result.current.state.activeUploads).toHaveLength(2));

    expect(mockUppyCtor).toHaveBeenCalledTimes(2);
    expect(mockUppyAddFile).toHaveBeenCalledTimes(2);
  });

  it("tracks upload-progress for a registered file", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result);

    const onProgress = handlerFor(s3Instance(), "upload-progress");
    act(() => {
      onProgress({ id: "uppy-file-id" }, { bytesUploaded: 50, bytesTotal: 100 });
    });

    expect(result.current.state.activeUploads[0]?.progress).toBe(50);
  });

  it("completes a tus upload with the empty key, since the client never learns the storage key", async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { purpose: "content-media", onComplete });

    act(() => {
      handlerFor(tusInstance(), "upload-success")({ id: "uppy-file-id" }, {}, {});
    });

    expect(result.current.state.activeUploads[0]).toMatchObject({ status: "complete" });
    expect(onComplete).toHaveBeenCalledWith("");
  });

  it("completes an S3 upload through completeUpload with the presigned key", async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { onComplete });

    await act(async () => {
      handlerFor(s3Instance(), "upload-success")(
        // The file carries the meta addFile recorded, plus the key presign wrote back.
        {
          id: "uppy-file-id",
          meta: { key: "uploads/cover.png", purpose: "content-thumbnail", resourceId: "content-1" },
        },
        { body: {} },
      );
    });

    expect(completeUpload).toHaveBeenCalledWith({
      key: "uploads/cover.png",
      purpose: "content-thumbnail",
      resourceId: "content-1",
    });
    expect(result.current.state.activeUploads[0]).toMatchObject({ status: "complete" });
    expect(onComplete).toHaveBeenCalledWith("uploads/cover.png");
  });

  it("fails the upload and drops the callback when completeUpload rejects", async () => {
    vi.mocked(completeUpload).mockRejectedValue(new Error("Completion rejected"));
    const onComplete = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { onComplete, onError });

    await act(async () => {
      handlerFor(s3Instance(), "upload-success")(
        { id: "uppy-file-id", meta: { key: "uploads/cover.png" } },
        { body: {} },
      );
    });

    expect(result.current.state.activeUploads[0]).toMatchObject({
      status: "error",
      error: "Completion rejected",
    });
    expect(onError).toHaveBeenCalledWith(new Error("Completion rejected"));
    expect(onComplete).not.toHaveBeenCalled();
    expect(mockUppyRemoveFile.mock.contexts[0]).toBe(s3Instance());
  });

  it("marks an upload failed and removes the file from its owning instance on upload-error", async () => {
    const onError = vi.fn();
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { onError });

    // Neither instance reports the file as tus's, so the S3 instance owns it.
    act(() => {
      handlerFor(s3Instance(), "upload-error")(
        { id: "uppy-file-id" },
        { message: "Signature expired" },
      );
    });

    expect(result.current.state.activeUploads[0]).toMatchObject({
      status: "error",
      error: "Signature expired",
    });
    expect(onError).toHaveBeenCalledWith(new Error("Signature expired"));
    expect(mockUppyRemoveFile).toHaveBeenCalledWith("uppy-file-id");
    expect(mockUppyRemoveFile.mock.contexts[0]).toBe(s3Instance());
  });

  it("cancelUpload removes the file from whichever instance owns it", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result, { purpose: "content-media" });
    mockUppyGetFile.mockReturnValue({ id: "uppy-file-id" } as never);

    act(() => {
      result.current.actions.cancelUpload("uppy-file-id");
    });

    expect(mockUppyGetFile.mock.contexts[0]).toBe(tusInstance());
    expect(mockUppyRemoveFile).toHaveBeenCalledWith("uppy-file-id");
    expect(mockUppyRemoveFile.mock.contexts[0]).toBe(tusInstance());
    expect(result.current.state.activeUploads).toHaveLength(0);
  });

  it("cancelAll cancels both instances and clears every upload", async () => {
    const { result } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result);

    act(() => {
      result.current.actions.cancelAll();
    });

    expect(mockUppyCancelAll.mock.contexts).toEqual([tusInstance(), s3Instance()]);
    expect(result.current.state.activeUploads).toHaveLength(0);
    expect(result.current.state.isUploading).toBe(false);
  });

  it("destroys both instances on unmount", async () => {
    const { result, unmount } = renderHook(() => useUpload(), { wrapper });
    await startUpload(result);

    unmount();

    expect(mockUppyDestroy.mock.contexts).toEqual([tusInstance(), s3Instance()]);
  });

  it("reports a failed Uppy download to the upload's onError, leaves no upload behind, and downloads afresh on the next upload", async () => {
    // A rejected plugin module stands in for a failed chunk download.
    vi.doMock("@uppy/aws-s3", () => {
      throw new Error("Failed to fetch dynamically imported module");
    });
    vi.resetModules();
    try {
      const { UploadProvider: FreshProvider, useUpload: useFreshUpload } = await import(
        "../../../src/contexts/upload-context.js"
      );
      const onError = vi.fn();
      const { result } = renderHook(() => useFreshUpload(), {
        wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
          <FreshProvider>{children}</FreshProvider>
        ),
      });
      await act(async () => {
        result.current.actions.startUpload({
          file: FILE(),
          purpose: "content-thumbnail",
          resourceId: "content-1",
          onError,
        });
      });

      await waitFor(() => expect(onError).toHaveBeenCalled());
      expect(result.current.state.activeUploads).toHaveLength(0);
      expect(mockUppyCtor).not.toHaveBeenCalled();

      // The chunk is reachable again. The provider is the same module instance, so this second
      // upload proves the loader forgot its rejected promise instead of replaying it: the modules
      // download, the two instances are built and the file is registered.
      vi.doMock("@uppy/aws-s3", () => ({ default: vi.fn() }));
      onError.mockClear();
      mockUppyAddFile.mockReturnValue("uppy-file-id-2");
      await act(async () => {
        result.current.actions.startUpload({
          file: FILE(),
          purpose: "content-thumbnail",
          resourceId: "content-1",
          onError,
        });
      });

      await waitFor(() => expect(result.current.state.activeUploads[0]?.id).toBe("uppy-file-id-2"));
      expect(mockUppyCtor).toHaveBeenCalledTimes(2);
      expect(mockUppyAddFile).toHaveBeenCalledTimes(1);
      expect(onError).not.toHaveBeenCalled();
    } finally {
      vi.doUnmock("@uppy/aws-s3");
      vi.resetModules();
    }
  });

  // ── Unmount and cancel while the chunk is still downloading ──
  // The upload awaits the probe, the chunk and (on the legacy path) the client modules. Each of
  // those resumptions checks that the provider is still mounted and the upload was not cancelled
  // before it builds an instance, registers a file or touches the reducer.

  it("builds no instance and adds no file when the provider unmounts while the Uppy chunk is still downloading", async () => {
    const held = holdAwsS3Import();
    const { UploadProvider: FreshProvider, useUpload: useFreshUpload } = await freshProvider();
    try {
      const onError = vi.fn();
      const { result, unmount } = renderHook(() => useFreshUpload(), { wrapper: wrap(FreshProvider) });
      act(() => {
        result.current.actions.startUpload({
          file: FILE(),
          purpose: "content-thumbnail",
          resourceId: "content-1",
          onError,
        });
      });
      // The upload is parked on the chunk download.
      await held.entered;
      expect(mockUppyCtor).not.toHaveBeenCalled();

      unmount();
      await act(async () => {
        held.release();
        // Let the import settle and the suspended upload resume into its unmount check.
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      expect(mockUppyCtor).not.toHaveBeenCalled();
      expect(mockUppyAddFile).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    } finally {
      held.release();
      vi.doUnmock("@uppy/aws-s3");
      vi.resetModules();
    }
  });

  it("cancels a pending upload cleanly when cancelAll runs while the Uppy chunk is still downloading", async () => {
    const held = holdAwsS3Import();
    const { UploadProvider: FreshProvider, useUpload: useFreshUpload } = await freshProvider();
    try {
      const onError = vi.fn();
      const { result } = renderHook(() => useFreshUpload(), { wrapper: wrap(FreshProvider) });
      act(() => {
        result.current.actions.startUpload({
          file: FILE(),
          purpose: "content-thumbnail",
          resourceId: "content-1",
          onError,
        });
      });
      await held.entered;

      act(() => {
        result.current.actions.cancelAll();
      });
      expect(result.current.state.activeUploads).toHaveLength(0);

      await act(async () => {
        held.release();
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      // The cancelled upload never resumes: no instance, no file, no late error.
      expect(mockUppyCtor).not.toHaveBeenCalled();
      expect(mockUppyAddFile).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      expect(result.current.state.activeUploads).toHaveLength(0);
      expect(result.current.state.isUploading).toBe(false);
    } finally {
      held.release();
      vi.doUnmock("@uppy/aws-s3");
      vi.resetModules();
    }
  });
});
