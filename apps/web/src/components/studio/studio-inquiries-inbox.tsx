import { useState } from "react";
import type React from "react";
import { clsx } from "clsx/lite";

import {
  parseMusicLinks,
  STUDIO_BUDGET_RANGE_LABELS,
  STUDIO_INQUIRY_SERVICE_LABELS,
  STUDIO_INQUIRY_STATUS_LABELS,
  STUDIO_INQUIRY_STATUSES,
  STUDIO_PROJECT_TYPE_LABELS,
  STUDIO_REFERRAL_SOURCE_LABELS,
} from "@snc/shared";
import type {
  ListStudioInquiriesResponse,
  StudioInquiryRecord,
  StudioInquiryStatus,
} from "@snc/shared";

import { formatDate, formatDateTime } from "../../lib/format.js";
import { apiGet, apiMutate } from "../../lib/fetch-utils.js";
import formStyles from "../../styles/form.module.css";
import styles from "./studio-inquiries-inbox.module.css";

interface StudioInquiriesInboxProps {
  readonly initialItems: readonly StudioInquiryRecord[];
  readonly initialNextCursor: string | null;
  readonly initialSelected: StudioInquiryRecord | null;
  readonly selectedNotFound: boolean;
  readonly statusFilter: StudioInquiryStatus | undefined;
  readonly onSelect: (id: string) => void;
  readonly onFilter: (status?: StudioInquiryStatus) => void;
}

const NOT_PROVIDED = "Not provided";

function mergeInquiryItems(
  initialItems: readonly StudioInquiryRecord[],
  extraItems: readonly StudioInquiryRecord[],
  patchedById: Readonly<Record<string, StudioInquiryRecord>>,
): readonly StudioInquiryRecord[] {
  const seen = new Set<string>();
  const merged: StudioInquiryRecord[] = [];
  for (const item of [...initialItems, ...extraItems]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(patchedById[item.id] ?? item);
  }
  return merged;
}

