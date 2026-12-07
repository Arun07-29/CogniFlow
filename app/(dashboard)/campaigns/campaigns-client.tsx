"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Plus,
  Calendar,
  Megaphone,
  AlertCircle,
  Pencil,
  Trash2,
  X,
  Loader2,
  Building2,
  Layers,
  Send,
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
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  CANONICAL_CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_LABELS,
} from "@/lib/campaign-validation";
import {
  createCampaignAction,
  deleteCampaignAction,
  updateCampaignAction,
} from "@/lib/actions/campaigns";
import type {
  CampaignCrmRecord,
  CampaignStatus,
  OutreachScopeMode,
} from "@/types";

interface CampaignsClientProps {
  initialCampaigns: CampaignCrmRecord[];
  initialError?: string;
  scopeMode: OutreachScopeMode;
  loadedBrandId: string | null;
  totalOrganizationCampaigns: number;
  brandCounts: Record<string, number>;
  openCreateOnLoad?: boolean;
}

function getCampaignBadgeClass(status: CampaignStatus): string {
  switch (status) {
    case "active":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
    case "completed":
      return "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400";
    case "paused":
      return "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    case "draft":
    default:
      return "border-muted bg-muted/60 text-muted-foreground";
  }
}

export function CampaignsClient({
  initialCampaigns,
  initialError,
  scopeMode,
  loadedBrandId,
  totalOrganizationCampaigns,
  brandCounts,
  openCreateOnLoad = false,
}: CampaignsClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    brands,
    activeBrand,
    isUpdating: isWorkspaceUpdating,
    selectBrand,
  } = useWorkspace();

  const [isScopePending, startScopeTransition] = React.useTransition();
  const [statusFilter, setStatusFilter] = React.useState<CampaignStatus | "all">("all");
  const [modalMode, setModalMode] = React.useState<"create" | "edit" | null>(
    openCreateOnLoad ? "create" : null
  );
  const [editingCampaign, setEditingCampaign] =
    React.useState<CampaignCrmRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const [formBrandId, setFormBrandId] = React.useState<string>(
    activeBrand?.id ?? brands[0]?.id ?? ""
  );
  const [formName, setFormName] = React.useState("");
  const [formStatus, setFormStatus] = React.useState<CampaignStatus>("draft");
  const [formBudget, setFormBudget] = React.useState("");
  const [formStartDate, setFormStartDate] = React.useState("");
  const [formEndDate, setFormEndDate] = React.useState("");
  const [formDescription, setFormDescription] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [isMutating, startMutationTransition] = React.useTransition();

  const isBrandTransitioning =
    scopeMode === "brand" &&
    Boolean(activeBrand?.id) &&
    loadedBrandId !== activeBrand?.id;
  const isSwitching =
    isWorkspaceUpdating || isScopePending || isBrandTransitioning;

  const loadedBrand =
    brands.find((b) => b.id === (activeBrand?.id ?? loadedBrandId)) ??
    activeBrand ??
    null;

  const navigateScope = React.useCallback(
    (nextScope: OutreachScopeMode) => {
      startScopeTransition(() => {
        router.replace(nextScope === "all" ? `${pathname}?scope=all` : pathname);
      });
    },
    [pathname, router]
  );

  const openCreateModal = () => {
    setModalMode("create");
    setEditingCampaign(null);
    setFormBrandId(activeBrand?.id ?? brands[0]?.id ?? "");
    setFormName("");
    setFormStatus("draft");
    setFormBudget("");
    setFormStartDate("");
    setFormEndDate("");
    setFormDescription("");
    setFormError(null);
  };

  const openEditModal = (camp: CampaignCrmRecord) => {
    setModalMode("edit");
    setEditingCampaign(camp);
    setFormBrandId(camp.brandId);
    setFormName(camp.name);
    setFormStatus(camp.status);
    setFormBudget(camp.budget !== null ? String(camp.budget) : "");
    setFormStartDate(camp.startDate ?? "");
    setFormEndDate(camp.endDate ?? "");
    setFormDescription(camp.description ?? "");
    setFormError(null);
  };

  const closeModal = () => {
    if (isMutating) return;
    setModalMode(null);
    setEditingCampaign(null);
    setFormError(null);
  };

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    startMutationTransition(async () => {
      const payload = {
        brandId: formBrandId,
        name: formName,
        description: formDescription || null,
        status: formStatus,
        budget: formBudget.trim() || null,
        startDate: formStartDate || null,
        endDate: formEndDate || null,
      };

      const res =
        modalMode === "edit" && editingCampaign
          ? await updateCampaignAction(editingCampaign.id, payload)
          : await createCampaignAction(payload);

      if (!res.success) {
        setFormError(res.error || "Unable to save campaign.");
        return;
      }

      setModalMode(null);
      setEditingCampaign(null);
      router.refresh();
    });
  };

  const handleDeleteCampaign = (campaignId: string) => {
    setActionError(null);
    startMutationTransition(async () => {
      const res = await deleteCampaignAction(campaignId);
      if (!res.success) {
        setActionError(res.error || "Unable to delete campaign.");
        return;
      }
      setConfirmDeleteId(null);
      router.refresh();
    });
  };

  const filteredCampaigns = React.useMemo(() => {
    if (statusFilter === "all") return initialCampaigns;
    return initialCampaigns.filter((c) => c.status === statusFilter);
  }, [initialCampaigns, statusFilter]);

  const activeBrandCampaignCount = activeBrand
    ? (brandCounts[activeBrand.id] ?? 0)
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Campaigns
            </h1>
            <Badge
              variant="outline"
              className="text-[11px] font-medium border-primary/25 bg-primary/5 text-primary"
            >
              {scopeMode === "brand" && loadedBrand
                ? `${loadedBrand.name} (${initialCampaigns.length})`
                : `All Brands (${initialCampaigns.length})`}
            </Badge>
            {isSwitching && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                Updating...
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            Optional outreach initiatives scoped to each brand workspace. Creators and outreach work with or without a campaign.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={openCreateModal}
          disabled={brands.length === 0}
          className="gap-1.5 text-xs h-8 self-start sm:self-auto"
        >
          <Plus className="size-3.5" />
          <span>Create Campaign</span>
        </Button>
      </div>

      {/* Scope Bar & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-1 shadow-2xs w-fit">
          {activeBrand && (
            <button
              type="button"
              disabled={isSwitching}
              onClick={() => navigateScope("brand")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                scopeMode === "brand"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Building2 className="size-3.5" />
              <span>{activeBrand.name}</span>
              <span
                className={`rounded px-1.5 py-0.2 text-[10px] font-mono ${
                  scopeMode === "brand"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {activeBrandCampaignCount}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={isSwitching}
            onClick={() => navigateScope("all")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              scopeMode === "all"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Layers className="size-3.5" />
            <span>All Brands</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-mono ${
                scopeMode === "all"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {totalOrganizationCampaigns}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", ...CANONICAL_CAMPAIGN_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors ${
                statusFilter === status
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {status === "all" ? "All Statuses" : CAMPAIGN_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      </div>

      {(initialError || actionError) && (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-4 flex items-start gap-2.5 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{initialError || actionError}</span>
          </CardContent>
        </Card>
      )}

      {/* Campaign Grid or Empty State */}
      {!initialError && filteredCampaigns.length === 0 ? (
        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Megaphone className="size-5" />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="text-sm font-semibold text-foreground">
                {initialCampaigns.length === 0
                  ? `No campaigns in ${scopeMode === "brand" && loadedBrand ? loadedBrand.name : "your organization"} yet`
                  : "No campaigns match the selected status"}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {initialCampaigns.length === 0
                  ? "Campaigns are optional groupings for seasonal pushes or briefs. Direct influencer outreach works independently."
                  : "Switch to All Statuses or create a new campaign for this brand workspace."}
              </p>
            </div>
            {initialCampaigns.length === 0 && brands.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={openCreateModal}
                className="gap-1.5 text-xs h-8 mt-1"
              >
                <Plus className="size-3.5" />
                <span>Create First Campaign</span>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 transition-opacity ${
            isSwitching ? "opacity-60" : "opacity-100"
          }`}
        >
          {filteredCampaigns.map((camp) => {
            const isConfirmingDelete = confirmDeleteId === camp.id;
            return (
              <Card
                key={camp.id}
                className="border-border/80 bg-card shadow-xs flex flex-col justify-between"
              >
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        variant="outline"
                        className={getCampaignBadgeClass(camp.status)}
                      >
                        {CAMPAIGN_STATUS_LABELS[camp.status].toUpperCase()}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {camp.brandName}
                      </Badge>
                    </div>
                    {camp.budget !== null && (
                      <span className="font-mono text-xs font-semibold text-foreground">
                        ${camp.budget.toLocaleString("en-US")}
                      </span>
                    )}
                  </div>

                  <CardTitle className="text-base font-semibold mt-3 text-foreground">
                    {camp.name}
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                    <Calendar className="size-3 text-muted-foreground shrink-0" />
                    <span>
                      {camp.startDate && camp.endDate
                        ? `${camp.startDate} to ${camp.endDate}`
                        : camp.startDate
                          ? `Starts ${camp.startDate}`
                          : "Unscheduled"}
                    </span>
                  </CardDescription>
                  {camp.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
                      {camp.description}
                    </p>
                  )}
                </CardHeader>

                <CardContent className="p-5 pt-3 flex flex-col gap-3 border-t border-border/50">
                  <div className="grid grid-cols-3 gap-2 py-2 text-center bg-muted/30 rounded-lg">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold font-mono text-foreground">
                        {camp.outreachCount}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Outreach
                      </span>
                    </div>
                    <div className="flex flex-col border-x border-border/60">
                      <span className="text-xs font-bold font-mono text-foreground">
                        {camp.draftCount}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Drafts
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold font-mono text-foreground">
                        {camp.sentCount}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Sent
                      </span>
                    </div>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 flex flex-col gap-2">
                      <span className="text-[11px] text-destructive leading-snug">
                        Delete &ldquo;{camp.name}&rdquo;? Outreach records remain intact with campaign unlinked.
                      </span>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={isMutating}
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px]"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="xs"
                          disabled={isMutating}
                          onClick={() => handleDeleteCampaign(camp.id)}
                          className="text-[11px] gap-1"
                        >
                          {isMutating && (
                            <Loader2 className="size-3 animate-spin" />
                          )}
                          <span>Confirm Delete</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <Link
                        href="/outreach"
                        onClick={() => {
                          if (activeBrand?.id !== camp.brandId) {
                            selectBrand(camp.brandId);
                          }
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background hover:bg-accent hover:text-accent-foreground text-xs font-medium h-8 px-3 transition-colors"
                      >
                        <Send className="size-3" />
                        <span>Manage Outreach</span>
                      </Link>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Edit ${camp.name}`}
                        onClick={() => openEditModal(camp)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Delete ${camp.name}`}
                        onClick={() => setConfirmDeleteId(camp.id)}
                        className="text-muted-foreground hover:text-destructive hover:border-destructive/40"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Campaign Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campaign-modal-title"
        >
          <Card className="w-full max-w-lg max-h-[90vh] flex flex-col border-border bg-card shadow-xl">
            <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
              <div>
                <CardTitle
                  id="campaign-modal-title"
                  className="text-base font-semibold"
                >
                  {modalMode === "edit" ? "Edit Campaign" : "Create Campaign"}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground mt-0.5">
                  Campaigns are optional groupings scoped strictly within a single brand workspace.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={closeModal}
                disabled={isMutating}
                aria-label="Close modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <CardContent className="p-5 overflow-y-auto">
              <form
                onSubmit={handleSaveCampaign}
                className="flex flex-col gap-4 text-xs"
              >
                {formError && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Brand Workspace *
                  </label>
                  <select
                    value={formBrandId}
                    disabled={isMutating || modalMode === "edit"}
                    onChange={(e) => setFormBrandId(e.target.value)}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={255}
                    value={formName}
                    disabled={isMutating}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Festive Velvet Lip Launch"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">Status</label>
                    <select
                      value={formStatus}
                      disabled={isMutating}
                      onChange={(e) =>
                        setFormStatus(e.target.value as CampaignStatus)
                      }
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    >
                      {CANONICAL_CAMPAIGN_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {CAMPAIGN_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">
                      Budget (Optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={formBudget}
                      disabled={isMutating}
                      onChange={(e) => setFormBudget(e.target.value)}
                      placeholder="e.g. 2500"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={formStartDate}
                      disabled={isMutating}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold text-foreground">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={formEndDate}
                      disabled={isMutating}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-foreground">
                    Campaign Brief / Notes
                  </label>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={formDescription}
                    disabled={isMutating}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Deliverables, gifting scope, or talking points for AI drafts..."
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground resize-y"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={closeModal}
                    disabled={isMutating}
                    className="text-xs h-8"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isMutating}
                    className="text-xs h-8 gap-1.5"
                  >
                    {isMutating && <Loader2 className="size-3.5 animate-spin" />}
                    <span>
                      {isMutating
                        ? "Saving..."
                        : modalMode === "edit"
                          ? "Save Changes"
                          : "Create Campaign"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
