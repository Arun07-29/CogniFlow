"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Search,
  Filter,
  Camera,
  ExternalLink,
  Pencil,
  Building2,
  AlertCircle,
  X,
  FileSpreadsheet,
  Loader2,
  Layers,
} from "lucide-react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  filterInfluencerRoster,
  type FollowerTier,
  type RosterScopeMode,
} from "@/lib/influencer-filters";
import { InfluencerFormModal } from "./influencer-form-modal";
import { BrandAssignmentsModal } from "./brand-assignments-modal";
import { ExcelImportModal } from "./excel-import-modal";
import { ImportHistoryPanel } from "./import-history-panel";
import type { ImportJobRecord, InfluencerCrmRecord } from "@/types";

interface InfluencersRosterClientProps {
  initialInfluencers: InfluencerCrmRecord[];
  initialError?: string;
  initialImportJobs: ImportJobRecord[];
  initialImportJobsError?: string;
  scopeMode: RosterScopeMode;
  loadedBrandId: string | null;
  includeArchived: boolean;
  totalCatalogCount: number;
  brandCounts: Record<string, number>;
  initialSearchQuery?: string;
}

function formatFollowerCount(count: number | null): string {
  if (count === null) return "—";
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1_000) {
    return `${Math.round(count / 1_000)}k`;
  }
  return count.toLocaleString();
}

