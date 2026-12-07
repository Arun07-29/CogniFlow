"use client";

import * as React from "react";
import { X, Loader2, AlertCircle, Archive, Check, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  archiveBrandAssociationAction,
  assignInfluencerBrandsAction,
} from "@/lib/actions/influencers";
import type {
  Brand,
  BrandInfluencerStatus,
  InfluencerBrandLink,
  InfluencerCrmRecord,
} from "@/types";

interface BrandAssignmentsModalProps {
  influencer: InfluencerCrmRecord;
  onClose: () => void;
  onUpdated: () => void;
}

interface BrandDraftState {
  status: BrandInfluencerStatus;
  fitScore: string;
  fitRationale: string;
  internalNotes: string;
}

function buildInitialDrafts(
  brands: Brand[],
  links: InfluencerBrandLink[]
): Record<string, BrandDraftState> {
  const linksByBrand = new Map(links.map((link) => [link.brandId, link]));
  const result: Record<string, BrandDraftState> = {};
  for (const brand of brands) {
    const existing = linksByBrand.get(brand.id);
    result[brand.id] = {
      status:
        existing && existing.status !== "archived" ? existing.status : "active",
      fitScore:
        existing?.fitScore !== null && existing?.fitScore !== undefined
          ? String(existing.fitScore)
          : "",
      fitRationale: existing?.fitRationale ?? "",
      internalNotes: existing?.internalNotes ?? "",
    };
  }
  return result;
}

