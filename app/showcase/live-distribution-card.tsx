"use client";

import * as React from "react";
import { ExternalLink, X, Users, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  SHOWCASE_PIPELINE_STATUSES,
  computeBrandPipelineCounts,
  filterShowcaseOutreachItems,
  formatShowcaseShortDate,
  type ShowcaseOutreachItem,
} from "@/lib/showcase-distribution";
import { normalizeUrl } from "@/lib/showcase-url";

interface LiveDistributionCardProps {
  pipelineSummary: Record<string, number>;
  outreachItems: ShowcaseOutreachItem[];
  brandNames: string[];
}

export function LiveDistributionCard({
  pipelineSummary,
  outreachItems,
  brandNames,
}: LiveDistributionCardProps) {
  const [selectedBrand, setSelectedBrand] = React.useState<string>("all");
  const [activeStatusKey, setActiveStatusKey] = React.useState<string | null>(
    null
  );

  const filterBrands = React.useMemo(() => {
    const fromItems = outreachItems.map((item) => item.brand_name).filter(Boolean);
    return Array.from(new Set([...brandNames, ...fromItems]));
  }, [brandNames, outreachItems]);

  const countsByStatus = React.useMemo(
    () =>
      computeBrandPipelineCounts(outreachItems, pipelineSummary, selectedBrand),
    [outreachItems, pipelineSummary, selectedBrand]
  );

  const activeStatusDef = React.useMemo(
    () =>
      SHOWCASE_PIPELINE_STATUSES.find((s) => s.key === activeStatusKey) ?? null,
    [activeStatusKey]
  );

  const modalItems = React.useMemo(() => {
    if (!activeStatusKey) return [];
    return filterShowcaseOutreachItems(
      outreachItems,
      selectedBrand,
      activeStatusKey
    );
  }, [outreachItems, selectedBrand, activeStatusKey]);

  React.useEffect(() => {
    if (!activeStatusKey) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveStatusKey(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeStatusKey]);

  const selectedBrandLabel =
    selectedBrand === "all" ? "All Brands" : selectedBrand;

  return (
    <>
      <Card className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0">
        <CardHeader className="p-5 bg-primary text-black border-b-2 border-black rounded-none flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <CardTitle className="text-base font-bold text-black">
                Manual Outreach — Live Distribution
              </CardTitle>
              <CardDescription className="text-xs font-medium text-black/85">
                Current progress across all 9 canonical outreach pipeline statuses
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] font-bold border-black bg-black text-primary self-start sm:self-auto"
            >
              Live Distribution
            </Badge>
          </div>

          {filterBrands.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5 pt-1"
              role="group"
              aria-label="Filter live outreach distribution by brand"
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
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {SHOWCASE_PIPELINE_STATUSES.map((def) => {
              const count = countsByStatus[def.key] || 0;
              return (
                <button
                  key={def.key}
                  type="button"
                  onClick={() => setActiveStatusKey(def.key)}
                  className="flex flex-col items-start gap-1 p-3 rounded-lg border-2 border-black bg-neutral-50 text-left transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black cursor-pointer"
                >
                  <span className="text-[11px] font-semibold text-black truncate w-full">
                    {def.label}
                  </span>
                  <span className="text-xl font-bold tracking-tight text-black">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Interactive Category Detail Modal */}
      {activeStatusDef && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="showcase-distribution-modal-title"
          onClick={() => setActiveStatusKey(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-black bg-white text-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b-2 border-black bg-primary p-4 sm:p-5">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="showcase-distribution-modal-title"
                    className="text-base sm:text-lg font-bold text-black"
                  >
                    {activeStatusDef.label}
                  </h3>
                  <Badge
                    variant="outline"
                    className="text-[11px] font-bold border-black bg-black text-primary"
                  >
                    {selectedBrandLabel}
                  </Badge>
                </div>
                <p className="text-xs font-semibold text-black/85 flex items-center gap-1.5">
                  <Users className="size-3.5 shrink-0" />
                  <span>
                    {modalItems.length}{" "}
                    {modalItems.length === 1 ? "influencer" : "influencers"} matching
                  </span>
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => setActiveStatusKey(null)}
                aria-label="Close category details"
                className="border-black bg-white text-black hover:bg-black hover:text-primary shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {modalItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-black bg-neutral-50 p-8 text-center gap-2">
                  <Users className="size-7 text-black" />
                  <p className="text-sm font-bold text-black">
                    No influencers in {activeStatusDef.label}
                  </p>
                  <p className="text-xs font-medium text-black/80 max-w-sm">
                    {selectedBrand === "all"
                      ? `There are currently no active outreach records with status "${activeStatusDef.label}".`
                      : `No creators under ${selectedBrand} are currently in "${activeStatusDef.label}" status.`}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {modalItems.map((item) => {
                    const displayHandle = item.handle.startsWith("@")
                      ? item.handle
                      : `@${item.handle}`;
                    const profileUrl = normalizeUrl(
                      item.profile_url,
                      item.handle
                    );
                    const formattedDate = formatShowcaseShortDate(
                      item.status_date
                    );

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-black bg-white p-3.5 hover:bg-neutral-50 transition-colors"
                      >
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-black truncate">
                              {item.influencer_name}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] font-semibold border-black bg-primary/40 text-black"
                            >
                              {item.brand_name}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-black/80">
                            <span className="font-mono">{displayHandle}</span>
                            <span className="inline-flex items-center gap-1 font-medium text-black">
                              <Calendar className="size-3 shrink-0" />
                              <span>
                                {activeStatusDef.dateLabel}:{" "}
                                {formattedDate ?? "Unavailable"}
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold border-black bg-neutral-100 text-black"
                          >
                            {activeStatusDef.label}
                          </Badge>

                          <a
                            href={profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-black bg-primary px-2.5 py-1 text-xs font-bold text-black hover:bg-black hover:text-primary transition-colors"
                          >
                            <span>Open Profile</span>
                            <ExternalLink className="size-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end border-t-2 border-black bg-neutral-100 px-4 py-3 sm:px-5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveStatusKey(null)}
                className="border-black bg-white text-black font-semibold hover:bg-black hover:text-primary"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
