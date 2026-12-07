import type { InfluencerCrmRecord } from "../types";

export type FollowerTier = "all" | "micro" | "mid" | "macro" | "unknown";
export type RosterScopeMode = "brand" | "all";

export interface RosterFilterCriteria {
  scopeMode: RosterScopeMode;
  brandId: string | null;
  unassignedOnly?: boolean;
  includeArchivedLinks?: boolean;
  searchQuery?: string;
  nicheFilter?: string;
  followerTier?: FollowerTier;
}

/**
 * Splits an array into fixed-size chunks so PostgREST `.in(...)` filters stay
 * well below HTTP URL / header length limits.
 */
export function chunkArray<T>(items: readonly T[], chunkSize = 80): T[][] {
  if (chunkSize <= 0) {
    throw new Error("chunkSize must be greater than 0");
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Filters a list of influencer CRM records by brand workspace scope (or All
 * Influencers), archival visibility, unassigned status, search query, niche,
 * and follower tier.
 */
export function filterInfluencerRoster(
  influencers: readonly InfluencerCrmRecord[],
  criteria: RosterFilterCriteria
): InfluencerCrmRecord[] {
  const query = (criteria.searchQuery ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
  const includeArchived = Boolean(criteria.includeArchivedLinks);
  const nicheFilter = criteria.nicheFilter ?? "all";
  const followerTier = criteria.followerTier ?? "all";

  return influencers.filter((inf) => {
    if (criteria.scopeMode === "brand") {
      if (!criteria.brandId) return false;
      const hasMatchingAssociation = inf.brandLinks.some(
        (link) =>
          link.brandId === criteria.brandId &&
          (includeArchived || link.status !== "archived")
      );
      if (!hasMatchingAssociation) return false;
    } else if (criteria.unassignedOnly) {
      const hasActiveAssociation = inf.brandLinks.some(
        (link) => link.status !== "archived"
      );
      if (hasActiveAssociation) return false;
    }

    if (query) {
      const matchesQuery =
        inf.name.toLowerCase().includes(query) ||
        inf.normalizedHandle.includes(query) ||
        inf.handle.toLowerCase().includes(query) ||
        (inf.niche?.toLowerCase().includes(query) ?? false) ||
        (inf.location?.toLowerCase().includes(query) ?? false);
      if (!matchesQuery) return false;
    }

    if (nicheFilter !== "all" && inf.niche !== nicheFilter) {
      return false;
    }

    if (followerTier !== "all") {
      const fc = inf.followerCount;
      if (followerTier === "unknown" && fc !== null) return false;
      if (followerTier === "micro" && (fc === null || fc >= 50_000)) return false;
      if (
        followerTier === "mid" &&
        (fc === null || fc < 50_000 || fc >= 250_000)
      ) {
        return false;
      }
      if (followerTier === "macro" && (fc === null || fc < 250_000)) {
        return false;
      }
    }

    return true;
  });
}
