export const SHOWCASE_PIPELINE_STATUSES = [
  { key: "not_contacted", label: "Not Contacted", dateLabel: "Added / Status Date" },
  { key: "draft_ready", label: "Draft Ready", dateLabel: "Draft Ready Date" },
  { key: "sent", label: "Sent (Instagram)", dateLabel: "Sent Date" },
  { key: "seen", label: "Seen", dateLabel: "Seen Status Date" },
  { key: "replied", label: "Replied", dateLabel: "Reply Status Date" },
  { key: "interested", label: "Interested", dateLabel: "Interested Date" },
  { key: "not_interested", label: "Not Interested", dateLabel: "Not Interested Date" },
  { key: "follow_up_needed", label: "Follow-Up Needed", dateLabel: "Follow-Up Status Date" },
  { key: "collaborating", label: "Collaborating", dateLabel: "Collaboration Date" },
] as const;

export type ShowcasePipelineStatusKey =
  (typeof SHOWCASE_PIPELINE_STATUSES)[number]["key"];

export type ShowcaseDateSource = "sent_at" | "audit_log" | "status_updated_at";

export interface ShowcaseOutreachItem {
  id: string;
  brand_name: string;
  influencer_name: string;
  handle: string;
  profile_url: string;
  status: string;
  status_date: string | null;
  date_source: ShowcaseDateSource;
}

const VALID_STATUS_SET = new Set<string>(
  SHOWCASE_PIPELINE_STATUSES.map((s) => s.key)
);

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Formats an ISO timestamp or YYYY-MM-DD date string strictly as `DD MMM YYYY`
 * (e.g. `11 Dec 2026`) in UTC, returning null if missing or invalid.
 */
export function formatShowcaseShortDate(
  isoOrDate: string | null | undefined
): string | null {
  if (!isoOrDate || typeof isoOrDate !== "string") return null;
  const trimmed = isoOrDate.trim();
  if (!trimmed) return null;

  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00Z`)
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) return null;

  const day = String(parsed.getUTCDate()).padStart(2, "0");
  const month = MONTHS_SHORT[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function normalizeShowcaseOutreachItems(
  rawItems: unknown
): ShowcaseOutreachItem[] {
  if (!Array.isArray(rawItems)) return [];

  const result: ShowcaseOutreachItem[] = [];
  const seenIds = new Set<string>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;

    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const brandName =
      typeof rec.brand_name === "string" ? rec.brand_name.trim() : "";
    const influencerName =
      typeof rec.influencer_name === "string" ? rec.influencer_name.trim() : "";
    const handle = typeof rec.handle === "string" ? rec.handle.trim() : "";
    const profileUrl =
      typeof rec.profile_url === "string" ? rec.profile_url.trim() : "";
    const status = typeof rec.status === "string" ? rec.status.trim() : "";

    if (!brandName || !influencerName || !handle || !VALID_STATUS_SET.has(status)) {
      continue;
    }

    const dedupeKey = id || `${brandName.toLowerCase()}::${handle.toLowerCase()}`;
    if (seenIds.has(dedupeKey)) continue;
    seenIds.add(dedupeKey);

    const rawSource = rec.date_source;
    const dateSource: ShowcaseDateSource =
      rawSource === "sent_at" ||
      rawSource === "audit_log" ||
      rawSource === "status_updated_at"
        ? rawSource
        : "status_updated_at";

    result.push({
      id: dedupeKey,
      brand_name: brandName,
      influencer_name: influencerName,
      handle,
      profile_url: profileUrl,
      status,
      status_date:
        typeof rec.status_date === "string" && rec.status_date.trim()
          ? rec.status_date.trim()
          : null,
      date_source: dateSource,
    });
  }

  return result;
}

export function computeBrandPipelineCounts(
  items: ShowcaseOutreachItem[],
  fallbackSummary: Record<string, number>,
  selectedBrand: string
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of SHOWCASE_PIPELINE_STATUSES) {
    counts[s.key] = 0;
  }

  const isAll = !selectedBrand || selectedBrand === "all";

  if (items.length === 0) {
    if (isAll) {
      for (const s of SHOWCASE_PIPELINE_STATUSES) {
        counts[s.key] = Math.max(0, Math.trunc(Number(fallbackSummary[s.key]) || 0));
      }
    }
    return counts;
  }

  const targetLower = selectedBrand.trim().toLowerCase();
  for (const item of items) {
    if (!isAll && item.brand_name.trim().toLowerCase() !== targetLower) {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(counts, item.status)) {
      counts[item.status] += 1;
    }
  }

  return counts;
}

export function filterShowcaseOutreachItems(
  items: ShowcaseOutreachItem[],
  selectedBrand: string,
  statusKey: string
): ShowcaseOutreachItem[] {
  const isAll = !selectedBrand || selectedBrand === "all";
  const targetBrandLower = selectedBrand.trim().toLowerCase();

  return items
    .filter((item) => {
      if (item.status !== statusKey) return false;
      if (!isAll && item.brand_name.trim().toLowerCase() !== targetBrandLower) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const timeA = a.status_date ? Date.parse(a.status_date) : 0;
      const timeB = b.status_date ? Date.parse(b.status_date) : 0;
      if (timeB !== timeA) return timeB - timeA;
      return a.influencer_name.localeCompare(b.influencer_name);
    });
}
