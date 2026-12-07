import { cache } from "react";
import { verifyAdminSession } from "@/lib/auth";
import {
  computeDashboardAnalytics,
  type RawDashboardAuditLog,
  type RawDashboardBrandInfluencer,
  type RawDashboardCampaign,
  type RawDashboardInfluencer,
  type RawDashboardMessageMeta,
  type RawDashboardOutreachRecord,
} from "@/lib/dashboard-analytics";
import { chunkArray } from "@/lib/influencer-filters";
import { isCanonicalOutreachStatus } from "@/lib/outreach-validation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import type {
  BrandInfluencerStatus,
  CampaignStatus,
  CanonicalOutreachStatus,
  DashboardAnalyticsSnapshot,
  DashboardScopeMode,
  MessageState,
} from "@/types";

interface BrandInfluencerRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  status: BrandInfluencerStatus;
}

interface OutreachRecordRow {
  id: string;
  brand_id: string;
  influencer_id: string;
  brand_influencer_id: string;
  campaign_id: string | null;
  status: CanonicalOutreachStatus;
  status_updated_at: string;
  next_follow_up_date: string | null;
}

interface InfluencerRow {
  id: string;
  name: string;
  handle: string;
}

interface CampaignRow {
  id: string;
  brand_id: string;
  name: string;
  status: CampaignStatus;
  budget: number | string | null;
}

interface MessageRow {
  id: string;
  outreach_record_id: string;
  status: MessageState;
  sent_at: string | null;
}

interface AuditLogRow {
  id: string;
  entity_id: string;
  old_values: { status?: string } | null;
  new_values: { status?: string } | null;
  created_at: string;
}

export interface DashboardAnalyticsOptions {
  brandId?: string | null;
}

export interface DashboardAnalyticsResult {
  snapshot: DashboardAnalyticsSnapshot | null;
  todayIsoDate: string;
  error?: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const getDashboardAnalyticsCached = cache(
  async (brandId: string | null): Promise<DashboardAnalyticsResult> => {
    const session = await verifyAdminSession();
    // Safe after verifyAdminSession() calls connection()
    const todayIsoDate = new Date().toISOString().slice(0, 10);

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        snapshot: null,
        todayIsoDate,
        error: session.error || "Administrator authentication required.",
      };
    }

