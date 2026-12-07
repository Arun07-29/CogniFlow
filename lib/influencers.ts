import { cache } from "react";
import { verifyAdminSession } from "@/lib/auth";
import { chunkArray } from "@/lib/influencer-filters";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import type {
  BrandInfluencerStatus,
  CanonicalOutreachStatus,
  ImportJobErrorLog,
  ImportJobRecord,
  ImportStatus,
  InfluencerBrandLink,
  InfluencerCrmRecord,
} from "@/types";

interface InfluencerRow {
  id: string;
  organization_id: string;
  name: string;
  handle: string;
  normalized_handle: string;
  profile_url: string;
  niche: string | null;
  location: string | null;
  email: string | null;
  follower_count: number | string | null;
  avg_likes: number | string | null;
  avg_comments: number | string | null;
  engagement_rate: number | string | null;
  metrics_source: string | null;
  metrics_verified_at: string | null;
  metrics_notes: string | null;
  general_notes: string | null;
  created_at: string;
  updated_at: string;
}

interface BrandInfluencerRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  fit_score: number | null;
  fit_rationale: string | null;
  internal_notes: string | null;
  status: BrandInfluencerStatus;
}

interface OutreachRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  brand_influencer_id: string;
  status: CanonicalOutreachStatus;
}

export interface InfluencersRosterOptions {
  brandId?: string | null;
  includeArchived?: boolean;
}

export interface InfluencersRosterResult {
  influencers: InfluencerCrmRecord[];
  totalCatalogCount: number;
  brandCounts: Record<string, number>;
  loadedBrandId: string | null;
  error?: string;
}

