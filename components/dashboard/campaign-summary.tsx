import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Users, Send, CheckCircle2, Megaphone } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CampaignStatus, DashboardCampaignPerformance } from "@/types";

function getCampaignStatusBadge(status: CampaignStatus) {
  switch (status) {
    case "active":
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px]"
        >
          Active
        </Badge>
      );
    case "draft":
      return (
        <Badge
          variant="outline"
          className="border-muted bg-muted/60 text-muted-foreground text-[10px]"
        >
          Draft
        </Badge>
      );
    case "paused":
      return (
        <Badge
          variant="outline"
          className="border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px]"
        >
          Paused
        </Badge>
      );
    case "completed":
      return (
        <Badge
          variant="outline"
          className="border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]"
        >
          Completed
        </Badge>
      );
  }
}

interface CampaignSummaryProps {
  campaigns: DashboardCampaignPerformance[];
  className?: string;
}

export function CampaignSummary({ campaigns, className }: CampaignSummaryProps) {
  const visibleCampaigns = campaigns.slice(0, 5);

  return (
    <Card className={className}>
      <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between border-b border-border/50">
        <div>
          <CardTitle className="text-sm font-semibold text-foreground">
            Campaign Performance
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Optional brand initiatives linked to outreach records
          </CardDescription>
        </div>
        <Link
          href="/campaigns"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          View all
          <ArrowUpRight className="size-3" />
        </Link>
      </CardHeader>

      <CardContent className="p-0 divide-y divide-border/50">
        {visibleCampaigns.length === 0 ? (
          <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Megaphone className="size-4" />
            </div>
            <p className="text-xs font-medium text-foreground">
              No campaigns in this workspace yet
            </p>
            <p className="text-[11px] text-muted-foreground max-w-sm">
              Campaigns are optional in CogniFlow — standalone outreach works
              independently without requiring a campaign.
            </p>
          </div>
        ) : (
          visibleCampaigns.map((camp) => (
            <div
              key={camp.id}
              className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/30"
            >
              <div className="flex flex-col min-w-0 gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {camp.name}
                  </span>
                  {getCampaignStatusBadge(camp.status)}
                  <Badge variant="outline" className="text-[10px]">
                    {camp.brandName}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" />
                    {camp.outreachCount} Creators
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Send className="size-3" />
                    {camp.contactedCount} Contacted
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="size-3" />
                    {camp.collaboratingCount} Collaborating
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                {camp.budget !== null ? (
                  <div className="text-xs font-semibold text-foreground font-mono">
                    ${camp.budget.toLocaleString("en-US")}
                  </div>
                ) : (
                  <span className="text-[11px] text-muted-foreground italic">
                    No budget
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
