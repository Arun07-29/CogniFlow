import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeDashboardAnalytics,
  computeSafeRatePercent,
  DASHBOARD_OUTREACH_STATUSES,
} from "../lib/dashboard-analytics.ts";

const ORG_ID = "11111111-1111-1111-1111-111111111111";
const LA_GLAMOR_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const NUKH_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const RINKS_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";

const BRANDS = [
  {
    id: LA_GLAMOR_ID,
    organizationId: ORG_ID,
    name: "LA GLAMOR",
    slug: "la-glamor",
    industry: "Fashion & Beauty",
    createdAt: "2026-11-11T00:00:00Z",
  },
  {
    id: NUKH_ID,
    organizationId: ORG_ID,
    name: "Nukh",
    slug: "nukh",
    industry: "Food & Lifestyle",
    createdAt: "2026-11-11T00:00:00Z",
  },
  {
    id: RINKS_ID,
    organizationId: ORG_ID,
    name: "Rinks",
    slug: "rinks",
    industry: "Sports & Fitness",
    createdAt: "2026-11-11T00:00:00Z",
  },
];

const INFLUENCERS_BY_ID = new Map([
  ["inf-1", { id: "inf-1", name: "Ananya Shared", handle: "@ananya" }],
  ["inf-2", { id: "inf-2", name: "Priya Glamor", handle: "@priya" }],
  ["inf-3", { id: "inf-3", name: "Rohan Nukh", handle: "@rohan" }],
  ["inf-4", { id: "inf-4", name: "Kabir Rinks", handle: "@kabir" }],
  ["inf-5", { id: "inf-5", name: "Meera Archived", handle: "@meera" }],
]);

// Total unique catalog creators in organization = 5 (including archived or shared)
// Shared creator inf-1 is linked to BOTH LA GLAMOR and Nukh.
const BRAND_LINKS = [
  { id: "rel-1", brandId: LA_GLAMOR_ID, influencerId: "inf-1", status: "active" },
  { id: "rel-2", brandId: NUKH_ID, influencerId: "inf-1", status: "active" },
  { id: "rel-3", brandId: LA_GLAMOR_ID, influencerId: "inf-2", status: "active" },
  { id: "rel-4", brandId: NUKH_ID, influencerId: "inf-3", status: "vetted" },
  { id: "rel-5", brandId: RINKS_ID, influencerId: "inf-4", status: "active" },
  { id: "rel-6", brandId: RINKS_ID, influencerId: "inf-5", status: "archived" },
];

const OUTREACH_RECORDS = [
  {
    id: "or-1",
    brandId: LA_GLAMOR_ID,
    influencerId: "inf-1",
    brandInfluencerId: "rel-1",
    campaignId: "camp-1",
    status: "collaborating",
    statusUpdatedAt: "2026-12-06T12:00:00Z",
    nextFollowUpDate: "2026-12-10", // upcoming
  },
  {
    id: "or-2",
    brandId: NUKH_ID,
    influencerId: "inf-1",
    brandInfluencerId: "rel-2",
    campaignId: null,
    status: "interested",
    statusUpdatedAt: "2026-12-07T08:00:00Z",
    nextFollowUpDate: "2026-12-07", // due today
  },
  {
    id: "or-3",
    brandId: LA_GLAMOR_ID,
    influencerId: "inf-2",
    brandInfluencerId: "rel-3",
    campaignId: "camp-1",
    status: "sent",
    statusUpdatedAt: "2026-12-05T10:00:00Z",
    nextFollowUpDate: "2026-12-04", // overdue
  },
  {
    id: "or-4",
    brandId: NUKH_ID,
    influencerId: "inf-3",
    brandInfluencerId: "rel-4",
    campaignId: null,
    status: "not_interested",
    statusUpdatedAt: "2026-12-05T09:00:00Z",
    nextFollowUpDate: null,
  },
  {
    id: "or-5",
    brandId: RINKS_ID,
    influencerId: "inf-4",
    brandInfluencerId: "rel-5",
    campaignId: null,
    status: "not_contacted",
    statusUpdatedAt: "2026-12-01T00:00:00Z",
    nextFollowUpDate: null,
  },
  {
    id: "or-archived",
    brandId: RINKS_ID,
    influencerId: "inf-5",
    brandInfluencerId: "rel-6",
    campaignId: null,
    status: "sent",
    statusUpdatedAt: "2026-12-01T00:00:00Z",
    nextFollowUpDate: "2026-12-01",
  },
];