const INFLUENCER_SELECT_COLUMNS =
  "id, organization_id, name, handle, normalized_handle, profile_url, niche, location, email, follower_count, avg_likes, avg_comments, engagement_rate, metrics_source, metrics_verified_at, metrics_notes, general_notes, created_at, updated_at";

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const getInfluencersRosterCached = cache(
  async (
    brandId: string | null,
    includeArchived: boolean
  ): Promise<InfluencersRosterResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        influencers: [],
        totalCatalogCount: 0,
        brandCounts: {},
        loadedBrandId: null,
        error: session.error || "Administrator authentication required.",
      };
    }

    try {
      const [supabase, workspace] = await Promise.all([
        createClient(),
        getWorkspaceContext(),
      ]);

      if (workspace.error) {
        return {
          influencers: [],
          totalCatalogCount: 0,
          brandCounts: {},
          loadedBrandId: null,
          error: workspace.error,
        };
      }

      let resolvedBrandId: string | null = null;
      if (brandId) {
        const matchedBrand = workspace.brands.find((b) => b.id === brandId);
        if (!matchedBrand) {
          return {
            influencers: [],
            totalCatalogCount: 0,
            brandCounts: {},
            loadedBrandId: null,
            error: "Selected brand workspace was not found in your organization.",
          };
        }
        resolvedBrandId = matchedBrand.id;
      }

      // Compute exact catalog & per-brand active counts without loading extra rows
      const [catalogCountRes, ...brandCountResponses] = await Promise.all([
        supabase
          .from("influencers")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", session.organizationId),
        ...workspace.brands.map((brand) =>
          supabase
            .from("brand_influencers")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", session.organizationId)
            .eq("brand_id", brand.id)
            .neq("status", "archived")
        ),
      ]);

      if (catalogCountRes.error) {
        return {
          influencers: [],
          totalCatalogCount: 0,
          brandCounts: {},
          loadedBrandId: resolvedBrandId,
          error: catalogCountRes.error.message,
        };
      }

      const brandCounts: Record<string, number> = {};
      for (let i = 0; i < workspace.brands.length; i += 1) {
        const res = brandCountResponses[i];
        if (res?.error) {
          return {
            influencers: [],
            totalCatalogCount: catalogCountRes.count ?? 0,
            brandCounts: {},
            loadedBrandId: resolvedBrandId,
            error: res.error.message,
          };
        }
        brandCounts[workspace.brands[i].id] = res?.count ?? 0;
      }

      let influencerRows: InfluencerRow[] = [];
      let brandInfluencerRows: BrandInfluencerRow[] = [];
      let outreachRows: OutreachRow[] = [];

      if (resolvedBrandId) {
        // Brand-scoped retrieval: retrieve ONLY influencers associated with the selected brand
        let scopedQuery = supabase
          .from("influencers")
          .select(`${INFLUENCER_SELECT_COLUMNS}, brand_influencers!inner(id)`)
          .eq("organization_id", session.organizationId)
          .eq("brand_influencers.organization_id", session.organizationId)
          .eq("brand_influencers.brand_id", resolvedBrandId);

        if (!includeArchived) {
          scopedQuery = scopedQuery.neq("brand_influencers.status", "archived");
        }

        const scopedRes = await scopedQuery
          .order("created_at", { ascending: false })
          .order("name", { ascending: true })
          .returns<Array<InfluencerRow & { brand_influencers?: unknown }>>();

        if (scopedRes.error) {
          return {
            influencers: [],
            totalCatalogCount: catalogCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: resolvedBrandId,
            error: scopedRes.error.message,
          };
        }

        influencerRows = scopedRes.data ?? [];

        if (influencerRows.length > 0) {
          const idChunks = chunkArray(
            influencerRows.map((row) => row.id),
            80
          );

          const [relChunkResults, outreachChunkResults] = await Promise.all([
            Promise.all(
              idChunks.map((ids) =>
                supabase
                  .from("brand_influencers")
                  .select(
                    "id, brand_id, influencer_id, fit_score, fit_rationale, internal_notes, status"
                  )
                  .eq("organization_id", session.organizationId)
                  .in("influencer_id", ids)
                  .returns<BrandInfluencerRow[]>()
              )
            ),
            Promise.all(
              idChunks.map((ids) =>
                supabase
                  .from("outreach_records")
                  .select("id, brand_id, influencer_id, brand_influencer_id, status")
                  .eq("organization_id", session.organizationId)
                  .in("influencer_id", ids)
                  .returns<OutreachRow[]>()
              )
            ),
          ]);

          for (const chunkRes of relChunkResults) {
            if (chunkRes.error) {
              return {
                influencers: [],
                totalCatalogCount: catalogCountRes.count ?? 0,
                brandCounts,
                loadedBrandId: resolvedBrandId,
                error: chunkRes.error.message,
              };
            }
            brandInfluencerRows.push(...(chunkRes.data ?? []));
          }

          for (const chunkRes of outreachChunkResults) {
            if (chunkRes.error) {
              return {
                influencers: [],
                totalCatalogCount: catalogCountRes.count ?? 0,
                brandCounts,
                loadedBrandId: resolvedBrandId,
                error: chunkRes.error.message,
              };
            }
            outreachRows.push(...(chunkRes.data ?? []));
          }
        }
      } else {
        // Organization-wide catalog (All Influencers)
        const [influencersRes, brandInfluencersRes, outreachRes] =
          await Promise.all([
            supabase
              .from("influencers")
              .select(INFLUENCER_SELECT_COLUMNS)
              .eq("organization_id", session.organizationId)
              .order("created_at", { ascending: false })
              .order("name", { ascending: true })
              .returns<InfluencerRow[]>(),
            supabase
              .from("brand_influencers")
              .select(
                "id, brand_id, influencer_id, fit_score, fit_rationale, internal_notes, status"
              )
              .eq("organization_id", session.organizationId)
              .returns<BrandInfluencerRow[]>(),
            supabase
              .from("outreach_records")
              .select("id, brand_id, influencer_id, brand_influencer_id, status")
              .eq("organization_id", session.organizationId)
              .returns<OutreachRow[]>(),
          ]);

        if (influencersRes.error) {
          return {
            influencers: [],
            totalCatalogCount: catalogCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: null,
            error: influencersRes.error.message,
          };
        }
        if (brandInfluencersRes.error) {
          return {
            influencers: [],
            totalCatalogCount: catalogCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: null,
            error: brandInfluencersRes.error.message,
          };
        }
        if (outreachRes.error) {
          return {
            influencers: [],
            totalCatalogCount: catalogCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: null,
            error: outreachRes.error.message,
          };
        }

        influencerRows = influencersRes.data ?? [];
        brandInfluencerRows = brandInfluencersRes.data ?? [];
        outreachRows = outreachRes.data ?? [];
      }

      const brandsById = new Map(
        workspace.brands.map((brand) => [brand.id, brand])
      );

      const outreachByBrandInfluencerId = new Map<string, OutreachRow>();
      for (const row of outreachRows) {
        outreachByBrandInfluencerId.set(row.brand_influencer_id, row);
      }

      const linksByInfluencerId = new Map<string, InfluencerBrandLink[]>();
      for (const rel of brandInfluencerRows) {
        const brand = brandsById.get(rel.brand_id);
        if (!brand) continue;

        const outreach = outreachByBrandInfluencerId.get(rel.id);
        const link: InfluencerBrandLink = {
          id: rel.id,
          brandId: rel.brand_id,
          brandName: brand.name,
          brandSlug: brand.slug,
          status: rel.status,
          fitScore: rel.fit_score,
          fitRationale: rel.fit_rationale,
          internalNotes: rel.internal_notes,
          outreachRecordId: outreach?.id ?? null,
          outreachStatus: outreach?.status ?? null,
        };

        const existing = linksByInfluencerId.get(rel.influencer_id) ?? [];
        existing.push(link);
        linksByInfluencerId.set(rel.influencer_id, existing);
      }

      const influencers: InfluencerCrmRecord[] = influencerRows.map((row) => {
        const links = (linksByInfluencerId.get(row.id) ?? []).sort((a, b) =>
          a.brandName.localeCompare(b.brandName)
        );

        return {
          id: row.id,
          organizationId: row.organization_id,
          name: row.name,
          handle: row.handle,
          normalizedHandle: row.normalized_handle,
          profileUrl: row.profile_url,
          niche: row.niche,
          location: row.location,
          email: row.email,
          followerCount: toNullableNumber(row.follower_count),
          avgLikes: toNullableNumber(row.avg_likes),
          avgComments: toNullableNumber(row.avg_comments),
          engagementRate: toNullableNumber(row.engagement_rate),
          metricsSource: row.metrics_source,
          metricsVerifiedAt: row.metrics_verified_at,
          metricsNotes: row.metrics_notes,
          generalNotes: row.general_notes,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          brandLinks: links,
        };
      });

      return {
        influencers,
        totalCatalogCount: catalogCountRes.count ?? influencers.length,
        brandCounts,
        loadedBrandId: resolvedBrandId,
      };
    } catch (err) {
      return {
        influencers: [],
        totalCatalogCount: 0,
        brandCounts: {},
        loadedBrandId: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load influencer roster.",
      };
    }
  }
);

