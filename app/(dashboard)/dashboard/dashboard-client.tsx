"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Users,
  ClipboardList,
  Send,
  HeartHandshake,
  CheckCircle2,
  CalendarClock,
  Sparkles,
  ArrowRight,
  Building2,
  Layers,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";
import { MetricCard } from "@/components/dashboard/metric-card";
import { PipelineBreakdown } from "@/components/dashboard/pipeline-breakdown";
import { PerformanceAnalytics } from "@/components/dashboard/performance-analytics";
import { FollowUpPanel } from "@/components/dashboard/follow-up-panel";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { CampaignSummary } from "@/components/dashboard/campaign-summary";
import type { DashboardAnalyticsSnapshot, DashboardMetric } from "@/types";

interface DashboardClientProps {
  snapshot: DashboardAnalyticsSnapshot | null;
  error?: string;
}

export function DashboardClient({ snapshot, error }: DashboardClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    brands,
    activeBrand,
    isUpdating: isWorkspaceUpdating,
  } = useWorkspace();

  const [isScopePending, startScopeTransition] = React.useTransition();

  const navigateScope = React.useCallback(
    (nextScope: "brand" | "all") => {
      const targetUrl = nextScope === "all" ? `${pathname}?scope=all` : pathname;
      startScopeTransition(() => {
        router.replace(targetUrl);
      });
    },
    [pathname, router]
  );

  if (error || !snapshot) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
          Workspace Overview
        </h1>
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load live dashboard analytics from Supabase
              </span>
              <span>{error || "Unknown dashboard query error."}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isBrandTransitioning =
    snapshot.scopeMode === "brand" &&
    Boolean(activeBrand?.id) &&
    snapshot.scopeBrandId !== activeBrand?.id;

  const isSwitching =
    isWorkspaceUpdating || isScopePending || isBrandTransitioning;

  const loadedBrand =
    brands.find((b) => b.id === (activeBrand?.id ?? snapshot.scopeBrandId)) ??
    activeBrand ??
    null;

  const scopeLabel =
    snapshot.scopeMode === "brand" && loadedBrand
      ? loadedBrand.name
      : "All Brands";

  const activeBrandOutreachCount = activeBrand
    ? (snapshot.brandOutreachCounts[activeBrand.id] ?? 0)
    : 0;

  const kpiCards: Array<{
    metric: DashboardMetric;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      icon: Users,
      metric: {
        label:
          snapshot.scopeMode === "brand"
            ? `Creators in ${scopeLabel}`
            : "Total Unique Creators",
        value: snapshot.totalInfluencers.toLocaleString("en-US"),
        detail:
          snapshot.scopeMode === "brand"
            ? `Active brand associations (excluding archived)`
            : `Unique creators across organization (shared counted once)`,
      },
    },
    {
      icon: ClipboardList,
      metric: {
        label: "Total Outreach Records",
        value: snapshot.totalOutreachRecords.toLocaleString("en-US"),
        detail: `${snapshot.aiGenerationsCount} AI generations · ${snapshot.draftMessagesCount} drafts · ${snapshot.approvedMessagesCount} approved`,
      },
    },
    {
      icon: Send,
      metric: {
        label: "Outreach Sent",
        value: snapshot.outreachSentCount.toLocaleString("en-US"),
        detail: `${snapshot.currentlyInSentStageCount} in 'sent' stage · ${snapshot.loggedSentMessagesCount} confirmed DM snapshots`,
      },
    },
    {
      icon: HeartHandshake,
      metric: {
        label: "Interested Influencers",
        value: snapshot.interestedCount.toLocaleString("en-US"),
        detail: `${snapshot.positiveInterestTotalCount} total positive (including collaborating)`,
      },
    },
    {
      icon: CheckCircle2,
      metric: {
        label: "Active Collaborations",
        value: snapshot.collaboratingCount.toLocaleString("en-US"),
        detail:
          snapshot.conversionRates.interestToCollaboration.ratePercent !== null
            ? `${snapshot.conversionRates.interestToCollaboration.ratePercent}% interest-to-collaboration rate`
            : "No positive-interest creators yet",
      },
    },
    {
      icon: CalendarClock,
      metric: {
        label: "Follow-ups Due",
        value: snapshot.followUpsDueCount.toLocaleString("en-US"),
        detail: `${snapshot.overdueFollowUpsCount} overdue · ${snapshot.dueTodayFollowUpsCount} today · ${snapshot.upcomingFollowUpsCount} upcoming`,
      },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Header & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Workspace Overview
            </h1>
            <Badge
              variant={snapshot.scopeMode === "brand" ? "default" : "secondary"}
              className="text-[11px]"
            >
              {scopeLabel}
            </Badge>
            {isSwitching && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>Updating dashboard…</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {snapshot.scopeMode === "brand" && loadedBrand
              ? `Live Supabase analytics & outreach pipeline for ${loadedBrand.name}.`
              : "Agency-wide aggregated performance across all brand workspaces."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={
              snapshot.scopeMode === "all"
                ? "/influencers?scope=all"
                : "/influencers"
            }
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "text-xs h-8 gap-1.5",
            })}
          >
            <Users className="size-3.5" />
            <span>Influencer Roster</span>
          </Link>

          <Link
            href="/ai-studio"
            className={buttonVariants({
              variant: "default",
              size: "sm",
              className: "text-xs h-8 gap-1.5",
            })}
          >
            <Sparkles className="size-3.5" />
            <span>AI Studio</span>
          </Link>
        </div>
      </div>

      {/* 2. Workspace Scope Switcher (<ActiveBrand> vs All Brands) */}
      {brands.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-4 py-2.5 shadow-xs">
          <div
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
            role="tablist"
            aria-label="Dashboard workspace scope"
          >
            {activeBrand && (
              <button
                type="button"
                role="tab"
                aria-selected={snapshot.scopeMode === "brand"}
                disabled={isSwitching}
                onClick={() => navigateScope("brand")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  snapshot.scopeMode === "brand"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Building2 className="size-3.5 text-primary" />
                <span>{activeBrand.name}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                  {activeBrandOutreachCount}
                </span>
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={snapshot.scopeMode === "all"}
              disabled={isSwitching}
              onClick={() => navigateScope("all")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                snapshot.scopeMode === "all"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="size-3.5 text-primary" />
              <span>All Brands</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                {snapshot.totalActiveOutreachAcrossBrands}
              </span>
            </button>
          </div>

          <span className="text-[11px] text-muted-foreground">
            Switch brand workspaces in the sidebar or toggle All Brands for
            organization-wide metrics.
          </span>
        </div>
      )}

      {/* 3. Main KPI Grid */}
      <div
        className={`flex flex-col gap-6 transition-opacity ${
          isSwitching ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kpiCards.map((card) => (
            <MetricCard
              key={card.metric.label}
              metric={card.metric}
              icon={card.icon}
            />
          ))}
        </div>

        {/* 4. 9-Status Outreach Pipeline Visualization */}
        <PipelineBreakdown
          stages={snapshot.pipelineBreakdown}
          totalOutreachRecords={snapshot.totalOutreachRecords}
          scopeMode={snapshot.scopeMode}
          scopeName={scopeLabel}
        />

        {/* 5. Performance Analytics */}
        <PerformanceAnalytics
          conversionRates={snapshot.conversionRates}
          brandPerformance={snapshot.brandPerformance}
          dailyActivity={snapshot.dailyActivity}
          activeBrandId={activeBrand?.id ?? snapshot.scopeBrandId}
          scopeMode={snapshot.scopeMode}
        />

        {/* 6. Follow-Ups & Recent Activity */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <FollowUpPanel
            overdue={snapshot.followUps.overdue}
            dueToday={snapshot.followUps.dueToday}
            upcoming={snapshot.followUps.upcoming}
            scopeMode={snapshot.scopeMode}
          />
          <ActivityFeed
            activities={snapshot.recentActivity}
            scopeMode={snapshot.scopeMode}
          />
        </div>

        {/* 7. Campaigns & AI Studio Callout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CampaignSummary campaigns={snapshot.campaignPerformance} />
          </div>

          <Card className="lg:col-span-5 border-border/80 bg-gradient-to-br from-card to-muted/40 shadow-xs flex flex-col justify-between">
            <CardContent className="p-6 flex flex-col justify-between gap-4 h-full">
              <div className="flex items-start gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <Sparkles className="size-5" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    AI Message Personalization Studio
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Generate privacy-minimized, grounded Instagram pitches with
                    Google Gemini (primary) and Groq fallback, then approve and
                    record manual dispatch in Outreach.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border/50 text-xs">
                <span className="text-muted-foreground font-mono">
                  {snapshot.aiGenerationsCount} AI{" "}
                  {snapshot.aiGenerationsCount === 1
                    ? "generation"
                    : "generations"}{" "}
                  logged
                </span>
                <Link
                  href="/ai-studio"
                  className={buttonVariants({
                    variant: "default",
                    size: "sm",
                    className: "shrink-0 gap-1.5 text-xs h-8",
                  })}
                >
                  <span>Open Studio</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
