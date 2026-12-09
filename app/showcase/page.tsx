import * as React from "react";
import Link from "next/link";

// Calls Supabase RPC at request time — opt out of static shell prerender
// validation so Next.js does not error during build.
export const instant = false;
import {
  Users,
  Building2,
  Megaphone,
  ArrowRight,
  TrendingUp,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/layout/brand-logo";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeShowcaseBrandDailyProgress,
  normalizeShowcaseDateWiseProgress,
  type ShowcaseBrandDailyProgressRow,
  type ShowcaseDailyProgressRow,
} from "@/lib/showcase-progress";
import { DateWiseProgressCard } from "./date-wise-progress-card";
import {
  InfluencerDirectory,
  type ShowcaseInfluencer,
} from "./influencer-directory";

interface ShowcaseData {
  project_status: string;
  generated_at: string;
  total_influencers: number;
  brand_breakdowns: Array<{
    brand_name: string;
    brand_slug: string;
    industry: string | null;
    influencer_count: number;
    active_campaigns: number;
  }>;
  pipeline_summary: Record<string, number>;
  campaign_progress: {
    total_campaigns: number;
    active_campaigns: number;
    completed_campaigns: number;
  };
  influencer_directory: ShowcaseInfluencer[];
  date_wise_progress: ShowcaseDailyProgressRow[];
  date_wise_brand_progress: ShowcaseBrandDailyProgressRow[];
}

const EMPTY_SHOWCASE_DATA: ShowcaseData = {
  project_status: "Pending Initialization",
  generated_at: "",
  total_influencers: 0,
  brand_breakdowns: [],
  pipeline_summary: {
    not_contacted: 0,
    draft_ready: 0,
    sent: 0,
    seen: 0,
    replied: 0,
    interested: 0,
    not_interested: 0,
    follow_up_needed: 0,
    collaborating: 0,
  },
  campaign_progress: {
    total_campaigns: 0,
    active_campaigns: 0,
    completed_campaigns: 0,
  },
  influencer_directory: [],
  date_wise_progress: [],
  date_wise_brand_progress: [],
};

const PIPELINE_STATUS_LABELS: Record<string, { label: string }> = {
  not_contacted: { label: "Not Contacted" },
  draft_ready: { label: "Draft Ready" },
  sent: { label: "Sent (Instagram)" },
  seen: { label: "Seen" },
  replied: { label: "Replied" },
  interested: { label: "Interested" },
  not_interested: { label: "Not Interested" },
  follow_up_needed: { label: "Follow-Up Needed" },
  collaborating: { label: "Collaborating" },
};

