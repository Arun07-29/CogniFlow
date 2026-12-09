import type {
  CanonicalOutreachStatus,
  MessageState,
  OutreachMessageType,
  OutreachPipelineRecord,
  OutreachScopeMode,
  OutreachSortOption,
} from "../types";

export const CANONICAL_OUTREACH_STATUSES: readonly CanonicalOutreachStatus[] = [
  "not_contacted",
  "draft_ready",
  "sent",
  "seen",
  "replied",
  "interested",
  "not_interested",
  "follow_up_needed",
  "collaborating",
] as const;

export const OUTREACH_STATUS_LABELS: Record<CanonicalOutreachStatus, string> = {
  not_contacted: "Not Contacted",
  draft_ready: "Draft Ready",
  sent: "Sent",
  seen: "Seen",
  replied: "Replied",
  interested: "Interested",
  not_interested: "Not Interested",
  follow_up_needed: "Follow-up Needed",
  collaborating: "Collaborating",
};

export const OUTREACH_MESSAGE_TYPES: readonly OutreachMessageType[] = [
  "initial_outreach",
  "follow_up",
] as const;

export const MESSAGE_STATES: readonly MessageState[] = [
  "draft",
  "approved",
  "sent",
] as const;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MESSAGE_BODY_LENGTH = 5000;
const MAX_NOTES_LENGTH = 4000;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function isCanonicalOutreachStatus(
  value: unknown
): value is CanonicalOutreachStatus {
  return (
    typeof value === "string" &&
    (CANONICAL_OUTREACH_STATUSES as readonly string[]).includes(value)
  );
}

export function isOutreachMessageType(
  value: unknown
): value is OutreachMessageType {
  return (
    typeof value === "string" &&
    (OUTREACH_MESSAGE_TYPES as readonly string[]).includes(value)
  );
}