    try {
      const [supabase, workspace] = await Promise.all([
        createClient(),
        getWorkspaceContext(),
      ]);

      if (workspace.error) {
        return { snapshot: null, todayIsoDate, error: workspace.error };
      }

      let scopeMode: DashboardScopeMode = "all";
      let resolvedBrandId: string | null = null;

      if (brandId) {
        const matchedBrand = workspace.brands.find((b) => b.id === brandId);
        if (!matchedBrand) {
          return {
            snapshot: null,
            todayIsoDate,
            error:
              "Selected brand workspace was not found in your organization.",
          };
        }
        scopeMode = "brand";
        resolvedBrandId = matchedBrand.id;
      }

      let aiCountQuery = supabase
        .from("ai_generations")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", session.organizationId);

      if (resolvedBrandId) {
        aiCountQuery = aiCountQuery.eq("brand_id", resolvedBrandId);
      }

      const [
        catalogCountRes,
        brandLinksRes,
        outreachRes,
        campaignsRes,
        messagesRes,
        auditRes,
        aiCountRes,
      ] = await Promise.all([
        supabase
          .from("influencers")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", session.organizationId),
        supabase
          .from("brand_influencers")
          .select("id, brand_id, influencer_id, status")
          .eq("organization_id", session.organizationId)
          .returns<BrandInfluencerRow[]>(),
        supabase
          .from("outreach_records")
          .select(
            "id, brand_id, influencer_id, brand_influencer_id, campaign_id, status, status_updated_at, next_follow_up_date"
          )
          .eq("organization_id", session.organizationId)
          .returns<OutreachRecordRow[]>(),
        supabase
          .from("campaigns")
          .select("id, brand_id, name, status, budget")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .returns<CampaignRow[]>(),
        supabase
          .from("outreach_messages")
          .select("id, outreach_record_id, status, sent_at")
          .eq("organization_id", session.organizationId)
          .returns<MessageRow[]>(),
        supabase
          .from("audit_logs")
          .select("id, entity_id, old_values, new_values, created_at")
          .eq("organization_id", session.organizationId)
          .eq("entity_type", "outreach_records")
          .eq("action", "outreach_status_change")
          .order("created_at", { ascending: false })
          .limit(200)
          .returns<AuditLogRow[]>(),
        aiCountQuery,
      ]);

      const firstError =
        catalogCountRes.error ||
        brandLinksRes.error ||
        outreachRes.error ||
        campaignsRes.error ||
        messagesRes.error ||
        auditRes.error ||
        aiCountRes.error;

      if (firstError) {
        return {
          snapshot: null,
          todayIsoDate,
          error: firstError.message,
        };
      }

      const outreachRows = outreachRes.data ?? [];
      const auditRows = auditRes.data ?? [];

      // Determine only the influencer IDs needed for follow-ups and recent activity labels
      const outreachById = new Map(outreachRows.map((r) => [r.id, r]));
      const neededInfluencerIds = new Set<string>();

      for (const row of outreachRows) {
        if (row.next_follow_up_date) {
          neededInfluencerIds.add(row.influencer_id);
        }
      }
      for (const log of auditRows) {
        const rec = outreachById.get(log.entity_id);
        if (rec) {
          neededInfluencerIds.add(rec.influencer_id);
        }
      }

      const influencersById = new Map<string, RawDashboardInfluencer>();
      if (neededInfluencerIds.size > 0) {
        const chunks = await Promise.all(
          chunkArray(Array.from(neededInfluencerIds), 80).map((ids) =>
            supabase
              .from("influencers")
              .select("id, name, handle")
              .eq("organization_id", session.organizationId)
              .in("id", ids)
              .returns<InfluencerRow[]>()
          )
        );

        for (const res of chunks) {
          if (res.error) {
            return {
              snapshot: null,
              todayIsoDate,
              error: res.error.message,
            };
          }
          for (const inf of res.data ?? []) {
            influencersById.set(inf.id, {
              id: inf.id,
              name: inf.name,
              handle: inf.handle,
            });
          }
        }
      }

      const brandLinks: RawDashboardBrandInfluencer[] = (
        brandLinksRes.data ?? []
      ).map((r) => ({
        id: r.id,
        brandId: r.brand_id,
        influencerId: r.influencer_id,
        status: r.status,
      }));

      const outreachRecords: RawDashboardOutreachRecord[] = outreachRows.map(
        (r) => ({
          id: r.id,
          brandId: r.brand_id,
          influencerId: r.influencer_id,
          brandInfluencerId: r.brand_influencer_id,
          campaignId: r.campaign_id,
          status: r.status,
          statusUpdatedAt: r.status_updated_at,
          nextFollowUpDate: r.next_follow_up_date,
        })
      );

      const campaigns: RawDashboardCampaign[] = (campaignsRes.data ?? []).map(
        (c) => ({
          id: c.id,
          brandId: c.brand_id,
          name: c.name,
          status: c.status,
          budget: toNullableNumber(c.budget),
        })
      );

      const messages: RawDashboardMessageMeta[] = (messagesRes.data ?? []).map(
        (m) => ({
          id: m.id,
          outreachRecordId: m.outreach_record_id,
          status: m.status,
          sentAt: m.sent_at,
        })
      );

      const auditLogs: RawDashboardAuditLog[] = auditRows.map((entry) => ({
        id: entry.id,
        entityId: entry.entity_id,
        oldStatus: isCanonicalOutreachStatus(entry.old_values?.status)
          ? entry.old_values.status
          : null,
        newStatus: isCanonicalOutreachStatus(entry.new_values?.status)
          ? entry.new_values.status
          : null,
        createdAt: entry.created_at,
      }));

      const snapshot = computeDashboardAnalytics({
        scopeMode,
        scopeBrandId: resolvedBrandId,
        todayIsoDate,
        brands: workspace.brands,
        totalCatalogInfluencers: catalogCountRes.count ?? 0,
        brandLinks,
        outreachRecords,
        influencersById,
        campaigns,
        messages,
        aiGenerationsCount: aiCountRes.count ?? 0,
        auditLogs,
      });

      return { snapshot, todayIsoDate };
    } catch (err) {
      return {
        snapshot: null,
        todayIsoDate,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load dashboard analytics.",
      };
    }
  }
);

export async function getDashboardAnalytics(
  options: DashboardAnalyticsOptions = {}
): Promise<DashboardAnalyticsResult> {
  return getDashboardAnalyticsCached(options.brandId ?? null);
}
