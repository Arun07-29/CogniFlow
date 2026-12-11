"use client";

import * as React from "react";
import { useState, useMemo } from "react";
import {
  Search,
  ExternalLink,
  X,
  Users,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatShowcaseShortDate } from "@/lib/showcase-distribution";
import { normalizeUrl, sanitizeHandle } from "@/lib/showcase-url";

export { normalizeUrl, sanitizeHandle };

export interface ShowcaseInfluencer {
  name: string;
  handle: string;
  profile_url: string;
  brand_name: string;
  added_at?: string | null;
}

interface InfluencerDirectoryProps {
  influencers: ShowcaseInfluencer[];
  brandNames?: string[];
}

function getBrandBadgeDetails(brandName: string) {
  const label = brandName || "Unassigned";
  const isUnassigned = label.toLowerCase() === "unassigned";
  return {
    label,
    badgeClass: isUnassigned
      ? "border-border bg-muted text-muted-foreground"
      : "border-foreground/20 bg-primary/20 text-foreground font-semibold",
    avatarClass: isUnassigned
      ? "bg-muted text-muted-foreground"
      : "bg-primary text-primary-foreground",
    borderAccent: "hover:border-foreground/40",
  };
}

function getInitials(name: string): string {
  if (!name) return "CF";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function InfluencerDirectory({
  influencers = [],
  brandNames = [],
}: InfluencerDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  // Available brand tabs
  const brandsList = useMemo(() => {
    const foundBrands = Array.from(
      new Set(
        influencers.map((inf) => inf.brand_name).filter(Boolean)
      )
    );
    return Array.from(new Set([...brandNames, ...foundBrands]));
  }, [influencers, brandNames]);

  // Brand count map
  const brandCounts = useMemo(() => {
    const counts: Record<string, number> = { all: influencers.length };
    for (const inf of influencers) {
      const b = inf.brand_name || "Unassigned";
      counts[b] = (counts[b] || 0) + 1;
    }
    return counts;
  }, [influencers]);

  const normalizedInfluencers = useMemo(
    () =>
      influencers.map((item) => ({
        name: item.name.toLowerCase(),
        handle: item.handle.toLowerCase().replace(/^@/, ""),
        brand: item.brand_name.toLowerCase(),
      })),
    [influencers]
  );
  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@/, "");
  const normalizedSelectedBrand = selectedBrand.toLowerCase();

  // Filtered influencers
  const filteredInfluencers = useMemo(() => {
    return influencers.filter((_, index) => {
      const normalized = normalizedInfluencers[index];
      const matchesBrand =
        selectedBrand === "all" ||
        normalized.brand === normalizedSelectedBrand;

      const matchesSearch =
        !normalizedQuery ||
        normalized.name.includes(normalizedQuery) ||
        normalized.handle.includes(normalizedQuery);

      return matchesBrand && matchesSearch;
    });
  }, [
    influencers,
    normalizedInfluencers,
    normalizedQuery,
    normalizedSelectedBrand,
    selectedBrand,
  ]);

  // Reset to page 1 whenever search query or brand filter changes
  const handleBrandChange = (brand: string) => {
    setSelectedBrand(brand);
    setCurrentPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedBrand("all");
    setCurrentPage(1);
  };

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredInfluencers.length / itemsPerPage));
  const paginatedInfluencers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredInfluencers.slice(start, start + itemsPerPage);
  }, [filteredInfluencers, currentPage, itemsPerPage]);

  return (
    <Card className="border-2 border-black bg-white shadow-xs overflow-hidden p-0 gap-0 ring-0">
      <CardHeader className="p-5 bg-primary text-black border-b-2 border-black rounded-none flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-bold text-black">
              Public Influencer Directories
            </CardTitle>
            <Badge
              variant="outline"
              className="text-[10px] px-2 py-0.5 border-black bg-black text-primary font-semibold"
            >
              {influencers.length} Total
            </Badge>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-black self-start sm:self-auto">
            <Users className="size-3.5 text-black" />
            <span>
              Showing {filteredInfluencers.length} of {influencers.length} creators
            </span>
          </div>
        </div>

        {/* Search Bar & Brand Filter Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 pt-1">
          {/* Search Input */}
          <div className="relative w-full md:w-72 lg:w-80 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-black" />
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Search by creator name or @handle..."
              aria-label="Search public influencer directory"
              className="w-full rounded-lg border-2 border-black bg-white py-2 pl-9 pr-9 text-xs font-medium text-black caret-black placeholder:text-neutral-500 appearance-none focus:outline-none focus:ring-2 focus:ring-black/30 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-black hover:text-black/70 rounded transition-colors"
                title="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Brand Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 w-full md:flex-1 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleBrandChange("all")}
              className={`h-auto min-h-8 py-1 text-xs font-semibold px-2.5 max-w-full whitespace-normal gap-1.5 border-black ${
                selectedBrand === "all"
                  ? "bg-black text-primary hover:bg-black/90 hover:text-primary"
                  : "bg-white text-black hover:bg-black/10"
              }`}
            >
              <span>All Brands</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  selectedBrand === "all"
                    ? "bg-primary text-black"
                    : "bg-neutral-200 text-black"
                }`}
              >
                {brandCounts["all"] || 0}
              </span>
            </Button>

            {brandsList.map((brand) => {
              const isSelected =
                selectedBrand.toLowerCase() === brand.toLowerCase();
              const count = brandCounts[brand] || 0;

              return (
                <Button
                  key={brand}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleBrandChange(brand)}
                  className={`h-auto min-h-8 py-1 text-xs font-semibold px-2.5 max-w-full whitespace-normal text-left gap-1.5 border-black ${
                    isSelected
                      ? "bg-black text-primary hover:bg-black/90 hover:text-primary"
                      : "bg-white text-black hover:bg-black/10"
                  }`}
                >
                  <span>{brand}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isSelected
                        ? "bg-primary text-black"
                        : "bg-neutral-200 text-black"
                    }`}
                  >
                    {count}
                  </span>
                </Button>
              );
            })}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5 bg-white">
        {/* Empty State */}
        {filteredInfluencers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-black rounded-xl bg-neutral-50 gap-2">
            <Filter className="size-8 text-black mb-1" />
            <span className="text-sm font-bold text-black">
              {influencers.length === 0
                ? "No creators available"
                : "No creators found"}
            </span>
            <p className="text-xs font-medium text-black/80 max-w-sm">
              {influencers.length === 0
                ? "Public directory records are synchronized cleanly. No creator profiles are currently available."
                : `We couldn't find any creators matching "${searchQuery}" ${
                    selectedBrand !== "all" ? `under ${selectedBrand}` : ""
                  }.`}
            </p>
            {influencers.length > 0 && (searchQuery || selectedBrand !== "all") && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="mt-2 text-xs font-semibold border-black text-black"
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedInfluencers.map((inf, idx) => {
                const brandDetails = getBrandBadgeDetails(inf.brand_name);
                const profileUrl = normalizeUrl(inf.profile_url, inf.handle);
                const displayHandle = inf.handle.startsWith("@")
                  ? inf.handle
                  : `@${inf.handle}`;
                const addedDateLabel = formatShowcaseShortDate(inf.added_at);

                return (
                  <div
                    key={`${inf.handle}-${idx}`}
                    className="flex flex-col justify-between p-4 rounded-xl border-2 border-black bg-white hover:bg-primary/10 transition-all shadow-2xs group"
                  >
                    {/* Top Row: Avatar & Brand Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar */}
                        <div
                          className={`size-10 shrink-0 rounded-full border border-black ${brandDetails.avatarClass} flex items-center justify-center font-bold text-xs shadow-xs`}
                        >
                          {getInitials(inf.name)}
                        </div>

                        {/* Name & Handle */}
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-bold text-black truncate">
                            {inf.name}
                          </span>
                          <span className="text-xs font-mono text-black/80 truncate">
                            {displayHandle}
                          </span>
                        </div>
                      </div>

                      {/* Brand Badge & Addition Date */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Badge
                          variant="outline"
                          className="text-[10px] px-2 py-0.5 shrink-0 border-black bg-primary text-black font-semibold"
                        >
                          {brandDetails.label}
                        </Badge>
                        {addedDateLabel && (
                          <span className="text-[10px] font-medium text-black/75 whitespace-nowrap">
                            {addedDateLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action: Instagram Profile URL Link */}
                    <div className="mt-4 pt-3 border-t border-black flex items-center justify-between">
                      <span className="text-[11px] font-medium text-black flex items-center gap-1">
                        <svg
                          className="size-3.5 fill-current"
                          viewBox="0 0 24 24"
                        >
                          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                        </svg>
                        <span>Instagram Profile</span>
                      </span>

                      <a
                        href={profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-black hover:underline transition-colors focus:outline-none"
                      >
                        <span>Open Profile</span>
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t-2 border-black text-xs font-medium text-black">
                <span>
                  Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                  {Math.min(currentPage * itemsPerPage, filteredInfluencers.length)} of{" "}
                  {filteredInfluencers.length} creators
                </span>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-2 text-xs gap-1 border-black text-black"
                  >
                    <ChevronLeft className="size-3.5" />
                    <span>Prev</span>
                  </Button>

                  <div className="flex items-center gap-1 px-1 flex-wrap justify-center">
                    {Array.from({ length: totalPages })
                      .map((_, i) => i + 1)
                      .filter(
                        (pageNum) =>
                          pageNum === 1 ||
                          pageNum === totalPages ||
                          Math.abs(pageNum - currentPage) <= 1
                      )
                      .map((pageNum, idx, arr) => {
                        const prev = arr[idx - 1];
                        const showEllipsis = prev !== undefined && pageNum - prev > 1;
                        return (
                          <React.Fragment key={pageNum}>
                            {showEllipsis && (
                              <span className="px-1 text-xs text-black">
                                …
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(pageNum)}
                              className={`size-7 rounded-md text-xs font-bold border transition-colors ${
                                currentPage === pageNum
                                  ? "bg-primary text-black border-black shadow-2xs"
                                  : "border-transparent text-black hover:border-black hover:bg-neutral-100"
                              }`}
                            >
                              {pageNum}
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="h-8 px-2 text-xs gap-1 border-black text-black"
                  >
                    <span>Next</span>
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

