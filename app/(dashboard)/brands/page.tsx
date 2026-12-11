import * as React from "react";
import { Building2, AlertCircle } from "lucide-react";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BrandAvatar } from "@/components/layout/brand-avatar";
import { getBrandsWithCampaignCounts, getWorkspaceContext } from "@/lib/workspace";
import { EnterWorkspaceButton } from "./enter-workspace-button";
import { CreateBrandModal } from "./create-brand-modal";

export default async function BrandsPage() {
  const [{ brands, error }, { activeBrandId }] = await Promise.all([
    getBrandsWithCampaignCounts(),
    getWorkspaceContext(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
            Brand Workspaces
          </h1>
        </div>

        <CreateBrandModal />
      </div>

      {error ? (
        <Card className="border-destructive/40 bg-destructive/5 shadow-xs">
          <CardContent className="p-6 flex items-start gap-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                Failed to load brand workspaces
              </span>
              <span className="text-destructive/90">{error}</span>
            </div>
          </CardContent>
        </Card>
      ) : brands.length === 0 ? (
        <Card className="border-border bg-card shadow-xs">
          <CardContent className="p-8 flex flex-col items-center justify-center text-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
              <Building2 className="size-5" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">
              No Brand Workspaces Yet
            </h2>
            <p className="text-xs text-muted-foreground max-w-md">
              Create a brand workspace to begin organizing influencers, campaigns, and outreach.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-wrap items-start justify-center gap-10 py-4">
          {brands.map((brand) => {
            const isActiveBrand = brand.id === activeBrandId;
            return (
              <div
                key={brand.id}
                className="group flex w-64 sm:w-72 flex-col items-center text-center"
              >
                <BrandAvatar
                  name={brand.name}
                  slug={brand.slug}
                  size="xl"
                  className={
                    isActiveBrand
                      ? "border-2 border-foreground/50 ring-4 ring-primary/70 shadow-sm transition-all duration-200 group-hover:scale-[1.03]"
                      : "border-2 border-neutral-300/90 ring-4 ring-neutral-200/70 shadow-xs transition-all duration-200 group-hover:scale-[1.03] group-hover:border-neutral-400 group-hover:ring-neutral-300/90 group-hover:shadow-md"
                  }
                />

                <h2 className="mt-4 max-w-[15rem] truncate text-base font-bold tracking-tight text-foreground">
                  {brand.name}
                </h2>

                <div className="mt-1.5 flex items-center justify-center gap-2">
                  <Badge
                    variant="secondary"
                    className="text-[11px] font-medium border border-border/70 px-2.5 py-0.5"
                  >
                    {brand.industry || "Brand Workspace"}
                  </Badge>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {brand.campaignCount}{" "}
                    {brand.campaignCount === 1 ? "campaign" : "campaigns"}
                  </span>
                </div>

                <div className="mt-3 w-44">
                  <EnterWorkspaceButton brandId={brand.id} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
