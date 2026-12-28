import { useState, useCallback, useMemo, useEffect } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";

import type { FeedItem, Visibility } from "@snc/shared";

import { deleteContent, updateContent, publishContent, unpublishContent } from "../lib/content.js";
import { useUpload } from "../contexts/upload-context.js";

// ── Public Types ──

export interface ContentEditCallbacks {
  readonly onTitleChange: (value: string) => void;
  readonly onDescriptionChange: (value: string) => void;
  readonly onVisibilityChange: (value: Visibility) => void;
  readonly onBodyChange?: (value: string) => void;
  readonly onMediaUpload: (file: File) => void;
  readonly onThumbnailUpload: (file: File) => void;
  readonly onThumbnailRemove: () => Promise<void>;
  readonly onMediaRemove: () => Promise<void>;
  readonly onCaptionsUpload?: (file: File) => void;
  readonly onCaptionsLanguageChange?: (value: string) => void;
  readonly onCaptionsRemove?: () => Promise<void>;
}

export interface ContentManagement {
  // Edit mode
  readonly isEditing: boolean;
  readonly editingItem: FeedItem;
  readonly editCallbacks: ContentEditCallbacks | undefined;
  readonly startEditing: () => void;
  readonly cancelEditing: () => void;

  // Async operations
  readonly isSaving: boolean;
  readonly isPublishing: boolean;
  readonly isDeleting: boolean;
  readonly error: string | null;

  // Actions
  readonly save: () => Promise<void>;
  readonly publish: () => Promise<void>;
  readonly unpublish: () => Promise<void>;
  readonly remove: () => Promise<void>;
}

// ── Public API ──

