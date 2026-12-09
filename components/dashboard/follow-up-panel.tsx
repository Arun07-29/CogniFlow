"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OutreachStatusBadge } from "@/app/(dashboard)/outreach/outreach-status-badge";
import type { DashboardFollowUpItem, DashboardScopeMode } from "@/types";

interface FollowUpPanelProps {
  overdue: DashboardFollowUpItem[];
  dueToday: DashboardFollowUpItem[];
  upcoming: DashboardFollowUpItem[];
  scopeMode: DashboardScopeMode;
}

type FollowUpTab = "due" | "upcoming";

export function FollowUpPanel({
  overdue,
  dueToday,
  upcoming,
  scopeMode,
}: FollowUpPanelProps) {
  const [tab, setTab] = React.useState<FollowUpTab>("due");
  const dueCombined = React.useMemo(
    () => [...overdue, ...dueToday],
    [overdue, dueToday]
  );

  const items = tab === "due" ? dueCombined : upcoming;
  const outreachHref =
    scopeMode === "all" ? "/outreach?scope=all" : "/outreach";

  return (
    <Card className="border-border/80 bg-card shadow-xs">
      <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold text-foreground">
              Follow-Up Schedule
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              Creators with scheduled{" "}
              <code className="font-mono">next_follow_up_date</code>
            </CardDescription>
          </div>
          <Link
            href={outreachHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline"
          >
            Open Outreach
            <ArrowUpRight className="size-3" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab("due")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              tab === "due"
                ? "border-foreground bg-primary text-primary-foreground shadow-2xs"
                : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
            }`}
          >
            <AlertTriangle className="size-3" />
            <span>Overdue &amp; Due Today</span>
            <span className="font-mono font-semibold">
              {dueCombined.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab("upcoming")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              tab === "upcoming"
                ? "border-foreground bg-primary text-primary-foreground shadow-2xs"
                : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarClock className="size-3" />
            <span>Upcoming</span>
            <span className="font-mono font-semibold">{upcoming.length}</span>
          </button>
        </div>
      </CardHeader>

      <CardContent className="p-0 divide-y divide-border/50">
        {items.length === 0 ? (
          <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <CheckCircle2 className="size-4" />
            </div>
            <p className="text-xs font-medium text-foreground">
              {tab === "due"
                ? "No overdue or today follow-ups"
                : "No upcoming follow-ups scheduled"}
            </p>
            <p className="text-[11px] text-muted-foreground max-w-sm">
              Set a <code className="font-mono">next_follow_up_date</code> inside
              any creator&apos;s outreach thread to track follow-ups here.
            </p>
          </div>
        ) : (
          items.slice(0, 8).map((item) => {
            const isOverdue = item.bucket === "overdue";
            const isDueToday = item.bucket === "due_today";
            return (
              <Link
                key={item.outreachRecordId}
                href={outreachHref}
                className="flex items-center justify-between gap-3 p-4 hover:bg-muted/30 transition-colors"
              >
                <div className="flex flex-col min-w-0 gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-foreground truncate">
                      {item.influencerName}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {item.influencerHandle}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {item.brandName}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <OutreachStatusBadge status={item.status} />
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  <span
                    className={`text-xs font-mono font-semibold ${
                      isOverdue
                        ? "text-rose-600 dark:text-rose-400"
                        : isDueToday
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-foreground"
                    }`}
                  >
                    {item.nextFollowUpDate}
                  </span>
                  <Badge
                    variant={isOverdue ? "destructive" : "secondary"}
                    className="text-[10px]"
                  >
                    {isOverdue
                      ? "Overdue"
                      : isDueToday
                      ? "Due Today"
                      : "Upcoming"}
                  </Badge>
                </div>
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
