// =============================================================================
// CogniFlow — Mock Data Layer
//
// ⚠️  MOCK DATA — NOT CONNECTED TO A REAL DATABASE
//
// This file contains clearly labeled fake data used only for the UI shell.
// In Phase 1 (database integration), this file will be replaced by real
// Supabase queries. Never treat this as a real data source.
// =============================================================================

import type {
  Organization,
  Brand,
  Campaign,
  Influencer,
  OutreachRecord,
  DashboardMetric,
} from "@/types";

// ---------------------------------------------------------------------------
// Mock Organization
// ---------------------------------------------------------------------------

export const MOCK_ORGANIZATION: Organization = {
  id: "org_mock_01",
  name: "My Agency",
  slug: "my-agency",
  createdAt: "2024-01-01T00:00:00Z",
};

// ---------------------------------------------------------------------------
// Mock Brands (Workspace Selector)
// These are the three brand workspaces for the initial UI demo.
// ---------------------------------------------------------------------------

export const MOCK_BRANDS: Brand[] = [
  {
    id: "brand_mock_01",
    organizationId: "org_mock_01",
    name: "LA GLAMOR",
    slug: "la-glamor",
    industry: "Fashion & Beauty",
    createdAt: "2024-01-15T00:00:00Z",
  },
  {
    id: "brand_mock_02",
    organizationId: "org_mock_01",
    name: "Nukh",
    slug: "nukh",
    industry: "Food & Lifestyle",
    createdAt: "2024-02-01T00:00:00Z",
  },
  {
    id: "brand_mock_03",
    organizationId: "org_mock_01",
    name: "Rinks",
    slug: "rinks",
    industry: "Sports & Fitness",
    createdAt: "2024-03-01T00:00:00Z",
  },
];

export const DEFAULT_BRAND_ID = MOCK_BRANDS[0].id;

// ---------------------------------------------------------------------------
// Mock Dashboard Metrics
// Numbers shown on the dashboard overview cards.
// ---------------------------------------------------------------------------

export const MOCK_DASHBOARD_METRICS: DashboardMetric[] = [
  {
    label: "Total Influencers",
    value: "248",
    change: "+12 this month",
    trend: "up",
  },
  {
    label: "Active Campaigns",
    value: "7",
    change: "+2 this week",
    trend: "up",
  },
  {
    label: "Messages Generated",
    value: "1,842",
    change: "+340 this week",
    trend: "up",
  },
  {
    label: "Messages Sent",
    value: "934",
    change: "+87 this week",
    trend: "up",
  },
];

// ---------------------------------------------------------------------------
// Mock Campaigns
// ---------------------------------------------------------------------------

export const MOCK_CAMPAIGNS: Campaign[] = [
  {
    id: "camp_mock_01",
    brandId: "brand_mock_01",
    name: "Summer Collection 2025",
    status: "active",
    startDate: "2025-06-01",
    endDate: "2025-08-31",
    budget: 50000,
    influencerCount: 32,
    messagesGenerated: 48,
    messagesSent: 32,
    createdAt: "2025-05-15T00:00:00Z",
  },
  {
    id: "camp_mock_02",
    brandId: "brand_mock_01",
    name: "Brand Awareness Q3",
    status: "active",
    startDate: "2025-07-01",
    endDate: "2025-09-30",
    budget: 30000,
    influencerCount: 18,
    messagesGenerated: 24,
    messagesSent: 18,
    createdAt: "2025-06-20T00:00:00Z",
  },
  {
    id: "camp_mock_03",
    brandId: "brand_mock_02",
    name: "Food Festival Collab",
    status: "active",
    startDate: "2025-07-15",
    endDate: "2025-08-15",
    budget: 20000,
    influencerCount: 14,
    messagesGenerated: 20,
    messagesSent: 14,
    createdAt: "2025-07-01T00:00:00Z",
  },
  {
    id: "camp_mock_04",
    brandId: "brand_mock_03",
    name: "Back to School Push",
    status: "draft",
    budget: 15000,
    influencerCount: 0,
    messagesGenerated: 0,
    messagesSent: 0,
    createdAt: "2025-07-10T00:00:00Z",
  },
  {
    id: "camp_mock_05",
    brandId: "brand_mock_01",
    name: "Holiday Preview 2024",
    status: "completed",
    startDate: "2024-11-01",
    endDate: "2024-12-31",
    budget: 40000,
    influencerCount: 45,
    messagesGenerated: 68,
    messagesSent: 45,
    createdAt: "2024-10-20T00:00:00Z",
  },
];

