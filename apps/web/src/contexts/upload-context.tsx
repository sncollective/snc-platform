"use no memo";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import type React from "react";
import type { ReactNode } from "react";

import type { Meta, Uppy, UppyEventMap } from "@uppy/core";
import type { UploadPurpose } from "@snc/shared/upload-constants";
import { MULTIPART_CHUNK_SIZE, MULTIPART_THRESHOLD } from "@snc/shared/upload-constants";

import {
  presignUpload,
  createMultipartUpload,
  signPart,
  completeMultipartUpload,
  abortMultipartUpload,
  listParts,
  completeUpload,
  retryWithBackoff,
} from "../lib/uploads.js";
import { ApiServerError } from "../lib/errors.js";

// ── Public Types ──

export interface ActiveUpload {
  readonly id: string;
  readonly filename: string;
  readonly progress: number; // 0-100
  readonly status: "uploading" | "completing" | "complete" | "error";
  readonly error?: string;
  readonly resourceId: string;
  readonly purpose: UploadPurpose;
}

export interface UploadState {
  readonly activeUploads: readonly ActiveUpload[];
  readonly isUploading: boolean;
  readonly isExpanded: boolean;
}

export interface StartUploadOptions {
  readonly file: File;
  readonly purpose: UploadPurpose;
  readonly resourceId: string;
  readonly onComplete?: ((key: string) => void) | undefined;
  readonly onError?: ((error: Error) => void) | undefined;
}

export interface UploadActions {
  readonly startUpload: (options: StartUploadOptions) => void;
  readonly cancelUpload: (fileId: string) => void;
  readonly cancelAll: () => void;
  readonly dismissCompleted: () => void;
  readonly toggleExpanded: () => void;
}

export interface UploadContextValue {
  readonly state: UploadState;
  readonly actions: UploadActions;
}

// ── Constants ──

export const INITIAL_UPLOAD_STATE: UploadState = {
  activeUploads: [],
  isUploading: false,
  isExpanded: false,
};

/** Upload purposes routed through tus (large media files). */
const TUS_UPLOAD_PURPOSES: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>([
  "content-media",
  "playout-media",
]);

/** Endpoint for tus uploads — proxied to tusd via Caddy. Matches tusd's base-path. */
const TUS_ENDPOINT = "/uploads/";

/** Give WebVTT a stable presign MIME even when the browser supplies none or a generic one. */
const resolveUploadContentType = (file: File, purpose: UploadPurpose): string =>
  purpose === "content-captions" ? "text/vtt" : file.type;

// ── Reducer ──

type UploadAction =
  | { readonly type: "ADD_UPLOAD"; readonly id: string; readonly filename: string; readonly resourceId: string; readonly purpose: UploadPurpose }
  | { readonly type: "UPDATE_PROGRESS"; readonly id: string; readonly progress: number }
  | { readonly type: "SET_STATUS"; readonly id: string; readonly status: ActiveUpload["status"]; readonly error?: string }
  | { readonly type: "REMOVE_UPLOAD"; readonly id: string }
  | { readonly type: "CLEAR_COMPLETED" }
  | { readonly type: "TOGGLE_EXPANDED" };

const isStillUploading = (uploads: readonly ActiveUpload[]): boolean =>
  uploads.some((u) => u.status === "uploading" || u.status === "completing");

export function uploadReducer(
  state: UploadState,
  action: UploadAction,
): UploadState {
  switch (action.type) {
    case "ADD_UPLOAD": {
      const upload: ActiveUpload = {
        id: action.id,
        filename: action.filename,
        progress: 0,
        status: "uploading",
        resourceId: action.resourceId,
        purpose: action.purpose,
      };
      const activeUploads = [...state.activeUploads, upload];
      return {
        ...state,
        activeUploads,
        isUploading: true,
      };
    }
    case "UPDATE_PROGRESS": {
      const activeUploads = state.activeUploads.map((u) =>
        u.id === action.id ? { ...u, progress: action.progress } : u,
      );
      return { ...state, activeUploads };
    }
    case "SET_STATUS": {
      const activeUploads = state.activeUploads.map((u) =>
        u.id === action.id
          ? { ...u, status: action.status, ...(action.error !== undefined && { error: action.error }) }
          : u,
      );
      return { ...state, activeUploads, isUploading: isStillUploading(activeUploads) };
    }
    case "REMOVE_UPLOAD": {
      const activeUploads = state.activeUploads.filter((u) => u.id !== action.id);
      return { ...state, activeUploads, isUploading: isStillUploading(activeUploads) };
    }
    case "CLEAR_COMPLETED": {
      const activeUploads = state.activeUploads.filter(
        (u) => u.status === "uploading" || u.status === "completing",
      );
      return { ...state, activeUploads };
    }
    case "TOGGLE_EXPANDED":
      return { ...state, isExpanded: !state.isExpanded };
  }
}

