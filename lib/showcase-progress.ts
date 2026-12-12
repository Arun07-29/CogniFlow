export interface ShowcaseDailyProgressRow {
  date: string;
  influencers_added: number;
  outreach_completed: number;
}

export interface ShowcaseBrandDailyProgressRow extends ShowcaseDailyProgressRow {
  brand_name: string;
}

export interface ShowcaseDailySummary {
  rows: ShowcaseDailyProgressRow[];
  totalAdded: number;
  totalOutreachCompleted: number;
}

export interface RawInfluencerDateInput {
  id: string;
  createdAt: string;
}

export interface RawOutreachDateInput {
  id: string;
  influencerId: string;
  status: string;
}

export interface RawSentMessageDateInput {
  outreachRecordId: string;
  status: string;
  sentAt: string | null;
}

const CONTACTED_STATUSES = new Set([
  "sent",
  "seen",
  "replied",
  "interested",
  "not_interested",
  "follow_up_needed",
  "collaborating",
]);

function extractUtcDateKey(isoOrDate: string | null | undefined): string | null {
  if (!isoOrDate) return null;
  const trimmed = isoOrDate.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Normalizes and chronologically sorts RPC date_wise_progress rows while
 * guaranteeing non-negative integer counts.
 */
export function normalizeShowcaseDateWiseProgress(
  rawRows: unknown
): ShowcaseDailySummary {
  if (!Array.isArray(rawRows)) {
    return { rows: [], totalAdded: 0, totalOutreachCompleted: 0 };
  }

  const byDate = new Map<string, ShowcaseDailyProgressRow>();

  for (const item of rawRows) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const dateKey = extractUtcDateKey(
      typeof rec.date === "string" ? rec.date : null
    );
    if (!dateKey) continue;

    const added = Math.max(0, Math.trunc(Number(rec.influencers_added) || 0));
    const completed = Math.max(
      0,
      Math.trunc(Number(rec.outreach_completed) || 0)
    );

    const existing = byDate.get(dateKey);
    if (existing) {
      existing.influencers_added += added;
      existing.outreach_completed += completed;
    } else {
      byDate.set(dateKey, {
        date: dateKey,
        influencers_added: added,
        outreach_completed: completed,
      });
    }
  }

  const rows = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  let totalAdded = 0;
  let totalOutreachCompleted = 0;
  for (const r of rows) {
    totalAdded += r.influencers_added;
    totalOutreachCompleted += r.outreach_completed;
  }

  return { rows, totalAdded, totalOutreachCompleted };
}

/**
 * Pure reference aggregation mirroring get_public_showcase_data() date_wise_progress:
 * - Strictly distinguishes influencers uploaded/added from actual completed outreach.
 * - Never counts not_contacted or draft_ready records as outreach completed.
 * - Counts each influencer with completed outreach on their original CRM
 *   creation date, regardless of when the outreach was completed.
 */
export function aggregateShowcaseDailyProgress(input: {
  influencers: RawInfluencerDateInput[];
  outreachRecords: RawOutreachDateInput[];
  outreachMessages: RawSentMessageDateInput[];
}): ShowcaseDailySummary {
  const byDate = new Map<string, ShowcaseDailyProgressRow>();

  const ensureDate = (dateKey: string): ShowcaseDailyProgressRow => {
    const existing = byDate.get(dateKey);
    if (existing) return existing;
    const created: ShowcaseDailyProgressRow = {
      date: dateKey,
      influencers_added: 0,
      outreach_completed: 0,
    };
    byDate.set(dateKey, created);
    return created;
  };

  for (const inf of input.influencers) {
    const key = extractUtcDateKey(inf.createdAt);
    if (!key) continue;
    ensureDate(key).influencers_added += 1;
  }

  const influencersById = new Map(
    input.influencers.map((influencer) => [influencer.id, influencer])
  );
  const recordIdsWithSentMessages = new Set<string>();

  for (const msg of input.outreachMessages) {
    if (msg.status !== "sent") continue;
    if (!msg.sentAt || Number.isNaN(new Date(msg.sentAt).getTime())) continue;
    recordIdsWithSentMessages.add(msg.outreachRecordId);
  }

  const completedInfluencerIds = new Set<string>();
  for (const rec of input.outreachRecords) {
    const influencer = influencersById.get(rec.influencerId);
    if (!influencer || completedInfluencerIds.has(influencer.id)) continue;
    if (
      !CONTACTED_STATUSES.has(rec.status) &&
      !recordIdsWithSentMessages.has(rec.id)
    ) {
      continue;
    }
    const key = extractUtcDateKey(influencer.createdAt);
    if (!key) continue;
    completedInfluencerIds.add(influencer.id);
    ensureDate(key).outreach_completed += 1;
  }

  const rows = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  let totalAdded = 0;
  let totalOutreachCompleted = 0;
  for (const r of rows) {
    totalAdded += r.influencers_added;
    totalOutreachCompleted += r.outreach_completed;
  }

  return { rows, totalAdded, totalOutreachCompleted };
}

export function formatShowcaseDateLabel(dateStr: string): string {
  const key = extractUtcDateKey(dateStr);
  if (!key) return dateStr;
  const parsed = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return key;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Normalizes brand-wise daily progress rows returned by get_public_showcase_data().
 */
export function normalizeShowcaseBrandDailyProgress(
  rawRows: unknown
): ShowcaseBrandDailyProgressRow[] {
  if (!Array.isArray(rawRows)) return [];

  const result: ShowcaseBrandDailyProgressRow[] = [];
  for (const item of rawRows) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const brandName =
      typeof rec.brand_name === "string" ? rec.brand_name.trim() : "";
    const dateKey = extractUtcDateKey(
      typeof rec.date === "string" ? rec.date : null
    );
    if (!brandName || !dateKey) continue;

    result.push({
      brand_name: brandName,
      date: dateKey,
      influencers_added: Math.max(
        0,
        Math.trunc(Number(rec.influencers_added) || 0)
      ),
      outreach_completed: Math.max(
        0,
        Math.trunc(Number(rec.outreach_completed) || 0)
      ),
    });
  }

  return result.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    return dateCmp !== 0 ? dateCmp : a.brand_name.localeCompare(b.brand_name);
  });
}

/**
 * Filters Showcase date-wise progress for "all" brands or a specific brand name
 * without double-counting or using hardcoded mock data.
 */
export function filterShowcaseDailyProgressByBrand(
  overallSummary: ShowcaseDailySummary,
  brandRows: ShowcaseBrandDailyProgressRow[],
  selectedBrand: string
): ShowcaseDailySummary {
  if (!selectedBrand || selectedBrand === "all") {
    return overallSummary;
  }

  const targetLower = selectedBrand.trim().toLowerCase();
  const matching = brandRows.filter(
    (r) => r.brand_name.trim().toLowerCase() === targetLower
  );

  return normalizeShowcaseDateWiseProgress(matching);
}