/**
 * Fetches influencers for the authenticated administrator's organization.
 * When `brandId` is provided, retrieves only influencers associated with that
 * brand via public.brand_influencers; otherwise loads the full organization catalog.
 */
export async function getInfluencersRoster(
  options: InfluencersRosterOptions = {}
): Promise<InfluencersRosterResult> {
  return getInfluencersRosterCached(
    options.brandId ?? null,
    Boolean(options.includeArchived)
  );
}

interface ImportJobRow {
  id: string;
  organization_id: string;
  brand_id: string | null;
  file_name: string;
  total_rows: number;
  imported_rows: number;
  duplicate_rows: number;
  error_rows: number;
  status: ImportStatus;
  error_log: ImportJobErrorLog | null;
  created_at: string;
  updated_at: string;
}

export interface ImportJobsHistoryResult {
  jobs: ImportJobRecord[];
  error?: string;
}

/**
 * Fetches recent Excel/spreadsheet import job records from public.import_jobs
 * for the authenticated administrator's organization.
 */
export const getImportJobsHistory = cache(
  async (): Promise<ImportJobsHistoryResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        jobs: [],
        error: session.error || "Administrator authentication required.",
      };
    }

    try {
      const [supabase, workspace] = await Promise.all([
        createClient(),
        getWorkspaceContext(),
      ]);

      const { data, error } = await supabase
        .from("import_jobs")
        .select(
          "id, organization_id, brand_id, file_name, total_rows, imported_rows, duplicate_rows, error_rows, status, error_log, created_at, updated_at"
        )
        .eq("organization_id", session.organizationId)
        .order("created_at", { ascending: false })
        .limit(20)
        .returns<ImportJobRow[]>();

      if (error) {
        return { jobs: [], error: error.message };
      }

      const brandsById = new Map(
        workspace.brands.map((brand) => [brand.id, brand.name])
      );

      const jobs: ImportJobRecord[] = (data ?? []).map((row) => ({
        id: row.id,
        organizationId: row.organization_id,
        brandId: row.brand_id,
        brandName: row.brand_id ? (brandsById.get(row.brand_id) ?? null) : null,
        fileName: row.file_name,
        totalRows: row.total_rows,
        importedRows: row.imported_rows,
        duplicateRows: row.duplicate_rows,
        errorRows: row.error_rows,
        status: row.status,
        errorLog: row.error_log,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));

      return { jobs };
    } catch (err) {
      return {
        jobs: [],
        error:
          err instanceof Error
            ? err.message
            : "Failed to load import history.",
      };
    }
  }
);
