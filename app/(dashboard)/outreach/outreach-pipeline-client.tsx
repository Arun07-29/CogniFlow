"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Filter,
  Camera,
  ExternalLink,
  AlertCircle,
  X,
  Loader2,
  Building2,
  Layers,
  MessageSquareText,
  CalendarClock,
  Info,
  ArrowUpDown,
  Trash2,
  AlertTriangle,
  Check,
} from "lucide-react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  deleteOutreachRecordsAction,
  updateOutreachRecordAction,
} from "@/lib/actions/outreach";
import {
  CANONICAL_OUTREACH_STATUSES,
  OUTREACH_STATUS_LABELS,
  computeOutreachStageCounts,
  filterAndSortOutreachRecords,
  type OutreachFollowUpFilter,
  type OutreachDeleteScope,
} from "@/lib/outreach-validation";
import { OutreachStatusBadge } from "./outreach-status-badge";
import { OutreachThreadModal } from "./outreach-thread-modal";
import type {
  CanonicalOutreachStatus,
  OutreachCampaignSummary,
  OutreachPipelineRecord,
  OutreachScopeMode,
  OutreachSortOption,
} from "@/types";

interface OutreachPipelineClientProps {
  initialRecords: OutreachPipelineRecord[];
  initialCampaigns: OutreachCampaignSummary[];
  initialError?: string;
  scopeMode: OutreachScopeMode;
  loadedBrandId: string | null;
  includeArchived: boolean;
  totalOutreachCount: number;
  brandCounts: Record<string, number>;
  todayIsoDate: string;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function OutreachPipelineClient({
  initialRecords,
  initialCampaigns,
  initialError,
  scopeMode,
  loadedBrandId,
  includeArchived,
  totalOutreachCount,
  brandCounts,
  todayIsoDate,
}: OutreachPipelineClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    brands,
    activeBrand,
    isUpdating: isWorkspaceUpdating,
    selectBrand,
  } = useWorkspace();

  const [isScopePending, startScopeTransition] = React.useTransition();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [showFilters, setShowFilters] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<
    CanonicalOutreachStatus | "all"
  >("all");
  const [campaignFilter, setCampaignFilter] = React.useState<string>("all");
  const [followUpFilter, setFollowUpFilter] =
    React.useState<OutreachFollowUpFilter>("all");
  const [sortBy, setSortBy] = React.useState<OutreachSortOption>(
    "status_updated_desc"
  );

  const [inlineBusyId, setInlineBusyId] = React.useState<string | null>(null);
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = React.useState<string | null>(null);
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [deleteDialog, setDeleteDialog] = React.useState<{
    mode: "single" | "selected" | "all";
    targetRecord?: OutreachPipelineRecord;
    bulkScope: OutreachDeleteScope;
  } | null>(null);
  const [isDeletingRecords, setIsDeletingRecords] = React.useState(false);