export default async function ShowcasePage() {
  let showcaseData: ShowcaseData = EMPTY_SHOWCASE_DATA;
  let showcaseUnavailableReason: string | null = null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_showcase_data");

    if (error) {
      showcaseUnavailableReason =
        "Live showcase metrics could not be loaded right now. Showing empty initialized state without placeholder metrics.";
    } else if (data && typeof data === "object") {
      const rpcData = data as Partial<ShowcaseData>;
      showcaseData = {
        ...EMPTY_SHOWCASE_DATA,
        ...rpcData,
        pipeline_summary: {
          ...EMPTY_SHOWCASE_DATA.pipeline_summary,
          ...(rpcData.pipeline_summary ?? {}),
        },
        campaign_progress: {
          ...EMPTY_SHOWCASE_DATA.campaign_progress,
          ...(rpcData.campaign_progress ?? {}),
        },
        brand_breakdowns: Array.isArray(rpcData.brand_breakdowns)
          ? rpcData.brand_breakdowns
          : [],
        influencer_directory: Array.isArray(rpcData.influencer_directory)
          ? rpcData.influencer_directory
          : [],
        date_wise_progress: Array.isArray(rpcData.date_wise_progress)
          ? rpcData.date_wise_progress
          : [],
        date_wise_brand_progress: Array.isArray(
          rpcData.date_wise_brand_progress
        )
          ? rpcData.date_wise_brand_progress
          : [],
      };
      if (showcaseData.project_status === "Pending Initialization") {
        showcaseUnavailableReason =
          "The agency workspace is not yet initialized. No metrics are available.";
      }
    } else {
      showcaseUnavailableReason =
        "Public showcase service returned no data. No metrics are available.";
    }
  } catch {
    showcaseData = EMPTY_SHOWCASE_DATA;
    showcaseUnavailableReason =
      "Unable to reach showcase data service right now. Showing zeroed state.";
  }

  const brandNames = showcaseData.brand_breakdowns.map((b) => b.brand_name);
  const overallDailySummary = normalizeShowcaseDateWiseProgress(
    showcaseData.date_wise_progress
  );
  const brandDailyRows = normalizeShowcaseBrandDailyProgress(
    showcaseData.date_wise_brand_progress
  );

  return (
    <div className="min-h-screen w-full bg-white text-black flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 flex h-20 w-full items-center justify-between border-b-2 border-black bg-white/95 px-4 md:px-8 backdrop-blur-md">
        <BrandLogo size="md" />

        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button
              size="sm"
              className="text-xs font-bold gap-1.5 h-9 border border-black"
            >
              <span>Admin Login</span>
              <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 flex flex-col gap-8">
        {showcaseUnavailableReason && (
          <div className="rounded-xl border-2 border-black bg-primary/25 px-4 py-3 text-xs font-semibold text-black">
            {showcaseUnavailableReason}
          </div>
        )}

        {/* Overview Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl border-2 border-black bg-white shadow-xs">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl md:text-2xl font-bold tracking-tight text-black">
                Outreach Pipeline Progress
              </span>
              <Badge
                variant="outline"
                className="text-[11px] font-bold border-black bg-primary text-black"
              >
                Live Tracker
              </Badge>
            </div>
            <p className="text-xs md:text-sm font-medium text-black/85 max-w-2xl">
              Live progress across{" "}
              {brandNames.length > 0 ? (
                <strong className="font-bold text-black">
                  {brandNames.join(", ")}
                </strong>
              ) : (
                "active brand workspaces"
              )}
              . Private creator contact details and internal notes remain confidential.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-black shrink-0">
            <Clock className="size-3.5 text-black" />
            <span>
              Updated:{" "}
              {showcaseData.generated_at
                ? new Date(showcaseData.generated_at).toLocaleDateString()
                : "Unavailable"}
            </span>
          </div>
        </div>

        {/* High-Level Aggregate KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-2 border-black bg-white shadow-xs p-0 gap-0 ring-0">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-bold text-black uppercase tracking-wider">
                Total Creators
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md border border-black bg-primary text-black">
                <Users className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-black">
                {showcaseData.total_influencers}
              </div>
              <p className="text-[11px] font-medium text-black/80 mt-1">
                Uploaded across active workspaces
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 border-black bg-white shadow-xs p-0 gap-0 ring-0">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-bold text-black uppercase tracking-wider">
                Brand Workspaces
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md border border-black bg-primary text-black">
                <Building2 className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-black">
                {showcaseData.brand_breakdowns.length}
              </div>
              <p className="text-[11px] font-medium text-black/80 mt-1 truncate">
                {brandNames.length > 0
                  ? brandNames.join(", ")
                  : "No active workspaces"}
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 border-black bg-white shadow-xs p-0 gap-0 ring-0">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-bold text-black uppercase tracking-wider">
                Active Campaigns
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md border border-black bg-primary text-black">
                <Megaphone className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-black">
                {showcaseData.campaign_progress.active_campaigns}
              </div>
              <p className="text-[11px] font-medium text-black/80 mt-1">
                Out of {showcaseData.campaign_progress.total_campaigns} total initiatives
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 border-black bg-white shadow-xs p-0 gap-0 ring-0">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-bold text-black uppercase tracking-wider">
                Outreach Completed
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md border border-black bg-primary text-black">
                <TrendingUp className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-black">
                {overallDailySummary.totalOutreachCompleted}
              </div>
              <p className="text-[11px] font-medium text-black/80 mt-1">
                Completed Instagram outreach actions
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Date-Wise Instagram Outreach Progress with Brand Filtering */}
        <DateWiseProgressCard
          overallSummary={overallDailySummary}
          brandRows={brandDailyRows}
          brandNames={brandNames}
        />

        {/* Brand Workspace Roster Progress — Structured Card & Grid */}
        <Card className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0">
          <CardHeader className="p-5 bg-primary text-black border-b-2 border-black rounded-none flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-black">
                Brand Workspace Roster Progress
              </CardTitle>
              <CardDescription className="text-xs font-medium text-black/85">
                Aggregated creator &amp; campaign distribution by brand workspace
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] font-bold border-black bg-black text-primary self-start sm:self-auto"
            >
              {showcaseData.brand_breakdowns.length} Workspaces
            </Badge>
          </CardHeader>

          <CardContent className="p-5 bg-white">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {showcaseData.brand_breakdowns.length === 0 ? (
                <div className="md:col-span-3 rounded-xl border-2 border-dashed border-black p-6 text-center text-xs font-medium text-black">
                  No brand workspace breakdown data available yet.
                </div>
              ) : (
                showcaseData.brand_breakdowns.map((brand) => (
                  <Card
                    key={brand.brand_slug}
                    className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0"
                  >
                    <CardHeader className="p-4 border-b-2 border-black bg-neutral-100 rounded-none">
                      <div className="flex items-center justify-between gap-2 w-full">
                        <CardTitle className="text-sm font-bold text-black">
                          {brand.brand_name}
                        </CardTitle>
                        {brand.industry && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold border-black bg-primary text-black shrink-0"
                          >
                            {brand.industry}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 flex flex-col gap-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-black">
                          Approached Creators
                        </span>
                        <span className="font-bold text-black">
                          {brand.influencer_count}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-black">
                          Active Campaigns
                        </span>
                        <span className="font-bold text-black">
                          {brand.active_campaigns}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Public Influencer Directories */}
        <InfluencerDirectory
          influencers={showcaseData.influencer_directory || []}
          brandNames={brandNames}
        />

        {/* Manual Outreach / Live Distribution */}
        <Card className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0">
          <CardHeader className="p-5 bg-primary text-black border-b-2 border-black rounded-none flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-black">
                Manual Outreach — Live Distribution
              </CardTitle>
              <CardDescription className="text-xs font-medium text-black/85">
                Current progress across all 9 canonical outreach pipeline statuses
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] font-bold border-black bg-black text-primary self-start sm:self-auto"
            >
              Live Distribution
            </Badge>
          </CardHeader>
          <CardContent className="p-5 bg-white">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {Object.entries(PIPELINE_STATUS_LABELS).map(([key, def]) => {
                const count = showcaseData.pipeline_summary[key] || 0;
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-1 p-3 rounded-lg border-2 border-black bg-neutral-50"
                  >
                    <span className="text-[11px] font-semibold text-black truncate">
                      {def.label}
                    </span>
                    <span className="text-xl font-bold tracking-tight text-black">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Public Footer */}
      <footer className="border-t-2 border-black py-6 px-4 md:px-8 bg-neutral-100 text-center text-xs font-medium text-black mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>Team Outreach Progress Tracker</span>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="hover:underline transition-colors flex items-center gap-1 font-bold text-black"
            >
              <span>Administrator Portal</span>
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
