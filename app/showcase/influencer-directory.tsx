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
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeUrl, sanitizeHandle } from "@/lib/showcase-url";

export { normalizeUrl, sanitizeHandle };

export interface ShowcaseInfluencer {
  name: string;
  handle: string;
  profile_url: string;
  brand_name: string;
}

interface InfluencerDirectoryProps {
  influencers: ShowcaseInfluencer[];
}

function getBrandBadgeDetails(brandName: string) {
  const norm = (brandName || "").toLowerCase();
  if (norm.includes("glamor")) {
    return {
      label: "LA GLAMOR",
      badgeClass:
        "border-pink-500/30 bg-pink-500/10 text-pink-700 dark:text-pink-300",
      avatarGradient: "from-pink-500 to-rose-600",
      borderAccent: "hover:border-pink-500/40",
    };
  }
  if (norm.includes("nukh")) {
    return {
      label: "Nukh",
      badgeClass:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      avatarGradient: "from-amber-500 to-orange-600",
      borderAccent: "hover:border-amber-500/40",
    };
  }
  if (norm.includes("rinks")) {
    return {
      label: "Rinks",
      badgeClass:
        "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
      avatarGradient: "from-blue-500 to-cyan-600",
      borderAccent: "hover:border-blue-500/40",
    };
  }
  return {
    label: brandName || "Unassigned",
    badgeClass: "border-border/80 bg-muted/40 text-muted-foreground",
    avatarGradient: "from-zinc-500 to-zinc-700",
    borderAccent: "hover:border-primary/40",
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
}: InfluencerDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  // Available brand tabs
  const brandsList = useMemo(() => {
    const defaultBrands = ["LA GLAMOR", "Nukh", "Rinks"];
    const foundBrands = Array.from(
      new Set(
        influencers.map((inf) => inf.brand_name).filter(Boolean)
      )
    );
    // Combine unique brands, prioritizing standard ones first
    const combined = Array.from(new Set([...defaultBrands, ...foundBrands]));
    return combined;
  }, [influencers]);

  // Brand count map
  const brandCounts = useMemo(() => {
    const counts: Record<string, number> = { all: influencers.length };
    for (const inf of influencers) {
      const b = inf.brand_name || "Unassigned";
      counts[b] = (counts[b] || 0) + 1;
    }
    return counts;
  }, [influencers]);

  // Filtered influencers
  const filteredInfluencers = useMemo(() => {
    return influencers.filter((item) => {
      const matchesBrand =
        selectedBrand === "all" ||
        item.brand_name.toLowerCase() === selectedBrand.toLowerCase();

      const query = searchQuery.trim().toLowerCase().replace(/^@/, "");
      const cleanHandle = item.handle.toLowerCase().replace(/^@/, "");
      const cleanName = item.name.toLowerCase();

      const matchesSearch =
        !query ||
        cleanName.includes(query) ||
        cleanHandle.includes(query);

      return matchesBrand && matchesSearch;
    });
  }, [influencers, selectedBrand, searchQuery]);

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
    <Card className="border-border/80 bg-card shadow-xs">
      <CardHeader className="p-5 pb-4 border-b border-border/50 flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold text-foreground">
                Public Influencer Directory
              </CardTitle>
              <Badge
                variant="outline"
                className="text-[10px] px-2 py-0 border-primary/20 bg-primary/5 text-primary"
              >
                {influencers.length} Total
              </Badge>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Explore public roster creators across LA GLAMOR, Nukh, and Rinks. Contact details and internal notes remain strictly confidential.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground self-start sm:self-auto">
            <Users className="size-3.5 text-primary" />
            <span>
              Showing {filteredInfluencers.length} of {influencers.length} creators
            </span>
          </div>
        </div>

        {/* Search Bar & Brand Filter Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 pt-2">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Search by creator name or @handle..."
              className="w-full rounded-lg border border-border/80 bg-background/70 py-2 pl-9 pr-9 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground rounded transition-colors"
                title="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Brand Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <Button
              type="button"
              variant={selectedBrand === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => handleBrandChange("all")}
              className="h-8 text-xs px-2.5 shrink-0 gap-1.5"
            >
              <span>All Brands</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  selectedBrand === "all"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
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
                  variant={isSelected ? "default" : "outline"}
                  size="sm"
                  onClick={() => handleBrandChange(brand)}
                  className="h-8 text-xs px-2.5 shrink-0 gap-1.5"
                >
                  <span>{brand}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isSelected
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground"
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

      <CardContent className="p-5">
        {/* Empty State */}
        {filteredInfluencers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center border border-dashed border-border/80 rounded-xl bg-muted/10 gap-2">
            <Filter className="size-8 text-muted-foreground/60 mb-1" />
            <span className="text-sm font-semibold text-foreground">
              {influencers.length === 0
                ? "No creators available"
                : "No creators found"}
            </span>
            <p className="text-xs text-muted-foreground max-w-sm">
              {influencers.length === 0
                ? "Public directory records are synchronized via the Showcase RPC. No creator profiles are currently available."
                : `We couldn't find any creators matching "${searchQuery}" ${
                    selectedBrand !== "all" ? `under ${selectedBrand}` : ""
                  }.`}
            </p>
            {influencers.length > 0 && (searchQuery || selectedBrand !== "all") && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="mt-2 text-xs"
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

                return (
                  <div
                    key={`${inf.handle}-${idx}`}
                    className={`flex flex-col justify-between p-4 rounded-xl border border-border/80 bg-card hover:bg-muted/10 transition-all shadow-2xs ${brandDetails.borderAccent} group`}
                  >
                    {/* Top Row: Avatar & Brand Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar */}
                        <div
                          className={`size-10 shrink-0 rounded-full bg-linear-to-br ${brandDetails.avatarGradient} flex items-center justify-center text-white font-bold text-xs shadow-xs ring-2 ring-background`}
                        >
                          {getInitials(inf.name)}
                        </div>

                        {/* Name & Handle */}
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                            {inf.name}
                          </span>
                          <span className="text-xs font-mono text-muted-foreground truncate">
                            {displayHandle}
                          </span>
                        </div>
                      </div>

                      {/* Brand Badge */}
                      <Badge
                        variant="outline"
                        className={`text-[10px] px-2 py-0.5 shrink-0 ${brandDetails.badgeClass}`}
                      >
                        {brandDetails.label}
                      </Badge>
                    </div>

                    {/* Bottom Action: Instagram Profile URL Link */}
                    <div className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <svg
                          className="size-3.5 fill-current opacity-70"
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
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 hover:underline transition-colors focus:outline-none"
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
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border/50 text-xs text-muted-foreground">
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
                    className="h-8 px-2 text-xs gap-1"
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
                              <span className="px-1 text-xs text-muted-foreground">
                                …
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(pageNum)}
                              className={`size-7 rounded-md text-xs font-medium transition-colors ${
                                currentPage === pageNum
                                  ? "bg-primary text-primary-foreground shadow-2xs"
                                  : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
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
                    className="h-8 px-2 text-xs gap-1"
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