export function InfluencersRosterClient({
  initialInfluencers,
  initialError,
  initialImportJobs,
  initialImportJobsError,
  scopeMode,
  loadedBrandId,
  includeArchived,
  totalCatalogCount,
  brandCounts,
  initialSearchQuery = "",
}: InfluencersRosterClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    brands,
    activeBrand,
    isUpdating: isWorkspaceUpdating,
    selectBrand,
  } = useWorkspace();

  const [isScopePending, startScopeTransition] = React.useTransition();
  const [searchQuery, setSearchQuery] = React.useState(initialSearchQuery);
  const [prevInitialQuery, setPrevInitialQuery] = React.useState(initialSearchQuery);
  if (initialSearchQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialSearchQuery);
    setSearchQuery(initialSearchQuery);
  }
  const [showFilters, setShowFilters] = React.useState(false);
  const [unassignedOnly, setUnassignedOnly] = React.useState(false);
  const [nicheFilter, setNicheFilter] = React.useState<string>("all");
  const [followerTier, setFollowerTier] = React.useState<FollowerTier>("all");

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [isImportOpen, setIsImportOpen] = React.useState(false);
  const [editingInfluencerId, setEditingInfluencerId] = React.useState<string | null>(null);
  const [assigningInfluencerSnapshot, setAssigningInfluencerSnapshot] =
    React.useState<InfluencerCrmRecord | null>(null);

  const navigateWithParams = React.useCallback(
    (nextScope: RosterScopeMode, nextArchived: boolean) => {
      const params = new URLSearchParams();
      if (nextScope === "all") {
        params.set("scope", "all");
      }
      if (nextArchived) {
        params.set("archived", "1");
      }
      const query = params.toString();
      startScopeTransition(() => {
        router.replace(query ? `${pathname}?${query}` : pathname);
      });
    },
    [pathname, router]
  );

  const handleSelectActiveBrandScope = () => {
    setUnassignedOnly(false);
    if (scopeMode !== "brand") {
      navigateWithParams("brand", includeArchived);
    }
  };

  const handleSelectAllInfluencersScope = () => {
    setUnassignedOnly(false);
    if (scopeMode !== "all") {
      navigateWithParams("all", includeArchived);
    }
  };

  const editingInfluencer = React.useMemo(
    () =>
      editingInfluencerId
        ? initialInfluencers.find((inf) => inf.id === editingInfluencerId)
        : undefined,
    [editingInfluencerId, initialInfluencers]
  );

  const assigningInfluencer = React.useMemo(() => {
    if (!assigningInfluencerSnapshot) return undefined;
    const live = initialInfluencers.find(
      (inf) => inf.id === assigningInfluencerSnapshot.id
    );
    if (live) return live;

    // If the creator left the current brand-scoped view after archiving that
    // brand link, keep the modal open with the archived link status until closed.
    if (scopeMode === "brand" && loadedBrandId && !includeArchived) {
      return {
        ...assigningInfluencerSnapshot,
        brandLinks: assigningInfluencerSnapshot.brandLinks.map((link) =>
          link.brandId === loadedBrandId
            ? { ...link, status: "archived" as const }
            : link
        ),
      };
    }

    return assigningInfluencerSnapshot;
  }, [
    assigningInfluencerSnapshot,
    initialInfluencers,
    scopeMode,
    loadedBrandId,
    includeArchived,
  ]);

  const availableNiches = React.useMemo(() => {
    const set = new Set<string>();
    for (const inf of initialInfluencers) {
      if (inf.niche) set.add(inf.niche);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [initialInfluencers]);

  const effectiveNicheFilter =
    nicheFilter !== "all" && availableNiches.includes(nicheFilter)
      ? nicheFilter
      : "all";

  const effectiveUnassignedOnly = scopeMode === "all" && unassignedOnly;

  const filteredInfluencers = React.useMemo(
    () =>
      filterInfluencerRoster(initialInfluencers, {
        scopeMode,
        brandId: loadedBrandId,
        unassignedOnly: effectiveUnassignedOnly,
        includeArchivedLinks: includeArchived,
        searchQuery,
        nicheFilter: effectiveNicheFilter,
        followerTier,
      }),
    [
      initialInfluencers,
      scopeMode,
      loadedBrandId,
      effectiveUnassignedOnly,
      includeArchived,
      searchQuery,
      effectiveNicheFilter,
      followerTier,
    ]
  );

  const isBrandTransitioning =
    scopeMode === "brand" &&
    Boolean(activeBrand?.id) &&
    loadedBrandId !== activeBrand?.id;
  const isSwitchingScope =
    isWorkspaceUpdating || isScopePending || isBrandTransitioning;

  const loadedBrand =
    brands.find((b) => b.id === (activeBrand?.id ?? loadedBrandId)) ??
    activeBrand ??
    null;

  const scopeDisplayName =
    scopeMode === "brand" && loadedBrand
      ? loadedBrand.name
      : "All Influencers";

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    effectiveUnassignedOnly ||
    effectiveNicheFilter !== "all" ||
    followerTier !== "all" ||
    includeArchived;

  const clearFilters = () => {
    setSearchQuery("");
    setUnassignedOnly(false);
    setNicheFilter("all");
    setFollowerTier("all");
    if (includeArchived) {
      navigateWithParams(scopeMode, false);
    }
  };

  const handleSaved = () => {
    setIsCreateOpen(false);
    setEditingInfluencerId(null);
    setAssigningInfluencerSnapshot(null);
    router.refresh();
  };

  const scopeFilterSelectValue =
    effectiveUnassignedOnly
      ? "unassigned"
      : scopeMode === "all"
      ? "all"
      : (activeBrand?.id ?? "all");

  const activeBrandCount =
    activeBrand ? (brandCounts[activeBrand.id] ?? 0) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Influencer Roster
            </h1>
            <Badge
              variant={scopeMode === "brand" ? "default" : "secondary"}
              className="text-[11px] font-medium"
            >
              {scopeDisplayName}
            </Badge>
            {isSwitchingScope && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>Updating roster…</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {scopeMode === "brand" && loadedBrand
              ? `Showing creators associated with ${loadedBrand.name}${
                  loadedBrand.industry ? ` (${loadedBrand.industry})` : ""
                }.`
              : "Complete organization-wide Instagram creator catalog across all brand workspaces."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={showFilters || hasActiveFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters((prev) => !prev)}
            className="gap-1.5 text-xs h-8"
          >
            <Filter className="size-3.5" />
            <span>Filter</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsImportOpen(true)}
            className="gap-1.5 text-xs h-8"
          >
            <FileSpreadsheet className="size-3.5" />
            <span>Import Excel</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="gap-1.5 text-xs h-8"
          >
            <Plus className="size-3.5" />
            <span>Add Creator</span>
          </Button>
        </div>
      </div>

      {/* Error State */}
      {initialError ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load influencers from Supabase
              </span>
              <span className="text-destructive/90">{initialError}</span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border/80 bg-card shadow-xs overflow-hidden">
          <CardHeader className="p-4 border-b border-border/60 flex flex-col gap-3">
            {/* Workspace vs All Influencers Scope Switcher */}
            {brands.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50">
                <div
                  className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
                  role="tablist"
                  aria-label="Influencer roster scope"
                >
                  {activeBrand && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scopeMode === "brand"}
                      disabled={isSwitchingScope}
                      onClick={handleSelectActiveBrandScope}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        scopeMode === "brand"
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Building2 className="size-3.5" />
                      <span>{activeBrand.name}</span>
                      <span className="rounded bg-background/70 px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                        {activeBrandCount}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="tab"
                    aria-selected={scopeMode === "all"}
                    disabled={isSwitchingScope}
                    onClick={handleSelectAllInfluencersScope}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      scopeMode === "all"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="size-3.5" />
                    <span>All Influencers</span>
                    <span className="rounded bg-background/70 px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                      {totalCatalogCount}
                    </span>
                  </button>
                </div>

                <span className="text-[11px] text-muted-foreground">
                  {scopeMode === "brand" && activeBrand
                    ? "Filtered by active workspace — switch brand in sidebar or toggle All Influencers."
                    : "Viewing complete organization catalog across all brands."}
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find creator by name, @handle, niche, or location..."
                  aria-label="Find Creator"
                  className="w-full rounded-lg border border-border bg-muted/40 py-1.5 pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={clearFilters}
                    className="text-xs text-muted-foreground"
                  >
                    Clear filters
                  </Button>
                )}
                <span className="text-xs text-muted-foreground font-mono">
                  {isBrandTransitioning
                    ? `Loading ${activeBrand?.name ?? "workspace"}…`
                    : filteredInfluencers.length === initialInfluencers.length
                    ? `${initialInfluencers.length} ${
                        initialInfluencers.length === 1 ? "Creator" : "Creators"
                      } in ${scopeDisplayName}`
                    : `${filteredInfluencers.length} of ${initialInfluencers.length} Creators in ${scopeDisplayName}`}
                </span>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border/50 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Catalog Scope / Workspace
                  </label>
                  <select
                    value={scopeFilterSelectValue}
                    disabled={isSwitchingScope}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      if (nextValue === "all") {
                        setUnassignedOnly(false);
                        if (scopeMode !== "all") {
                          navigateWithParams("all", includeArchived);
                        }
                      } else if (nextValue === "unassigned") {
                        setUnassignedOnly(true);
                        if (scopeMode !== "all") {
                          navigateWithParams("all", includeArchived);
                        }
                      } else {
                        setUnassignedOnly(false);
                        selectBrand(nextValue);
                      }
                    }}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({brandCounts[b.id] ?? 0})
                      </option>
                    ))}
                    <option value="all">
                      All Influencers ({totalCatalogCount})
                    </option>
                    <option value="unassigned">Unassigned Only</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Niche
                  </label>
                  <select
                    value={effectiveNicheFilter}
                    onChange={(e) => setNicheFilter(e.target.value)}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="all">All Niches</option>
                    {availableNiches.map((niche) => (
                      <option key={niche} value={niche}>
                        {niche}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Follower Tier
                  </label>
                  <select
                    value={followerTier}
                    onChange={(e) =>
                      setFollowerTier(e.target.value as FollowerTier)
                    }
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="all">All Followers</option>
                    <option value="micro">Micro (&lt; 50k)</option>
                    <option value="mid">Mid-Tier (50k – 250k)</option>
                    <option value="macro">Macro (250k+)</option>
                    <option value="unknown">Metrics Unknown</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeArchived}
                      disabled={isSwitchingScope}
                      onChange={(e) =>
                        navigateWithParams(scopeMode, e.target.checked)
                      }
                      className="rounded border-border"
                    />
                    <span>Show archived brand links</span>
                  </label>
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent
            className={`p-0 overflow-x-auto transition-opacity ${
              isSwitchingScope ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            {initialInfluencers.length === 0 ? (
              <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Users className="size-5" />
                </div>
                {scopeMode === "brand" && loadedBrand ? (
                  <>
                    <div className="flex flex-col gap-1">
                      <h2 className="text-sm font-semibold text-foreground">
                        No creators associated with {loadedBrand.name}
                      </h2>
                      <p className="text-xs text-muted-foreground max-w-md">
                        There are currently no{" "}
                        {includeArchived ? "" : "active "}creators linked to{" "}
                        {loadedBrand.name}. Add a creator directly, import an
                        Excel workbook, or switch to All Influencers to link
                        existing catalog creators.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setIsCreateOpen(true)}
                        className="gap-1.5 text-xs h-8"
                      >
                        <Plus className="size-3.5" />
                        <span>Add Creator</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsImportOpen(true)}
                        className="gap-1.5 text-xs h-8"
                      >
                        <FileSpreadsheet className="size-3.5" />
                        <span>Import Excel</span>
                      </Button>
                      {totalCatalogCount > 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleSelectAllInfluencersScope}
                          className="gap-1.5 text-xs h-8"
                        >
                          <Layers className="size-3.5" />
                          <span>View All Influencers ({totalCatalogCount})</span>
                        </Button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <h2 className="text-sm font-semibold text-foreground">
                        Your Influencer Roster is Empty
                      </h2>
                      <p className="text-xs text-muted-foreground max-w-md">
                        Add your first Instagram creator to start organizing
                        brand relationships and initializing outreach records.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsCreateOpen(true)}
                      className="gap-1.5 text-xs h-8 mt-1"
                    >
                      <Plus className="size-3.5" />
                      <span>Add Creator</span>
                    </Button>
                  </>
                )}
              </div>
            ) : filteredInfluencers.length === 0 ? (
              <div className="p-10 flex flex-col items-center justify-center text-center gap-2">
                <p className="text-sm font-medium text-foreground">
                  No creators in {scopeDisplayName} match your search or filters
                </p>
                <p className="text-xs text-muted-foreground">
                  Try adjusting your search query or clearing active filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={clearFilters}
                  className="mt-1 text-xs"
                >
                  Reset Filters
                </Button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-muted-foreground font-medium">
                    <th className="py-3 px-4">Creator</th>
                    <th className="py-3 px-4">Niche & Location</th>
                    <th className="py-3 px-4">Followers</th>
                    <th className="py-3 px-4">Engagement</th>
                    <th className="py-3 px-4">Associated Brands</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredInfluencers.map((inf) => {
                    const visibleLinks = includeArchived
                      ? inf.brandLinks
                      : inf.brandLinks.filter((l) => l.status !== "archived");

                    return (
                      <tr
                        key={inf.id}
                        className="hover:bg-muted/20 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs">
                              {inf.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-semibold text-foreground truncate">
                                {inf.name}
                              </span>
                              <a
                                href={inf.profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary font-mono transition-colors"
                              >
                                <Camera className="size-3 text-pink-500 shrink-0" />
                                <span>{inf.handle}</span>
                                <ExternalLink className="size-2.5 shrink-0" />
                              </a>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            {inf.niche ? (
                              <Badge
                                variant="secondary"
                                className="text-[11px] font-normal"
                              >
                                {inf.niche}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {inf.location && (
                              <span className="text-[11px] text-muted-foreground">
                                {inf.location}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono font-medium text-foreground">
                          {formatFollowerCount(inf.followerCount)}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-0.5">
                            {inf.engagementRate !== null ? (
                              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                                {inf.engagementRate}%
                              </span>
                            ) : (
                              <span className="text-muted-foreground font-mono">
                                —
                              </span>
                            )}
                            {(inf.avgLikes !== null || inf.avgComments !== null) && (
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {inf.avgLikes !== null
                                  ? `${formatFollowerCount(inf.avgLikes)} likes`
                                  : ""}
                                {inf.avgLikes !== null && inf.avgComments !== null
                                  ? " · "
                                  : ""}
                                {inf.avgComments !== null
                                  ? `${inf.avgComments.toLocaleString()} cmts`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {visibleLinks.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground italic">
                              Unassigned
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {visibleLinks.map((link) => (
                                <Badge
                                  key={link.id}
                                  variant={
                                    link.status === "archived"
                                      ? "secondary"
                                      : "outline"
                                  }
                                  className={`text-[10px] gap-1 ${
                                    link.status === "archived"
                                      ? "opacity-60"
                                      : ""
                                  }`}
                                >
                                  <span>{link.brandName}</span>
                                  {link.fitScore !== null && (
                                    <span className="font-mono text-primary">
                                      {link.fitScore}
                                    </span>
                                  )}
                                  {link.outreachStatus && (
                                    <span className="text-[9px] text-muted-foreground font-mono">
                                      · {link.outreachStatus}
                                    </span>
                                  )}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setAssigningInfluencerSnapshot(inf)}
                              className="text-xs gap-1"
                            >
                              <Building2 className="size-3" />
                              <span>Brands</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setEditingInfluencerId(inf.id)}
                              className="text-xs gap-1"
                            >
                              <Pencil className="size-3" />
                              <span>Edit</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      <ImportHistoryPanel
        jobs={initialImportJobs}
        error={initialImportJobsError}
      />

      {isCreateOpen && (
        <InfluencerFormModal
          mode="create"
          onClose={() => setIsCreateOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {isImportOpen && (
        <ExcelImportModal
          onClose={() => setIsImportOpen(false)}
          onCompleted={() => router.refresh()}
        />
      )}

      {editingInfluencer && (
        <InfluencerFormModal
          mode="edit"
          influencer={editingInfluencer}
          onClose={() => setEditingInfluencerId(null)}
          onSaved={handleSaved}
        />
      )}

      {assigningInfluencer && (
        <BrandAssignmentsModal
          influencer={assigningInfluencer}
          onClose={() => setAssigningInfluencerSnapshot(null)}
          onUpdated={() => router.refresh()}
        />
      )}
    </div>
  );
}
