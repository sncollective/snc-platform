// ── Public Constants ──

export const CAPTION_LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "it", label: "Italian" },
  { value: "nl", label: "Dutch" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "zh", label: "Chinese" },
] as const;

// ── Public Helpers ──

/** Resolve a caption track's BCP-47 tag to a human-readable player label. */
export const formatCaptionLabel = (language?: string | null): string => {
  const tag = language ?? "en";
  const primary = tag.split("-")[0]?.toLowerCase();
  return CAPTION_LANGUAGE_OPTIONS.find((option) => option.value === primary)?.label ?? tag;
};
