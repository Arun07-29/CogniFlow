import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { OutreachStatusBadge } from "@/app/(dashboard)/outreach/outreach-status-badge";
import type {
  CanonicalOutreachStatus,
  DashboardPipelineStageStat,
  DashboardScopeMode,
} from "@/types";

const STAGE_BAR_COLORS: Record<CanonicalOutreachStatus, string> = {
  not_contacted: "bg-muted-foreground/45",
  draft_ready: "bg-amber-500",
  sent: "bg-indigo-500",
  seen: "bg-sky-500",
  replied: "bg-cyan-500",
  interested: "bg-emerald-500",
  not_interested: "bg-rose-500",
  follow_up_needed: "bg-orange-500",
  collaborating: "bg-primary",
};

interface PipelineBreakdownProps {
  stages: DashboardPipelineStageStat[];
  totalOutreachRecords: number;
  scopeMode: DashboardScopeMode;
  scopeName: string;
}

export function PipelineBreakdown({
  stages,
  totalOutreachRecords,
  scopeMode,
  scopeName,
}: PipelineBreakdownProps) {
  const outreachHref =
    scopeMode === "all" ? "/outreach?scope=all" : "/outreach";

  return (
    <Card className="border-border/80 bg-card shadow-xs">
      <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between border-b border-border/50">
        <div>
          <CardTitle className="text-sm font-semibold text-foreground">
            9-Stage Outreach Pipeline Breakdown
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Distribution across all canonical{" "}
            <code className="font-mono">outreach_status</code> values in{" "}
            {scopeName}
          </CardDescription>
        </div>
        <Link
          href={outreachHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline"
        >
          Manage Outreach
          <ArrowUpRight className="size-3" />
        </Link>
      </CardHeader>

      <CardContent className="p-5">
        {totalOutreachRecords === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Layers className="size-4" />
            </div>
            <p className="text-xs font-medium text-foreground">
              No outreach records in {scopeName} yet
            </p>
            <p className="text-[11px] text-muted-foreground max-w-sm">
              Associate creators with this brand in Influencers to initialize
              outreach tracking across the 9-stage pipeline.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-3.5">
            {stages.map((stage) => (
              <div
                key={stage.status}
                className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/15 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <OutreachStatusBadge status={stage.status} />
                  <div className="flex items-baseline gap-1.5 font-mono text-xs">
                    <span className="font-bold text-foreground">
                      {stage.count}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      ({stage.percentage.toFixed(1)}%)
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${STAGE_BAR_COLORS[stage.status]}`}
                    style={{
                      width: `${Math.min(100, Math.max(stage.count > 0 ? 2 : 0, stage.percentage))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