export function StudioInquiriesInbox({
  initialItems,
  initialNextCursor,
  initialSelected,
  selectedNotFound,
  statusFilter,
  onSelect,
  onFilter,
}: StudioInquiriesInboxProps): React.ReactElement {
  const [extraItems, setExtraItems] = useState<StudioInquiryRecord[]>([]);
  const [extraCursor, setExtraCursor] = useState<string | null | undefined>(undefined);
  const [patchedById, setPatchedById] = useState<Record<string, StudioInquiryRecord>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState("");

  const items = mergeInquiryItems(initialItems, extraItems, patchedById);
  const nextCursor = extraCursor !== undefined ? extraCursor : initialNextCursor;
  const selected = initialSelected ? (patchedById[initialSelected.id] ?? initialSelected) : null;

  const loadMore = async (): Promise<void> => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setListError("");
    try {
      const page = await apiGet<ListStudioInquiriesResponse>("/api/studio/inquiries", {
        limit: 25,
        cursor: nextCursor,
        status: statusFilter,
      });
      setExtraItems((current) => [...current, ...page.items]);
      setExtraCursor(page.nextCursor);
    } catch {
      setListError("Could not load more inquiries. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaved = (updated: StudioInquiryRecord): void => {
    setPatchedById((current) => ({ ...current, [updated.id]: updated }));
  };

  return (
    <div className={styles.inbox}>
      <div className={styles.filters} role="group" aria-label="Filter inquiries by status">
        <button type="button" className={styles.filter} aria-pressed={!statusFilter} onClick={() => onFilter()}>All</button>
        {STUDIO_INQUIRY_STATUSES.map((status) => (
          <button key={status} type="button" className={styles.filter} aria-pressed={statusFilter === status} onClick={() => onFilter(status)}>
            {STUDIO_INQUIRY_STATUS_LABELS[status]}
          </button>
        ))}
      </div>

      {selectedNotFound && <p className={styles.warning} role="alert">Inquiry not found. The list is still available.</p>}
      {listError && <p className={styles.error} role="alert">{listError}</p>}

      <div className={styles.layout}>
        <section className={styles.listPane} aria-label="Studio inquiries">
          {items.length === 0 ? <p className={styles.empty}>No inquiries match this filter.</p> : (
            <ul className={styles.list}>
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={clsx(styles.listItem, selected?.id === item.id && styles.selectedItem)}
                    aria-current={selected?.id === item.id ? "true" : undefined}
                    onClick={() => onSelect(item.id)}
                  >
                    <span className={styles.listItemTop}>
                      <strong>{item.name}</strong>
                      <span className={styles.statusBadge}>{STUDIO_INQUIRY_STATUS_LABELS[item.status]}</span>
                    </span>
                    <span>{item.bandOrProjectName ?? item.email}</span>
                    <span className={styles.date}>{formatDate(item.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {nextCursor && (
            <button type="button" className={styles.loadMore} disabled={loadingMore} onClick={() => { void loadMore(); }}>
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          )}
        </section>

        <section className={styles.detailPane} aria-label="Inquiry details">
          {!selected ? <p className={styles.empty}>Select an inquiry to review it.</p> : (
            <>
              <div className={styles.detailHeading}>
                <div>
                  <h2>{selected.name}</h2>
                  {selected.bandOrProjectName && <p>{selected.bandOrProjectName}</p>}
                </div>
                <span className={styles.statusBadge}>{STUDIO_INQUIRY_STATUS_LABELS[selected.status]}</span>
              </div>
              <p className={selected.notifiedAt === null ? styles.warning : styles.notice}>
                {selected.notifiedAt === null
                  ? "Studio notification email has not been marked as sent."
                  : `Studio notified ${formatDateTime(selected.notifiedAt)}.`}
              </p>

              <dl className={styles.details}>
                <Detail label="Email" value={selected.email} />
                <Detail label="Phone" value={selected.phone ?? NOT_PROVIDED} />
                <Detail label="Preferred contact" value={selected.preferredContactMethod} />
                <div className={styles.detailRow}>
                  <dt>Music / project links</dt>
                  <dd className={styles.musicLinks}>
                    {selected.musicLinks === null ? NOT_PROVIDED : parseMusicLinks(selected.musicLinks).map((segment, index) =>
                      segment.type === "url" ? (
                        <a key={`${index}-${segment.value}`} href={segment.href} target="_blank" rel="noopener noreferrer">{segment.value}</a>
                      ) : <span key={`${index}-${segment.value}`}>{segment.value}</span>
                    )}
                  </dd>
                </div>
                <Detail label="Musical background" value={selected.background ?? NOT_PROVIDED} />
                <Detail label="Services" value={selected.services.map((service) => STUDIO_INQUIRY_SERVICE_LABELS[service]).join(", ")} />
                <Detail label="Project type" value={selected.projectType ? STUDIO_PROJECT_TYPE_LABELS[selected.projectType] : NOT_PROVIDED} />
                <Detail label="Project details" value={selected.projectDetails ?? NOT_PROVIDED} />
                <Detail label="Timeline & availability" value={selected.availability ?? NOT_PROVIDED} />
                <Detail label="Budget / access needs" value={selected.budgetRange ? STUDIO_BUDGET_RANGE_LABELS[selected.budgetRange] : NOT_PROVIDED} />
                <Detail label="Free demo" value={selected.demoInterest ?? NOT_PROVIDED} />
                <Detail label="Referral source" value={selected.referralSource ? STUDIO_REFERRAL_SOURCE_LABELS[selected.referralSource] : NOT_PROVIDED} />
                <Detail
                  label="Newsletter opt-in"
                  value={selected.newsletterOptIn
                    ? `Yes — ${selected.newsletterConsentTextVersion ?? "version unavailable"}`
                    : "No"}
                />
                <Detail label="Submitted" value={formatDateTime(selected.createdAt)} />
              </dl>

              <InquiryTriageForm key={selected.id} inquiry={selected} onSaved={handleSaved} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

interface InquiryTriageFormProps {
  readonly inquiry: StudioInquiryRecord;
  readonly onSaved: (updated: StudioInquiryRecord) => void;
}

function InquiryTriageForm({ inquiry, onSaved }: InquiryTriageFormProps): React.ReactElement {
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  const saveTriage = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const result = await apiMutate<{ inquiry: StudioInquiryRecord }>(`/api/studio/inquiries/${inquiry.id}`, {
        method: "PATCH",
        body: {
          status: String(formData.get("status")),
          internalNotes: String(formData.get("internalNotes") ?? ""),
        },
      });
      onSaved(result.inquiry);
      setSaveMessage("Triage saved.");
    } catch {
      setSaveError("Could not save triage. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={styles.triageForm} onSubmit={(event) => { void saveTriage(event); }}>
      <h3>Triage</h3>
      <div className={formStyles.fieldGroup}>
        <label htmlFor="inquiry-triage-status" className={formStyles.label}>Status</label>
        <select id="inquiry-triage-status" name="status" defaultValue={inquiry.status} className={formStyles.select}>
          {STUDIO_INQUIRY_STATUSES.map((status) => <option key={status} value={status}>{STUDIO_INQUIRY_STATUS_LABELS[status]}</option>)}
        </select>
      </div>
      <div className={formStyles.fieldGroup}>
        <label htmlFor="inquiry-internal-notes" className={formStyles.label}>Internal follow-up notes</label>
        <textarea id="inquiry-internal-notes" name="internalNotes" defaultValue={inquiry.internalNotes} maxLength={5000} className={formStyles.textarea} />
      </div>
      {saveMessage && <p className={styles.success} role="status">{saveMessage}</p>}
      {saveError && <p className={styles.error} role="alert">{saveError}</p>}
      <button type="submit" className={formStyles.submitButton} disabled={saving}>{saving ? "Saving…" : "Save triage"}</button>
    </form>
  );
}

function Detail({ label, value }: { readonly label: string; readonly value: string }): React.ReactElement {
  return (
    <div className={styles.detailRow}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
