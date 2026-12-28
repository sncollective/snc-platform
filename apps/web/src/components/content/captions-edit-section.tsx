import type React from "react";

import { useFileInput } from "../../hooks/use-file-input.js";
import { CAPTION_LANGUAGE_OPTIONS, formatCaptionLabel } from "../../lib/captions.js";

import styles from "./captions-edit-section.module.css";

// ── Public Types ──

export interface CaptionsEditSectionProps {
  readonly captionsUrl: string | null;
  readonly captionsLanguage: string;
  readonly onLanguageChange: (value: string) => void;
  readonly onUpload: (file: File) => void;
  readonly onRemove?: () => void;
}

// ── Public API ──

/** Creator controls for choosing, replacing, and removing a video's WebVTT track. */
export function CaptionsEditSection({
  captionsUrl,
  captionsLanguage,
  onLanguageChange,
  onUpload,
  onRemove,
}: CaptionsEditSectionProps): React.ReactElement {
  const { inputRef, triggerSelect, handleChange } = useFileInput(onUpload);
  const hasLanguageOption = CAPTION_LANGUAGE_OPTIONS.some(
    (option) => option.value === captionsLanguage,
  );

  return (
    <section className={styles.section} aria-labelledby="captions-edit-heading">
      <div className={styles.headingRow}>
        <h2 id="captions-edit-heading" className={styles.heading}>Captions</h2>
        <p className={styles.status}>
          {captionsUrl ? "WebVTT captions attached." : "No captions uploaded."}
        </p>
      </div>
      <div className={styles.controls}>
        <label className={styles.languageLabel} htmlFor="captions-language">
          Caption language
          <select
            id="captions-language"
            className={styles.languageSelect}
            value={captionsLanguage}
            onChange={(event) => onLanguageChange(event.target.value)}
          >
            {!hasLanguageOption && (
              <option value={captionsLanguage}>
                {formatCaptionLabel(captionsLanguage)} ({captionsLanguage})
              </option>
            )}
            {CAPTION_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.replaceButton} onClick={triggerSelect}>
            {captionsUrl ? "Replace Captions" : "Upload Captions (.vtt)"}
          </button>
          <input
            ref={inputRef}
            type="file"
            className={styles.hiddenInput}
            accept=".vtt,text/vtt"
            aria-label="Upload captions file"
            onChange={handleChange}
          />
          {captionsUrl && onRemove && (
            <button type="button" className={styles.removeButton} onClick={onRemove}>
              Remove Captions
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
