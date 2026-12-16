export interface PublicShowcaseCounts {
  total_creators: number;
  total_brands: number;
  total_campaigns: number;
  active_campaigns: number;
  completed_campaigns: number;
  total_outreach_records: number;
  completed_outreach_records: number;
}

const PUBLIC_SHOWCASE_COUNT_KEYS = [
  "total_creators",
  "total_brands",
  "total_campaigns",
  "active_campaigns",
  "completed_campaigns",
  "total_outreach_records",
  "completed_outreach_records",
] as const satisfies readonly (keyof PublicShowcaseCounts)[];

function hasValidCounts(
  record: Record<string, unknown>
): record is Record<keyof PublicShowcaseCounts, number> {
  return PUBLIC_SHOWCASE_COUNT_KEYS.every((key) => {
    const count = record[key];
    return (
      typeof count === "number" &&
      Number.isSafeInteger(count) &&
      count >= 0
    );
  });
}

export function parsePublicShowcaseCounts(
  value: unknown
): PublicShowcaseCounts | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (
    keys.length !== PUBLIC_SHOWCASE_COUNT_KEYS.length ||
    PUBLIC_SHOWCASE_COUNT_KEYS.some((key) => !Object.hasOwn(record, key))
  ) {
    return null;
  }

  if (!hasValidCounts(record)) {
    return null;
  }

  return {
    total_creators: record.total_creators,
    total_brands: record.total_brands,
    total_campaigns: record.total_campaigns,
    active_campaigns: record.active_campaigns,
    completed_campaigns: record.completed_campaigns,
    total_outreach_records: record.total_outreach_records,
    completed_outreach_records: record.completed_outreach_records,
  };
}
