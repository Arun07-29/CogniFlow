import type {
  Brand,
  BrandInfluencerStatus,
  CampaignStatus,
  CanonicalOutreachStatus,
  DashboardAnalyticsSnapshot,
  DashboardBrandPerformance,
  DashboardCampaignPerformance,
  DashboardConversionRate,
  DashboardDailyActivityPoint,
  DashboardFollowUpItem,
  DashboardPipelineStageStat,
  DashboardRecentActivityItem,
  DashboardScopeMode,
  MessageState,
} from "../types";

export const DASHBOARD_OUTREACH_STATUSES: readonly CanonicalOutreachStatus[] = [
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

export const CONTACTED_OUTREACH_STATUSES = new Set<CanonicalOutreachStatus>([
  "sent",
  "seen",
  "replied",
  "interested",
  "not_interested",
  "follow_up_needed",
  "collaborating",
]);

export const RESPONDED_OUTREACH_STATUSES = new Set<CanonicalOutreachStatus>([
  "replied",
  "interested",
  "not_interested",
  "collaborating",
]);

export const POSITIVE_INTEREST_OUTREACH_STATUSES =
  new Set<CanonicalOutreachStatus>(["interested", "collaborating"]);

export interface RawDashboardInfluencer {
  id: string;
  name: string;
  handle: string;
}

export interface RawDashboardBrandInfluencer {
  id: string;
  brandId: string;
  influencerId: string;
  status: BrandInfluencerStatus;
}

export interface RawDashboardOutreachRecord {
  id: string;
  brandId: string;
  influencerId: string;
  brandInfluencerId: string;
  campaignId: string | null;
  status: CanonicalOutreachStatus;
  statusUpdatedAt: string;
  nextFollowUpDate: string | null;
}

export interface RawDashboardCampaign {
  id: string;
  brandId: string;
  name: string;
  status: CampaignStatus;
  budget: number | null;
}

export interface RawDashboardMessageMeta {
  id: string;
  outreachRecordId: string;
  status: MessageState;
  sentAt: string | null;
}

export interface RawDashboardAuditLog {
  id: string;
  entityId: string;
  oldStatus: CanonicalOutreachStatus | null;
  newStatus: CanonicalOutreachStatus | null;
  createdAt: string;
}

export interface ComputeDashboardInput {
  scopeMode: DashboardScopeMode;
  scopeBrandId: string | null;
  todayIsoDate: string;
  brands: readonly Brand[];
  totalCatalogInfluencers: number;
  brandLinks: readonly RawDashboardBrandInfluencer[];
  outreachRecords: readonly RawDashboardOutreachRecord[];
  influencersById: ReadonlyMap<string, RawDashboardInfluencer>;
  campaigns: readonly RawDashboardCampaign[];
  messages: readonly RawDashboardMessageMeta[];
  aiGenerationsCount: number;
  auditLogs: readonly RawDashboardAuditLog[];
}

export function computeSafeRatePercent(
  numerator: number,
  denominator: number
): number | null {
  if (denominator <= 0 || numerator < 0) return null;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

function buildConversionRate(
  label: string,
  numerator: number,
  denominator: number,
  definition: string
): DashboardConversionRate {
  return {
    label,
    numerator,
    denominator,
    ratePercent: computeSafeRatePercent(numerator, denominator),
    definition,
  };
}

/**
 * Pure deterministic analytics computation from real organization-scoped
 * Supabase records. Avoids double-counting shared creators and handles zero
 * denominators safely without fabricating mock data.
 */
export function computeDashboardAnalytics(
  input: ComputeDashboardInput
): DashboardAnalyticsSnapshot {
  const brandsById = new Map(input.brands.map((b) => [b.id, b]));
  const activeRelById = new Map<string, RawDashboardBrandInfluencer>();

  // Exclude archived brand-influencer relationships consistently
  for (const rel of input.brandLinks) {
    if (rel.status !== "archived") {
      activeRelById.set(rel.id, rel);
    }
  }

  const allActiveOutreach = input.outreachRecords.filter((rec) =>
    activeRelById.has(rec.brandInfluencerId)
  );

  // Per-brand unique creator sets & outreach aggregates (always computed across org brands)
  const brandCreatorSets = new Map<string, Set<string>>();
  const brandOutreachLists = new Map<string, RawDashboardOutreachRecord[]>();
  for (const b of input.brands) {
    brandCreatorSets.set(b.id, new Set<string>());
    brandOutreachLists.set(b.id, []);
  }

  for (const rel of activeRelById.values()) {
    const set = brandCreatorSets.get(rel.brandId);
    if (set) set.add(rel.influencerId);
  }

  for (const rec of allActiveOutreach) {
    const list = brandOutreachLists.get(rec.brandId);
    if (list) list.push(rec);
  }

  const brandOutreachCounts: Record<string, number> = {};
  const brandPerformance: DashboardBrandPerformance[] = input.brands.map(
    (brand) => {
      const recs = brandOutreachLists.get(brand.id) ?? [];
      brandOutreachCounts[brand.id] = recs.length;

      let contacted = 0;
      let responded = 0;
      let interested = 0;
      let collaborating = 0;

      for (const r of recs) {
        if (CONTACTED_OUTREACH_STATUSES.has(r.status)) contacted += 1;
        if (RESPONDED_OUTREACH_STATUSES.has(r.status)) responded += 1;
        if (r.status === "interested") interested += 1;
        if (r.status === "collaborating") collaborating += 1;
      }

      return {
        brandId: brand.id,
        brandName: brand.name,
        brandSlug: brand.slug,
        industry: brand.industry ?? null,
        uniqueInfluencers: brandCreatorSets.get(brand.id)?.size ?? 0,
        totalOutreach: recs.length,
        contactedCount: contacted,
        respondedCount: responded,
        interestedCount: interested,
        collaboratingCount: collaborating,
        responseRatePercent: computeSafeRatePercent(responded, contacted),
      };
    }
  );

  // Scoped records for current view (Active Brand vs All Brands)
  const scopedOutreach =
    input.scopeMode === "brand" && input.scopeBrandId
      ? allActiveOutreach.filter((r) => r.brandId === input.scopeBrandId)
      : allActiveOutreach;

  const scopedOutreachIdSet = new Set(scopedOutreach.map((r) => r.id));

  const scopeBrand =
    input.scopeMode === "brand" && input.scopeBrandId
      ? brandsById.get(input.scopeBrandId) ?? null
      : null;

  // Avoid double-counting shared influencers in All Brands mode
  const totalInfluencers =
    input.scopeMode === "brand" && input.scopeBrandId
      ? brandCreatorSets.get(input.scopeBrandId)?.size ?? 0
      : input.totalCatalogInfluencers;

  // Stage counts across all 9 canonical statuses
  const statusCounts = new Map<CanonicalOutreachStatus, number>();
  for (const st of DASHBOARD_OUTREACH_STATUSES) {
    statusCounts.set(st, 0);
  }

  let outreachSentCount = 0;
  let respondedCount = 0;
  let positiveInterestTotalCount = 0;

  for (const rec of scopedOutreach) {
    statusCounts.set(rec.status, (statusCounts.get(rec.status) ?? 0) + 1);
    if (CONTACTED_OUTREACH_STATUSES.has(rec.status)) outreachSentCount += 1;
    if (RESPONDED_OUTREACH_STATUSES.has(rec.status)) respondedCount += 1;
    if (POSITIVE_INTEREST_OUTREACH_STATUSES.has(rec.status)) {
      positiveInterestTotalCount += 1;
    }
  }

  const totalOutreachRecords = scopedOutreach.length;
  const pipelineBreakdown: DashboardPipelineStageStat[] =
    DASHBOARD_OUTREACH_STATUSES.map((st) => {
      const count = statusCounts.get(st) ?? 0;
      const percentage =
        totalOutreachRecords > 0
          ? Number(((count / totalOutreachRecords) * 100).toFixed(1))
          : 0;
      return { status: st, count, percentage };
    });

  const interestedCount = statusCounts.get("interested") ?? 0;
  const collaboratingCount = statusCounts.get("collaborating") ?? 0;
  const currentlyInSentStageCount = statusCounts.get("sent") ?? 0;

  // Message counts within scope
  let loggedSentMessagesCount = 0;
  let draftMessagesCount = 0;
  let approvedMessagesCount = 0;
  const sentMessagesByDate = new Map<string, number>();

  for (const msg of input.messages) {
    if (!scopedOutreachIdSet.has(msg.outreachRecordId)) continue;
    if (msg.status === "sent") {
      loggedSentMessagesCount += 1;
      if (msg.sentAt) {
        const day = msg.sentAt.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
          sentMessagesByDate.set(day, (sentMessagesByDate.get(day) ?? 0) + 1);
        }
      }
    } else if (msg.status === "draft") {
      draftMessagesCount += 1;
    } else if (msg.status === "approved") {
      approvedMessagesCount += 1;
    }
  }

  // Follow-ups categorized by next_follow_up_date vs todayIsoDate
  const overdue: DashboardFollowUpItem[] = [];
  const dueToday: DashboardFollowUpItem[] = [];
  const upcoming: DashboardFollowUpItem[] = [];

  for (const rec of scopedOutreach) {
    if (!rec.nextFollowUpDate) continue;
    const inf = input.influencersById.get(rec.influencerId);
    const brand = brandsById.get(rec.brandId);
    if (!inf || !brand) continue;

    const bucket: DashboardFollowUpItem["bucket"] =
      rec.nextFollowUpDate < input.todayIsoDate
        ? "overdue"
        : rec.nextFollowUpDate === input.todayIsoDate
        ? "due_today"
        : "upcoming";

    const item: DashboardFollowUpItem = {
      outreachRecordId: rec.id,
      brandId: rec.brandId,
      brandName: brand.name,
      influencerId: rec.influencerId,
      influencerName: inf.name,
      influencerHandle: inf.handle,
      status: rec.status,
      nextFollowUpDate: rec.nextFollowUpDate,
      bucket,
    };

    if (bucket === "overdue") overdue.push(item);
    else if (bucket === "due_today") dueToday.push(item);
    else upcoming.push(item);
  }

  const sortFollowUps = (a: DashboardFollowUpItem, b: DashboardFollowUpItem) => {
    const cmp = a.nextFollowUpDate.localeCompare(b.nextFollowUpDate);
    return cmp !== 0 ? cmp : a.influencerName.localeCompare(b.influencerName);
  };
  overdue.sort(sortFollowUps);
  dueToday.sort(sortFollowUps);
  upcoming.sort(sortFollowUps);

  // Scoped campaigns performance
  const scopedCampaigns =
    input.scopeMode === "brand" && input.scopeBrandId
      ? input.campaigns.filter((c) => c.brandId === input.scopeBrandId)
      : input.campaigns;

  const campaignPerformance: DashboardCampaignPerformance[] = scopedCampaigns.map(
    (camp) => {
      const matching = scopedOutreach.filter((r) => r.campaignId === camp.id);
      let contacted = 0;
      let responded = 0;
      let collab = 0;
      for (const r of matching) {
        if (CONTACTED_OUTREACH_STATUSES.has(r.status)) contacted += 1;
        if (RESPONDED_OUTREACH_STATUSES.has(r.status)) responded += 1;
        if (r.status === "collaborating") collab += 1;
      }

      return {
        id: camp.id,
        brandId: camp.brandId,
        brandName: brandsById.get(camp.brandId)?.name ?? "Brand",
        name: camp.name,
        status: camp.status,
        budget: camp.budget,
        outreachCount: matching.length,
        contactedCount: contacted,
        respondedCount: responded,
        collaboratingCount: collab,
      };
    }
  );

  // Recent Activity & Real Time-Series Activity from audit_logs + sent_at
  const outreachById = new Map(scopedOutreach.map((r) => [r.id, r]));
  const statusChangesByDate = new Map<string, number>();
  const recentActivity: DashboardRecentActivityItem[] = [];

  const sortedAudit = [...input.auditLogs].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  for (const log of sortedAudit) {
    const rec = outreachById.get(log.entityId);
    if (!rec) continue;

    const day = log.createdAt.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      statusChangesByDate.set(day, (statusChangesByDate.get(day) ?? 0) + 1);
    }

    if (recentActivity.length < 15) {
      const inf = input.influencersById.get(rec.influencerId);
      const brand = brandsById.get(rec.brandId);
      if (inf && brand) {
        recentActivity.push({
          id: log.id,
          outreachRecordId: rec.id,
          influencerName: inf.name,
          influencerHandle: inf.handle,
          brandName: brand.name,
          oldStatus: log.oldStatus,
          newStatus: log.newStatus,
          timestamp: log.createdAt,
        });
      }
    }
  }

  const allActivityDays = Array.from(
    new Set([...statusChangesByDate.keys(), ...sentMessagesByDate.keys()])
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(-14);

  const dailyActivity: DashboardDailyActivityPoint[] = allActivityDays.map(
    (date) => ({
      date,
      statusChanges: statusChangesByDate.get(date) ?? 0,
      messagesSent: sentMessagesByDate.get(date) ?? 0,
    })
  );

  return {
    scopeMode: input.scopeMode,
    scopeBrandId: scopeBrand?.id ?? null,
    scopeBrandName: scopeBrand?.name ?? null,
    totalInfluencers,
    totalCatalogInfluencers: input.totalCatalogInfluencers,
    totalOutreachRecords,
    outreachSentCount,
    currentlyInSentStageCount,
    loggedSentMessagesCount,
    draftMessagesCount,
    approvedMessagesCount,
    aiGenerationsCount: input.aiGenerationsCount,
    interestedCount,
    collaboratingCount,
    positiveInterestTotalCount,
    respondedCount,
    followUpsDueCount: overdue.length + dueToday.length,
    overdueFollowUpsCount: overdue.length,
    dueTodayFollowUpsCount: dueToday.length,
    upcomingFollowUpsCount: upcoming.length,
    pipelineBreakdown,
    conversionRates: {
      contactToResponse: buildConversionRate(
        "Contact-to-Response Rate",
        respondedCount,
        outreachSentCount,
        "Creators who replied, showed interest, declined, or are collaborating divided by total contacted outreach."
      ),
      responseToInterest: buildConversionRate(
        "Response-to-Interest Rate",
        positiveInterestTotalCount,
        respondedCount,
        "Interested or collaborating creators divided by total creators who responded."
      ),
      interestToCollaboration: buildConversionRate(
        "Interest-to-Collaboration Rate",
        collaboratingCount,
        positiveInterestTotalCount,
        "Active collaborations divided by total positive-interest creators (interested + collaborating)."
      ),
    },
    brandPerformance,
    campaignPerformance,
    followUps: {
      overdue,
      dueToday,
      upcoming,
    },
    dailyActivity,
    recentActivity,
    brandOutreachCounts,
    totalActiveOutreachAcrossBrands: allActiveOutreach.length,
  };
}