const CAMPAIGNS = [
  {
    id: "camp-1",
    brandId: LA_GLAMOR_ID,
    name: "Winter Lookbook",
    status: "active",
    budget: 25000,
  },
];

const MESSAGES = [
  {
    id: "msg-1",
    outreachRecordId: "or-1",
    status: "sent",
    sentAt: "2026-12-05T15:00:00Z",
  },
  {
    id: "msg-2",
    outreachRecordId: "or-3",
    status: "sent",
    sentAt: "2026-12-05T16:00:00Z",
  },
  {
    id: "msg-3",
    outreachRecordId: "or-2",
    status: "approved",
    sentAt: null,
  },
];

const AUDIT_LOGS = [
  {
    id: "log-1",
    entityId: "or-1",
    oldStatus: "interested",
    newStatus: "collaborating",
    createdAt: "2026-12-06T12:00:00Z",
  },
  {
    id: "log-2",
    entityId: "or-2",
    oldStatus: "replied",
    newStatus: "interested",
    createdAt: "2026-12-07T08:00:00Z",
  },
];

describe("Dashboard Analytics — KPI, Conversion, Scoping, & Follow-Ups", () => {
  it("computes LA GLAMOR brand-scoped KPIs, conversion rates, follow-ups, and 9-stage breakdown", () => {
    const res = computeDashboardAnalytics({
      scopeMode: "brand",
      scopeBrandId: LA_GLAMOR_ID,
      todayIsoDate: "2026-12-07",
      brands: BRANDS,
      totalCatalogInfluencers: 5,
      brandLinks: BRAND_LINKS,
      outreachRecords: OUTREACH_RECORDS,
      influencersById: INFLUENCERS_BY_ID,
      campaigns: CAMPAIGNS,
      messages: MESSAGES,
      aiGenerationsCount: 4,
      auditLogs: AUDIT_LOGS,
    });

    assert.strictEqual(res.scopeBrandName, "LA GLAMOR");
    assert.strictEqual(res.totalInfluencers, 2);
    assert.strictEqual(res.totalOutreachRecords, 2);
    assert.strictEqual(res.outreachSentCount, 2); // collaborating + sent
    assert.strictEqual(res.currentlyInSentStageCount, 1);
    assert.strictEqual(res.loggedSentMessagesCount, 2);
    assert.strictEqual(res.interestedCount, 0);
    assert.strictEqual(res.collaboratingCount, 1);
    assert.strictEqual(res.positiveInterestTotalCount, 1);
    assert.strictEqual(res.respondedCount, 1);

    // 9 canonical statuses always returned
    assert.strictEqual(res.pipelineBreakdown.length, DASHBOARD_OUTREACH_STATUSES.length);
    const collabStage = res.pipelineBreakdown.find((s) => s.status === "collaborating");
    assert.strictEqual(collabStage?.count, 1);
    assert.strictEqual(collabStage?.percentage, 50);

    // Conversion rates:
    // Contact->Response: 1 / 2 = 50%
    // Response->Interest: 1 / 1 = 100%
    // Interest->Collab: 1 / 1 = 100%
    assert.strictEqual(res.conversionRates.contactToResponse.ratePercent, 50);
    assert.strictEqual(res.conversionRates.responseToInterest.ratePercent, 100);
    assert.strictEqual(res.conversionRates.interestToCollaboration.ratePercent, 100);

    // Follow-up categorization
    assert.strictEqual(res.overdueFollowUpsCount, 1);
    assert.strictEqual(res.dueTodayFollowUpsCount, 0);
    assert.strictEqual(res.upcomingFollowUpsCount, 1);
    assert.strictEqual(res.followUpsDueCount, 1);

    // Campaign scoped cleanly
    assert.strictEqual(res.campaignPerformance.length, 1);
    assert.strictEqual(res.campaignPerformance[0].outreachCount, 2);

    // Daily activity & recent activity scoped to LA GLAMOR
    assert.strictEqual(res.recentActivity.length, 1);
    assert.strictEqual(res.recentActivity[0].influencerName, "Ananya Shared");
    assert.strictEqual(res.dailyActivity.length, 2); // 2026-12-05 (2 msgs) & 2026-12-06 (1 log)
  });

  it("aggregates All Brands without double-counting shared influencers and excludes archived records", () => {
    const res = computeDashboardAnalytics({
      scopeMode: "all",
      scopeBrandId: null,
      todayIsoDate: "2026-12-07",
      brands: BRANDS,
      totalCatalogInfluencers: 5,
      brandLinks: BRAND_LINKS,
      outreachRecords: OUTREACH_RECORDS,
      influencersById: INFLUENCERS_BY_ID,
      campaigns: CAMPAIGNS,
      messages: MESSAGES,
      aiGenerationsCount: 6,
      auditLogs: AUDIT_LOGS,
    });

    // Unique catalog creators = 5 (shared inf-1 NOT counted twice in totalInfluencers)
    assert.strictEqual(res.totalInfluencers, 5);
    // Active outreach records across brands = 5 (or-archived excluded)
    assert.strictEqual(res.totalOutreachRecords, 5);
    // Brand-wise totals reflect each brand's own links: LA GLAMOR 2, Nukh 2, Rinks 1 (archived excluded)
    assert.strictEqual(res.brandOutreachCounts[LA_GLAMOR_ID], 2);
    assert.strictEqual(res.brandOutreachCounts[NUKH_ID], 2);
    assert.strictEqual(res.brandOutreachCounts[RINKS_ID], 1);

    // Contacted: or-1(collab), or-2(interested), or-3(sent), or-4(not_interested) = 4
    // Responded: or-1(collab), or-2(interested), or-4(not_interested) = 3
    // Positive Interest: or-1(collab), or-2(interested) = 2
    // Collaborating: or-1 = 1
    assert.strictEqual(res.outreachSentCount, 4);
    assert.strictEqual(res.respondedCount, 3);
    assert.strictEqual(res.positiveInterestTotalCount, 2);
    assert.strictEqual(res.collaboratingCount, 1);
    assert.strictEqual(res.conversionRates.contactToResponse.ratePercent, 75);
    assert.strictEqual(res.conversionRates.responseToInterest.ratePercent, 66.7);
    assert.strictEqual(res.conversionRates.interestToCollaboration.ratePercent, 50);

    // Follow-ups due: 1 overdue (or-3) + 1 dueToday (or-2) = 2
    assert.strictEqual(res.followUpsDueCount, 2);
    assert.strictEqual(res.followUps.dueToday[0].influencerId, "inf-1");
  });

  it("handles zero-denominator conversion rates and empty workspace states safely", () => {
    assert.strictEqual(computeSafeRatePercent(0, 0), null);
    assert.strictEqual(computeSafeRatePercent(5, 0), null);

    const empty = computeDashboardAnalytics({
      scopeMode: "brand",
      scopeBrandId: RINKS_ID,
      todayIsoDate: "2026-12-07",
      brands: BRANDS,
      totalCatalogInfluencers: 0,
      brandLinks: [],
      outreachRecords: [],
      influencersById: new Map(),
      campaigns: [],
      messages: [],
      aiGenerationsCount: 0,
      auditLogs: [],
    });

    assert.strictEqual(empty.totalInfluencers, 0);
    assert.strictEqual(empty.totalOutreachRecords, 0);
    assert.strictEqual(empty.conversionRates.contactToResponse.ratePercent, null);
    assert.strictEqual(empty.conversionRates.responseToInterest.ratePercent, null);
    assert.strictEqual(empty.conversionRates.interestToCollaboration.ratePercent, null);
    assert.strictEqual(empty.pipelineBreakdown.length, 9);
    assert.strictEqual(empty.pipelineBreakdown[0].percentage, 0);
    assert.strictEqual(empty.dailyActivity.length, 0);
    assert.strictEqual(empty.recentActivity.length, 0);
    assert.strictEqual(empty.followUpsDueCount, 0);
  });
});
