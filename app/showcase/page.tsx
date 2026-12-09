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
  CalendarDays,
  Send,
  UserPlus,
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
  formatShowcaseDateLabel,
  normalizeShowcaseDateWiseProgress,
  type ShowcaseDailyProgressRow,
} from "@/lib/showcase-progress";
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
  const dailySummary = normalizeShowcaseDateWiseProgress(
    showcaseData.date_wise_progress
  );

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-background/95 px-4 md:px-8 backdrop-blur-md">
        <BrandLogo size="md" />

        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button size="sm" className="text-xs font-semibold gap-1.5 h-8">
              <span>Admin Login</span>
              <ArrowRight className="size-3" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 flex flex-col gap-8">
        {showcaseUnavailableReason && (
          <div className="rounded-xl border border-foreground/20 bg-accent px-4 py-3 text-xs text-foreground">
            {showcaseUnavailableReason}
          </div>
        )}

        {/* Overview Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl border border-border bg-card shadow-xs">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
                Outreach Pipeline Progress
              </span>
              <Badge variant="default" className="text-[11px] font-semibold">
                Live Tracker
              </Badge>
            </div>
            <p className="text-xs md:text-sm text-muted-foreground max-w-2xl">
              Live progress across{" "}
              {brandNames.length > 0 ? (
                <strong className="text-foreground">
                  {brandNames.join(", ")}
                </strong>
              ) : (
                "active brand workspaces"
              )}
              . Private creator contact details and internal notes remain confidential.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
            <Clock className="size-3.5 text-foreground" />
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
          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Creators
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Users className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {showcaseData.total_influencers}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Uploaded across active workspaces
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Brand Workspaces
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Building2 className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {showcaseData.brand_breakdowns.length}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                {brandNames.length > 0
                  ? brandNames.join(", ")
                  : "No active workspaces"}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active Campaigns
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Megaphone className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {showcaseData.campaign_progress.active_campaigns}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Out of {showcaseData.campaign_progress.total_campaigns} total initiatives
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Outreach Completed
              </CardTitle>
              <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <TrendingUp className="size-3.5" />
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {dailySummary.totalOutreachCompleted}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Completed Instagram outreach actions
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Date-Wise Instagram Outreach Progress */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <CalendarDays className="size-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-bold text-foreground">
                  Date-Wise Instagram Outreach Progress
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Chronological log of influencers uploaded vs. actual Instagram outreach completed each date
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="text-[11px] gap-1 font-medium">
                <UserPlus className="size-3" />
                <span>Uploaded: {dailySummary.totalAdded}</span>
              </Badge>
              <Badge variant="default" className="text-[11px] gap-1 font-semibold">
                <Send className="size-3" />
                <span>Outreach Done: {dailySummary.totalOutreachCompleted}</span>
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5">
            {dailySummary.rows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No date-wise upload or Instagram outreach activity recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">
                        Influencers Uploaded / Added
                      </th>
                      <th className="px-4 py-3 text-right">
                        Instagram Outreach Completed
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {dailySummary.rows.map((day) => (
                      <tr
                        key={day.date}
                        className="hover:bg-accent/40 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{formatShowcaseDateLabel(day.date)}</span>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              ({day.date})
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-foreground">
                          {day.influencers_added}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={
                              day.outreach_completed > 0
                                ? "inline-flex items-center rounded-md bg-primary px-2 py-0.5 font-mono font-bold text-primary-foreground"
                                : "font-mono text-muted-foreground"
                            }
                          >
                            {day.outreach_completed}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Brand Workspace Breakdown */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">
              Brand Workspace Roster Progress
            </h2>
            <span className="text-xs text-muted-foreground">
              Aggregated creator &amp; campaign distribution
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {showcaseData.brand_breakdowns.length === 0 ? (
              <Card className="md:col-span-3 border-border bg-card shadow-xs">
                <CardContent className="p-6 text-center text-xs text-muted-foreground">
                  No brand workspace breakdown data available yet.
                </CardContent>
              </Card>
            ) : (
              showcaseData.brand_breakdowns.map((brand) => (
                <Card
                  key={brand.brand_slug}
                  className="border-border bg-card shadow-xs"
                >
                  <CardHeader className="p-5 pb-3 border-b border-border/60">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-bold text-foreground">
                        {brand.brand_name}
                      </CardTitle>
                      {brand.industry && (
                        <Badge variant="secondary" className="text-[10px]">
                          {brand.industry}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Associated Creators
                      </span>
                      <span className="font-semibold text-foreground">
                        {brand.influencer_count}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Active Campaigns
                      </span>
                      <span className="font-semibold text-foreground">
                        {brand.active_campaigns}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>

        {/* Public Influencer Directory */}
        <InfluencerDirectory
          influencers={showcaseData.influencer_directory || []}
          brandNames={brandNames}
        />

        {/* Pipeline Summary */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-bold text-foreground">
              Manual Outreach Lifecycle Distribution
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Current progress across all 9 canonical outreach pipeline statuses
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {Object.entries(PIPELINE_STATUS_LABELS).map(([key, def]) => {
                const count = showcaseData.pipeline_summary[key] || 0;
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-1 p-3 rounded-lg border border-border bg-muted/20"
                  >
                    <span className="text-[11px] font-medium text-muted-foreground truncate">
                      {def.label}
                    </span>
                    <span className="text-xl font-bold tracking-tight text-foreground">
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
      <footer className="border-t border-border py-6 px-4 md:px-8 bg-muted/20 text-center text-xs text-muted-foreground mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            CogniFlow • Team Outreach Progress Tracker
          </span>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="hover:text-foreground transition-colors flex items-center gap-1 font-medium"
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
