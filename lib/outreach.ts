import { cache } from "react";
import { verifyAdminSession } from "@/lib/auth";
import { chunkArray } from "@/lib/influencer-filters";
import { normalizeUrl } from "@/lib/showcase-url";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import type {
  BrandInfluencerStatus,
  CampaignStatus,
  CanonicalOutreachStatus,
  MessageState,
  OutreachCampaignSummary,
  OutreachMessageType,
  OutreachPipelineRecord,
} from "@/types";

interface OutreachRecordRow {
  id: string;
  organization_id: string;
  brand_id: string;
  influencer_id: string;
  brand_influencer_id: string;
  campaign_id: string | null;
  status: CanonicalOutreachStatus;
  status_updated_at: string;
  status_updated_by: string | null;
  next_follow_up_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface BrandInfluencerMetaRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  fit_score: number | null;
  status: BrandInfluencerStatus;
}

interface InfluencerMetaRow {
  id: string;
  name: string;
  handle: string;
  normalized_handle: string;
  profile_url: string;
  niche: string | null;
  follower_count: number | string | null;
}

interface CampaignRow {
  id: string;
  brand_id: string;
  name: string;
  status: CampaignStatus;
}

interface OutreachMessageSummaryRow {
  id: string;
  outreach_record_id: string;
  message_type: OutreachMessageType;
  sequence_number: number;
  status: MessageState;
  sent_at: string | null;
}

export interface OutreachPipelineOptions {
  brandId?: string | null;
  includeArchived?: boolean;
}