  const navigateWithParams = React.useCallback(
    (nextScope: OutreachScopeMode, nextArchived: boolean) => {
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
    scopeMode === "brand" && loadedBrand ? loadedBrand.name : "All Brands";

  const stageCounts = React.useMemo(
    () => computeOutreachStageCounts(initialRecords),
    [initialRecords]
  );

  const effectiveCampaignFilter =
    campaignFilter === "all" ||
    campaignFilter === "none" ||
    initialCampaigns.some((c) => c.id === campaignFilter)
      ? campaignFilter
      : "all";

  const filteredRecords = React.useMemo(
    () =>
      filterAndSortOutreachRecords(initialRecords, {
        scopeMode,
        brandId: loadedBrandId,
        includeArchivedBrands: includeArchived,
        statusFilter,
        campaignFilter: effectiveCampaignFilter,
        followUpFilter,
        todayIsoDate,
        searchQuery,
        sortBy,
      }),
    [
      initialRecords,
      scopeMode,
      loadedBrandId,
      includeArchived,
      statusFilter,
      effectiveCampaignFilter,
      followUpFilter,
      todayIsoDate,
      searchQuery,
      sortBy,
    ]
  );

  const activeThreadRecord = React.useMemo(
    () =>
      activeThreadId
        ? initialRecords.find((r) => r.id === activeThreadId) ?? null
        : null,
    [activeThreadId, initialRecords]
  );

  const activeThreadCampaigns = React.useMemo(() => {
    if (!activeThreadRecord) return [];
    return initialCampaigns.filter(
      (c) => c.brandId === activeThreadRecord.brandId
    );
  }, [activeThreadRecord, initialCampaigns]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    effectiveCampaignFilter !== "all" ||
    followUpFilter !== "all" ||
    includeArchived;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCampaignFilter("all");
    setFollowUpFilter("all");
    if (includeArchived) {
      navigateWithParams(scopeMode, false);
    }
  };

  const handleInlineStatusChange = (
    record: OutreachPipelineRecord,
    nextStatus: CanonicalOutreachStatus
  ) => {
    if (nextStatus === record.status) return;
    setInlineError(null);
    setInlineBusyId(record.id);

    startScopeTransition(async () => {
      const res = await updateOutreachRecordAction(record.id, {
        status: nextStatus,
      });
      setInlineBusyId(null);
      if (!res.success) {
        setInlineError(res.error || "Failed to update outreach status.");
        return;
      }
      router.refresh();
    });
  };

  const activeBrandCount =
    activeBrand ? (brandCounts[activeBrand.id] ?? 0) : 0;

  const visibleSelectedCount = React.useMemo(
    () => filteredRecords.filter((rec) => selectedIds.has(rec.id)).length,
    [filteredRecords, selectedIds]
  );

  const allFilteredSelected =
    filteredRecords.length > 0 && visibleSelectedCount === filteredRecords.length;

  const toggleRowSelected = (recordId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(recordId)) {
        next.delete(recordId);
      } else {
        next.add(recordId);
      }
      return next;
    });
  };

  const toggleAllFilteredSelected = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const rec of filteredRecords) next.delete(rec.id);
      } else {
        for (const rec of filteredRecords) next.add(rec.id);
      }
      return next;
    });
  };

  const openClearAllDialog = () => {
    setInlineError(null);
    setInlineSuccess(null);
    const defaultScope: OutreachDeleteScope =
      scopeMode === "brand" && activeBrand && activeBrandCount > 0
        ? "brand"
        : "all";
    setDeleteDialog({ mode: "all", bulkScope: defaultScope });
  };

  const handleConfirmDelete = async () => {
    if (!deleteDialog) return;
    setInlineError(null);
    setInlineSuccess(null);
    setIsDeletingRecords(true);

    try {
      let res;
      if (deleteDialog.mode === "single" && deleteDialog.targetRecord) {
        res = await deleteOutreachRecordsAction({
          scope: "selected",
          recordIds: [deleteDialog.targetRecord.id],
        });
      } else if (deleteDialog.mode === "selected") {
        const targetIds = Array.from(selectedIds);
        res = await deleteOutreachRecordsAction({
          scope: "selected",
          recordIds: targetIds,
        });
      } else if (deleteDialog.bulkScope === "brand" && activeBrand) {
        res = await deleteOutreachRecordsAction({
          scope: "brand",
          brandId: activeBrand.id,
        });
      } else {
        res = await deleteOutreachRecordsAction({
          scope: "all",
        });
      }

      if (!res.success) {
        setInlineError(res.error || "Failed to delete outreach records.");
        setDeleteDialog(null);
        return;
      }

      const deleted = res.deletedCount ?? 0;
      setSelectedIds(new Set());
      setDeleteDialog(null);
      setInlineSuccess(
        `Deleted ${deleted} outreach ${deleted === 1 ? "record" : "records"}.`
      );
      router.refresh();
    } catch {
      setInlineError("Unexpected error deleting outreach records.");
      setDeleteDialog(null);
    } finally {
      setIsDeletingRecords(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Outreach Tracking Pipeline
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
                <span>Updating pipeline…</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {scopeMode === "brand" && loadedBrand
              ? `Manual Instagram outreach tracking & message history for ${loadedBrand.name}.`
              : "Organization-wide manual Instagram outreach pipeline across all brand workspaces."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeletingRecords || isSwitchingScope}
              onClick={() =>
                setDeleteDialog({ mode: "selected", bulkScope: "selected" })
              }
              className="gap-1.5 text-xs h-8"
            >
              <Trash2 className="size-3.5" />
              <span>Delete Selected ({selectedIds.size})</span>
            </Button>
          )}

          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={totalOutreachCount === 0 || isDeletingRecords || isSwitchingScope}
            onClick={openClearAllDialog}
            className="gap-1.5 text-xs h-8"
          >
            <Trash2 className="size-3.5" />
            <span>Clear All Records</span>
          </Button>

          <Button
            type="button"
            variant={showFilters || hasActiveFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters((prev) => !prev)}
            className="gap-1.5 text-xs h-8"
          >
            <Filter className="size-3.5" />
            <span>Filter &amp; Sort</span>
          </Button>
        </div>
      </div>

      {/* Explicit Manual Workflow Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card px-4 py-3 text-xs text-muted-foreground shadow-xs">
        <Info className="size-4 text-foreground shrink-0 mt-0.5" />
        <span>
          <strong className="text-foreground">Manual Outreach Workflow:</strong>{" "}
          CogniFlow never sends Instagram DMs or scrapes inboxes automatically.
          Approve drafts, copy pitches manually into Instagram, record sent
          messages, and update pipeline statuses here.
        </span>
      </div>

      {/* Pipeline 9-Stage Summary Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
        {CANONICAL_OUTREACH_STATUSES.map((st) => {
          const isSelected = statusFilter === st;
          const count = stageCounts[st] ?? 0;
          return (
            <button
              key={st}
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === st ? "all" : st))
              }
              className={`rounded-xl border p-3 text-left transition-all shadow-xs flex flex-col justify-between gap-1.5 ${
                isSelected
                  ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                  : "border-border/80 bg-card hover:bg-muted/40"
              }`}
            >
              <span className="text-[11px] font-medium text-muted-foreground leading-tight">
                {OUTREACH_STATUS_LABELS[st]}
              </span>
              <span className="text-lg font-bold font-mono text-foreground">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline Action Feedback & Errors */}
      {inlineSuccess && (
        <div className="flex items-start gap-2 rounded-lg border border-foreground/20 bg-accent p-3 text-xs text-foreground font-medium">
          <Check className="size-4 shrink-0 mt-0.5" />
          <span className="flex-1">{inlineSuccess}</span>
          <button
            type="button"
            onClick={() => setInlineSuccess(null)}
            aria-label="Dismiss notification"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {inlineError && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <span className="flex-1">{inlineError}</span>
          <button
            type="button"
            onClick={() => setInlineError(null)}
            aria-label="Dismiss error"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Pipeline Card */}
      {initialError ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load outreach records from Supabase
              </span>
              <span className="text-destructive/90">{initialError}</span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border/80 bg-card shadow-xs overflow-hidden">
          <CardHeader className="p-4 border-b border-border/60 flex flex-col gap-3">
            {/* Brand Workspace vs All Brands Scope Switcher */}
            {brands.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50">
                <div
                  className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
                  role="tablist"
                  aria-label="Outreach brand scope"
                >
                  {activeBrand && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scopeMode === "brand"}
                      disabled={isSwitchingScope}
                      onClick={() => navigateWithParams("brand", includeArchived)}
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
                    onClick={() => navigateWithParams("all", includeArchived)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      scopeMode === "all"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="size-3.5" />
                    <span>All Brands</span>
                    <span className="rounded bg-background/70 px-1.5 py-0.5 text-[10px] font-mono text-foreground">
                      {totalOutreachCount}
                    </span>
                  </button>
                </div>

                <span className="text-[11px] text-muted-foreground">
                  Click any stage card above to filter, or click{" "}
                  <strong className="text-foreground">Manage Thread</strong> to
                  compose, approve, and record sent messages.
                </span>
              </div>
            )}

            {/* Search & Sort Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search creator, @handle, campaign, or notes..."
                  className="w-full rounded-lg border border-border bg-muted/40 py-1.5 pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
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

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5 text-xs">
                  <ArrowUpDown className="size-3.5 text-muted-foreground" />
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as OutreachSortOption)
                    }
                    aria-label="Sort outreach records"
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground"
                  >
                    <option value="status_updated_desc">
                      Recently Updated
                    </option>
                    <option value="follow_up_asc">
                      Follow-up Date (Soonest)
                    </option>
                    <option value="name_asc">Creator Name (A–Z)</option>
                    <option value="created_desc">Newest Added</option>
                  </select>
                </div>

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
                    : filteredRecords.length === initialRecords.length
                    ? `${initialRecords.length} ${
                        initialRecords.length === 1 ? "Record" : "Records"
                      } in ${scopeDisplayName}`
                    : `${filteredRecords.length} of ${initialRecords.length} Records in ${scopeDisplayName}`}
                </span>
              </div>
            </div>

            {/* Extended Filters */}
            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-border/50 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Brand Workspace
                  </label>
                  <select
                    value={scopeMode === "all" ? "all" : (activeBrand?.id ?? "all")}
                    disabled={isSwitchingScope}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "all") {
                        navigateWithParams("all", includeArchived);
                      } else {
                        selectBrand(val);
                      }
                    }}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({brandCounts[b.id] ?? 0})
                      </option>
                    ))}
                    <option value="all">All Brands ({totalOutreachCount})</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Pipeline Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as CanonicalOutreachStatus | "all"
                      )
                    }
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="all">All Statuses</option>
                    {CANONICAL_OUTREACH_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {OUTREACH_STATUS_LABELS[st]} ({stageCounts[st] ?? 0})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Campaign (Optional)
                  </label>
                  <select
                    value={effectiveCampaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="all">All Campaigns & Standalone</option>
                    <option value="none">Standalone (No Campaign)</option>
                    {initialCampaigns.map((camp) => (
                      <option key={camp.id} value={camp.id}>
                        {camp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Follow-up Schedule
                  </label>
                  <select
                    value={followUpFilter}
                    onChange={(e) =>
                      setFollowUpFilter(e.target.value as OutreachFollowUpFilter)
                    }
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="all">All Records</option>
                    <option value="scheduled">Has Follow-up Date</option>
                    <option value="overdue">Due Today or Overdue</option>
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
            {initialRecords.length === 0 ? (
              <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <MessageSquareText className="size-5" />
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="text-sm font-semibold text-foreground">
                    No outreach records in {scopeDisplayName}
                  </h2>
                  <p className="text-xs text-muted-foreground max-w-md">
                    {scopeMode === "brand" && loadedBrand
                      ? `Assign or import creators into ${loadedBrand.name} under Influencers to initialize baseline not_contacted outreach records.`
                      : "Associate creators with brand workspaces to initialize outreach tracking records."}
                  </p>
                </div>
                {scopeMode === "brand" && totalOutreachCount > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => navigateWithParams("all", includeArchived)}
                    className="gap-1.5 text-xs h-8 mt-1"
                  >
                    <Layers className="size-3.5" />
                    <span>View All Brands ({totalOutreachCount})</span>
                  </Button>
                )}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="p-10 flex flex-col items-center justify-center text-center gap-2">
                <p className="text-sm font-medium text-foreground">
                  No outreach records in {scopeDisplayName} match your filters
                </p>
                <p className="text-xs text-muted-foreground">
                  Try clearing your search query or pipeline filter criteria.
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
                    <th className="py-3 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleAllFilteredSelected}
                        aria-label="Select all visible outreach records"
                        className="rounded border-border cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4">Creator</th>
                    <th className="py-3 px-4">Brand &amp; Campaign</th>
                    <th className="py-3 px-4">Outreach Status</th>
                    <th className="py-3 px-4">Messages</th>
                    <th className="py-3 px-4">Follow-up &amp; Updated</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredRecords.map((rec) => {
                    const isOverdue =
                      Boolean(rec.nextFollowUpDate) &&
                      rec.nextFollowUpDate! <= todayIsoDate;
                    const isRowUpdating = inlineBusyId === rec.id;
                    const isChecked = selectedIds.has(rec.id);

                    return (
                      <tr
                        key={rec.id}
                        className={`hover:bg-muted/20 transition-colors ${
                          isChecked ? "bg-accent/35" : ""
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelected(rec.id)}
                            aria-label={`Select outreach record for ${rec.influencerName}`}
                            className="rounded border-border cursor-pointer"
                          />
                        </td>
                        {/* Creator */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-foreground truncate">
                              {rec.influencerName}
                            </span>
                            <a
                              href={rec.influencerProfileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground font-mono transition-colors w-fit"
                            >
                              <Camera className="size-3 text-foreground shrink-0" />
                              <span>{rec.influencerHandle}</span>
                              <ExternalLink className="size-2.5 shrink-0" />
                            </a>
                          </div>
                        </td>

                        {/* Brand & Campaign */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px]">
                                {rec.brandName}
                              </Badge>
                              {rec.fitScore !== null && (
                                <span className="text-[10px] font-mono text-foreground font-semibold">
                                  Fit {rec.fitScore}
                                </span>
                              )}
                              {rec.brandInfluencerStatus === "archived" && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Archived Link
                                </Badge>
                              )}
                            </div>
                            {rec.campaignName ? (
                              <span className="text-[11px] text-muted-foreground">
                                {rec.campaignName}
                              </span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground/80">
                                Standalone outreach
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Outreach Status + Inline Quick Update */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1.5 items-start">
                            <div className="flex items-center gap-1.5">
                              <OutreachStatusBadge status={rec.status} />
                              {isRowUpdating && (
                                <Loader2 className="size-3 animate-spin text-primary" />
                              )}
                            </div>
                            <select
                              value={rec.status}
                              disabled={isRowUpdating}
                              onChange={(e) =>
                                handleInlineStatusChange(
                                  rec,
                                  e.target.value as CanonicalOutreachStatus
                                )
                              }
                              aria-label={`Update outreach status for ${rec.influencerName}`}
                              className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                            >
                              {CANONICAL_OUTREACH_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {OUTREACH_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>

                        {/* Messages Summary */}
                        <td className="py-3.5 px-4">
                          {rec.messageCount === 0 ? (
                            <span className="text-[11px] text-muted-foreground italic">
                              No messages
                            </span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap gap-1">
                                {rec.draftCount > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] border-amber-500/35 text-amber-700 dark:text-amber-300"
                                  >
                                    {rec.draftCount} draft
                                  </Badge>
                                )}
                                {rec.approvedCount > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] border-sky-500/35 text-sky-700 dark:text-sky-300"
                                  >
                                    {rec.approvedCount} approved
                                  </Badge>
                                )}
                                {rec.sentCount > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                                  >
                                    {rec.sentCount} sent
                                  </Badge>
                                )}
                              </div>
                              {rec.latestMessageSentAt && (
                                <span className="text-[10px] text-muted-foreground">
                                  Last sent {formatDate(rec.latestMessageSentAt)}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Follow-up & Status Updated */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-0.5 text-[11px]">
                            {rec.nextFollowUpDate ? (
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  isOverdue
                                    ? "text-orange-600 dark:text-orange-400"
                                    : "text-foreground"
                                }`}
                              >
                                <CalendarClock className="size-3 shrink-0" />
                                <span>
                                  {rec.nextFollowUpDate}
                                  {isOverdue ? " (Due)" : ""}
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                No follow-up set
                              </span>
                            )}
                            <span className="text-[10px] text-muted-foreground">
                              Updated {formatDate(rec.statusUpdatedAt)}
                            </span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setActiveThreadId(rec.id)}
                              className="text-xs gap-1"
                            >
                              <MessageSquareText className="size-3" />
                              <span>Manage Thread</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={isDeletingRecords}
                              onClick={() => {
                                setInlineError(null);
                                setInlineSuccess(null);
                                setDeleteDialog({
                                  mode: "single",
                                  targetRecord: rec,
                                  bulkScope: "selected",
                                });
                              }}
                              aria-label={`Delete outreach record for ${rec.influencerName}`}
                              title="Delete outreach record"
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="size-3.5" />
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

      {activeThreadRecord && (
        <OutreachThreadModal
          key={activeThreadRecord.id}
          record={activeThreadRecord}
          brandCampaigns={activeThreadCampaigns}
          onClose={() => setActiveThreadId(null)}
          onUpdated={() => router.refresh()}
        />
      )}

      {deleteDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-outreach-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
                <AlertTriangle className="size-4.5" />
              </div>
              <div className="flex flex-col gap-1">
                <h2
                  id="delete-outreach-dialog-title"
                  className="text-sm font-bold text-foreground"
                >
                  {deleteDialog.mode === "single"
                    ? "Delete Outreach Record"
                    : deleteDialog.mode === "selected"
                    ? `Delete ${selectedIds.size} Selected Records`
                    : "Clear Outreach Records"}
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {deleteDialog.mode === "single" && deleteDialog.targetRecord ? (
                    <>
                      Permanently remove the outreach record for{" "}
                      <strong className="text-foreground">
                        {deleteDialog.targetRecord.influencerName}
                      </strong>{" "}
                      ({deleteDialog.targetRecord.brandName}), including its
                      messages and AI drafts.
                    </>
                  ) : deleteDialog.mode === "selected" ? (
                    <>
                      Permanently delete{" "}
                      <strong className="text-foreground">
                        {selectedIds.size}
                      </strong>{" "}
                      selected outreach records along with their message history
                      and AI draft logs.
                    </>
                  ) : (
                    <>
                      Remove existing influencer outreach records, message
                      threads, and AI draft logs. Creator profiles remain safely
                      in your Influencers roster.
                    </>
                  )}
                </p>
              </div>
            </div>

            {deleteDialog.mode === "all" && (
              <div className="mt-4 flex flex-col gap-2 text-xs">
                {activeBrand && activeBrandCount > 0 && (
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/30">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="clear-outreach-scope"
                        checked={deleteDialog.bulkScope === "brand"}
                        onChange={() =>
                          setDeleteDialog((prev) =>
                            prev ? { ...prev, bulkScope: "brand" } : prev
                          )
                        }
                      />
                      <span className="font-semibold text-foreground">
                        Only {activeBrand.name}
                      </span>
                    </div>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {activeBrandCount}{" "}
                      {activeBrandCount === 1 ? "record" : "records"}
                    </Badge>
                  </label>
                )}

                <label className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/30">
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="clear-outreach-scope"
                      checked={deleteDialog.bulkScope === "all"}
                      onChange={() =>
                        setDeleteDialog((prev) =>
                          prev ? { ...prev, bulkScope: "all" } : prev
                        )
                      }
                    />
                    <span className="font-semibold text-foreground">
                      All outreach records across all brands
                    </span>
                  </div>
                  <Badge variant="destructive" className="font-mono text-[11px]">
                    {totalOutreachCount}{" "}
                    {totalOutreachCount === 1 ? "record" : "records"}
                  </Badge>
                </label>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-border/70 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeletingRecords}
                onClick={() => setDeleteDialog(null)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isDeletingRecords}
                onClick={handleConfirmDelete}
                className="h-8 text-xs font-semibold gap-1.5"
              >
                {isDeletingRecords ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="size-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
