"use client";

import * as React from "react";
import { CalendarDays, Send, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  filterShowcaseDailyProgressByBrand,
  formatShowcaseDateLabel,
  type ShowcaseBrandDailyProgressRow,
  type ShowcaseDailySummary,
} from "@/lib/showcase-progress";

interface DateWiseProgressCardProps {
  overallSummary: ShowcaseDailySummary;
  brandRows: ShowcaseBrandDailyProgressRow[];
  brandNames: string[];
}

export function DateWiseProgressCard({
  overallSummary,
  brandRows,
  brandNames,
}: DateWiseProgressCardProps) {
  const [selectedBrand, setSelectedBrand] = React.useState<string>("all");

  const filterBrands = React.useMemo(() => {
    const fromRows = brandRows.map((r) => r.brand_name).filter(Boolean);
    return Array.from(new Set([...brandNames, ...fromRows]));
  }, [brandNames, brandRows]);

  const activeSummary = React.useMemo(
    () =>
      filterShowcaseDailyProgressByBrand(
        overallSummary,
        brandRows,
        selectedBrand
      ),
    [overallSummary, brandRows, selectedBrand]
  );

  return (
    <Card className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0">
      <CardHeader className="p-5 bg-primary text-black border-b-2 border-black rounded-none flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-black bg-black text-primary">
              <CalendarDays className="size-4" />
            </div>
            <CardTitle className="text-base font-bold text-black">
              Date-Wise Instagram Outreach Progress
            </CardTitle>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="text-[11px] gap-1 font-semibold border-black bg-white text-black"
            >
              <UserPlus className="size-3" />
              <span>Uploaded: {activeSummary.totalAdded}</span>
            </Badge>
            <Badge
              variant="outline"
              className="text-[11px] gap-1 font-semibold border-black bg-black text-primary"
            >
              <Send className="size-3" />
              <span>Outreach Done: {activeSummary.totalOutreachCompleted}</span>
            </Badge>
          </div>
        </div>

        {/* Brand Filter Bar */}
        {filterBrands.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5 pt-1"
            role="group"
            aria-label="Filter date-wise outreach progress by brand"
          >
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => setSelectedBrand("all")}
              className={`h-7 text-xs font-semibold border-black ${
                selectedBrand === "all"
                  ? "bg-black text-primary hover:bg-black/90 hover:text-primary"
                  : "bg-white text-black hover:bg-black/10"
              }`}
            >
              All Brands
            </Button>
            {filterBrands.map((brand) => {
              const isSelected =
                selectedBrand.toLowerCase() === brand.toLowerCase();
              return (
                <Button
                  key={brand}
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setSelectedBrand(brand)}
                  className={`h-7 text-xs font-semibold border-black ${
                    isSelected
                      ? "bg-black text-primary hover:bg-black/90 hover:text-primary"
                      : "bg-white text-black hover:bg-black/10"
                  }`}
                >
                  {brand}
                </Button>
              );
            })}
          </div>
        )}
      </CardHeader>

      <CardContent className="p-5 bg-white">
        {activeSummary.rows.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-black p-6 text-center text-xs font-medium text-black">
            {selectedBrand === "all"
              ? "No date-wise upload or Instagram outreach activity recorded yet."
              : `No date-wise upload or Instagram outreach activity recorded for ${selectedBrand} yet.`}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border-2 border-black">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-100 border-b-2 border-black text-[11px] font-bold uppercase tracking-wider text-black">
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
              <tbody className="divide-y divide-black">
                {activeSummary.rows.map((day) => (
                  <tr
                    key={day.date}
                    className="hover:bg-primary/15 transition-colors"
                  >
                    <td className="px-4 py-3 font-semibold text-black">
                      <div className="flex items-center gap-2">
                        <span>{formatShowcaseDateLabel(day.date)}</span>
                        <span className="text-[10px] font-mono text-black/75">
                          ({day.date})
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-black">
                      {day.influencers_added}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={
                          day.outreach_completed > 0
                            ? "inline-flex items-center rounded-md border border-black bg-primary px-2 py-0.5 font-mono font-bold text-black"
                            : "font-mono font-semibold text-black"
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
  );
}