export function BrandAssignmentsModal({
  influencer,
  onClose,
  onUpdated,
}: BrandAssignmentsModalProps) {
  const { brands } = useWorkspace();
  const [drafts, setDrafts] = React.useState<Record<string, BrandDraftState>>(
    () => buildInitialDrafts(brands, influencer.brandLinks)
  );
  const [busyBrandId, setBusyBrandId] = React.useState<string | null>(null);
  const [confirmArchiveBrandId, setConfirmArchiveBrandId] = React.useState<
    string | null
  >(null);
  const [error, setError] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const linksByBrandId = React.useMemo(
    () => new Map(influencer.brandLinks.map((link) => [link.brandId, link])),
    [influencer.brandLinks]
  );

  const updateDraft = (
    brandId: string,
    patch: Partial<BrandDraftState>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [brandId]: { ...prev[brandId], ...patch },
    }));
  };

  const handleAssignOrSave = (brandId: string, brandName: string) => {
    setError(null);
    setStatusMessage(null);
    setBusyBrandId(brandId);
    const draft = drafts[brandId];

    startTransition(async () => {
      const result = await assignInfluencerBrandsAction(influencer.id, [
        {
          brandId,
          status: draft.status === "archived" ? "active" : draft.status,
          fitScore: draft.fitScore,
          fitRationale: draft.fitRationale,
          internalNotes: draft.internalNotes,
        },
      ]);

      setBusyBrandId(null);
      if (!result.success) {
        setError(result.error || "Unable to save brand association.");
        return;
      }

      setStatusMessage(
        `${brandName} workspace updated and baseline outreach ensured.`
      );
      onUpdated();
    });
  };

  const handleArchive = (brandId: string, brandName: string) => {
    setError(null);
    setStatusMessage(null);
    setBusyBrandId(brandId);

    startTransition(async () => {
      const result = await archiveBrandAssociationAction(
        influencer.id,
        brandId
      );

      setBusyBrandId(null);
      setConfirmArchiveBrandId(null);
      if (!result.success) {
        setError(result.error || "Unable to archive brand association.");
        return;
      }

      setStatusMessage(
        `${brandName} association archived (outreach history preserved).`
      );
      onUpdated();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-assign-title"
    >
      <Card className="w-full max-w-2xl max-h-[90vh] flex flex-col border-border bg-card shadow-xl">
        <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
          <div>
            <CardTitle id="brand-assign-title" className="text-base font-semibold">
              Manage Brand Associations
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              {influencer.name} ({influencer.handle}) — assigning a brand initializes a{" "}
              <code className="font-mono">not_contacted</code> outreach record when none exists.
              Archiving preserves outreach history.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <CardContent className="p-5 overflow-y-auto flex flex-col gap-4 text-xs">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <Check className="size-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{statusMessage}</span>
            </div>
          )}

          {brands.length === 0 ? (
            <div className="rounded-lg border border-border p-4 text-center text-muted-foreground">
              No brand workspaces found in your organization.
            </div>
          ) : (
            brands.map((brand) => {
              const existing = linksByBrandId.get(brand.id);
              const isArchived = existing?.status === "archived";
              const isAssigned = Boolean(existing && !isArchived);
              const draft = drafts[brand.id];
              const isRowBusy = isPending && busyBrandId === brand.id;

              return (
                <div
                  key={brand.id}
                  className="rounded-xl border border-border/80 bg-muted/15 p-4 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-bold">
                        {brand.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">
                          {brand.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {brand.industry || "Brand Workspace"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {existing?.outreachStatus && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          Outreach: {existing.outreachStatus}
                        </Badge>
                      )}
                      {isAssigned ? (
                        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          Assigned ({existing?.status})
                        </Badge>
                      ) : isArchived ? (
                        <Badge variant="secondary" className="text-[10px]">
                          Archived
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Not Assigned
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-foreground">
                        Relationship Status
                      </label>
                      <select
                        value={draft.status}
                        disabled={isPending}
                        onChange={(e) =>
                          updateDraft(brand.id, {
                            status: e.target.value as BrandInfluencerStatus,
                          })
                        }
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      >
                        <option value="active">active</option>
                        <option value="vetted">vetted</option>
                        <option value="on_hold">on_hold</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-foreground">
                        Fit Score (1–100)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={draft.fitScore}
                        disabled={isPending}
                        onChange={(e) =>
                          updateDraft(brand.id, { fitScore: e.target.value })
                        }
                        placeholder="Optional"
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-foreground">
                        Fit Rationale
                      </label>
                      <input
                        type="text"
                        value={draft.fitRationale}
                        disabled={isPending}
                        onChange={(e) =>
                          updateDraft(brand.id, { fitRationale: e.target.value })
                        }
                        placeholder="Audience / aesthetic match"
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-foreground">
                      Internal Brand Notes
                    </label>
                    <input
                      type="text"
                      value={draft.internalNotes}
                      disabled={isPending}
                      onChange={(e) =>
                        updateDraft(brand.id, { internalNotes: e.target.value })
                      }
                      placeholder="Brand-specific evaluation notes..."
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {isAssigned &&
                      (confirmArchiveBrandId === brand.id ? (
                        <div className="flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1">
                          <span className="text-[11px] text-destructive">
                            Archive {brand.name}?
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isPending}
                            onClick={() => setConfirmArchiveBrandId(null)}
                            className="text-[11px]"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="xs"
                            disabled={isPending}
                            onClick={() => handleArchive(brand.id, brand.name)}
                            className="gap-1 text-[11px]"
                          >
                            {isRowBusy && (
                              <Loader2 className="size-3 animate-spin" />
                            )}
                            <span>Confirm Archive</span>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={isPending}
                          onClick={() => setConfirmArchiveBrandId(brand.id)}
                          className="gap-1 text-xs text-muted-foreground hover:text-destructive hover:border-destructive/40"
                        >
                          <Archive className="size-3" />
                          <span>Archive Association</span>
                        </Button>
                      ))}

                    <Button
                      type="button"
                      size="xs"
                      disabled={isPending}
                      onClick={() => handleAssignOrSave(brand.id, brand.name)}
                      className="gap-1 text-xs"
                    >
                      {isRowBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : isAssigned ? (
                        <Check className="size-3" />
                      ) : isArchived ? (
                        <RotateCcw className="size-3" />
                      ) : (
                        <Plus className="size-3" />
                      )}
                      <span>
                        {isAssigned
                          ? "Save Details"
                          : isArchived
                          ? "Reactivate Brand"
                          : "Assign Brand"}
                      </span>
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>

        <div className="p-4 px-5 border-t border-border/60 bg-muted/20 flex justify-end shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isPending}
            className="text-xs h-8"
          >
            Done
          </Button>
        </div>
      </Card>
    </div>
  );
}
