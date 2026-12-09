import * as React from "react";
import { TrendingUp, Building2, BarChart3 } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type {
  DashboardBrandPerformance,
  DashboardConversionRate,
  DashboardDailyActivityPoint,
} from "@/types";

interface PerformanceAnalyticsProps {
  conversionRates: {
    contactToResponse: DashboardConversionRate;
    responseToInterest: DashboardConversionRate;
    interestToCollaboration: DashboardConversionRate;
  };
  brandPerformance: DashboardBrandPerformance[];
  dailyActivity: DashboardDailyActivityPoint[];
  activeBrandId: string | null;
  scopeMode: "brand" | "all";
}

function ConversionRateCard({ rate }: { rate: DashboardConversionRate }) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/15 p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          {rate.label}
        </span>
        <TrendingUp className="size-3.5 text-foreground shrink-0" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold font-mono text-foreground">
          {rate.ratePercent !== null ? `${rate.ratePercent.toFixed(1)}%` : "—"}
        </span>
        <span className="text-[11px] font-mono text-muted-foreground">
          ({rate.numerator} / {rate.denominator})
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        {rate.definition}
      </p>
    </div>
  );
}

export function PerformanceAnalytics({
  conversionRates,
  brandPerformance,
  dailyActivity,
  activeBrandId,
  scopeMode,
}: PerformanceAnalyticsProps) {
  const maxDailyEvents = React.useMemo(() => {
    let max = 1;
    for (const day of dailyActivity) {
      const total = day.statusChanges + day.messagesSent;
      if (total > max) max = total;
    }
    return max;
  }, [dailyActivity]);

  return (
    <div className="flex flex-col gap-6">
      {/* Conversion Funnel Rates */}
      <Card className="border-border/80 bg-card shadow-xs">
        <CardHeader className="p-5 pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold text-foreground">
            Conversion Performance
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Real funnel conversion rates derived from canonical outreach
            statuses (zero denominators shown as —)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <ConversionRateCard rate={conversionRates.contactToResponse} />
          <ConversionRateCard rate={conversionRates.responseToInterest} />
          <ConversionRateCard rate={conversionRates.interestToCollaboration} />
        </CardContent>
      </Card>

      {/* Brand-wise Performance + Time-Based Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 border-border/80 bg-card shadow-xs overflow-hidden">
          <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground">
                Brand-Wise Outreach Performance
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Creator rosters and outreach conversion across agency brands
              </CardDescription>
            </div>
            <Building2 className="size-4 text-muted-foreground" />
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            {brandPerformance.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No brands configured for your organization.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-muted-foreground font-medium">
                    <th className="py-2.5 px-4">Brand</th>
                    <th className="py-2.5 px-3 text-right">Creators</th>
                    <th className="py-2.5 px-3 text-right">Contacted</th>
                    <th className="py-2.5 px-3 text-right">Responded</th>
                    <th className="py-2.5 px-3 text-right">Collab</th>
                    <th className="py-2.5 px-4 text-right">Resp. Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {brandPerformance.map((brand) => {
                    const isFocused =
                      scopeMode === "brand" && activeBrandId === brand.brandId;
                    return (
                      <tr
                        key={brand.brandId}
                        className={
                          isFocused ? "bg-accent/70" : "hover:bg-muted/20"
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {brand.brandName}
                            </span>
                            {isFocused && (
                              <Badge
                                variant="default"
                                className="text-[9px] px-1.5 py-0"
                              >
                                Active
                              </Badge>
                            )}
                          </div>
                          {brand.industry && (
                            <span className="text-[10px] text-muted-foreground">
                              {brand.industry}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-medium">
                          {brand.uniqueInfluencers}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {brand.contactedCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {brand.respondedCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-foreground font-bold">
                          {brand.collaboratingCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {brand.responseRatePercent !== null
                            ? `${brand.responseRatePercent.toFixed(1)}%`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 border-border/80 bg-card shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground">
                Outreach Activity Over Time
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Logged status transitions &amp; manual sends by date
              </CardDescription>
            </div>
            <BarChart3 className="size-4 text-muted-foreground" />
          </CardHeader>

          <CardContent className="p-5">
            {dailyActivity.length === 0 ? (
              <div className="py-6 flex flex-col items-center justify-center text-center gap-2">
                <p className="text-xs font-medium text-foreground">
                  No historical outreach events logged yet
                </p>
                <p className="text-[11px] text-muted-foreground max-w-xs">
                  Real activity bars appear automatically as outreach statuses
                  change (<code className="font-mono">audit_logs</code>) or
                  sent DMs are confirmed (<code className="font-mono">sent_at</code>).
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-primary inline-block" />
                    Status changes
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-emerald-500 inline-block" />
                    Messages sent
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {dailyActivity.map((day) => {
                    const statusPct =
                      (day.statusChanges / maxDailyEvents) * 100;
                    const sentPct = (day.messagesSent / maxDailyEvents) * 100;
                    return (
                      <div
                        key={day.date}
                        className="flex items-center gap-3 text-[11px]"
                      >
                        <span className="w-20 shrink-0 font-mono text-muted-foreground">
                          {day.date}
                        </span>
                        <div className="flex-1 h-3 rounded bg-muted/50 overflow-hidden flex">
                          {day.statusChanges > 0 && (
                            <div
                              className="h-full bg-primary"
                              style={{ width: `${Math.max(4, statusPct)}%` }}
                              title={`${day.statusChanges} status updates`}
                            />
                          )}
                          {day.messagesSent > 0 && (
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${Math.max(4, sentPct)}%` }}
                              title={`${day.messagesSent} sent messages`}
                            />
                          )}
                        </div>
                        <span className="w-16 shrink-0 text-right font-mono text-foreground">
                          {day.statusChanges} / {day.messagesSent}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