// ── Uppy (loaded on first upload) ──

/** The three Uppy modules, resolved together so one download serves both instances. */
interface UppyModules {
  readonly core: typeof import("@uppy/core");
  readonly tus: typeof import("@uppy/tus");
  readonly awsS3: typeof import("@uppy/aws-s3");
}

/** Per-upload callbacks, keyed by Uppy file id (or the legacy path's synthetic id). */
type UploadCallbacks = Map<
  string,
  { onComplete?: ((key: string) => void) | undefined; onError?: ((error: Error) => void) | undefined }
>;

/**
 * The provider's stable handles, shared with the event handlers that outlive a render. Uppy is
 * never imported statically: `@uppy/core`, `@uppy/tus` and `@uppy/aws-s3` resolve inside
 * `startUpload`, so no Uppy code is downloaded — and no instance exists — until an upload starts.
 * That keeps Uppy out of the root bundle and off the server, where the provider renders but no
 * upload can ever begin.
 */
interface UppyHost {
  readonly dispatch: React.Dispatch<UploadAction>;
  /** Latest reducer state, for handlers that run between renders. */
  readonly stateRef: React.MutableRefObject<UploadState>;
  readonly callbacksRef: React.MutableRefObject<UploadCallbacks>;
  readonly tusUppyRef: React.MutableRefObject<Uppy | null>;
  readonly s3UppyRef: React.MutableRefObject<Uppy | null>;
}

let uppyModules: Promise<UppyModules> | null = null;

/** Resolves the Uppy modules once per page; a failed download is forgotten so the next upload retries. */
async function loadUppyModules(): Promise<UppyModules> {
  uppyModules ??= (async () => {
    try {
      const [core, tus, awsS3] = await Promise.all([
        import("@uppy/core"),
        import("@uppy/tus"),
        import("@uppy/aws-s3"),
      ]);
      return { core, tus, awsS3 };
    } catch (error) {
      uppyModules = null;
      throw error;
    }
  })();
  return uppyModules;
}

/** Both instances, built on first upload and reused until the provider unmounts. */
function ensureUppyInstances(modules: UppyModules, host: UppyHost): { tus: Uppy; s3: Uppy } {
  const existingTus = host.tusUppyRef.current;
  const existingS3 = host.s3UppyRef.current;
  if (existingTus !== null && existingS3 !== null) return { tus: existingTus, s3: existingS3 };

  const { core, tus, awsS3 } = modules;

  // Large media files: resumable uploads to tusd (proxied via Caddy at `/uploads/`).
  const tusUppy = new core.default({ autoProceed: true }).use(tus.default, {
    endpoint: TUS_ENDPOINT,
    retryDelays: [100, 1000, 3000, 5000],
    removeFingerprintOnSuccess: true,
    allowedMetaFields: ["purpose", "resourceId", "name", "type"],
    chunkSize: MULTIPART_CHUNK_SIZE,
    // Cookies are sent automatically by tus-js-client on same-origin requests.
  });

  // Thumbnails, captions, avatars and banners: S3 multipart via presign.
  const s3Uppy = new core.default({ autoProceed: true }).use(awsS3.default, {
    shouldUseMultipart: (file) => (file.size ?? 0) > MULTIPART_THRESHOLD,
    getChunkSize: () => MULTIPART_CHUNK_SIZE,

    async getUploadParameters(file) {
      const resp = await presignUpload({
        purpose: file.meta.purpose as UploadPurpose,
        resourceId: file.meta.resourceId as string,
        filename: file.name ?? "upload",
        contentType: file.type ?? "application/octet-stream",
        size: file.size ?? 0,
      });
      host.s3UppyRef.current?.setFileMeta(file.id, { key: resp.key });
      return {
        method: "PUT",
        url: resp.url,
        headers: { "Content-Type": file.type ?? "application/octet-stream" },
      };
    },

    async createMultipartUpload(file) {
      const resp = await createMultipartUpload({
        purpose: file.meta.purpose as UploadPurpose,
        resourceId: file.meta.resourceId as string,
        filename: file.name ?? "upload",
        contentType: file.type ?? "application/octet-stream",
        size: file.size ?? 0,
      });
      host.s3UppyRef.current?.setFileMeta(file.id, { key: resp.key });
      return resp;
    },

    async signPart(_file, opts) {
      const resp = await signPart(opts.uploadId, opts.partNumber, opts.key);
      return { url: resp.url };
    },

    async completeMultipartUpload(_file, opts) {
      const parts = opts.parts
        .filter((p): p is typeof p & { PartNumber: number; ETag: string } =>
          p.PartNumber != null && p.ETag != null,
        );
      await completeMultipartUpload(opts.uploadId, opts.key, parts);
      return {};
    },

    async abortMultipartUpload(_file, opts) {
      await abortMultipartUpload(opts.uploadId!, opts.key);
    },

    async listParts(_file, opts) {
      return listParts(opts.uploadId!, opts.key);
    },
  });

  host.tusUppyRef.current = tusUppy;
  host.s3UppyRef.current = s3Uppy;
  wireUppyEvents(tusUppy, s3Uppy, host);
  return { tus: tusUppy, s3: s3Uppy };
}