export interface OutreachPipelineResult {
  records: OutreachPipelineRecord[];
  campaigns: OutreachCampaignSummary[];
  totalOutreachCount: number;
  brandCounts: Record<string, number>;
  loadedBrandId: string | null;
  error?: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const getOutreachPipelineCached = cache(
  async (
    brandId: string | null,
    includeArchived: boolean
  ): Promise<OutreachPipelineResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        records: [],
        campaigns: [],
        totalOutreachCount: 0,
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
          records: [],
          campaigns: [],
          totalOutreachCount: 0,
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
            records: [],
            campaigns: [],
            totalOutreachCount: 0,
            brandCounts: {},
            loadedBrandId: null,
            error: "Selected brand workspace was not found in your organization.",
          };
        }
        resolvedBrandId = matchedBrand.id;
      }

      // Compute organization-wide and per-brand active outreach counts
      let totalCountQuery = supabase
        .from("outreach_records")
        .select("id, brand_influencers!inner(id)", {
          count: "exact",
          head: true,
        })
        .eq("organization_id", session.organizationId);

      if (!includeArchived) {
        totalCountQuery = totalCountQuery.neq(
          "brand_influencers.status",
          "archived"
        );
      }

      const brandCountQueries = workspace.brands.map((brand) => {
        let q = supabase
          .from("outreach_records")
          .select("id, brand_influencers!inner(id)", {
            count: "exact",
            head: true,
          })
          .eq("organization_id", session.organizationId)
          .eq("brand_id", brand.id);
        if (!includeArchived) {
          q = q.neq("brand_influencers.status", "archived");
        }
        return q;
      });

      // Fetch outreach_records (scoped by brandId when selected) and campaigns
      let recordsQuery = supabase
        .from("outreach_records")
        .select(
          "id, organization_id, brand_id, influencer_id, brand_influencer_id, campaign_id, status, status_updated_at, status_updated_by, next_follow_up_date, notes, created_at, updated_at"
        )
        .eq("organization_id", session.organizationId);

      if (resolvedBrandId) {
        recordsQuery = recordsQuery.eq("brand_id", resolvedBrandId);
      }

      let campaignsQuery = supabase
        .from("campaigns")
        .select("id, brand_id, name, status")
        .eq("organization_id", session.organizationId)
        .order("name", { ascending: true });

      if (resolvedBrandId) {
        campaignsQuery = campaignsQuery.eq("brand_id", resolvedBrandId);
      }

      const [totalCountRes, recordsRes, campaignsRes, ...brandCountResponses] =
        await Promise.all([
          totalCountQuery,
          recordsQuery
            .order("status_updated_at", { ascending: false })
            .order("created_at", { ascending: false })
            .returns<OutreachRecordRow[]>(),
          campaignsQuery.returns<CampaignRow[]>(),
          ...brandCountQueries,
        ]);

      if (totalCountRes.error) {
        return {
          records: [],
          campaigns: [],
          totalOutreachCount: 0,
          brandCounts: {},
          loadedBrandId: resolvedBrandId,
          error: totalCountRes.error.message,
        };
      }
      if (recordsRes.error) {
        return {
          records: [],
          campaigns: [],
          totalOutreachCount: totalCountRes.count ?? 0,
          brandCounts: {},
          loadedBrandId: resolvedBrandId,
          error: recordsRes.error.message,
        };
      }
      if (campaignsRes.error) {
        return {
          records: [],
          campaigns: [],
          totalOutreachCount: totalCountRes.count ?? 0,
          brandCounts: {},
          loadedBrandId: resolvedBrandId,
          error: campaignsRes.error.message,
        };
      }

      const brandCounts: Record<string, number> = {};
      for (let i = 0; i < workspace.brands.length; i += 1) {
        const res = brandCountResponses[i];
        if (res?.error) {
          return {
            records: [],
            campaigns: [],
            totalOutreachCount: totalCountRes.count ?? 0,
            brandCounts: {},
            loadedBrandId: resolvedBrandId,
            error: res.error.message,
          };
        }
        brandCounts[workspace.brands[i].id] = res?.count ?? 0;
      }

      const rawRecords = recordsRes.data ?? [];
      const campaigns: OutreachCampaignSummary[] = (campaignsRes.data ?? []).map(
        (c) => ({
          id: c.id,
          brandId: c.brand_id,
          name: c.name,
          status: c.status,
        })
      );

      if (rawRecords.length === 0) {
        return {
          records: [],
          campaigns,
          totalOutreachCount: totalCountRes.count ?? 0,
          brandCounts,
          loadedBrandId: resolvedBrandId,
        };
      }

      // Fetch related brand_influencers, influencers, and outreach_messages summaries
      const uniqueRelIds = Array.from(
        new Set(rawRecords.map((r) => r.brand_influencer_id))
      );
      const uniqueInfluencerIds = Array.from(
        new Set(rawRecords.map((r) => r.influencer_id))
      );
      const uniqueRecordIds = rawRecords.map((r) => r.id);

      const [relChunks, infChunks, msgChunks] = await Promise.all([
        Promise.all(
          chunkArray(uniqueRelIds, 80).map((ids) =>
            supabase
              .from("brand_influencers")
              .select("id, brand_id, influencer_id, fit_score, status")
              .eq("organization_id", session.organizationId)
              .in("id", ids)
              .returns<BrandInfluencerMetaRow[]>()
          )
        ),
        Promise.all(
          chunkArray(uniqueInfluencerIds, 80).map((ids) =>
            supabase
              .from("influencers")
              .select(
                "id, name, handle, normalized_handle, profile_url, niche, follower_count"
              )
              .eq("organization_id", session.organizationId)
              .in("id", ids)
              .returns<InfluencerMetaRow[]>()
          )
        ),
        Promise.all(
          chunkArray(uniqueRecordIds, 80).map((ids) =>
            supabase
              .from("outreach_messages")
              .select(
                "id, outreach_record_id, message_type, sequence_number, status, sent_at"
              )
              .eq("organization_id", session.organizationId)
              .in("outreach_record_id", ids)
              .order("sequence_number", { ascending: true })
              .returns<OutreachMessageSummaryRow[]>()
          )
        ),
      ]);

      const relById = new Map<string, BrandInfluencerMetaRow>();
      for (const res of relChunks) {
        if (res.error) {
          return {
            records: [],
            campaigns,
            totalOutreachCount: totalCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: resolvedBrandId,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          relById.set(row.id, row);
        }
      }

      const infById = new Map<string, InfluencerMetaRow>();
      for (const res of infChunks) {
        if (res.error) {
          return {
            records: [],
            campaigns,
            totalOutreachCount: totalCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: resolvedBrandId,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          infById.set(row.id, row);
        }
      }

      const msgsByRecordId = new Map<string, OutreachMessageSummaryRow[]>();
      for (const res of msgChunks) {
        if (res.error) {
          return {
            records: [],
            campaigns,
            totalOutreachCount: totalCountRes.count ?? 0,
            brandCounts,
            loadedBrandId: resolvedBrandId,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          const list = msgsByRecordId.get(row.outreach_record_id) ?? [];
          list.push(row);
          msgsByRecordId.set(row.outreach_record_id, list);
        }
      }

      const brandsById = new Map(workspace.brands.map((b) => [b.id, b]));
      const campaignsById = new Map(campaigns.map((c) => [c.id, c]));

      const records: OutreachPipelineRecord[] = [];

      for (const row of rawRecords) {
        const brand = brandsById.get(row.brand_id);
        const rel = relById.get(row.brand_influencer_id);
        const inf = infById.get(row.influencer_id);
        if (!brand || !rel || !inf) continue;

        if (!includeArchived && rel.status === "archived") {
          continue;
        }

        const msgs = (msgsByRecordId.get(row.id) ?? []).sort(
          (a, b) => a.sequence_number - b.sequence_number
        );
        const latestMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        let draftCount = 0;
        let approvedCount = 0;
        let sentCount = 0;
        let latestSentAt: string | null = null;

        for (const m of msgs) {
          if (m.status === "draft") draftCount += 1;
          else if (m.status === "approved") approvedCount += 1;
          else if (m.status === "sent") {
            sentCount += 1;
            if (m.sent_at && (!latestSentAt || m.sent_at > latestSentAt)) {
              latestSentAt = m.sent_at;
            }
          }
        }

        const campaign = row.campaign_id
          ? campaignsById.get(row.campaign_id)
          : undefined;

        records.push({
          id: row.id,
          organizationId: row.organization_id,
          brandId: row.brand_id,
          brandName: brand.name,
          brandSlug: brand.slug,
          influencerId: row.influencer_id,
          influencerName: inf.name,
          influencerHandle: inf.handle,
          influencerNormalizedHandle: inf.normalized_handle,
          influencerProfileUrl: normalizeUrl(
            inf.profile_url,
            inf.normalized_handle
          ),
          influencerNiche: inf.niche,
          followerCount: toNullableNumber(inf.follower_count),
          brandInfluencerId: row.brand_influencer_id,
          brandInfluencerStatus: rel.status,
          fitScore: rel.fit_score,
          campaignId: row.campaign_id,
          campaignName: campaign?.name ?? null,
          status: row.status,
          statusUpdatedAt: row.status_updated_at,
          statusUpdatedBy: row.status_updated_by,
          nextFollowUpDate: row.next_follow_up_date,
          notes: row.notes,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          messageCount: msgs.length,
          draftCount,
          approvedCount,
          sentCount,
          latestMessageStatus: latestMsg?.status ?? null,
          latestMessageType: latestMsg?.message_type ?? null,
          latestMessageSentAt: latestSentAt,
        });
      }

      return {
        records,
        campaigns,
        totalOutreachCount: totalCountRes.count ?? records.length,
        brandCounts,
        loadedBrandId: resolvedBrandId,
      };
    } catch (err) {
      return {
        records: [],
        campaigns: [],
        totalOutreachCount: 0,
        brandCounts: {},
        loadedBrandId: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load outreach records.",
      };
    }
  }
);

export async function getOutreachPipeline(
  options: OutreachPipelineOptions = {}
): Promise<OutreachPipelineResult> {
  return getOutreachPipelineCached(
    options.brandId ?? null,
    Boolean(options.includeArchived)
  );
}
