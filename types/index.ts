// =============================================================================
// CogniFlow — Shared TypeScript Types
// All shared interfaces and types used across the application.
// These types define the shape of data throughout the system.
// When we connect a real database, these will match our DB schema exactly.
// =============================================================================

// ---------------------------------------------------------------------------
// Organization & Workspace types
// An Organization is an agency. A Brand is a workspace within that agency.
// ---------------------------------------------------------------------------

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

export interface Brand {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  websiteUrl?: string;
  logoUrl?: string;
  industry?: string;
  voiceGuidelines?: string;
  collaborationTerms?: string;
  createdAt: string;
}

export interface BrandWorkspaceSummary extends Brand {
  campaignCount: number;
}

// ---------------------------------------------------------------------------
// Campaign types
// A Campaign belongs to a Brand and contains multiple influencer outreach tasks.
// ---------------------------------------------------------------------------

export type CampaignStatus = "draft" | "active" | "paused" | "completed";

export interface Campaign {
  id: string;
  brandId: string;
  name: string;
  status: CampaignStatus;
  startDate?: string;
  endDate?: string;
  budget?: number;
  influencerCount: number;
  messagesGenerated: number;
  messagesSent: number;
  createdAt: string;
}

export interface CampaignCrmRecord {
  id: string;
  organizationId: string;
  brandId: string;
  brandName: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
  budget: number | null;
  startDate: string | null;
  endDate: string | null;
  outreachCount: number;
  draftCount: number;
  sentCount: number;
  collaboratingCount: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Influencer types
// An Influencer is a content creator we want to reach out to.
// ---------------------------------------------------------------------------

export type Platform = "instagram" | "youtube" | "tiktok" | "twitter" | "linkedin";

export interface Influencer {
  id: string;
  name: string;
  handle: string;
  platform: Platform;
  followerCount: number;
  engagementRate: number;
  niche: string;
  profileUrl?: string;
  avatarUrl?: string;
  email?: string;
  location?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Canonical v4.2 Influencer CRM & Relationship Types
// Matches public.influencers, public.brand_influencers, and public.outreach_records
// ---------------------------------------------------------------------------

export type CanonicalOutreachStatus =
  | "not_contacted"
  | "draft_ready"
  | "sent"
  | "seen"
  | "replied"
  | "interested"
  | "not_interested"
  | "follow_up_needed"
  | "collaborating";

export type BrandInfluencerStatus =
  | "active"
  | "vetted"
  | "on_hold"
  | "archived";

export interface InfluencerBrandLink {
  id: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  status: BrandInfluencerStatus;
  fitScore: number | null;
  fitRationale: string | null;
  internalNotes: string | null;
  outreachRecordId: string | null;
  outreachStatus: CanonicalOutreachStatus | null;
}

export interface InfluencerCrmRecord {
  id: string;
  organizationId: string;
  name: string;
  handle: string;
  normalizedHandle: string;
  profileUrl: string;
  niche: string | null;
  location: string | null;
  email: string | null;
  followerCount: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  engagementRate: number | null;
  metricsSource: string | null;
  metricsVerifiedAt: string | null;
  metricsNotes: string | null;
  generalNotes: string | null;
  createdAt: string;
  updatedAt: string;
  brandLinks: InfluencerBrandLink[];
}

// ---------------------------------------------------------------------------
// Excel Import & Import Job Tracking Types (v4.2 import_jobs)
// ---------------------------------------------------------------------------

export type ImportStatus = "pending" | "processing" | "completed" | "failed";

export interface ImportColumnMapping {
  name: string;
  handle: string;
  profileUrl: string | null;
  niche: string | null;
  location: string | null;
  email: string | null;
  followerCount: string | null;
  avgLikes: string | null;
  avgComments: string | null;
  engagementRate: string | null;
  metricsSource: string | null;
  generalNotes: string | null;
  internalNotes: string | null;
  fitScore: string | null;
  outreachStatus: string | null;
  outreachSent: string | null;
  outreachSeen: string | null;
  outreachReplied: string | null;
  outreachInterested: string | null;
  outreachNotInterested: string | null;
  outreachFollowUp: string | null;
  outreachCollaborating: string | null;
}

export type ExcelRowClassification =
  | "valid_new"
  | "valid_link_existing"
  | "duplicate_in_file"
  | "duplicate_existing_brand"
  | "invalid";

export type ExcelOutreachDetectionState =
  | "no_status_info"
  | "detected"
  | "review_required"
  | "manual_override";

export type OutreachMappingColumnKey =
  | "outreachStatus"
  | "outreachSent"
  | "outreachSeen"
  | "outreachReplied"
  | "outreachInterested"
  | "outreachNotInterested"
  | "outreachFollowUp"
  | "outreachCollaborating";

export interface ExcelOutreachSignal {
  columnKey: OutreachMappingColumnKey;
  columnHeader: string;
  rawValue: string;
  parsedKind: "positive" | "negative" | "explicit_status" | "date" | "ambiguous";
  mappedStatus: CanonicalOutreachStatus | null;
}

export interface ExcelDetectedOutreachColumn {
  key: OutreachMappingColumnKey;
  label: string;
  header: string;
}

export interface ExcelPreviewRow {
  rowNumber: number;
  rawName: string;
  rawHandle: string;
  rawProfileUrl: string;
  normalizedHandle: string | null;
  resolvedProfileUrl: string | null;
  classification: ExcelRowClassification;
  reason: string | null;
  existingOutreachStatus: CanonicalOutreachStatus | null;
  detectedOutreachStatus: CanonicalOutreachStatus;
  outreachDetectionState: ExcelOutreachDetectionState;
  outreachSignals: ExcelOutreachSignal[];
  outreachReason: string | null;
  willUpdateExistingStatus: boolean;
}

export interface ExcelPreviewSummary {
  totalRows: number;
  validNewCount: number;
  validLinkExistingCount: number;
  duplicateInFileCount: number;
  duplicateExistingBrandCount: number;
  invalidCount: number;
  detectedOutreachColumns: ExcelDetectedOutreachColumn[];
  outreachStatusCounts: Record<CanonicalOutreachStatus, number>;
  withOutreachStatusCount: number;
  noOutreachStatusCount: number;
  manualReviewCount: number;
  existingStatusUpdateCount: number;
  rows: ExcelPreviewRow[];
}

export interface ImportIssueEntry {
  rowNumber: number;
  name: string;
  handle: string;
  reason: string;
}

export interface ImportJobErrorLog {
  errors?: ImportIssueEntry[];
  duplicates?: ImportIssueEntry[];
  manualReviewItems?: ImportIssueEntry[];
  summary?: {
    createdNewCount: number;
    linkedExistingCount: number;
    duplicateInFileCount: number;
    duplicateExistingBrandCount: number;
    outreachStatusesImportedCount?: number;
    existingStatusesUpdatedCount?: number;
    manualReviewCount?: number;
    noStatusInfoCount?: number;
    outreachStatusCounts?: Partial<Record<CanonicalOutreachStatus, number>>;
  };
}

export interface ImportJobRecord {
  id: string;
  organizationId: string;
  brandId: string | null;
  brandName: string | null;
  fileName: string;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  errorRows: number;
  status: ImportStatus;
  errorLog: ImportJobErrorLog | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportExecutionReport {
  jobId: string;
  brandName: string;
  fileName: string;
  status: ImportStatus;
  totalRows: number;
  createdNewCount: number;
  linkedExistingCount: number;
  importedRows: number;
  duplicateInFileCount: number;
  duplicateExistingBrandCount: number;
  duplicateRows: number;
  errorRows: number;
  outreachStatusesImportedCount: number;
  existingStatusesUpdatedCount: number;
  manualReviewCount: number;
  noStatusInfoCount: number;
  outreachStatusCounts: Record<CanonicalOutreachStatus, number>;
  errors: ImportIssueEntry[];
  duplicates: ImportIssueEntry[];
  manualReviewItems: ImportIssueEntry[];
}

// ---------------------------------------------------------------------------
// Outreach types
// An OutreachRecord tracks the status of a message sent to an influencer.
// ---------------------------------------------------------------------------

export type OutreachStatus = "pending" | "sent" | "opened" | "replied" | "declined";

export interface OutreachRecord {
  id: string;
  campaignId: string;
  influencerId: string;
  influencerName: string;
  influencerHandle: string;
  status: OutreachStatus;
  messageSentAt?: string;
  repliedAt?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Canonical v4.2 Outreach Tracking & Message History Types
// Matches public.outreach_records, public.outreach_messages, public.campaigns,
// and public.audit_logs
// ---------------------------------------------------------------------------

export type OutreachMessageType = "initial_outreach" | "follow_up";
export type MessageState = "draft" | "approved" | "sent";
export type OutreachScopeMode = "brand" | "all";
export type OutreachSortOption =
  | "status_updated_desc"
  | "follow_up_asc"
  | "name_asc"
  | "created_desc";

export interface OutreachCampaignSummary {
  id: string;
  brandId: string;
  name: string;
  status: CampaignStatus;
}

export interface OutreachMessageRecord {
  id: string;
  organizationId: string;
  outreachRecordId: string;
  aiGenerationId: string | null;
  messageType: OutreachMessageType;
  sequenceNumber: number;
  body: string;
  status: MessageState;
  approvedAt: string | null;
  approvedBy: string | null;
  sentAt: string | null;
  sentBy: string | null;
  sentCopy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OutreachAuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  oldStatus: CanonicalOutreachStatus | null;
  newStatus: CanonicalOutreachStatus | null;
  createdAt: string;
}

export interface OutreachPipelineRecord {
  id: string;
  organizationId: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  influencerId: string;
  influencerName: string;
  influencerHandle: string;
  influencerNormalizedHandle: string;
  influencerProfileUrl: string;
  influencerNiche: string | null;
  followerCount: number | null;
  brandInfluencerId: string;
  brandInfluencerStatus: BrandInfluencerStatus;
  fitScore: number | null;
  campaignId: string | null;
  campaignName: string | null;
  status: CanonicalOutreachStatus;
  statusUpdatedAt: string;
  statusUpdatedBy: string | null;
  nextFollowUpDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  draftCount: number;
  approvedCount: number;
  sentCount: number;
  latestMessageStatus: MessageState | null;
  latestMessageType: OutreachMessageType | null;
  latestMessageSentAt: string | null;
}

// ---------------------------------------------------------------------------
// Phase 3: AI Message Studio & Provenance Types (v4.2 ai_generations)
// ---------------------------------------------------------------------------

export type AiProviderId =
  | "gemini"
  | "groq"
  | "ollama"
  | "openai"
  | "anthropic";
export type AiProviderSelection = "auto" | AiProviderId;
export type AiMessageTone = "friendly" | "professional" | "premium";

export interface AiProviderModelOption {
  id: string;
  label: string;
}

export type AiProviderRole = "primary" | "fallback" | "local" | "optional";

export interface AiProviderAvailability {
  provider: AiProviderId;
  label: string;
  role: AiProviderRole;
  envVarName: string;
  isConfigured: boolean;
  defaultModel: string;
  models: AiProviderModelOption[];
  unavailableReason?: string;
}

export interface AiStructuredGenerationOutput {
  message: string;
  relevanceAngle: string;
  factsUsed: string[];
  cautions: string[];
  tone: AiMessageTone;
  messageType: OutreachMessageType;
}

export interface AiGenerationHistoryRecord {
  id: string;
  organizationId: string;
  brandId: string;
  influencerId: string;
  outreachRecordId: string;
  provider: string;
  model: string;
  promptVersion: string;
  rawOutput: string;
  structuredOutput: AiStructuredGenerationOutput | null;
  generatedBy: string | null;
  createdAt: string;
  fallbackUsed?: boolean;
  fallbackFromProvider?: AiProviderId | null;
  fallbackReason?: string | null;
}

export interface AiStudioCreatorOption {
  outreachRecordId: string;
  brandInfluencerId: string;
  brandId: string;
  influencerId: string;
  name: string;
  handle: string;
  normalizedHandle: string;
  profileUrl: string;
  niche: string | null;
  location: string | null;
  followerCount: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  engagementRate: number | null;
  generalNotes: string | null;
  fitScore: number | null;
  fitRationale: string | null;
  internalNotes: string | null;
  campaignId: string | null;
  outreachStatus: CanonicalOutreachStatus;
  messageCount: number;
}

// ---------------------------------------------------------------------------
// Dashboard / Metrics types
// Used for the dashboard overview cards.
// ---------------------------------------------------------------------------

export interface DashboardMetric {
  label: string;
  value: string | number;
  detail?: string;
  change?: string;
  trend?: "up" | "down" | "neutral";
}

export type DashboardScopeMode = "brand" | "all";

export interface DashboardConversionRate {
  label: string;
  numerator: number;
  denominator: number;
  ratePercent: number | null;
  definition: string;
}

export interface DashboardPipelineStageStat {
  status: CanonicalOutreachStatus;
  count: number;
  percentage: number;
}

export interface DashboardBrandPerformance {
  brandId: string;
  brandName: string;
  brandSlug: string;
  industry: string | null;
  uniqueInfluencers: number;
  totalOutreach: number;
  contactedCount: number;
  respondedCount: number;
  interestedCount: number;
  collaboratingCount: number;
  responseRatePercent: number | null;
}

export interface DashboardCampaignPerformance {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  status: CampaignStatus;
  budget: number | null;
  outreachCount: number;
  contactedCount: number;
  respondedCount: number;
  collaboratingCount: number;
}

export interface DashboardFollowUpItem {
  outreachRecordId: string;
  brandId: string;
  brandName: string;
  influencerId: string;
  influencerName: string;
  influencerHandle: string;
  status: CanonicalOutreachStatus;
  nextFollowUpDate: string;
  bucket: "overdue" | "due_today" | "upcoming";
}

export interface DashboardDailyActivityPoint {
  date: string;
  statusChanges: number;
  messagesSent: number;
}

export interface DashboardRecentActivityItem {
  id: string;
  outreachRecordId: string;
  influencerName: string;
  influencerHandle: string;
  brandName: string;
  oldStatus: CanonicalOutreachStatus | null;
  newStatus: CanonicalOutreachStatus | null;
  timestamp: string;
}

export interface DashboardAnalyticsSnapshot {
  scopeMode: DashboardScopeMode;
  scopeBrandId: string | null;
  scopeBrandName: string | null;
  totalInfluencers: number;
  totalCatalogInfluencers: number;
  totalOutreachRecords: number;
  outreachSentCount: number;
  currentlyInSentStageCount: number;
  loggedSentMessagesCount: number;
  draftMessagesCount: number;
  approvedMessagesCount: number;
  aiGenerationsCount: number;
  interestedCount: number;
  collaboratingCount: number;
  positiveInterestTotalCount: number;
  respondedCount: number;
  followUpsDueCount: number;
  overdueFollowUpsCount: number;
  dueTodayFollowUpsCount: number;
  upcomingFollowUpsCount: number;
  pipelineBreakdown: DashboardPipelineStageStat[];
  conversionRates: {
    contactToResponse: DashboardConversionRate;
    responseToInterest: DashboardConversionRate;
    interestToCollaboration: DashboardConversionRate;
  };
  brandPerformance: DashboardBrandPerformance[];
  campaignPerformance: DashboardCampaignPerformance[];
  followUps: {
    overdue: DashboardFollowUpItem[];
    dueToday: DashboardFollowUpItem[];
    upcoming: DashboardFollowUpItem[];
  };
  dailyActivity: DashboardDailyActivityPoint[];
  recentActivity: DashboardRecentActivityItem[];
  brandOutreachCounts: Record<string, number>;
  totalActiveOutreachAcrossBrands: number;
}

// ---------------------------------------------------------------------------
// Navigation types
// Used to define the sidebar navigation items.
// ---------------------------------------------------------------------------

export interface NavItem {
  label: string;
  href: string;
  icon: string; // Lucide icon name
  badge?: string | number;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

// ---------------------------------------------------------------------------
// UI helper types
// Generic utility types reused throughout UI components.
// ---------------------------------------------------------------------------

export type PropsWithChildren<T = object> = T & {
  children: React.ReactNode;
};