/** Manage inline editing, publishing, unpublishing, and deletion of a single content item. */
export function useContentManagement(item: FeedItem, initialEdit?: boolean): ContentManagement {
  const navigate = useNavigate();
  const router = useRouter();
  const { actions: uploadActions } = useUpload();

  const [isEditing, setIsEditing] = useState(initialEdit ?? false);
  const [editTitle, setEditTitle] = useState(item.title);
  const [editDescription, setEditDescription] = useState(item.description ?? "");
  const [editVisibility, setEditVisibility] = useState<Visibility>(item.visibility);
  const [editBody, setEditBody] = useState(item.body ?? "");
  const [editCaptionsLanguage, setEditCaptionsLanguage] = useState(item.captionsLanguage ?? "en");
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEditTitle(item.title);
    setEditDescription(item.description ?? "");
    setEditVisibility(item.visibility);
    setEditBody(item.body ?? "");
    setEditCaptionsLanguage(item.captionsLanguage ?? "en");
  }, [item.id, item.title, item.description, item.visibility, item.body, item.captionsLanguage]);

  const editingItem: FeedItem = isEditing
    ? {
        ...item,
        title: editTitle,
        description: editDescription,
        visibility: editVisibility,
        body: editBody,
        ...(item.type === "video" ? { captionsLanguage: editCaptionsLanguage } : {}),
      }
    : item;

  const editCallbacks = useMemo<ContentEditCallbacks | undefined>(
    () =>
      isEditing
        ? {
            onTitleChange: setEditTitle,
            onDescriptionChange: setEditDescription,
            onVisibilityChange: setEditVisibility,
            ...(item.type === "written" ? { onBodyChange: setEditBody } : {}),
            onMediaUpload: (file: File) => {
              uploadActions.startUpload({
                file,
                purpose: "content-media",
                resourceId: item.id,
                onComplete: () => void router.invalidate(),
                onError: (err) => setError(err.message),
              });
            },
            onThumbnailUpload: (file: File) => {
              uploadActions.startUpload({
                file,
                purpose: "content-thumbnail",
                resourceId: item.id,
                onComplete: () => void router.invalidate(),
                onError: (err) => setError(err.message),
              });
            },
            ...(item.type === "video" ? {
              onCaptionsLanguageChange: setEditCaptionsLanguage,
              onCaptionsUpload: (file: File) => {
                void (async () => {
                  try {
                    setError(null);
                    if (item.captionsLanguage !== editCaptionsLanguage) {
                      await updateContent(item.id, { captionsLanguage: editCaptionsLanguage });
                    }
                    uploadActions.startUpload({
                      file,
                      purpose: "content-captions",
                      resourceId: item.id,
                      onComplete: () => void router.invalidate(),
                      onError: (err) => setError(err.message),
                    });
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Failed to update caption language");
                  }
                })();
              },
              onCaptionsRemove: async () => {
                if (!window.confirm("Remove captions? This cannot be undone.")) return;
                try {
                  await updateContent(item.id, { clearCaptions: true });
                  setEditCaptionsLanguage("en");
                  void router.invalidate();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to remove captions");
                }
              },
            } : {}),
            onThumbnailRemove: async () => {
              try {
                await updateContent(item.id, { clearThumbnail: true });
                void router.invalidate();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to remove thumbnail");
              }
            },
            onMediaRemove: async () => {
              if (!window.confirm("Remove media file? This cannot be undone.")) return;
              try {
                await updateContent(item.id, { clearMedia: true });
                void router.invalidate();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to remove media");
              }
            },
          }
        : undefined,
    [isEditing, item.id, item.type, item.captionsLanguage, editCaptionsLanguage, uploadActions, router, setError],
  );

  const startEditing = useCallback(() => {
    setIsEditing(true);
  }, []);

  const cancelEditing = useCallback(() => {
    setIsEditing(false);
    setEditTitle(item.title);
    setEditDescription(item.description ?? "");
    setEditVisibility(item.visibility);
    setEditBody(item.body ?? "");
    setEditCaptionsLanguage(item.captionsLanguage ?? "en");
    setError(null);
  }, [item.title, item.description, item.visibility, item.body, item.captionsLanguage]);

  const save = useCallback(async () => {
    setError(null);
    setIsSaving(true);
    try {
      const updated = await updateContent(item.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        visibility: editVisibility,
        body: item.type === "written" ? editBody : undefined,
        ...(item.type === "video" ? { captionsLanguage: editCaptionsLanguage } : {}),
      });
      setEditTitle(updated.title);
      setEditDescription(updated.description ?? "");
      setEditVisibility(updated.visibility);
      setEditBody(updated.body ?? "");
      setEditCaptionsLanguage(updated.captionsLanguage ?? "en");
      if (!initialEdit) {
        setIsEditing(false);
      }
      if (updated.slug && updated.slug !== item.slug) {
        await navigate({
          to: "/creators/$creatorId/manage/content/$contentId",
          params: {
            creatorId: item.creatorHandle ?? item.creatorId,
            contentId: updated.slug,
          },
          replace: true,
        });
      } else {
        await router.invalidate();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setIsSaving(false);
    }
  }, [
    item.id,
    item.type,
    item.slug,
    item.creatorHandle,
    item.creatorId,
    initialEdit,
    editTitle,
    editDescription,
    editVisibility,
    editBody,
    editCaptionsLanguage,
    navigate,
    router,
  ]);

  const publish = useCallback(async () => {
    setIsPublishing(true);
    try {
      await publishContent(item.id);
      void router.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setIsPublishing(false);
    }
  }, [item.id]);

  const unpublish = useCallback(async () => {
    setIsPublishing(true);
    try {
      await unpublishContent(item.id);
      void router.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unpublish failed");
    } finally {
      setIsPublishing(false);
    }
  }, [item.id]);

  const remove = useCallback(async () => {
    if (!window.confirm("Are you sure you want to permanently delete this content?")) return;
    setError(null);
    setIsDeleting(true);
    try {
      await deleteContent(item.id);
      void navigate({
        to: "/creators/$creatorId/manage/content",
        params: { creatorId: item.creatorHandle ?? item.creatorId },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setIsDeleting(false);
    }
  }, [item.id, item.creatorHandle, item.creatorId, navigate]);

  return {
    isEditing,
    editingItem,
    editCallbacks,
    startEditing,
    cancelEditing,
    isSaving,
    isPublishing,
    isDeleting,
    error,
    save,
    publish,
    unpublish,
    remove,
  };
}
