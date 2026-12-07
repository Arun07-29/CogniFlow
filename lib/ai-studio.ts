import { cache } from "react";
import { verifyAdminSession } from "@/lib/auth";
import { getProviderAvailability } from "@/lib/ai/providers";
import { chunkArray } from "@/lib/influencer-filters";
import { normalizeUrl } from "@/lib/showcase-url";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import type {
  AiGenerationHistoryRecord,
  AiProviderAvailability,
  AiProviderId,
  AiStructuredGenerationOutput,
  AiStudioCreatorOption,
  BrandInfluencerStatus,
  CampaignStatus,
  CanonicalOutreachStatus,
  OutreachCampaignSummary,
} from "@/types";

interface OutreachRecordRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  brand_influencer_id: string;
  campaign_id: string | null;
  status: CanonicalOutreachStatus;
}

interface BrandInfluencerRow {
  id: string;
  fit_score: number | null;
  fit_rationale: string | null;
  internal_notes: string | null;
  status: BrandInfluencerStatus;
}

interface InfluencerRow {
  id: string;
  name: string;
  handle: string;
  normalized_handle: string;
  profile_url: string;
  niche: string | null;
  location: string | null;
  follower_count: number | string | null;
  avg_likes: number | string | null;
  avg_comments: number | string | null;
  engagement_rate: number | string | null;
  general_notes: string | null;
}

interface CampaignRow {
  id: string;
  brand_id: string;
  name: string;
  status: CampaignStatus;
}

interface AiGenerationRow {
  id: string;
  organization_id: string;
  brand_id: string;
  influencer_id: string;
  outreach_record_id: string;
  provider: string;
  model: string;
  prompt_version: string;
  prompt_inputs: {
    fallback_used?: boolean;
    fallback_from_provider?: AiProviderId | null;
    fallback_reason?: string | null;
  } | null;
  raw_output: string;
  structured_output: AiStructuredGenerationOutput | null;
  generated_by: string | null;
  created_at: string;
}

export interface AiStudioContextResult {
  creators: AiStudioCreatorOption[];
  campaigns: OutreachCampaignSummary[];
  generations: AiGenerationHistoryRecord[];
  providerAvailability: AiProviderAvailability[];
  loadedBrandId: string | null;
  error?: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const getAiStudioContextCached = cache(
  async (brandId: string | null): Promise<AiStudioContextResult> => {
    const providerAvailability = getProviderAvailability();
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        creators: [],
        campaigns: [],
        generations: [],
        providerAvailability,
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
          creators: [],
          campaigns: [],
          generations: [],
          providerAvailability,
          loadedBrandId: null,
          error: workspace.error,
        };
      }

      const targetBrand =
        workspace.brands.find((b) => b.id === (brandId ?? workspace.activeBrandId)) ??
        workspace.brands[0] ??
        null;

      if (!targetBrand) {
        return {
          creators: [],
          campaigns: [],
          generations: [],
          providerAvailability,
          loadedBrandId: null,
        };
      }

      const [outreachRes, campaignsRes, generationsRes] = await Promise.all([
        supabase
          .from("outreach_records")
          .select(
            "id, brand_id, influencer_id, brand_influencer_id, campaign_id, status"
          )
          .eq("organization_id", session.organizationId)
          .eq("brand_id", targetBrand.id)
          .returns<OutreachRecordRow[]>(),
        supabase
          .from("campaigns")
          .select("id, brand_id, name, status")
          .eq("organization_id", session.organizationId)
          .eq("brand_id", targetBrand.id)
          .order("name", { ascending: true })
          .returns<CampaignRow[]>(),
        supabase
          .from("ai_generations")
          .select(
            "id, organization_id, brand_id, influencer_id, outreach_record_id, provider, model, prompt_version, prompt_inputs, raw_output, structured_output, generated_by, created_at"
          )
          .eq("organization_id", session.organizationId)
          .eq("brand_id", targetBrand.id)
          .order("created_at", { ascending: false })
          .limit(50)
          .returns<AiGenerationRow[]>(),
      ]);

      if (outreachRes.error) {
        return {
          creators: [],
          campaigns: [],
          generations: [],
          providerAvailability,
          loadedBrandId: targetBrand.id,
          error: outreachRes.error.message,
        };
      }
      if (campaignsRes.error) {
        return {
          creators: [],
          campaigns: [],
          generations: [],
          providerAvailability,
          loadedBrandId: targetBrand.id,
          error: campaignsRes.error.message,
        };
      }
      if (generationsRes.error) {
        return {
          creators: [],
          campaigns: [],
          generations: [],
          providerAvailability,
          loadedBrandId: targetBrand.id,
          error: generationsRes.error.message,
        };
      }

