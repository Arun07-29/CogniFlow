import { cache } from "react";
import { verifyAdminSession } from "@/lib/auth";
import { chunkArray } from "@/lib/influencer-filters";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import type {
  CampaignCrmRecord,
  CampaignStatus,
  MessageState,
  OutreachScopeMode,
} from "@/types";

interface CampaignDbRow {
  id: string;
  organization_id: string;
  brand_id: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
  budget: number | string | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
}

interface OutreachLinkRow {
  id: string;
  campaign_id: string | null;
  status: string;
}

interface MessageRow {
  outreach_record_id: string;
  status: MessageState;
}

export interface CampaignsQueryResult {
  campaigns: CampaignCrmRecord[];
  loadedBrandId: string | null;
  totalOrganizationCampaigns: number;
  brandCounts: Record<string, number>;
  error?: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const getCampaignsCached = cache(
  async (
    scopeMode: OutreachScopeMode,
    brandId: string | null
  ): Promise<CampaignsQueryResult> => {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.isAdmin || !session.organizationId) {
      return {
        campaigns: [],
        loadedBrandId: null,
        totalOrganizationCampaigns: 0,
        brandCounts: {},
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
          campaigns: [],
          loadedBrandId: null,
          totalOrganizationCampaigns: 0,
          brandCounts: {},
          error: workspace.error,
        };
      }

      const brandNameById = new Map<string, string>();
      const brandCounts: Record<string, number> = {};
      for (const brand of workspace.brands) {
        brandNameById.set(brand.id, brand.name);
        brandCounts[brand.id] = 0;
      }

      const [campaignsRes, outreachRes] = await Promise.all([
        supabase
          .from("campaigns")
          .select(
            "id, organization_id, brand_id, name, description, status, budget, start_date, end_date, created_at, updated_at"
          )
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .returns<CampaignDbRow[]>(),
        supabase
          .from("outreach_records")
          .select("id, campaign_id, status")
          .eq("organization_id", session.organizationId)
          .not("campaign_id", "is", null)
          .returns<OutreachLinkRow[]>(),
      ]);

      if (campaignsRes.error) {
        return {
          campaigns: [],
          loadedBrandId: null,
          totalOrganizationCampaigns: 0,
          brandCounts,
          error: campaignsRes.error.message,
        };
      }

      if (outreachRes.error) {
        return {
          campaigns: [],
          loadedBrandId: null,
          totalOrganizationCampaigns: 0,
          brandCounts,
          error: outreachRes.error.message,
        };
      }

      const allCampaigns = campaignsRes.data ?? [];
      for (const row of allCampaigns) {
        brandCounts[row.brand_id] = (brandCounts[row.brand_id] ?? 0) + 1;
      }

      const resolvedBrandId =
        scopeMode === "brand" && brandId && brandNameById.has(brandId)
          ? brandId
          : null;

      const scopedCampaigns = resolvedBrandId
        ? allCampaigns.filter((c) => c.brand_id === resolvedBrandId)
        : allCampaigns;

      const scopedOutreach = (outreachRes.data ?? []).filter((rec) =>
        scopedCampaigns.some((c) => c.id === rec.campaign_id)
      );
      const outreachIds = scopedOutreach.map((r) => r.id);

      const messageRows: MessageRow[] = [];
      for (const idChunk of chunkArray(outreachIds, 150)) {
        const { data: msgChunk, error: msgError } = await supabase
          .from("outreach_messages")
          .select("outreach_record_id, status")
          .eq("organization_id", session.organizationId)
          .in("outreach_record_id", idChunk)
          .returns<MessageRow[]>();

        if (msgError) {
          return {
            campaigns: [],
            loadedBrandId: resolvedBrandId,
            totalOrganizationCampaigns: allCampaigns.length,
            brandCounts,
            error: msgError.message,
          };
        }
        if (msgChunk) {
          messageRows.push(...msgChunk);
        }
      }

      const msgCountsByOutreachId = new Map<
        string,
        { drafts: number; sent: number }
      >();
      for (const msg of messageRows) {
        const existing = msgCountsByOutreachId.get(msg.outreach_record_id) ?? {
          drafts: 0,
          sent: 0,
        };
        if (msg.status === "sent") {
          existing.sent += 1;
        } else {
          existing.drafts += 1;
        }
        msgCountsByOutreachId.set(msg.outreach_record_id, existing);
      }

      const statsByCampaignId = new Map<
        string,
        {
          outreachCount: number;
          draftCount: number;
          sentCount: number;
          collaboratingCount: number;
        }
      >();
      for (const rec of scopedOutreach) {
        if (!rec.campaign_id) continue;
        const current = statsByCampaignId.get(rec.campaign_id) ?? {
          outreachCount: 0,
          draftCount: 0,
          sentCount: 0,
          collaboratingCount: 0,
        };
        current.outreachCount += 1;
        if (rec.status === "collaborating") {
          current.collaboratingCount += 1;
        }
        const msgStats = msgCountsByOutreachId.get(rec.id);
        if (msgStats) {
          current.draftCount += msgStats.drafts;
          current.sentCount += msgStats.sent;
        }
        statsByCampaignId.set(rec.campaign_id, current);
      }

      const campaigns: CampaignCrmRecord[] = scopedCampaigns.map((row) => {
        const stats = statsByCampaignId.get(row.id) ?? {
          outreachCount: 0,
          draftCount: 0,
          sentCount: 0,
          collaboratingCount: 0,
        };
        return {
          id: row.id,
          organizationId: row.organization_id,
          brandId: row.brand_id,
          brandName: brandNameById.get(row.brand_id) ?? "Brand Workspace",
          name: row.name,
          description: row.description,
          status: row.status,
          budget: toNullableNumber(row.budget),
          startDate: row.start_date,
          endDate: row.end_date,
          outreachCount: stats.outreachCount,
          draftCount: stats.draftCount,
          sentCount: stats.sentCount,
          collaboratingCount: stats.collaboratingCount,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });

      return {
        campaigns,
        loadedBrandId: resolvedBrandId,
        totalOrganizationCampaigns: allCampaigns.length,
        brandCounts,
      };
    } catch (err) {
      return {
        campaigns: [],
        loadedBrandId: null,
        totalOrganizationCampaigns: 0,
        brandCounts: {},
        error:
          err instanceof Error
            ? err.message
            : "Failed to load campaigns from Supabase.",
      };
    }
  }
);

export async function getCampaignsRoster(options: {
  scopeMode: OutreachScopeMode;
  brandId: string | null;
}): Promise<CampaignsQueryResult> {
  return getCampaignsCached(options.scopeMode, options.brandId);
}