/**
 * Wires both instances to the reducer and the per-upload callbacks. Handler types derive from
 * `UppyEventMap` to satisfy strict generics; `Record<string, never>` matches Uppy's default Body.
 */
function wireUppyEvents(tusUppy: Uppy, s3Uppy: Uppy, host: UppyHost): void {
  const { dispatch, stateRef, callbacksRef } = host;
  type EM = UppyEventMap<Meta, Record<string, never>>;

  const onProgress: EM["upload-progress"] = (file, progress) => {
    if (file?.id && progress.bytesUploaded != null && progress.bytesTotal) {
      const pct = Math.round((progress.bytesUploaded / progress.bytesTotal) * 100);
      const current = stateRef.current.activeUploads.find((u) => u.id === file.id);
      if (!current || pct > current.progress) {
        dispatch({ type: "UPDATE_PROGRESS", id: file.id, progress: pct });
      }
    }
  };

  // tus success: the hook already wrote the DB record on post-finish.
  // Mark complete and fire the callback with empty-string key (client doesn't
  // know the server-side storage key after a tus upload).
  const onTusSuccess: EM["upload-success"] = (file, _response) => {
    const fileId = file?.id;
    if (!fileId) return;
    dispatch({ type: "SET_STATUS", id: fileId, status: "complete" });
    callbacksRef.current.get(fileId)?.onComplete?.("");
    callbacksRef.current.delete(fileId);
  };

  // S3 success: call completeUpload with retry/backoff, then fire callback.
  const onS3Success: EM["upload-success"] = (file, response) => {
    const key =
      (response.body as Record<string, unknown> | undefined)?.key as string ??
      (file?.meta?.key as string | undefined) ??
      "";
    const fileId = file?.id;
    if (!fileId) return;

    dispatch({ type: "SET_STATUS", id: fileId, status: "completing" });

    const purpose = file.meta.purpose as UploadPurpose;
    const resourceId = file.meta.resourceId as string;

    void (async () => {
      try {
        await retryWithBackoff(() => completeUpload({ key, purpose, resourceId }), 3);
        dispatch({ type: "SET_STATUS", id: fileId, status: "complete" });
        callbacksRef.current.get(fileId)?.onComplete?.(key);
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Upload failed");
        host.s3UppyRef.current?.removeFile(fileId);
        dispatch({ type: "SET_STATUS", id: fileId, status: "error", error: error.message });
        callbacksRef.current.get(fileId)?.onError?.(error);
      } finally {
        callbacksRef.current.delete(fileId);
      }
    })();
  };

  // upload-error event passes a structured error object, not a raw Error.
  const onError: EM["upload-error"] = (file, error) => {
    const fileId = file?.id;
    if (!fileId) return;
    // Remove file from whichever instance owns it to clean up stale plugin state
    // (multipart uploadId/parts for S3; tus fingerprint for tus).
    if (tusUppy.getFile(fileId)) {
      tusUppy.removeFile(fileId);
    } else {
      s3Uppy.removeFile(fileId);
    }
    dispatch({ type: "SET_STATUS", id: fileId, status: "error", error: error.message });
    callbacksRef.current.get(fileId)?.onError?.(new Error(error.message));
    callbacksRef.current.delete(fileId);
  };

  tusUppy.on("upload-progress", onProgress);
  tusUppy.on("upload-success", onTusSuccess);
  tusUppy.on("upload-error", onError);
  s3Uppy.on("upload-progress", onProgress);
  s3Uppy.on("upload-success", onS3Success);
  s3Uppy.on("upload-error", onError);
}

