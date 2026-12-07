import * as React from "react";
import Link from "next/link";

// Calls Supabase RPC at request time — opt out of static shell prerender
// validation so Next.js does not error during build.
export const instant = false;
import {
  Layers,
  ShieldCheck,
  Users,
  Building2,
  Megaphone,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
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
    industry: string;
    influencer_count: number;
    active_campaigns: number;
  }>;
  pipeline_summary: Record<string, number>;
  campaign_progress: {
    total_campaigns: number;
    active_campaigns: number;
    completed_campaigns: number;
  };
  completed_milestones: Array<{
    milestone: string;
    status: string;
  }>;
  influencer_directory: ShowcaseInfluencer[];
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
  completed_milestones: [],
  influencer_directory: [],
};

const PIPELINE_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  not_contacted: { label: "Not Contacted", color: "text-muted-foreground bg-muted/60" },
  draft_ready: { label: "Draft Ready", color: "text-amber-600 bg-amber-500/10 border-amber-500/20" },
  sent: { label: "Sent (Instagram)", color: "text-blue-600 bg-blue-500/10 border-blue-500/20" },
  seen: { label: "Seen", color: "text-indigo-600 bg-indigo-500/10 border-indigo-500/20" },
  replied: { label: "Replied", color: "text-purple-600 bg-purple-500/10 border-purple-500/20" },
  interested: { label: "Interested", color: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20" },
  not_interested: { label: "Not Interested", color: "text-rose-600 bg-rose-500/10 border-rose-500/20" },
  follow_up_needed: { label: "Follow-Up Needed", color: "text-orange-600 bg-orange-500/10 border-orange-500/20" },
  collaborating: { label: "Collaborating", color: "text-primary bg-primary/10 border-primary/20" },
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
        completed_milestones: Array.isArray(rpcData.completed_milestones)
          ? rpcData.completed_milestones
          : [],
        influencer_directory: Array.isArray(rpcData.influencer_directory)
          ? rpcData.influencer_directory
          : [],
      };
      if (showcaseData.project_status === "Pending Initialization") {
        showcaseUnavailableReason =
          "The agency organization is not yet provisioned in Supabase. No metrics are available.";
      }
    } else {
      showcaseUnavailableReason =
        "Public showcase RPC returned no data. No metrics are available.";
    }
  } catch {
    showcaseData = EMPTY_SHOWCASE_DATA;
    showcaseUnavailableReason =
      "Unable to reach Supabase showcase service right now. Showing zeroed uninitialized state.";
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col">
      {/* Top Public Header */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border/80 bg-background/80 px-4 md:px-8 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <Layers className="size-4.5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight text-foreground">
              CogniFlow
            </span>
            <Badge
              variant="outline"
              className="text-[10px] px-2 py-0.5 border-primary/30 bg-primary/5 text-primary flex items-center gap-1"
            >
              <ShieldCheck className="size-3" />
              Public Progress Showcase
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-block text-[11px] text-muted-foreground">
            Teammate Read-Only View
          </span>
          <Link href="/login">
            <Button size="sm" variant="outline" className="text-xs gap-1.5 h-8">
              <span>Admin Login</span>
              <ArrowRight className="size-3" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Content Showcase */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 flex flex-col gap-8">
        {showcaseUnavailableReason && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            {showcaseUnavailableReason}
          </div>
        )}

        {/* Banner Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl border border-border/80 bg-linear-to-r from-card via-card to-muted/20 shadow-xs">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
                Outreach Pipeline Progress
              </span>
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px]"
              >
                {showcaseData.project_status}
              </Badge>
            </div>
            <p className="text-xs md:text-sm text-muted-foreground max-w-2xl">
              Live aggregated metrics for the CogniFlow influencer outreach operations managing{" "}
              <strong className="text-foreground">LA GLAMOR</strong>,{" "}
              <strong className="text-foreground">Nukh</strong>, and{" "}
              <strong className="text-foreground">Rinks</strong>. All individual creator contacts and
              pitch messages remain confidential.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
            <Clock className="size-3.5" />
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
          <Card className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Creators
              </CardTitle>
              <Users className="size-4 text-primary" />
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {showcaseData.total_influencers}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">Cataloged across active workspaces</p>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Client Workspaces
              </CardTitle>
              <Building2 className="size-4 text-primary" />
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {showcaseData.brand_breakdowns.length}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">LA GLAMOR, Nukh, Rinks</p>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active Campaigns
              </CardTitle>
              <Megaphone className="size-4 text-primary" />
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

          <Card className="border-border/80 bg-card shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Outreach Velocity
              </CardTitle>
              <TrendingUp className="size-4 text-emerald-500" />
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {Object.values(showcaseData.pipeline_summary).reduce((a, b) => a + b, 0)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">Total thread records in pipeline</p>
            </CardContent>
          </Card>
        </div>

        {/* Brand Workspace Breakdown */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Brand Workspace Roster Progress</h2>
            <span className="text-xs text-muted-foreground">Aggregated creator & campaign distribution</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {showcaseData.brand_breakdowns.length === 0 ? (
              <Card className="md:col-span-3 border-border/80 bg-card shadow-xs">
                <CardContent className="p-6 text-center text-xs text-muted-foreground">
                  No brand workspace breakdown data available yet.
                </CardContent>
              </Card>
            ) : (
              showcaseData.brand_breakdowns.map((brand) => (
              <Card key={brand.brand_slug} className="border-border/80 bg-card shadow-xs">
                <CardHeader className="p-5 pb-3 border-b border-border/50">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold text-foreground">
                      {brand.brand_name}
                    </CardTitle>
                    <Badge variant="outline" className="text-[10px]">
                      {brand.industry}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs font-mono text-muted-foreground">
                    slug: {brand.brand_slug}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 flex flex-col gap-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Associated Creators</span>
                    <span className="font-semibold text-foreground">{brand.influencer_count}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Active Campaigns</span>
                    <span className="font-semibold text-foreground">{brand.active_campaigns}</span>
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
        />

        {/* Pipeline Summary */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold text-foreground">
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
                    className="flex flex-col gap-1 p-3 rounded-lg border border-border/70 bg-muted/20"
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

        {/* Milestone Roadmap */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold text-foreground">
              Platform Engineering Milestones
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Development phases verified against the approved implementation roadmap
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-3">
            {showcaseData.completed_milestones.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No milestone records published yet.
              </div>
            ) : (
              showcaseData.completed_milestones.map((m, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/10 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className={`size-4 ${
                      m.status === "Completed" ? "text-emerald-500" : "text-amber-500"
                    }`}
                  />
                  <span className="font-medium text-foreground">{m.milestone}</span>
                </div>
                <Badge
                  variant="outline"
                  className={
                    m.status === "Completed"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  }
                >
                  {m.status}
                </Badge>
              </div>
              ))
            )}
          </CardContent>
        </Card>
      </main>

      {/* Public Footer */}
      <footer className="border-t border-border/70 py-6 px-4 md:px-8 bg-muted/10 text-center text-xs text-muted-foreground mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>CogniFlow MVP • Confidential Progress Showcase for Agency Stakeholders</span>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-foreground transition-colors flex items-center gap-1">
              <span>Administrator Portal</span>
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