// ---------------------------------------------------------------------------
// Mock Influencers
// ---------------------------------------------------------------------------

export const MOCK_INFLUENCERS: Influencer[] = [
  {
    id: "inf_mock_01",
    name: "Priya Sharma",
    handle: "@priyasharma",
    platform: "instagram",
    followerCount: 285000,
    engagementRate: 4.2,
    niche: "Fashion & Beauty",
    createdAt: "2024-03-01T00:00:00Z",
  },
  {
    id: "inf_mock_02",
    name: "Aryan Kapoor",
    handle: "@aryankapoor",
    platform: "instagram",
    followerCount: 142000,
    engagementRate: 5.8,
    niche: "Lifestyle & Travel",
    createdAt: "2024-03-15T00:00:00Z",
  },
  {
    id: "inf_mock_03",
    name: "Meera Nair",
    handle: "@meeranair",
    platform: "youtube",
    followerCount: 520000,
    engagementRate: 3.1,
    niche: "Food & Cooking",
    createdAt: "2024-04-01T00:00:00Z",
  },
  {
    id: "inf_mock_04",
    name: "Rahul Dev",
    handle: "@rahuldev",
    platform: "instagram",
    followerCount: 89000,
    engagementRate: 6.4,
    niche: "Fitness & Sports",
    createdAt: "2024-04-10T00:00:00Z",
  },
  {
    id: "inf_mock_05",
    name: "Ananya Singh",
    handle: "@ananyasingh",
    platform: "tiktok",
    followerCount: 1200000,
    engagementRate: 7.2,
    niche: "Entertainment",
    createdAt: "2024-05-01T00:00:00Z",
  },
];

// ---------------------------------------------------------------------------
// Mock Outreach Records (Recent Activity Feed)
// ---------------------------------------------------------------------------

export const MOCK_OUTREACH_RECORDS: OutreachRecord[] = [
  {
    id: "out_mock_01",
    campaignId: "camp_mock_01",
    influencerId: "inf_mock_01",
    influencerName: "Priya Sharma",
    influencerHandle: "@priyasharma",
    status: "replied",
    messageSentAt: "2025-07-28T10:30:00Z",
    repliedAt: "2025-07-28T14:20:00Z",
    createdAt: "2025-07-28T10:00:00Z",
  },
  {
    id: "out_mock_02",
    campaignId: "camp_mock_01",
    influencerId: "inf_mock_02",
    influencerName: "Aryan Kapoor",
    influencerHandle: "@aryankapoor",
    status: "opened",
    messageSentAt: "2025-07-27T09:00:00Z",
    createdAt: "2025-07-27T09:00:00Z",
  },
  {
    id: "out_mock_03",
    campaignId: "camp_mock_02",
    influencerId: "inf_mock_05",
    influencerName: "Ananya Singh",
    influencerHandle: "@ananyasingh",
    status: "sent",
    messageSentAt: "2025-07-29T11:00:00Z",
    createdAt: "2025-07-29T11:00:00Z",
  },
  {
    id: "out_mock_04",
    campaignId: "camp_mock_03",
    influencerId: "inf_mock_03",
    influencerName: "Meera Nair",
    influencerHandle: "@meeranair",
    status: "replied",
    messageSentAt: "2025-07-26T08:00:00Z",
    repliedAt: "2025-07-26T16:45:00Z",
    createdAt: "2025-07-26T08:00:00Z",
  },
  {
    id: "out_mock_05",
    campaignId: "camp_mock_01",
    influencerId: "inf_mock_04",
    influencerName: "Rahul Dev",
    influencerHandle: "@rahuldev",
    status: "declined",
    messageSentAt: "2025-07-25T13:00:00Z",
    createdAt: "2025-07-25T13:00:00Z",
  },
];