// ── Private Helpers ──

async function probeS3Availability(
  s3AvailableRef: React.MutableRefObject<boolean | null>,
  params: { purpose: UploadPurpose; resourceId: string; filename: string; contentType: string; size: number },
): Promise<boolean> {
  if (s3AvailableRef.current !== null) return s3AvailableRef.current;
  try {
    await presignUpload(params);
    s3AvailableRef.current = true;
  } catch (err) {
    if (err instanceof ApiServerError && err.code === "S3_NOT_CONFIGURED") {
      s3AvailableRef.current = false;
    } else {
      throw err; // Real S3 error — don't silently fall back
    }
  }
  return s3AvailableRef.current!;
}

// ── Private Legacy Helper ──

/**
 * Resolves the form-data uploader for a legacy (STORAGE_TYPE=local) purpose. The API client
 * modules load only here, on the legacy path itself: a static import would carry their
 * schema-bearing dependencies into the root bundle for a path most deployments never take.
 */
async function resolveLegacyUpload(
  file: File,
  purpose: UploadPurpose,
  resourceId: string,
): Promise<() => Promise<unknown>> {
  switch (purpose) {
    case "content-media": {
      const { uploadContentFile } = await import("../lib/content.js");
      return () => uploadContentFile(resourceId, "media", file);
    }
    case "playout-media":
      throw new Error("Playout media uploads require S3 storage");
    case "content-thumbnail": {
      const { uploadContentFile } = await import("../lib/content.js");
      return () => uploadContentFile(resourceId, "thumbnail", file);
    }
    case "content-captions": {
      const { uploadContentFile } = await import("../lib/content.js");
      return () => uploadContentFile(resourceId, "captions", file);
    }
    case "creator-avatar": {
      const { uploadContentLibraryImage } = await import("../lib/content-library.js");
      return () => uploadContentLibraryImage(resourceId, file, "avatar");
    }
    case "creator-banner": {
      const { uploadContentLibraryImage } = await import("../lib/content-library.js");
      return () => uploadContentLibraryImage(resourceId, file, "banner");
    }
    default: {
      const unhandledPurpose: never = purpose;
      throw new Error(`Unsupported legacy upload purpose: ${unhandledPurpose}`);
    }
  }
}

// ── Context ──

const UploadContext = createContext<UploadContextValue | null>(null);

// ── Provider ──

/**
 * Manage file uploads via two lazily built Uppy instances: tus resumable uploads for large media
 * files and S3 multipart for thumbnails/captions/avatars/banners.
 *
 * Routing: `content-media` and `playout-media` go through `@uppy/tus` →
 * tusd (proxied via Caddy at `/uploads/`). All other purposes go through `@uppy/aws-s3`
 * with presign/multipart. Legacy fallback (STORAGE_TYPE=local) used when S3 is unconfigured.
 *
 * Tracks per-file progress, completion, and errors. Consume with `useUpload`.
 */
