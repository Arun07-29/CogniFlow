"use client";

import * as React from "react";
import { X, Loader2, AlertCircle, Camera, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { useWorkspace } from "@/components/layout/workspace-provider";
import {
  createInfluencerAction,
  updateInfluencerAction,
} from "@/lib/actions/influencers";
import { validateAndNormalizeHandle } from "@/lib/influencer-validation";
import type { InfluencerCrmRecord } from "@/types";

interface InfluencerFormModalProps {
  mode: "create" | "edit";
  influencer?: InfluencerCrmRecord;
  onClose: () => void;
  onSaved: () => void;
}

export function InfluencerFormModal({
  mode,
  influencer,
  onClose,
  onSaved,
}: InfluencerFormModalProps) {
  const { brands, activeBrand } = useWorkspace();

  const [name, setName] = React.useState(influencer?.name ?? "");
  const [handle, setHandle] = React.useState(influencer?.handle ?? "");
  const [profileUrl, setProfileUrl] = React.useState(influencer?.profileUrl ?? "");
  const [niche, setNiche] = React.useState(influencer?.niche ?? "");
  const [location, setLocation] = React.useState(influencer?.location ?? "");
  const [email, setEmail] = React.useState(influencer?.email ?? "");
  const [followerCount, setFollowerCount] = React.useState(
    influencer?.followerCount !== null && influencer?.followerCount !== undefined
      ? String(influencer.followerCount)
      : ""
  );
  const [avgLikes, setAvgLikes] = React.useState(
    influencer?.avgLikes !== null && influencer?.avgLikes !== undefined
      ? String(influencer.avgLikes)
      : ""
  );
  const [avgComments, setAvgComments] = React.useState(
    influencer?.avgComments !== null && influencer?.avgComments !== undefined
      ? String(influencer.avgComments)
      : ""
  );
  const [engagementRate, setEngagementRate] = React.useState(
    influencer?.engagementRate !== null && influencer?.engagementRate !== undefined
      ? String(influencer.engagementRate)
      : ""
  );
  const [metricsSource, setMetricsSource] = React.useState(
    influencer?.metricsSource ?? ""
  );
  const [metricsNotes, setMetricsNotes] = React.useState(
    influencer?.metricsNotes ?? ""
  );
  const [generalNotes, setGeneralNotes] = React.useState(
    influencer?.generalNotes ?? ""
  );

  // Initial brand assignments when creating a new influencer
  const [selectedBrandIds, setSelectedBrandIds] = React.useState<string[]>(() =>
    mode === "create" && activeBrand ? [activeBrand.id] : []
  );
  const [initialFitScore, setInitialFitScore] = React.useState("");
  const [initialInternalNotes, setInitialInternalNotes] = React.useState("");

  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const handlePreview = React.useMemo(() => {
    if (!handle.trim()) return null;
    const res = validateAndNormalizeHandle(handle);
    return res.ok ? res.data : null;
  }, [handle]);

  const toggleBrandSelection = (brandId: string) => {
    setSelectedBrandIds((prev) =>
      prev.includes(brandId)
        ? prev.filter((id) => id !== brandId)
        : [...prev, brandId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const payload = {
        name,
        handle,
        profileUrl: profileUrl.trim() || null,
        niche,
        location,
        email,
        followerCount,
        avgLikes,
        avgComments,
        engagementRate,
        metricsSource,
        metricsNotes,
        generalNotes,
      };

      const result =
        mode === "create"
          ? await createInfluencerAction(
              payload,
              selectedBrandIds.map((brandId) => ({
                brandId,
                fitScore: initialFitScore,
                internalNotes: initialInternalNotes,
                status: "active" as const,
              }))
            )
          : await updateInfluencerAction(influencer!.id, payload);

      if (!result.success) {
        setError(result.error || "Unable to save influencer.");
        return;
      }

      onSaved();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="influencer-modal-title"
    >
      <Card className="w-full max-w-2xl max-h-[90vh] flex flex-col border-border bg-card shadow-xl">
        <CardHeader className="p-5 pb-3 border-b border-border/60 flex flex-row items-start justify-between gap-4 shrink-0">
          <div>
            <CardTitle id="influencer-modal-title" className="text-base font-semibold">
              {mode === "create" ? "Add Creator to Roster" : "Edit Creator Profile"}
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              {mode === "create"
                ? "Create an agency-wide Instagram creator profile and optionally initialize brand workspaces."
                : `Updating ${influencer?.name} (${influencer?.handle})`}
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

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <CardContent className="p-5 overflow-y-auto flex flex-col gap-5 text-xs">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {/* Core Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-name">
                  Creator Name <span className="text-destructive">*</span>
                </label>
                <input
                  id="inf-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-handle">
                  Instagram Handle <span className="text-destructive">*</span>
                </label>
                <input
                  id="inf-handle"
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@priyasharma"
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                {handlePreview && (
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Camera className="size-3 text-pink-500" />
                    Normalized: <code className="font-mono">{handlePreview.normalizedHandle}</code>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-url">
                  Instagram Profile URL
                </label>
                <input
                  id="inf-url"
                  type="url"
                  value={profileUrl}
                  onChange={(e) => setProfileUrl(e.target.value)}
                  placeholder={
                    handlePreview
                      ? `https://instagram.com/${handlePreview.normalizedHandle}`
                      : "https://instagram.com/username"
                  }
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-email">
                  Email (Optional)
                </label>
                <input
                  id="inf-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="creator@example.com"
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-niche">
                  Niche
                </label>
                <input
                  id="inf-niche"
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Fashion & Beauty"
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-foreground" htmlFor="inf-location">
                  Location
                </label>
                <input
                  id="inf-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Mumbai, India"
                  disabled={isPending}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            {/* Nullable Engagement Metrics */}
            <div className="border-t border-border/60 pt-4 flex flex-col gap-3">
              <div>
                <div className="font-semibold text-foreground">
                  Engagement Metrics (Optional / Nullable)
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Leave blank when unknown — empty fields are stored as NULL rather than 0.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-followers">
                    Followers
                  </label>
                  <input
                    id="inf-followers"
                    type="number"
                    min={0}
                    step={1}
                    value={followerCount}
                    onChange={(e) => setFollowerCount(e.target.value)}
                    placeholder="285000"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-likes">
                    Avg Likes
                  </label>
                  <input
                    id="inf-likes"
                    type="number"
                    min={0}
                    step={1}
                    value={avgLikes}
                    onChange={(e) => setAvgLikes(e.target.value)}
                    placeholder="11200"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-comments">
                    Avg Comments
                  </label>
                  <input
                    id="inf-comments"
                    type="number"
                    min={0}
                    step={1}
                    value={avgComments}
                    onChange={(e) => setAvgComments(e.target.value)}
                    placeholder="340"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-er">
                    Engagement (%)
                  </label>
                  <input
                    id="inf-er"
                    type="number"
                    min={0}
                    max={100}
                    step="0.001"
                    value={engagementRate}
                    onChange={(e) => setEngagementRate(e.target.value)}
                    placeholder="4.20"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-source">
                    Metrics Source
                  </label>
                  <input
                    id="inf-source"
                    type="text"
                    value={metricsSource}
                    onChange={(e) => setMetricsSource(e.target.value)}
                    placeholder="Manual check / LA GLAMOR workbook"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-foreground" htmlFor="inf-mnotes">
                    Metrics Notes
                  </label>
                  <input
                    id="inf-mnotes"
                    type="text"
                    value={metricsNotes}
                    onChange={(e) => setMetricsNotes(e.target.value)}
                    placeholder="Verified from last 10 Reels"
                    disabled={isPending}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>
            </div>

            {/* General Notes */}
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-foreground" htmlFor="inf-gnotes">
                General Agency Notes
              </label>
              <textarea
                id="inf-gnotes"
                rows={2}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Content style, past collaborations, or creator preferences..."
                disabled={isPending}
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
              />
            </div>

            {/* Optional Initial Brand Assignments (Create mode only) */}
            {mode === "create" && brands.length > 0 && (
              <div className="border-t border-border/60 pt-4 flex flex-col gap-3">
                <div>
                  <div className="font-semibold text-foreground">
                    Initial Brand Workspace Assignment
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Selected brands automatically receive a baseline{" "}
                    <code className="font-mono">not_contacted</code> outreach record.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {brands.map((brand) => {
                    const isSelected = selectedBrandIds.includes(brand.id);
                    return (
                      <button
                        key={brand.id}
                        type="button"
                        disabled={isPending}
                        onClick={() => toggleBrandSelection(brand.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isSelected && <Check className="size-3" />}
                        <span>{brand.name}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedBrandIds.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-muted/20 p-3 rounded-lg border border-border/60">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-medium text-foreground" htmlFor="inf-fit">
                        Fit Score (1–100)
                      </label>
                      <input
                        id="inf-fit"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={initialFitScore}
                        onChange={(e) => setInitialFitScore(e.target.value)}
                        placeholder="85"
                        disabled={isPending}
                        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                      <label className="font-medium text-foreground" htmlFor="inf-bnotes">
                        Brand Internal Notes
                      </label>
                      <input
                        id="inf-bnotes"
                        type="text"
                        value={initialInternalNotes}
                        onChange={(e) => setInitialInternalNotes(e.target.value)}
                        placeholder="Strong aesthetic match for capsule launch"
                        disabled={isPending}
                        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>

          <div className="p-4 px-5 border-t border-border/60 bg-muted/20 flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isPending}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="text-xs h-8 gap-1.5"
            >
              {isPending && <Loader2 className="size-3.5 animate-spin" />}
              <span>
                {mode === "create" ? "Create Creator" : "Save Changes"}
              </span>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
