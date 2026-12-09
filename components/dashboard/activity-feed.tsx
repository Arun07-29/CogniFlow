import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, History } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OutreachStatusBadge } from "@/app/(dashboard)/outreach/outreach-status-badge";
import { cn } from "@/lib/utils";
import type { DashboardRecentActivityItem, DashboardScopeMode } from "@/types";

interface ActivityFeedProps {
  activities: DashboardRecentActivityItem[];
  scopeMode: DashboardScopeMode;
  className?: string;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ActivityFeed({
  activities,
  scopeMode,
  className,
}: ActivityFeedProps) {
  const outreachHref =
    scopeMode === "all" ? "/outreach?scope=all" : "/outreach";

  return (
    <Card className={cn("border-border/80 bg-card shadow-xs", className)}>
      <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between border-b border-border/50">
        <div>
          <CardTitle className="text-sm font-semibold text-foreground">
            Recent Outreach Activity
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Automated status transition trail from{" "}
            <code className="font-mono">audit_logs</code>
          </CardDescription>
        </div>
        <Link
          href={outreachHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline"
        >
          Pipeline
          <ArrowUpRight className="size-3" />
        </Link>
      </CardHeader>

      <CardContent className="p-0 divide-y divide-border/50">
        {activities.length === 0 ? (
          <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <History className="size-4" />
            </div>
            <p className="text-xs font-medium text-foreground">
              No outreach status transitions recorded yet
            </p>
            <p className="text-[11px] text-muted-foreground max-w-sm">
              When outreach statuses are manually updated (for example{" "}
              <code className="font-mono">not_contacted → sent</code>), database
              triggers automatically log safe transition entries here.
            </p>
          </div>
        ) : (
          activities.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 p-4 transition-colors hover:bg-muted/30"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold text-xs">
                  {item.influencerName.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="truncate text-xs font-semibold text-foreground">
                      {item.influencerName}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground font-mono">
                      {item.influencerHandle}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {item.brandName}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-muted-foreground mt-0.5">
                    {formatDateTime(item.timestamp)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {item.oldStatus ? (
                  <OutreachStatusBadge status={item.oldStatus} />
                ) : (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    —
                  </span>
                )}
                <span className="text-xs text-muted-foreground">→</span>
                {item.newStatus ? (
                  <OutreachStatusBadge status={item.newStatus} />
                ) : (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    —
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
