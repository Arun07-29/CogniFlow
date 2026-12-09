import * as React from "react";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DashboardMetric } from "@/types";

interface MetricCardProps {
  metric: DashboardMetric;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}

export function MetricCard({ metric, icon: Icon, className }: MetricCardProps) {
  const isUp = metric.trend === "up";
  const isDown = metric.trend === "down";

  return (
    <Card
      className={cn(
        "relative overflow-hidden border-border/80 bg-card shadow-xs transition-all hover:border-border",
        className
      )}
    >
      <CardContent className="p-5 flex flex-col justify-between gap-3 h-full">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground tracking-tight">
            {metric.label}
          </span>
          {Icon && (
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
              <Icon className="size-4" />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-2xl font-bold tracking-tight text-foreground font-mono">
            {metric.value}
          </span>

          {metric.detail && (
            <span className="text-[11px] text-muted-foreground leading-snug">
              {metric.detail}
            </span>
          )}

          {metric.change && (
            <div className="flex items-center gap-1.5 text-xs">
              <span
                className={cn(
                  "inline-flex items-center text-[11px] font-semibold",
                  isUp && "text-emerald-600 dark:text-emerald-400",
                  isDown && "text-rose-600 dark:text-rose-400",
                  !isUp && !isDown && "text-muted-foreground"
                )}
              >
                {isUp && <ArrowUpRight className="size-3 mr-0.5" />}
                {isDown && <ArrowDownRight className="size-3 mr-0.5" />}
                {!isUp && !isDown && <Minus className="size-3 mr-0.5" />}
                {metric.change}
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