      const rawOutreach = outreachRes.data ?? [];
      const campaigns: OutreachCampaignSummary[] = (campaignsRes.data ?? []).map(
        (c) => ({
          id: c.id,
          brandId: c.brand_id,
          name: c.name,
          status: c.status,
        })
      );
      const generations: AiGenerationHistoryRecord[] = (
        generationsRes.data ?? []
      ).map((g) => ({
        id: g.id,
        organizationId: g.organization_id,
        brandId: g.brand_id,
        influencerId: g.influencer_id,
        outreachRecordId: g.outreach_record_id,
        provider: g.provider,
        model: g.model,
        promptVersion: g.prompt_version,
        rawOutput: g.raw_output,
        structuredOutput: g.structured_output,
        generatedBy: g.generated_by,
        createdAt: g.created_at,
        fallbackUsed: Boolean(g.prompt_inputs?.fallback_used),
        fallbackFromProvider: g.prompt_inputs?.fallback_from_provider ?? null,
        fallbackReason: g.prompt_inputs?.fallback_reason ?? null,
      }));

      if (rawOutreach.length === 0) {
        return {
          creators: [],
          campaigns,
          generations,
          providerAvailability,
          loadedBrandId: targetBrand.id,
        };
      }

      const relIds = Array.from(
        new Set(rawOutreach.map((r) => r.brand_influencer_id))
      );
      const infIds = Array.from(new Set(rawOutreach.map((r) => r.influencer_id)));
      const recordIds = rawOutreach.map((r) => r.id);

      const [relChunks, infChunks, msgChunks] = await Promise.all([
        Promise.all(
          chunkArray(relIds, 80).map((ids) =>
            supabase
              .from("brand_influencers")
              .select("id, fit_score, fit_rationale, internal_notes, status")
              .eq("organization_id", session.organizationId)
              .in("id", ids)
              .returns<BrandInfluencerRow[]>()
          )
        ),
        Promise.all(
          chunkArray(infIds, 80).map((ids) =>
            supabase
              .from("influencers")
              .select(
                "id, name, handle, normalized_handle, profile_url, niche, location, follower_count, avg_likes, avg_comments, engagement_rate, general_notes"
              )
              .eq("organization_id", session.organizationId)
              .in("id", ids)
              .returns<InfluencerRow[]>()
          )
        ),
        Promise.all(
          chunkArray(recordIds, 80).map((ids) =>
            supabase
              .from("outreach_messages")
              .select("id, outreach_record_id")
              .eq("organization_id", session.organizationId)
              .in("outreach_record_id", ids)
              .returns<Array<{ id: string; outreach_record_id: string }>>()
          )
        ),
      ]);

      const relById = new Map<string, BrandInfluencerRow>();
      for (const res of relChunks) {
        if (res.error) {
          return {
            creators: [],
            campaigns,
            generations,
            providerAvailability,
            loadedBrandId: targetBrand.id,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          relById.set(row.id, row);
        }
      }

      const infById = new Map<string, InfluencerRow>();
      for (const res of infChunks) {
        if (res.error) {
          return {
            creators: [],
            campaigns,
            generations,
            providerAvailability,
            loadedBrandId: targetBrand.id,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          infById.set(row.id, row);
        }
      }

      const msgCountsByRecord = new Map<string, number>();
      for (const res of msgChunks) {
        if (res.error) {
          return {
            creators: [],
            campaigns,
            generations,
            providerAvailability,
            loadedBrandId: targetBrand.id,
            error: res.error.message,
          };
        }
        for (const row of res.data ?? []) {
          msgCountsByRecord.set(
            row.outreach_record_id,
            (msgCountsByRecord.get(row.outreach_record_id) ?? 0) + 1
          );
        }
      }

      const creators: AiStudioCreatorOption[] = [];
      for (const rec of rawOutreach) {
        const rel = relById.get(rec.brand_influencer_id);
        const inf = infById.get(rec.influencer_id);
        if (!rel || !inf || rel.status === "archived") continue;

        creators.push({
          outreachRecordId: rec.id,
          brandInfluencerId: rec.brand_influencer_id,
          brandId: rec.brand_id,
          influencerId: rec.influencer_id,
          name: inf.name,
          handle: inf.handle,
          normalizedHandle: inf.normalized_handle,
          profileUrl: normalizeUrl(inf.profile_url, inf.normalized_handle),
          niche: inf.niche,
          location: inf.location,
          followerCount: toNullableNumber(inf.follower_count),
          avgLikes: toNullableNumber(inf.avg_likes),
          avgComments: toNullableNumber(inf.avg_comments),
          engagementRate: toNullableNumber(inf.engagement_rate),
          generalNotes: inf.general_notes,
          fitScore: rel.fit_score,
          fitRationale: rel.fit_rationale,
          internalNotes: rel.internal_notes,
          campaignId: rec.campaign_id,
          outreachStatus: rec.status,
          messageCount: msgCountsByRecord.get(rec.id) ?? 0,
        });
      }

      creators.sort((a, b) => a.name.localeCompare(b.name));

      return {
        creators,
        campaigns,
        generations,
        providerAvailability,
        loadedBrandId: targetBrand.id,
      };
    } catch (err) {
      return {
        creators: [],
        campaigns: [],
        generations: [],
        providerAvailability,
        loadedBrandId: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load AI Message Studio context.",
      };
    }
  }
);

export async function getAiStudioContext(
  brandId?: string | null
): Promise<AiStudioContextResult> {
  return getAiStudioContextCached(brandId ?? null);
}