export function validateFollowUpDate(
  raw: string | null | undefined
): ValidationResult<string | null> {
  if (raw === undefined || raw === null) {
    return { ok: true, data: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (!DATE_ONLY_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: "Next follow-up date must be in YYYY-MM-DD format.",
    };
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return {
      ok: false,
      error: "Next follow-up date is not a valid calendar date.",
    };
  }
  return { ok: true, data: trimmed };
}

export function validateOutreachNotes(
  raw: string | null | undefined
): ValidationResult<string | null> {
  if (raw === undefined || raw === null) {
    return { ok: true, data: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (trimmed.length > MAX_NOTES_LENGTH) {
    return {
      ok: false,
      error: `Outreach notes must be ${MAX_NOTES_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, data: trimmed };
}

export function validateMessageBody(
  raw: string | null | undefined,
  fieldLabel = "Message body"
): ValidationResult<string> {
  if (typeof raw !== "string" || !raw.trim()) {
    return {
      ok: false,
      error: `${fieldLabel} cannot be empty.`,
    };
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_MESSAGE_BODY_LENGTH) {
    return {
      ok: false,
      error: `${fieldLabel} must be ${MAX_MESSAGE_BODY_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, data: trimmed };
}

/**
 * Validates allowed state transitions for outreach_messages matching
 * public.validate_outreach_message_lifecycle().
 */
export function validateMessageLifecycleAction(
  currentState: MessageState,
  action: "edit_draft" | "approve" | "mark_sent" | "delete_draft"
): ValidationResult<true> {
  if (currentState === "sent") {
    return {
      ok: false,
      error:
        "Sent outreach messages are immutable historical records and cannot be modified or deleted.",
    };
  }

  switch (action) {
    case "edit_draft":
      if (currentState !== "draft") {
        return {
          ok: false,
          error:
            "Approved message content is locked and cannot be edited. Create a new follow-up draft instead.",
        };
      }
      return { ok: true, data: true };
    case "approve":
      if (currentState !== "draft") {
        return {
          ok: false,
          error: "Only draft messages can transition to approved status.",
        };
      }
      return { ok: true, data: true };
    case "mark_sent":
      if (currentState !== "approved") {
        return {
          ok: false,
          error:
            "Draft messages must be approved before they can be recorded as manually sent.",
        };
      }
      return { ok: true, data: true };
    case "delete_draft":
      if (currentState !== "draft") {
        return {
          ok: false,
          error: "Only unapproved draft messages can be deleted.",
        };
      }
      return { ok: true, data: true };
  }
}

export type OutreachFollowUpFilter = "all" | "scheduled" | "overdue";

export interface OutreachFilterCriteria {
  scopeMode: OutreachScopeMode;
  brandId: string | null;
  includeArchivedBrands?: boolean;
  statusFilter?: CanonicalOutreachStatus | "all";
  campaignFilter?: string; // "all" | "none" | campaignId
  followUpFilter?: OutreachFollowUpFilter;
  todayIsoDate?: string;
  searchQuery?: string;
  sortBy?: OutreachSortOption;
}

export function computeOutreachStageCounts(
  records: readonly OutreachPipelineRecord[]
): Record<CanonicalOutreachStatus, number> {
  const counts: Record<CanonicalOutreachStatus, number> = {
    not_contacted: 0,
    draft_ready: 0,
    sent: 0,
    seen: 0,
    replied: 0,
    interested: 0,
    not_interested: 0,
    follow_up_needed: 0,
    collaborating: 0,
  };

  for (const record of records) {
    counts[record.status] = (counts[record.status] ?? 0) + 1;
  }
  return counts;
}

export function filterAndSortOutreachRecords(
  records: readonly OutreachPipelineRecord[],
  criteria: OutreachFilterCriteria
): OutreachPipelineRecord[] {
  const query = (criteria.searchQuery ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
  const statusFilter = criteria.statusFilter ?? "all";
  const campaignFilter = criteria.campaignFilter ?? "all";
  const followUpFilter = criteria.followUpFilter ?? "all";
  const includeArchived = Boolean(criteria.includeArchivedBrands);
  const todayIso =
    criteria.todayIsoDate ?? new Date().toISOString().slice(0, 10);

  const filtered = records.filter((rec) => {
    if (!includeArchived && rec.brandInfluencerStatus === "archived") {
      return false;
    }

    if (criteria.scopeMode === "brand") {
      if (!criteria.brandId || rec.brandId !== criteria.brandId) {
        return false;
      }
    }

    if (statusFilter !== "all" && rec.status !== statusFilter) {
      return false;
    }

    if (campaignFilter === "none") {
      if (rec.campaignId !== null) return false;
    } else if (campaignFilter !== "all") {
      if (rec.campaignId !== campaignFilter) return false;
    }

    if (followUpFilter === "scheduled" && !rec.nextFollowUpDate) {
      return false;
    }
    if (followUpFilter === "overdue") {
      if (!rec.nextFollowUpDate || rec.nextFollowUpDate > todayIso) {
        return false;
      }
    }

    if (query) {
      const matches =
        rec.influencerName.toLowerCase().includes(query) ||
        rec.influencerNormalizedHandle.includes(query) ||
        rec.influencerHandle.toLowerCase().includes(query) ||
        rec.brandName.toLowerCase().includes(query) ||
        (rec.campaignName?.toLowerCase().includes(query) ?? false) ||
        (rec.notes?.toLowerCase().includes(query) ?? false);
      if (!matches) return false;
    }

    return true;
  });

  const sortBy = criteria.sortBy ?? "status_updated_desc";
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case "name_asc":
        return a.influencerName.localeCompare(b.influencerName);
      case "follow_up_asc": {
        if (a.nextFollowUpDate && b.nextFollowUpDate) {
          const cmp = a.nextFollowUpDate.localeCompare(b.nextFollowUpDate);
          if (cmp !== 0) return cmp;
        } else if (a.nextFollowUpDate) {
          return -1;
        } else if (b.nextFollowUpDate) {
          return 1;
        }
        return b.statusUpdatedAt.localeCompare(a.statusUpdatedAt);
      }
      case "created_desc":
        return b.createdAt.localeCompare(a.createdAt);
      case "status_updated_desc":
      default: {
        const cmp = b.statusUpdatedAt.localeCompare(a.statusUpdatedAt);
        if (cmp !== 0) return cmp;
        return a.influencerName.localeCompare(b.influencerName);
      }
    }
  });

  return sorted;
}

export type OutreachDeleteScope = "selected" | "brand" | "all";

export interface DeleteOutreachRecordsInput {
  scope: OutreachDeleteScope;
  brandId?: string | null;
  recordIds?: string[] | null;
}

export interface ValidatedDeleteOutreachInput {
  scope: OutreachDeleteScope;
  brandId: string | null;
  recordIds: string[];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates input parameters for deleting single, brand-scoped, or all
 * organization outreach records.
 */
export function validateDeleteOutreachInput(
  input: DeleteOutreachRecordsInput
): ValidationResult<ValidatedDeleteOutreachInput> {
  if (
    input.scope !== "selected" &&
    input.scope !== "brand" &&
    input.scope !== "all"
  ) {
    return {
      ok: false,
      error: "Deletion scope must be selected, brand, or all.",
    };
  }

  if (input.scope === "brand") {
    const brandId = input.brandId?.trim() ?? "";
    if (!UUID_REGEX.test(brandId)) {
      return {
        ok: false,
        error: "A valid brand workspace is required to clear brand outreach records.",
      };
    }
    return {
      ok: true,
      data: { scope: "brand", brandId, recordIds: [] },
    };
  }

  if (input.scope === "selected") {
    const rawIds = Array.isArray(input.recordIds) ? input.recordIds : [];
    const deduped = Array.from(
      new Set(rawIds.map((id) => id.trim()).filter(Boolean))
    );
    if (deduped.length === 0) {
      return {
        ok: false,
        error: "Select at least one outreach record to delete.",
      };
    }
    if (deduped.some((id) => !UUID_REGEX.test(id))) {
      return {
        ok: false,
        error: "One or more selected outreach record IDs are invalid.",
      };
    }
    return {
      ok: true,
      data: { scope: "selected", brandId: null, recordIds: deduped },
    };
  }

  return {
    ok: true,
    data: { scope: "all", brandId: null, recordIds: [] },
  };
}