export function UploadProvider({
  children,
}: Readonly<{ children: ReactNode }>): React.ReactElement {
  const [state, dispatch] = useReducer(uploadReducer, INITIAL_UPLOAD_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Null until the first upload: Uppy is imported and instantiated inside `startUpload`, never
  // at render, so SSR and idle browsing create no instance at all.
  const tusUppyRef = useRef<Uppy | null>(null);
  const s3UppyRef = useRef<Uppy | null>(null);
  const s3AvailableRef = useRef<boolean | null>(null); // null = unknown
  const callbacksRef = useRef<UploadCallbacks>(new Map());
  // An upload that awaits a probe, a chunk download or a legacy module checks both before it
  // touches an instance or the reducer, so an unmounted provider or a cancelled upload never
  // resumes into either.
  const mountedRef = useRef(true);
  const cancelGenerationRef = useRef(0);

  // beforeunload guard
  useEffect(() => {
    if (!state.isUploading) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.isUploading]);

  // Cleanup on unmount. The flag is re-armed on (re)mount so StrictMode's effect replay keeps a
  // mounted provider readable as mounted.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      tusUppyRef.current?.destroy();
      tusUppyRef.current = null;
      s3UppyRef.current?.destroy();
      s3UppyRef.current = null;
    };
  }, []);

  // Memoized actions
  const actions = useMemo<UploadActions>(() => ({
    startUpload: (options: StartUploadOptions) => {
      const { file, purpose, resourceId, onComplete, onError } = options;
      // Read before the first await: every later step bails out if the provider unmounted or the
      // user cancelled (which bumps the generation) while this upload was pending.
      const generation = cancelGenerationRef.current;
      const isStale = (): boolean =>
        !mountedRef.current || cancelGenerationRef.current !== generation;

      const doUpload = async () => {
        // Probe S3 availability on first call, then cache the result
        const s3 = await probeS3Availability(s3AvailableRef, {
          purpose,
          resourceId,
          filename: file.name,
          contentType: resolveUploadContentType(file, purpose),
          size: file.size,
        });
        if (isStale()) return;

        if (s3) {
          // Route to the correct Uppy instance based on purpose
          const modules = await loadUppyModules();
          if (isStale()) return;
          const { tus, s3: s3Uppy } = ensureUppyInstances(modules, {
            dispatch,
            stateRef,
            callbacksRef,
            tusUppyRef,
            s3UppyRef,
          });
          const uppy = TUS_UPLOAD_PURPOSES.has(purpose) ? tus : s3Uppy;
          const fileId = uppy.addFile({
            name: file.name,
            type: resolveUploadContentType(file, purpose),
            data: file,
            meta: { purpose, resourceId },
          });
          callbacksRef.current.set(fileId, { onComplete, onError });
          dispatch({ type: "ADD_UPLOAD", id: fileId, filename: file.name, resourceId, purpose });
        } else {
          // Legacy fallback path (STORAGE_TYPE=local)
          const legacyId = `legacy-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          callbacksRef.current.set(legacyId, { onComplete, onError });
          dispatch({ type: "ADD_UPLOAD", id: legacyId, filename: file.name, resourceId, purpose });

          try {
            const upload = await resolveLegacyUpload(file, purpose, resourceId);
            if (isStale()) return;
            await upload();
            if (isStale()) return;
            dispatch({ type: "SET_STATUS", id: legacyId, status: "complete" });
            callbacksRef.current.get(legacyId)?.onComplete?.("");
          } catch (err) {
            if (isStale()) return;
            const error = err instanceof Error ? err : new Error("Upload failed");
            dispatch({ type: "SET_STATUS", id: legacyId, status: "error", error: error.message });
            callbacksRef.current.get(legacyId)?.onError?.(error);
          } finally {
            callbacksRef.current.delete(legacyId);
          }
        }
      };

      void (async () => {
        try {
          await doUpload();
        } catch (err: unknown) {
          if (isStale()) return;
          const error = err instanceof Error ? err : new Error("Upload failed");
          onError?.(error);
        }
      })();
    },

    cancelUpload: (fileId: string) => {
      if (fileId.startsWith("legacy-")) {
        // Can't cancel legacy uploads — just remove from state
        dispatch({ type: "REMOVE_UPLOAD", id: fileId });
      } else {
        // Try both instances; whichever owns the file handles cleanup
        if (tusUppyRef.current?.getFile(fileId)) {
          tusUppyRef.current.removeFile(fileId);
        } else {
          s3UppyRef.current?.removeFile(fileId);
        }
        dispatch({ type: "REMOVE_UPLOAD", id: fileId });
      }
      callbacksRef.current.delete(fileId);
    },

    cancelAll: () => {
      // Pending uploads resume into a bumped generation and stop before touching an instance.
      cancelGenerationRef.current += 1;
      tusUppyRef.current?.cancelAll();
      s3UppyRef.current?.cancelAll();
      const current = stateRef.current.activeUploads;
      for (const upload of current) {
        callbacksRef.current.delete(upload.id);
        dispatch({ type: "REMOVE_UPLOAD", id: upload.id });
      }
    },

    dismissCompleted: () => {
      dispatch({ type: "CLEAR_COMPLETED" });
    },

    toggleExpanded: () => {
      dispatch({ type: "TOGGLE_EXPANDED" });
    },
  }), []);
  // Note: actions are stable (no deps) because they use refs and dispatch

  const value = useMemo<UploadContextValue>(
    () => ({ state, actions }),
    [state, actions],
  );

  return (
    <UploadContext value={value}>
      {children}
    </UploadContext>
  );
}

// ── Consumer Hook ──

export function useUpload(): UploadContextValue {
  const context = useContext(UploadContext);
  if (!context) {
    throw new Error("useUpload must be used within an UploadProvider");
  }
  return context;
}
